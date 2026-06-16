import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  aggregateTax,
  CreateOrderDto,
  OrderItemState,
  OrderState,
  SessionState,
  TableState,
  type KdsOrderView,
} from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { PushService } from '../push/push.service';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly realtime: RealtimeGateway,
    private readonly push: PushService,
  ) {}

  /** Create an order and immediately send it to the kitchen. */
  async createAndSend(
    restaurantId: string,
    userId: string,
    dto: CreateOrderDto,
  ): Promise<KdsOrderView> {
    const { orderId, primaryTableId } = await this.prisma.$transaction(async (tx) => {
      const table = await tx.diningTable.findFirst({
        where: { id: dto.tableId, restaurantId },
      });
      if (!table) throw new NotFoundException('Table not found');

      // Merged tables share one check: resolve to the group's primary table.
      const primaryTableId = table.mergeGroupId ?? table.id;

      // Stock guard: cannot order more than is available.
      await this.stock.assertAvailability(tx, dto.items);

      // Find or open the (primary) table's check; rounds accumulate on it.
      const session = await this.getOrCreateOpenSession(
        tx,
        restaurantId,
        primaryTableId,
        userId,
      );

      // Daily sequence number shown on the KDS.
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const todays = await tx.order.count({
        where: { restaurantId, createdAt: { gte: startOfDay } },
      });

      const order = await tx.order.create({
        data: {
          restaurantId,
          sessionId: session.id,
          tableId: primaryTableId,
          createdById: userId,
          shortCode: todays + 1,
          state: OrderState.SENT,
          sentAt: new Date(),
          items: {
            create: await Promise.all(
              dto.items.map(async (item) => {
                const product = await tx.product.findFirstOrThrow({
                  where: { id: item.productId, restaurantId },
                });
                const modifiers = item.modifierIds.length
                  ? await tx.modifier.findMany({
                      where: { id: { in: item.modifierIds }, restaurantId },
                    })
                  : [];
                return {
                  productId: product.id,
                  productName: product.name,
                  quantity: item.quantity,
                  unitPriceCents: product.priceCents,
                  ivaRate: product.ivaRate,
                  state: OrderItemState.PENDING,
                  notes: item.notes,
                  modifiers: {
                    create: modifiers.map((m) => ({
                      modifierId: m.id,
                      name: m.name,
                      priceDeltaCents: m.priceDeltaCents,
                    })),
                  },
                };
              }),
            ),
          },
        },
        include: { items: true },
      });

      // Deduct stock now (restocked on cancel).
      for (const oi of order.items) {
        await this.stock.deductForItem(tx, restaurantId, {
          id: oi.id,
          productId: oi.productId,
          quantity: oi.quantity,
        });
      }

      // Table: a request was made -> ATTENDED (on the primary of a merge group).
      await tx.diningTable.update({
        where: { id: primaryTableId },
        data: { state: TableState.ATTENDED },
      });

      await tx.auditLog.create({
        data: {
          restaurantId,
          userId,
          action: 'order.sent',
          detail: `order ${order.id} table ${table.label}`,
        },
      });

      return { orderId: order.id, primaryTableId };
    });

    const view = await this.buildKdsView(orderId);
    this.realtime.orderNew(restaurantId, view);
    this.realtime.tableStateChanged(restaurantId, {
      tableId: primaryTableId,
      state: TableState.ATTENDED,
    });
    return view;
  }

  /** KDS marks the whole order ready -> table SERVED + device notification. */
  async markServed(restaurantId: string, orderId: string): Promise<KdsOrderView> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, restaurantId },
      include: { table: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    await this.prisma.$transaction([
      this.prisma.orderItem.updateMany({
        where: { orderId, state: OrderItemState.PENDING },
        data: { state: OrderItemState.DONE },
      }),
      this.prisma.order.update({
        where: { id: orderId },
        data: { state: OrderState.SERVED, servedAt: new Date() },
      }),
      this.prisma.diningTable.update({
        where: { id: order.tableId },
        data: { state: TableState.SERVED },
      }),
    ]);

    const view = await this.buildKdsView(orderId);
    this.realtime.orderUpdated(restaurantId, view);
    this.realtime.tableStateChanged(restaurantId, {
      tableId: order.tableId,
      state: TableState.SERVED,
    });
    // "table is ready" — realtime (foreground) + remote push (background).
    this.realtime.tableReady(restaurantId, {
      tableId: order.tableId,
      tableLabel: order.table.label,
      orderId,
    });
    void this.push.sendToRestaurant(
      restaurantId,
      'Mesa pronta',
      `${order.table.label} — pedido pronto para servir`,
      { tableId: order.tableId, orderId },
    );
    return view;
  }

  /**
   * Cancel a single order item. Honors the restaurant's cancel-enabled and
   * cancel-reason-required settings. Restocks the consumed stock.
   */
  async cancelItem(
    restaurantId: string,
    orderItemId: string,
    userId: string,
    reason?: string,
  ): Promise<KdsOrderView> {
    const settings = await this.prisma.restaurantSettings.findUnique({
      where: { restaurantId },
    });
    if (settings && !settings.cancelEnabledKds) {
      throw new ForbiddenException('Cancelling is disabled for this restaurant');
    }
    if (settings?.cancelReasonRequired && !reason?.trim()) {
      throw new BadRequestException('A cancellation reason is required');
    }

    const orderId = await this.prisma.$transaction(async (tx) => {
      const item = await tx.orderItem.findFirst({
        where: { id: orderItemId, order: { restaurantId } },
      });
      if (!item) throw new NotFoundException('Order item not found');
      if (item.state === OrderItemState.CANCELLED) {
        throw new BadRequestException('Item already cancelled');
      }

      await tx.orderItem.update({
        where: { id: item.id },
        data: { state: OrderItemState.CANCELLED, cancelReason: reason ?? null },
      });

      // Restock what this item had consumed.
      await this.stock.restockForItem(tx, restaurantId, {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
      });

      // If every item is now cancelled, cancel the order too.
      const remaining = await tx.orderItem.count({
        where: { orderId: item.orderId, state: { not: OrderItemState.CANCELLED } },
      });
      if (remaining === 0) {
        await tx.order.update({
          where: { id: item.orderId },
          data: { state: OrderState.CANCELLED },
        });
      }

      await tx.auditLog.create({
        data: {
          restaurantId,
          userId,
          action: 'orderItem.cancelled',
          detail: `item ${item.id}${reason ? ` reason: ${reason}` : ''}`,
        },
      });

      return item.orderId;
    });

    const view = await this.buildKdsView(orderId);
    this.realtime.orderUpdated(restaurantId, view);
    return view;
  }

  /** Return the table's existing OPEN check, or open a new one. */
  private async getOrCreateOpenSession(
    tx: Prisma.TransactionClient,
    restaurantId: string,
    tableId: string,
    userId: string,
  ) {
    const existing = await tx.tableSession.findFirst({
      where: { restaurantId, tableId, state: SessionState.OPEN },
    });
    if (existing) return existing;
    return tx.tableSession.create({
      data: { restaurantId, tableId, openedById: userId, state: SessionState.OPEN },
    });
  }

  /**
   * The open check for a table: every non-cancelled item across all rounds, with
   * per-IVA-rate and overall totals (subtotal with/without IVA). This is what the
   * payment flow and the receipt will be built from.
   */
  async getOpenCheck(restaurantId: string, tableId: string) {
    // Merged tables share the primary's check.
    const table = await this.prisma.diningTable.findFirst({
      where: { id: tableId, restaurantId },
    });
    const primaryTableId = table?.mergeGroupId ?? tableId;
    const session = await this.prisma.tableSession.findFirst({
      where: { restaurantId, tableId: primaryTableId, state: SessionState.OPEN },
      include: {
        orders: {
          orderBy: { createdAt: 'asc' },
          include: { items: { include: { modifiers: true } } },
        },
      },
    });
    if (!session) return null;

    const lines = session.orders.flatMap((order) =>
      order.items
        .filter((it) => it.state !== OrderItemState.CANCELLED)
        .map((it) => {
          const modsTotal = it.modifiers.reduce((s, m) => s + m.priceDeltaCents, 0);
          const unitPriceCents = it.unitPriceCents + modsTotal;
          return {
            orderItemId: it.id,
            name: it.productName,
            quantity: it.quantity,
            paidQuantity: it.paidQuantity,
            remainingQuantity: it.quantity - it.paidQuantity,
            unitPriceCents,
            lineGrossCents: unitPriceCents * it.quantity,
            ivaRate: it.ivaRate,
            paid: it.paidQuantity >= it.quantity,
            modifiers: it.modifiers.map((m) => m.name),
          };
        }),
    );

    const totals = aggregateTax(
      lines.map((l) => ({ gross: l.lineGrossCents, rate: l.ivaRate })),
    );

    return {
      sessionId: session.id,
      tableId,
      openedAt: session.openedAt.toISOString(),
      lines,
      taxByRate: totals.byRate,
      totalNetCents: totals.totalNet,
      totalTaxCents: totals.totalTax,
      totalGrossCents: totals.totalGross,
    };
  }

  /**
   * Close a check and free the table. (When payments land, this will verify the
   * check is fully paid before closing.)
   */
  async closeSession(restaurantId: string, sessionId: string, userId: string) {
    const session = await this.prisma.tableSession.findFirst({
      where: { id: sessionId, restaurantId },
    });
    if (!session) throw new NotFoundException('Session not found');
    if (session.state === SessionState.CLOSED) {
      throw new BadRequestException('Check already closed');
    }

    await this.prisma.$transaction([
      this.prisma.tableSession.update({
        where: { id: sessionId },
        data: { state: SessionState.CLOSED, closedAt: new Date() },
      }),
      this.prisma.diningTable.update({
        where: { id: session.tableId },
        data: { state: TableState.FREE },
      }),
      this.prisma.auditLog.create({
        data: {
          restaurantId,
          userId,
          action: 'session.closed',
          detail: `session ${sessionId} table freed`,
        },
      }),
    ]);

    this.realtime.tableStateChanged(restaurantId, {
      tableId: session.tableId,
      state: TableState.FREE,
    });
    return { ok: true, tableId: session.tableId };
  }

  /** Active orders for the KDS board, oldest first (requests appear in order). */
  async kdsBoard(restaurantId: string): Promise<KdsOrderView[]> {
    const orders = await this.prisma.order.findMany({
      where: { restaurantId, state: { in: [OrderState.SENT] } },
      orderBy: { sentAt: 'asc' },
      select: { id: true },
    });
    return Promise.all(orders.map((o) => this.buildKdsView(o.id)));
  }

  private async buildKdsView(orderId: string): Promise<KdsOrderView> {
    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        table: { include: { room: true } },
        items: { include: { modifiers: true } },
      },
    });
    return {
      id: order.id,
      shortCode: order.shortCode,
      tableLabel: order.table.label,
      roomName: order.table.room.name,
      state: order.state as KdsOrderView['state'],
      createdAt: (order.sentAt ?? order.createdAt).toISOString(),
      ageSeconds: Math.max(
        0,
        Math.floor((Date.now() - (order.sentAt ?? order.createdAt).getTime()) / 1000),
      ),
      items: order.items
        .filter((i) => i.state !== OrderItemState.CANCELLED)
        .map((i) => ({
          id: i.id,
          productName: i.productName,
          quantity: i.quantity,
          modifiers: i.modifiers.map((m) => m.name),
          notes: i.notes ?? undefined,
        })),
    };
  }
}
