import {
  Controller,
  Get,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Permission } from '@noteme/shared';
import { BillingService } from './billing.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';

@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('status')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.ADMIN_BILLING)
  status(@CurrentUser() user: AuthUser) {
    return this.billing.status(user.restaurantId);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.ADMIN_BILLING)
  checkout(@CurrentUser() user: AuthUser) {
    return this.billing.createCheckout(user.restaurantId);
  }

  /** Stripe webhook — unauthenticated, verified by signature. Needs the raw body. */
  @Post('webhook')
  webhook(
    @Req() req: { rawBody?: Buffer; body?: unknown },
    @Headers('stripe-signature') signature?: string,
  ) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    return this.billing.handleWebhook(raw, signature);
  }
}
