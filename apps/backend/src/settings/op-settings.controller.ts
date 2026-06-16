import { Controller, Get, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../common/auth-context';

/** Operational (non-sensitive) settings any authenticated user may read. */
@Controller('settings')
@UseGuards(JwtAuthGuard)
export class OpSettingsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const s = await this.prisma.restaurantSettings.findUnique({
      where: { restaurantId: user.restaurantId },
    });
    return {
      currency: s?.currency ?? 'EUR',
      locale: s?.locale ?? 'pt-PT',
      ivaDefault: s?.ivaDefault ?? 0.23,
      cancelEnabledPos: s?.cancelEnabledPos ?? true,
      cancelEnabledKds: s?.cancelEnabledKds ?? true,
      cancelReasonRequired: s?.cancelReasonRequired ?? true,
      kdsWarnSeconds: s?.kdsWarnSeconds ?? 300,
      kdsDangerSeconds: s?.kdsDangerSeconds ?? 600,
    };
  }
}
