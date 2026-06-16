import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ProductType,
  type CategoryDto,
  type ConversionDto,
  type IngredientDto,
  type ModifierDto,
  type PaymentMethodDto,
  type ProductDto,
  type UpdateIngredientDto,
  type UpdateProductDto,
} from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Categories ----

  listCategories(restaurantId: string) {
    return this.prisma.category.findMany({
      where: { restaurantId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  createCategory(restaurantId: string, dto: CategoryDto) {
    return this.prisma.category.create({
      data: { restaurantId, name: dto.name, sortOrder: dto.sortOrder ?? 0 },
    });
  }

  async updateCategory(restaurantId: string, id: string, dto: CategoryDto) {
    await this.assertOwned('category', restaurantId, id);
    return this.prisma.category.update({
      where: { id },
      data: { name: dto.name, ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}) },
    });
  }

  async deleteCategory(restaurantId: string, id: string) {
    await this.assertOwned('category', restaurantId, id);
    await this.prisma.$transaction([
      this.prisma.product.updateMany({ where: { categoryId: id }, data: { categoryId: null } }),
      this.prisma.category.delete({ where: { id } }),
    ]);
    return { ok: true };
  }

  // ---- Products ----

  listProducts(restaurantId: string) {
    return this.prisma.product.findMany({
      where: { restaurantId },
      include: {
        category: true,
        recipeItems: { include: { ingredient: true } },
        productModifiers: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async createProduct(restaurantId: string, dto: ProductDto) {
    await this.validateProduct(restaurantId, dto);
    const composed = dto.type === ProductType.COMPOSED;
    return this.prisma.product.create({
      data: {
        restaurantId,
        name: dto.name,
        categoryId: dto.categoryId ?? null,
        type: dto.type,
        priceCents: dto.priceCents,
        ivaRate: dto.ivaRate,
        imageUrl: dto.imageUrl ?? null,
        active: dto.active ?? true,
        stockTracked: composed ? false : (dto.stockTracked ?? true),
        stockQty: composed ? 0 : (dto.stockQty ?? 0),
        recipeItems: composed && dto.recipe
          ? { create: dto.recipe.map((r) => ({ ingredientId: r.ingredientId, quantity: r.quantity })) }
          : undefined,
        productModifiers: dto.modifierIds?.length
          ? { create: dto.modifierIds.map((modifierId) => ({ modifierId })) }
          : undefined,
      },
    });
  }

  async updateProduct(restaurantId: string, id: string, dto: UpdateProductDto) {
    await this.assertOwned('product', restaurantId, id);
    await this.validateProduct(restaurantId, dto);

    return this.prisma.$transaction(async (tx) => {
      if (dto.recipe) {
        await tx.recipeItem.deleteMany({ where: { productId: id } });
        await tx.recipeItem.createMany({
          data: dto.recipe.map((r) => ({ productId: id, ingredientId: r.ingredientId, quantity: r.quantity })),
        });
      }
      if (dto.modifierIds) {
        await tx.productModifier.deleteMany({ where: { productId: id } });
        if (dto.modifierIds.length) {
          await tx.productModifier.createMany({
            data: dto.modifierIds.map((modifierId) => ({ productId: id, modifierId })),
          });
        }
      }
      return tx.product.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
          ...(dto.ivaRate !== undefined ? { ivaRate: dto.ivaRate } : {}),
          ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
          ...(dto.stockTracked !== undefined ? { stockTracked: dto.stockTracked } : {}),
          ...(dto.stockQty !== undefined ? { stockQty: dto.stockQty } : {}),
        },
      });
    });
  }

  /** Archive (soft-delete) — keeps order history intact. */
  async archiveProduct(restaurantId: string, id: string) {
    await this.assertOwned('product', restaurantId, id);
    await this.prisma.product.update({ where: { id }, data: { active: false } });
    return { ok: true };
  }

  // ---- Ingredients & conversions ----

  createIngredient(restaurantId: string, dto: IngredientDto) {
    return this.prisma.ingredient.create({
      data: {
        restaurantId,
        name: dto.name,
        baseUnit: dto.baseUnit,
        stockQty: dto.stockQty ?? 0,
      },
    });
  }

  async updateIngredient(restaurantId: string, id: string, dto: UpdateIngredientDto) {
    await this.assertOwned('ingredient', restaurantId, id);
    return this.prisma.ingredient.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.baseUnit !== undefined ? { baseUnit: dto.baseUnit } : {}),
        ...(dto.stockQty !== undefined ? { stockQty: dto.stockQty } : {}),
      },
    });
  }

  async deleteIngredient(restaurantId: string, id: string) {
    await this.assertOwned('ingredient', restaurantId, id);
    const used = await this.prisma.recipeItem.count({ where: { ingredientId: id } });
    if (used > 0) {
      throw new BadRequestException('Ingredient is used in a recipe and cannot be deleted');
    }
    await this.prisma.ingredient.delete({ where: { id } });
    return { ok: true };
  }

  async addConversion(restaurantId: string, ingredientId: string, dto: ConversionDto) {
    await this.assertOwned('ingredient', restaurantId, ingredientId);
    return this.prisma.ingredientConversion.create({
      data: { ingredientId, unitName: dto.unitName, factor: dto.factor },
    });
  }

  async removeConversion(restaurantId: string, ingredientId: string, conversionId: string) {
    await this.assertOwned('ingredient', restaurantId, ingredientId);
    await this.prisma.ingredientConversion.delete({ where: { id: conversionId } });
    return { ok: true };
  }

  // ---- helpers ----

  private async validateProduct(restaurantId: string, dto: ProductDto | UpdateProductDto) {
    if (dto.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, restaurantId },
      });
      if (!cat) throw new BadRequestException('Unknown category');
    }
    if (dto.recipe?.length) {
      const ids = dto.recipe.map((r) => r.ingredientId);
      const found = await this.prisma.ingredient.count({
        where: { id: { in: ids }, restaurantId },
      });
      if (found !== new Set(ids).size) {
        throw new BadRequestException('Recipe references an unknown ingredient');
      }
    }
    if (dto.modifierIds?.length) {
      const found = await this.prisma.modifier.count({
        where: { id: { in: dto.modifierIds }, restaurantId },
      });
      if (found !== new Set(dto.modifierIds).size) {
        throw new BadRequestException('Unknown modifier');
      }
    }
  }

  // ---- Modifiers ----

  listModifiers(restaurantId: string) {
    return this.prisma.modifier.findMany({ where: { restaurantId }, orderBy: { name: 'asc' } });
  }

  createModifier(restaurantId: string, dto: ModifierDto) {
    return this.prisma.modifier.create({
      data: {
        restaurantId,
        name: dto.name,
        priceDeltaCents: dto.priceDeltaCents,
        active: dto.active ?? true,
      },
    });
  }

  async updateModifier(restaurantId: string, id: string, dto: ModifierDto) {
    await this.assertOwned('modifier', restaurantId, id);
    return this.prisma.modifier.update({
      where: { id },
      data: {
        name: dto.name,
        priceDeltaCents: dto.priceDeltaCents,
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      },
    });
  }

  async deleteModifier(restaurantId: string, id: string) {
    await this.assertOwned('modifier', restaurantId, id);
    // ProductModifier links cascade; order history keeps name/price snapshots.
    await this.prisma.modifier.delete({ where: { id } });
    return { ok: true };
  }

  // ---- Payment methods ----

  listPaymentMethods(restaurantId: string) {
    return this.prisma.paymentMethod.findMany({ where: { restaurantId }, orderBy: { name: 'asc' } });
  }

  createPaymentMethod(restaurantId: string, dto: PaymentMethodDto) {
    return this.prisma.paymentMethod.create({
      data: {
        restaurantId,
        name: dto.name,
        kind: dto.kind,
        active: dto.active ?? true,
      },
    });
  }

  async updatePaymentMethod(restaurantId: string, id: string, dto: PaymentMethodDto) {
    await this.assertPaymentMethod(restaurantId, id);
    return this.prisma.paymentMethod.update({
      where: { id },
      data: {
        name: dto.name,
        kind: dto.kind,
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      },
    });
  }

  async deletePaymentMethod(restaurantId: string, id: string) {
    await this.assertPaymentMethod(restaurantId, id);
    const used = await this.prisma.payment.count({ where: { paymentMethodId: id } });
    if (used > 0) {
      throw new BadRequestException('Method already used in a payment — deactivate it instead');
    }
    await this.prisma.paymentMethod.delete({ where: { id } });
    return { ok: true };
  }

  private async assertPaymentMethod(restaurantId: string, id: string) {
    const m = await this.prisma.paymentMethod.findFirst({ where: { id, restaurantId } });
    if (!m) throw new NotFoundException('Payment method not found');
  }

  private async assertOwned(
    kind: 'category' | 'product' | 'ingredient' | 'modifier',
    restaurantId: string,
    id: string,
  ) {
    const model =
      kind === 'category'
        ? this.prisma.category
        : kind === 'product'
          ? this.prisma.product
          : kind === 'modifier'
            ? this.prisma.modifier
            : this.prisma.ingredient;
    const found = await (model as { findFirst: (args: unknown) => Promise<unknown> }).findFirst({
      where: { id, restaurantId },
    });
    if (!found) throw new NotFoundException(`${kind} not found`);
  }
}
