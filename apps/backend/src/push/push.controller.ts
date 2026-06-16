import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { PushTokenDto } from '@noteme/shared';
import { PushService } from './push.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller('push')
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  @Post('register')
  register(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(PushTokenDto)) dto: PushTokenDto,
  ) {
    return this.push.register(user.restaurantId, user.userId, dto.token, dto.platform);
  }
}
