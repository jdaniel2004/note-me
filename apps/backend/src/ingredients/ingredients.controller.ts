import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AdjustStockDto, Permission } from '@noteme/shared';
import { IngredientsService } from './ingredients.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller('ingredients')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class IngredientsController {
  constructor(private readonly ingredients: IngredientsService) {}

  @Get()
  @RequirePermissions(Permission.ADMIN_STOCK)
  list(@CurrentUser() user: AuthUser) {
    return this.ingredients.list(user.restaurantId);
  }

  @Post(':id/stock')
  @RequirePermissions(Permission.ADMIN_STOCK)
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AdjustStockDto)) dto: AdjustStockDto,
  ) {
    return this.ingredients.adjustStock(user.restaurantId, id, dto, user.userId);
  }
}
