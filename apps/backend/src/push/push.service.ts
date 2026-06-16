import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Register (or re-point) a device's Expo push token. */
  async register(restaurantId: string, userId: string, token: string, platform?: string) {
    await this.prisma.pushToken.upsert({
      where: { token },
      create: { token, restaurantId, userId, platform: platform ?? null },
      update: { restaurantId, userId, platform: platform ?? null },
    });
    return { ok: true };
  }

  /**
   * Send a push notification to every registered device of a restaurant.
   * Fire-and-forget: failures are logged, never thrown (push is best-effort).
   */
  async sendToRestaurant(
    restaurantId: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    const tokens = await this.prisma.pushToken.findMany({ where: { restaurantId } });
    const messages = tokens
      .filter((t) => t.token.startsWith('ExponentPushToken'))
      .map((t) => ({ to: t.token, title, body, data, sound: 'default' as const }));
    if (messages.length === 0) return;

    try {
      await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(messages),
      });
    } catch (e) {
      this.logger.warn(`Push send failed: ${(e as Error).message}`);
    }
  }
}
