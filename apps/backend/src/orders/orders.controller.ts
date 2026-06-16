import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CancelOrderItemDto,
  CreateOrderDto,
  Permission,
} from '@noteme/shared';
import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller('orders')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @RequirePermissions(Permission.POS_SEND_ORDER)
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateOrderDto)) dto: CreateOrderDto,
  ) {
    return this.orders.createAndSend(user.restaurantId, user.userId, dto);
  }

  @Get('kds')
  @RequirePermissions(Permission.KDS_USE)
  board(@CurrentUser() user: AuthUser) {
    return this.orders.kdsBoard(user.restaurantId);
  }

  @Get('check/:tableId')
  @RequirePermissions(Permission.POS_USE)
  check(@CurrentUser() user: AuthUser, @Param('tableId') tableId: string) {
    return this.orders.getOpenCheck(user.restaurantId, tableId);
  }

  @Post('sessions/:sessionId/close')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  closeSession(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.orders.closeSession(user.restaurantId, sessionId, user.userId);
  }

  @Post(':id/serve')
  @RequirePermissions(Permission.KDS_MARK_DONE)
  serve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.orders.markServed(user.restaurantId, id);
  }

  @Post('items/:itemId/cancel')
  @RequirePermissions(Permission.KDS_CANCEL)
  cancelItem(
    @CurrentUser() user: AuthUser,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(CancelOrderItemDto)) dto: CancelOrderItemDto,
  ) {
    return this.orders.cancelItem(user.restaurantId, itemId, user.userId, dto.reason);
  }
}
