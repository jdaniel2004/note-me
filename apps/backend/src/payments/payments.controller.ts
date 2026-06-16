import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  AdjustmentDto,
  Permission,
  RefundDto,
  SplitPaymentDto,
} from '@noteme/shared';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('payment-methods')
  @RequirePermissions(Permission.POS_USE)
  methods(@CurrentUser() user: AuthUser) {
    return this.payments.paymentMethods(user.restaurantId);
  }

  @Post('payments/sessions/:sessionId')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  pay(
    @CurrentUser() user: AuthUser,
    @Param('sessionId') sessionId: string,
    @Body(new ZodValidationPipe(SplitPaymentDto)) dto: SplitPaymentDto,
  ) {
    return this.payments.pay(user.restaurantId, sessionId, dto, user.userId);
  }

  @Get('payments/sessions/:sessionId')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  sessionPayments(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string) {
    return this.payments.sessionPayments(user.restaurantId, sessionId);
  }

  @Get('receipts/:id')
  @RequirePermissions(Permission.POS_USE)
  receipt(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.getReceipt(user.restaurantId, id);
  }

  // ---- History / refunds / adjustments ----

  @Get('history/sessions')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  history(@CurrentUser() user: AuthUser) {
    return this.payments.historySessions(user.restaurantId);
  }

  @Get('history/sessions/:id')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  historyDetail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.historyDetail(user.restaurantId, id);
  }

  @Post('payments/:id/refund')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  refund(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(RefundDto)) dto: RefundDto,
  ) {
    return this.payments.refund(user.restaurantId, id, dto.reason, user.userId);
  }

  @Post('history/sessions/:id/adjustment')
  @RequirePermissions(Permission.POS_TAKE_PAYMENT)
  adjust(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AdjustmentDto)) dto: AdjustmentDto,
  ) {
    return this.payments.addAdjustment(user.restaurantId, id, dto.amountCents, dto.reason, user.userId);
  }
}
