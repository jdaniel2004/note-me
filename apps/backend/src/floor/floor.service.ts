import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  SessionState,
  type CreateRoomDto,
  type CreateTableDto,
  type MergeTablesDto,
  type UnmergeTableDto,
  type UpdateTableDto,
} from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FloorService {
  constructor(private readonly prisma: PrismaService) {}

  /** Rooms with their tables — the floor plan (counter table excluded). */
  rooms(restaurantId: string) {
    return this.prisma.room.findMany({
      where: { restaurantId },
      orderBy: { sortOrder: 'asc' },
      include: { tables: { where: { isCounter: false } } },
    });
  }

  /** Find (or lazily create) the counter/takeaway table for fast orders. */
  async getCounter(restaurantId: string) {
    const existing = await this.prisma.diningTable.findFirst({
      where: { restaurantId, isCounter: true },
    });
    if (existing) return existing;
    let room = await this.prisma.room.findFirst({
      where: { restaurantId },
      orderBy: { sortOrder: 'asc' },
    });
    if (!room) {
      room = await this.prisma.room.create({
        data: { restaurantId, name: 'Balcão', sortOrder: 999 },
      });
    }
    return this.prisma.diningTable.create({
      data: { restaurantId, roomId: room.id, label: 'Balcão', isCounter: true, x: 0, y: 0 },
    });
  }

  async createRoom(restaurantId: string, dto: CreateRoomDto) {
    const count = await this.prisma.room.count({ where: { restaurantId } });
    return this.prisma.room.create({
      data: { restaurantId, name: dto.name, sortOrder: count },
    });
  }

  async createTable(restaurantId: string, dto: CreateTableDto) {
    const room = await this.prisma.room.findFirst({
      where: { id: dto.roomId, restaurantId },
    });
    if (!room) throw new BadRequestException('Unknown room');
    return this.prisma.diningTable.create({
      data: {
        restaurantId,
        roomId: dto.roomId,
        label: dto.label,
        x: dto.x ?? 40,
        y: dto.y ?? 40,
        width: dto.width ?? 80,
        height: dto.height ?? 80,
        seats: dto.seats ?? 4,
      },
    });
  }

  async updateTable(restaurantId: string, id: string, dto: UpdateTableDto) {
    await this.assertTable(restaurantId, id);
    return this.prisma.diningTable.update({ where: { id }, data: dto });
  }

  async deleteTable(restaurantId: string, id: string) {
    await this.assertTable(restaurantId, id);
    const openSession = await this.prisma.tableSession.findFirst({
      where: { tableId: id, state: SessionState.OPEN },
    });
    if (openSession) {
      throw new BadRequestException('Table has an open check and cannot be deleted');
    }
    // If this was a merge primary, detach the group first.
    await this.prisma.diningTable.updateMany({
      where: { restaurantId, mergeGroupId: id },
      data: { mergeGroupId: null },
    });
    await this.prisma.diningTable.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Merge tables into one group. The group id is the primary table's id, stored
   * on every member's `mergeGroupId` (including the primary). Orders/checks for
   * any member resolve to the primary, so the group shares one bill.
   */
  async merge(restaurantId: string, dto: MergeTablesDto) {
    const tables = await this.prisma.diningTable.findMany({
      where: { id: { in: dto.tableIds }, restaurantId },
    });
    if (tables.length !== dto.tableIds.length) {
      throw new BadRequestException('Some tables were not found');
    }
    const roomIds = new Set(tables.map((t) => t.roomId));
    if (roomIds.size > 1) {
      throw new BadRequestException('Only tables in the same room can be merged');
    }
    const primaryId = dto.tableIds[0]!;
    await this.prisma.diningTable.updateMany({
      where: { id: { in: dto.tableIds }, restaurantId },
      data: { mergeGroupId: primaryId },
    });
    return { groupId: primaryId };
  }

  async unmerge(restaurantId: string, dto: UnmergeTableDto) {
    const table = await this.prisma.diningTable.findFirst({
      where: { id: dto.tableId, restaurantId },
    });
    if (!table) throw new NotFoundException('Table not found');
    const groupId = table.mergeGroupId ?? table.id;
    await this.prisma.diningTable.updateMany({
      where: { restaurantId, mergeGroupId: groupId },
      data: { mergeGroupId: null },
    });
    return { ok: true };
  }

  private async assertTable(restaurantId: string, id: string) {
    const t = await this.prisma.diningTable.findFirst({ where: { id, restaurantId } });
    if (!t) throw new NotFoundException('Table not found');
  }
}
