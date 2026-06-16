import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  ALL_PERMISSIONS,
  OrderItemState,
  type CreateUserDto,
  type UpdateSettingsDto,
  type UpdateUserDto,
} from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Analytics ----

  async analytics(restaurantId: string, fromIso?: string, toIso?: string) {
    const from = fromIso ? new Date(fromIso) : new Date(Date.now() - 30 * 864e5);
    const to = toIso ? new Date(toIso) : new Date();

    const payments = await this.prisma.payment.findMany({
      where: { restaurantId, createdAt: { gte: from, lte: to }, refundedAt: null },
      include: { paymentMethod: true },
    });
    const revenueCents = payments.reduce((s, p) => s + p.amountCents, 0);

    const byMethod = new Map<string, number>();
    for (const p of payments) {
      byMethod.set(p.paymentMethod.name, (byMethod.get(p.paymentMethod.name) ?? 0) + p.amountCents);
    }

    const orders = await this.prisma.order.findMany({
      where: { restaurantId, sentAt: { gte: from, lte: to } },
      include: { items: true },
    });
    const ordersCount = orders.length;

    const productQty = new Map<string, number>();
    let itemsSold = 0;
    for (const o of orders) {
      for (const it of o.items) {
        if (it.state === OrderItemState.CANCELLED) continue;
        itemsSold += it.quantity;
        productQty.set(it.productName, (productQty.get(it.productName) ?? 0) + it.quantity);
      }
    }
    const topProducts = [...productQty.entries()]
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      revenueCents,
      ordersCount,
      itemsSold,
      paymentsByMethod: [...byMethod.entries()].map(([method, amountCents]) => ({
        method,
        amountCents,
      })),
      topProducts,
    };
  }

  // ---- Settings ----

  async getSettings(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      include: { settings: true },
    });
    return {
      name: restaurant.name,
      location: restaurant.location,
      nif: restaurant.nif,
      ivaDefault: restaurant.settings?.ivaDefault ?? 0.23,
      currency: restaurant.settings?.currency ?? 'EUR',
      locale: restaurant.settings?.locale ?? 'pt-PT',
      cancelEnabledPos: restaurant.settings?.cancelEnabledPos ?? true,
      cancelEnabledKds: restaurant.settings?.cancelEnabledKds ?? true,
      cancelReasonRequired: restaurant.settings?.cancelReasonRequired ?? true,
      kdsWarnSeconds: restaurant.settings?.kdsWarnSeconds ?? 300,
      kdsDangerSeconds: restaurant.settings?.kdsDangerSeconds ?? 600,
    };
  }

  async updateSettings(restaurantId: string, dto: UpdateSettingsDto) {
    const { name, location, nif, ...settings } = dto;
    if (name !== undefined || location !== undefined || nif !== undefined) {
      await this.prisma.restaurant.update({
        where: { id: restaurantId },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(location !== undefined ? { location } : {}),
          ...(nif !== undefined ? { nif } : {}),
        },
      });
    }
    if (Object.keys(settings).length) {
      await this.prisma.restaurantSettings.update({
        where: { restaurantId },
        data: settings,
      });
    }
    return this.getSettings(restaurantId);
  }

  // ---- Users, roles, permissions ----

  permissionsCatalog() {
    return ALL_PERMISSIONS;
  }

  roles(restaurantId: string) {
    return this.prisma.role.findMany({
      where: { restaurantId },
      include: { permissions: true },
      orderBy: { name: 'asc' },
    });
  }

  async users(restaurantId: string) {
    const users = await this.prisma.user.findMany({
      where: { restaurantId },
      include: { role: true },
      orderBy: { name: 'asc' },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      active: u.active,
      roleId: u.roleId,
      role: u.role?.name ?? null,
      legalName: u.legalName,
      dateOfBirth: u.dateOfBirth ? u.dateOfBirth.toISOString().slice(0, 10) : null,
      nif: u.nif,
      phone: u.phone,
      address: u.address,
      hiringNotes: u.hiringNotes,
    }));
  }

  private hiringData(dto: CreateUserDto | UpdateUserDto) {
    return {
      ...(dto.legalName !== undefined ? { legalName: dto.legalName } : {}),
      ...(dto.dateOfBirth !== undefined
        ? { dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null }
        : {}),
      ...(dto.nif !== undefined ? { nif: dto.nif } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.hiringNotes !== undefined ? { hiringNotes: dto.hiringNotes } : {}),
    };
  }

  async createUser(restaurantId: string, dto: CreateUserDto) {
    await this.assertEmailFree(restaurantId, dto.email);
    if (dto.roleId) await this.assertRole(restaurantId, dto.roleId);

    const user = await this.prisma.user.create({
      data: {
        restaurantId,
        email: dto.email,
        name: dto.name,
        passwordHash: await bcrypt.hash(dto.password, 10),
        roleId: dto.roleId ?? null,
        ...this.hiringData(dto),
      },
    });
    return { id: user.id };
  }

  async updateUser(restaurantId: string, userId: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, restaurantId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.roleId) await this.assertRole(restaurantId, dto.roleId);
    if (dto.email && dto.email !== user.email) {
      await this.assertEmailFree(restaurantId, dto.email);
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
        ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
        ...(dto.password ? { passwordHash: await bcrypt.hash(dto.password, 10) } : {}),
        ...this.hiringData(dto),
      },
    });
    return { ok: true };
  }

  private async assertEmailFree(restaurantId: string, email: string) {
    const exists = await this.prisma.user.findFirst({ where: { restaurantId, email } });
    if (exists) throw new BadRequestException('A user with that email already exists');
  }

  private async assertRole(restaurantId: string, roleId: string) {
    const role = await this.prisma.role.findFirst({ where: { id: roleId, restaurantId } });
    if (!role) throw new BadRequestException('Unknown role');
  }
}
