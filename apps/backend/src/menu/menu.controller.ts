import { Controller, Get, UseGuards } from '@nestjs/common';
import { Permission, ProductType } from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';

/** Read-only menu/floor data the POS needs to render. */
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MenuController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('rooms')
  @RequirePermissions(Permission.POS_USE)
  async rooms(@CurrentUser() user: AuthUser) {
    return this.prisma.room.findMany({
      where: { restaurantId: user.restaurantId },
      orderBy: { sortOrder: 'asc' },
      include: { tables: { where: { isCounter: false } } },
    });
  }

  @Get('categories')
  @RequirePermissions(Permission.POS_USE)
  async categories(@CurrentUser() user: AuthUser) {
    return this.prisma.category.findMany({
      where: { restaurantId: user.restaurantId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  @Get('products')
  @RequirePermissions(Permission.POS_USE)
  async products(@CurrentUser() user: AuthUser) {
    const products = await this.prisma.product.findMany({
      where: { restaurantId: user.restaurantId, active: true },
      include: {
        productModifiers: { include: { modifier: true } },
        recipeItems: { include: { ingredient: true } },
      },
      orderBy: { name: 'asc' },
    });

    // Surface an "available units" hint so the POS can block over-ordering.
    return products.map((p) => ({
      id: p.id,
      name: p.name,
      categoryId: p.categoryId,
      type: p.type,
      priceCents: p.priceCents,
      ivaRate: p.ivaRate,
      imageUrl: p.imageUrl,
      stockTracked: p.stockTracked,
      stockQty: p.stockTracked ? p.stockQty : null,
      // For composed products, the limiting ingredient caps how many we can make.
      makeable:
        p.type === ProductType.COMPOSED
          ? this.makeableFromRecipe(p)
          : p.stockTracked
            ? p.stockQty
            : null,
      modifiers: p.productModifiers.map((pm) => ({
        id: pm.modifier.id,
        name: pm.modifier.name,
        priceDeltaCents: pm.modifier.priceDeltaCents,
      })),
    }));
  }

  private makeableFromRecipe(
    product: { recipeItems: { quantity: number; ingredient: { stockQty: number } }[] },
  ): number | null {
    if (product.recipeItems.length === 0) return null;
    return Math.floor(
      Math.min(
        ...product.recipeItems.map((ri) =>
          ri.quantity > 0 ? ri.ingredient.stockQty / ri.quantity : Infinity,
        ),
      ),
    );
  }
}
