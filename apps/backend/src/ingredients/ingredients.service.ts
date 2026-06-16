import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AdjustStockDto, toBaseUnits } from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class IngredientsService {
  constructor(private readonly prisma: PrismaService) {}

  list(restaurantId: string) {
    return this.prisma.ingredient.findMany({
      where: { restaurantId },
      include: { conversions: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Adjust an ingredient's stock. The quantity may be given in any of the
   * ingredient's configured units (e.g. "kg", "pacote") and is converted to the
   * base unit before being applied. Records a stock movement for the audit trail.
   */
  async adjustStock(
    restaurantId: string,
    ingredientId: string,
    dto: AdjustStockDto,
    userId: string,
  ) {
    const ingredient = await this.prisma.ingredient.findFirst({
      where: { id: ingredientId, restaurantId },
      include: { conversions: true },
    });
    if (!ingredient) throw new NotFoundException('Ingredient not found');

    let baseDelta: number;
    try {
      baseDelta = toBaseUnits(
        dto.quantity,
        dto.unitName,
        ingredient.baseUnit,
        ingredient.conversions.map((c) => ({ unitName: c.unitName, factor: c.factor })),
      );
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }

    if (ingredient.stockQty + baseDelta < 0) {
      throw new BadRequestException('Adjustment would make stock negative');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.ingredient.update({
        where: { id: ingredientId },
        data: { stockQty: { increment: baseDelta } },
      });
      await tx.stockMovement.create({
        data: {
          restaurantId,
          ingredientId,
          delta: baseDelta,
          reason: dto.reason ?? 'manual_adjust',
        },
      });
      await tx.auditLog.create({
        data: {
          restaurantId,
          userId,
          action: 'stock.adjusted',
          detail: `${ingredient.name} ${dto.quantity}${dto.unitName ?? ingredient.baseUnit} (=${baseDelta}${ingredient.baseUnit})`,
        },
      });
      return u;
    });

    return {
      id: updated.id,
      name: updated.name,
      baseUnit: updated.baseUnit,
      stockQty: updated.stockQty,
      appliedBaseDelta: baseDelta,
    };
  }
}
