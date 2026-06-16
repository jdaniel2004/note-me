import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ProductType } from '@noteme/shared';

type Tx = Prisma.TransactionClient;

interface Requirement {
  productId?: string; // deduct from product.stockQty
  ingredientId?: string; // deduct from ingredient.stockQty
  perUnit: number; // base units consumed per 1 of the ordered product
  label: string;
}

@Injectable()
export class StockService {
  /**
   * What does selling ONE of this product consume?
   *  - STOCKED + tracked  -> 1 of the product itself (e.g. a Coca-Cola)
   *  - COMPOSED           -> its recipe ingredients (e.g. spaghetti)
   *  - STOCKED + untracked-> nothing
   */
  private async requirementsFor(
    tx: Tx,
    productId: string,
  ): Promise<Requirement[]> {
    const product = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      include: { recipeItems: { include: { ingredient: true } } },
    });

    if (product.type === ProductType.COMPOSED) {
      return product.recipeItems.map((ri) => ({
        ingredientId: ri.ingredientId,
        perUnit: ri.quantity,
        label: ri.ingredient.name,
      }));
    }
    if (product.stockTracked) {
      return [{ productId: product.id, perUnit: 1, label: product.name }];
    }
    return [];
  }

  /**
   * Throws if any of the requested items cannot be fully fulfilled from current
   * stock. Aggregates demand across items first (two dishes can share an
   * ingredient), so partial-overlap shortages are caught correctly.
   */
  async assertAvailability(
    tx: Tx,
    items: { productId: string; quantity: number }[],
  ): Promise<void> {
    const needProduct = new Map<string, number>();
    const needIngredient = new Map<string, number>();

    for (const item of items) {
      const reqs = await this.requirementsFor(tx, item.productId);
      for (const r of reqs) {
        const amount = r.perUnit * item.quantity;
        if (r.productId) {
          needProduct.set(r.productId, (needProduct.get(r.productId) ?? 0) + amount);
        } else if (r.ingredientId) {
          needIngredient.set(
            r.ingredientId,
            (needIngredient.get(r.ingredientId) ?? 0) + amount,
          );
        }
      }
    }

    for (const [id, qty] of needProduct) {
      const p = await tx.product.findUniqueOrThrow({ where: { id } });
      if (p.stockTracked && p.stockQty < qty) {
        throw new BadRequestException(
          `Not enough stock for "${p.name}": need ${qty}, have ${p.stockQty}`,
        );
      }
    }
    for (const [id, qty] of needIngredient) {
      const ing = await tx.ingredient.findUniqueOrThrow({ where: { id } });
      if (ing.stockQty < qty) {
        throw new BadRequestException(
          `Not enough "${ing.name}": need ${qty}${ing.baseUnit}, have ${ing.stockQty}${ing.baseUnit}`,
        );
      }
    }
  }

  /** Apply consumption for one order item and record stock movements. */
  async deductForItem(
    tx: Tx,
    restaurantId: string,
    orderItem: { id: string; productId: string; quantity: number },
    reason = 'order_sent',
  ): Promise<void> {
    await this.applyDelta(tx, restaurantId, orderItem, -1, reason);
  }

  /** Reverse consumption for one order item (cancel / void). */
  async restockForItem(
    tx: Tx,
    restaurantId: string,
    orderItem: { id: string; productId: string; quantity: number },
    reason = 'order_cancelled',
  ): Promise<void> {
    await this.applyDelta(tx, restaurantId, orderItem, +1, reason);
  }

  private async applyDelta(
    tx: Tx,
    restaurantId: string,
    orderItem: { id: string; productId: string; quantity: number },
    sign: 1 | -1,
    reason: string,
  ): Promise<void> {
    const reqs = await this.requirementsFor(tx, orderItem.productId);
    for (const r of reqs) {
      const delta = sign * r.perUnit * orderItem.quantity;
      if (r.productId) {
        await tx.product.update({
          where: { id: r.productId },
          data: { stockQty: { increment: delta } },
        });
      } else if (r.ingredientId) {
        await tx.ingredient.update({
          where: { id: r.ingredientId },
          data: { stockQty: { increment: delta } },
        });
      }
      await tx.stockMovement.create({
        data: {
          restaurantId,
          productId: r.productId ?? null,
          ingredientId: r.ingredientId ?? null,
          orderItemId: orderItem.id,
          delta,
          reason,
        },
      });
    }
  }
}
