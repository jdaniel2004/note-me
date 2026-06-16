import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  aggregateTax,
  formatReceiptText,
  OrderItemState,
  OrderState,
  SessionState,
  splitEvenly,
  SplitMode,
  type ReceiptData,
  type ReceiptLineData,
  type SplitPaymentDto,
} from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

type Tx = Prisma.TransactionClient;

interface CheckItem {
  id: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  lineGrossCents: number;
  ivaRate: number;
  paidQuantity: number;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  paymentMethods(restaurantId: string) {
    return this.prisma.paymentMethod.findMany({
      where: { restaurantId, active: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Take a payment against a table's open check, then issue a receipt. */
  async pay(
    restaurantId: string,
    sessionId: string,
    dto: SplitPaymentDto,
    userId: string,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findFirst({
        where: { id: sessionId, restaurantId },
        include: { orders: { include: { items: { include: { modifiers: true } } } } },
      });
      if (!session) throw new NotFoundException('Check not found');
      if (session.state !== SessionState.OPEN) {
        throw new BadRequestException('Check is already closed');
      }

      const method = await tx.paymentMethod.findFirst({
        where: { id: dto.paymentMethodId, restaurantId, active: true },
      });
      if (!method) throw new BadRequestException('Invalid payment method');

      const items: CheckItem[] = session.orders.flatMap((o) =>
        o.items
          .filter((i) => i.state !== OrderItemState.CANCELLED)
          .map((i) => {
            const mods = i.modifiers.reduce((s, m) => s + m.priceDeltaCents, 0);
            const unitPriceCents = i.unitPriceCents + mods;
            return {
              id: i.id,
              productName: i.productName,
              quantity: i.quantity,
              unitPriceCents,
              lineGrossCents: unitPriceCents * i.quantity,
              ivaRate: i.ivaRate,
              paidQuantity: i.paidQuantity,
            };
          }),
      );
      if (items.length === 0) throw new BadRequestException('Check is empty');

      const checkTotal = items.reduce((s, i) => s + i.lineGrossCents, 0);
      const paidAgg = await tx.payment.aggregate({
        where: { sessionId },
        _sum: { amountCents: true },
      });
      const totalPaid = paidAgg._sum.amountCents ?? 0;
      const remaining = checkTotal - totalPaid;
      if (remaining <= 0) throw new BadRequestException('Check is already fully paid');

      // Resolve amount + per-item settlement quantities + receipt lines.
      let amount: number;
      /** orderItemId -> additional quantity settled by this payment. */
      const settle = new Map<string, number>();
      let lines: ReceiptLineData[];
      let totalsOverride: { net: number; tax: number; gross: number } | undefined;

      if (dto.mode === SplitMode.BY_ITEMS) {
        amount = 0;
        lines = [];
        for (const sel of dto.items!) {
          const item = items.find((i) => i.id === sel.orderItemId);
          if (!item) throw new BadRequestException('An item is not on this check');
          const remainingQty = item.quantity - item.paidQuantity;
          if (sel.quantity > remainingQty) {
            throw new BadRequestException(
              `Only ${remainingQty} of "${item.productName}" left to pay`,
            );
          }
          const lineGross = item.unitPriceCents * sel.quantity;
          amount += lineGross;
          settle.set(item.id, sel.quantity);
          lines.push({
            description: item.productName,
            quantity: sel.quantity,
            unitPriceCents: item.unitPriceCents,
            lineGrossCents: lineGross,
            ivaRate: item.ivaRate,
          });
        }
      } else if (dto.mode === SplitMode.BY_PEOPLE) {
        const shares = splitEvenly(checkTotal, dto.people!);
        const share = shares[dto.payerIndex!];
        if (share === undefined) throw new BadRequestException('payerIndex out of range');
        const dup = await tx.payment.findFirst({
          where: {
            sessionId,
            mode: SplitMode.BY_PEOPLE,
            peopleCount: dto.people,
            payerIndex: dto.payerIndex,
          },
        });
        if (dup) throw new BadRequestException('That person has already paid their share');
        amount = share;
        // No specific items; split the check's tax proportionally so net+tax===amount.
        const agg = aggregateTax(items.map((i) => ({ gross: i.lineGrossCents, rate: i.ivaRate })));
        const tax = Math.round((agg.totalTax * amount) / checkTotal);
        const net = amount - tax;
        totalsOverride = { net, tax, gross: amount };
        lines = [
          {
            description: `Conta dividida — pessoa ${dto.payerIndex! + 1}/${dto.people}`,
            quantity: 1,
            unitPriceCents: amount,
            lineGrossCents: amount,
            ivaRate: net > 0 ? tax / net : 0,
          },
        ];
      } else {
        // FULL: pay the entire remaining balance (every still-unpaid unit).
        amount = remaining;
        lines = [];
        for (const i of items) {
          const remainingQty = i.quantity - i.paidQuantity;
          if (remainingQty <= 0) continue;
          settle.set(i.id, remainingQty);
          lines.push({
            description: i.productName,
            quantity: remainingQty,
            unitPriceCents: i.unitPriceCents,
            lineGrossCents: i.unitPriceCents * remainingQty,
            ivaRate: i.ivaRate,
          });
        }
      }

      if (amount <= 0) throw new BadRequestException('Nothing to pay');
      if (amount > remaining) {
        throw new BadRequestException('Amount exceeds the remaining balance');
      }

      const payment = await tx.payment.create({
        data: {
          restaurantId,
          sessionId,
          paymentMethodId: method.id,
          amountCents: amount,
          mode: dto.mode,
          peopleCount: dto.people ?? null,
          payerIndex: dto.payerIndex ?? null,
          createdById: userId,
        },
      });
      for (const [orderItemId, qty] of settle) {
        await tx.orderItem.update({
          where: { id: orderItemId },
          data: { paidQuantity: { increment: qty } },
        });
      }

      const receipt = await this.createReceipt(
        tx,
        restaurantId,
        session.id,
        payment.id,
        lines,
        method.name,
        totalsOverride,
      );

      // Fully paid? Close the check and free the table.
      const nowPaid = totalPaid + amount;
      const freed = nowPaid >= checkTotal;
      if (freed) {
        await tx.tableSession.update({
          where: { id: sessionId },
          data: { state: SessionState.CLOSED, closedAt: new Date() },
        });
        await tx.order.updateMany({
          where: { sessionId },
          data: { state: OrderState.PAID, paidAt: new Date() },
        });
        await tx.diningTable.update({
          where: { id: session.tableId },
          data: { state: 'FREE' },
        });
      }

      return {
        paymentId: payment.id,
        amountCents: amount,
        receiptId: receipt.id,
        receiptNumber: receipt.number,
        remainingCents: checkTotal - nowPaid,
        freed,
        tableId: session.tableId,
      };
    });

    if (result.freed) {
      this.realtime.tableStateChanged(restaurantId, {
        tableId: result.tableId,
        state: 'FREE',
      });
    }
    return result;
  }

  /** Payments made so far on a check, with the outstanding balance. */
  async sessionPayments(restaurantId: string, sessionId: string) {
    const payments = await this.prisma.payment.findMany({
      where: { restaurantId, sessionId },
      include: { paymentMethod: true, receipt: true },
      orderBy: { createdAt: 'asc' },
    });
    return payments.map((p) => ({
      id: p.id,
      amountCents: p.amountCents,
      mode: p.mode,
      peopleCount: p.peopleCount,
      payerIndex: p.payerIndex,
      method: p.paymentMethod.name,
      receiptId: p.receipt?.id ?? null,
      receiptNumber: p.receipt?.number ?? null,
      createdAt: p.createdAt.toISOString(),
    }));
  }

  // ---- Order history, refunds & adjustments ----

  /** Recent checks (any state) for the history view. */
  async historySessions(restaurantId: string, limit = 50) {
    const sessions = await this.prisma.tableSession.findMany({
      where: { restaurantId },
      orderBy: { openedAt: 'desc' },
      take: limit,
      include: { table: true, payments: true, _count: { select: { orders: true } } },
    });
    return sessions.map((s) => {
      const paid = s.payments
        .filter((p) => !p.refundedAt)
        .reduce((a, p) => a + p.amountCents, 0);
      const refunded = s.payments
        .filter((p) => p.refundedAt)
        .reduce((a, p) => a + p.amountCents, 0);
      return {
        id: s.id,
        tableLabel: s.table.label,
        state: s.state,
        openedAt: s.openedAt.toISOString(),
        closedAt: s.closedAt?.toISOString() ?? null,
        orders: s._count.orders,
        paidCents: paid,
        refundedCents: refunded,
      };
    });
  }

  /** Full detail of one check: lines, payments (+refund status), adjustments. */
  async historyDetail(restaurantId: string, sessionId: string) {
    const s = await this.prisma.tableSession.findFirst({
      where: { id: sessionId, restaurantId },
      include: {
        table: true,
        orders: { include: { items: { include: { modifiers: true } } }, orderBy: { createdAt: 'asc' } },
        payments: { include: { paymentMethod: true, receipt: true }, orderBy: { createdAt: 'asc' } },
        adjustments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!s) throw new NotFoundException('Check not found');

    const lines = s.orders.flatMap((o) =>
      o.items
        .filter((i) => i.state !== OrderItemState.CANCELLED)
        .map((i) => {
          const mods = i.modifiers.reduce((a, m) => a + m.priceDeltaCents, 0);
          const unit = i.unitPriceCents + mods;
          return { name: i.productName, quantity: i.quantity, lineGrossCents: unit * i.quantity };
        }),
    );
    const paidCents = s.payments.filter((p) => !p.refundedAt).reduce((a, p) => a + p.amountCents, 0);
    const refundedCents = s.payments.filter((p) => p.refundedAt).reduce((a, p) => a + p.amountCents, 0);
    const adjustmentsCents = s.adjustments.reduce((a, x) => a + x.amountCents, 0);

    return {
      id: s.id,
      tableLabel: s.table.label,
      state: s.state,
      openedAt: s.openedAt.toISOString(),
      closedAt: s.closedAt?.toISOString() ?? null,
      lines,
      payments: s.payments.map((p) => ({
        id: p.id,
        amountCents: p.amountCents,
        mode: p.mode,
        method: p.paymentMethod.name,
        receiptId: p.receipt?.id ?? null,
        receiptNumber: p.receipt?.number ?? null,
        refundedAt: p.refundedAt?.toISOString() ?? null,
        refundReason: p.refundReason ?? null,
      })),
      adjustments: s.adjustments.map((a) => ({
        id: a.id,
        amountCents: a.amountCents,
        reason: a.reason,
        createdAt: a.createdAt.toISOString(),
      })),
      paidCents,
      refundedCents,
      adjustmentsCents,
      netCents: paidCents + adjustmentsCents,
    };
  }

  /** Refund a payment — reason is required and logged. */
  async refund(restaurantId: string, paymentId: string, reason: string, userId: string) {
    if (!reason.trim()) throw new BadRequestException('A reason is required');
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, restaurantId },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.refundedAt) throw new BadRequestException('Payment already refunded');

    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: paymentId },
        data: { refundedAt: new Date(), refundReason: reason },
      }),
      this.prisma.auditLog.create({
        data: {
          restaurantId,
          userId,
          action: 'payment.refunded',
          detail: `payment ${paymentId} (${payment.amountCents}) — ${reason}`,
        },
      }),
    ]);
    return { ok: true };
  }

  /** Record a documented adjustment on a check. */
  async addAdjustment(
    restaurantId: string,
    sessionId: string,
    amountCents: number,
    reason: string,
    userId: string,
  ) {
    if (!reason.trim()) throw new BadRequestException('A reason is required');
    const session = await this.prisma.tableSession.findFirst({
      where: { id: sessionId, restaurantId },
    });
    if (!session) throw new NotFoundException('Check not found');

    const adjustment = await this.prisma.adjustment.create({
      data: { restaurantId, sessionId, amountCents, reason, createdById: userId },
    });
    await this.prisma.auditLog.create({
      data: {
        restaurantId,
        userId,
        action: 'check.adjusted',
        detail: `session ${sessionId} ${amountCents} — ${reason}`,
      },
    });
    return { id: adjustment.id };
  }

  /** Full receipt data + printable text. */
  async getReceipt(restaurantId: string, receiptId: string): Promise<{
    data: ReceiptData;
    text: string;
  }> {
    const receipt = await this.prisma.receipt.findFirst({
      where: { id: receiptId, restaurantId },
      include: { lines: true, payment: { include: { paymentMethod: true } } },
    });
    if (!receipt) throw new NotFoundException('Receipt not found');
    const settings = await this.prisma.restaurantSettings.findUnique({
      where: { restaurantId },
    });

    const data: ReceiptData = {
      number: receipt.number,
      issuedAt: receipt.issuedAt.toISOString(),
      restaurantName: receipt.restaurantName,
      location: receipt.location,
      nif: receipt.nif,
      lines: receipt.lines.map((l) => ({
        description: l.description,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        lineGrossCents: l.lineGrossCents,
        ivaRate: l.ivaRate,
      })),
      totalNetCents: receipt.totalNetCents,
      totalTaxCents: receipt.totalTaxCents,
      totalGrossCents: receipt.totalGrossCents,
      paymentMethod: receipt.payment?.paymentMethod.name,
      currency: settings?.currency ?? 'EUR',
      locale: settings?.locale ?? 'pt-PT',
    };
    return { data, text: formatReceiptText(data) };
  }

  private async createReceipt(
    tx: Tx,
    restaurantId: string,
    sessionId: string,
    paymentId: string,
    lines: ReceiptLineData[],
    paymentMethodName: string,
    totalsOverride?: { net: number; tax: number; gross: number },
  ) {
    const restaurant = await tx.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
    });

    // Sequential per-restaurant receipt number, e.g. "2026/000042".
    const counter = await tx.receiptCounter.upsert({
      where: { restaurantId },
      create: { restaurantId, next: 2 },
      update: { next: { increment: 1 } },
    });
    const seq = counter.next - 1;
    const number = `${new Date().getFullYear()}/${String(seq).padStart(6, '0')}`;

    const totals =
      totalsOverride ??
      (() => {
        const agg = aggregateTax(
          lines.map((l) => ({ gross: l.lineGrossCents, rate: l.ivaRate })),
        );
        return { net: agg.totalNet, tax: agg.totalTax, gross: agg.totalGross };
      })();

    return tx.receipt.create({
      data: {
        restaurantId,
        sessionId,
        paymentId,
        number,
        restaurantName: restaurant.name,
        location: restaurant.location,
        nif: restaurant.nif,
        totalNetCents: totals.net,
        totalTaxCents: totals.tax,
        totalGrossCents: totals.gross,
        lines: {
          create: lines.map((l) => ({
            description: l.description,
            quantity: l.quantity,
            unitPriceCents: l.unitPriceCents,
            lineGrossCents: l.lineGrossCents,
            ivaRate: l.ivaRate,
          })),
        },
      },
    });
  }
}
