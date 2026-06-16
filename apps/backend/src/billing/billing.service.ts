import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import Stripe from 'stripe';
import { SubscriptionStatus } from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';

function mapStatus(stripeStatus: string): string {
  switch (stripeStatus) {
    case 'active':
      return SubscriptionStatus.ACTIVE;
    case 'trialing':
      return SubscriptionStatus.TRIALING;
    case 'past_due':
    case 'unpaid':
      return SubscriptionStatus.PAST_DUE;
    case 'canceled':
    case 'incomplete_expired':
      return SubscriptionStatus.CANCELED;
    default:
      return SubscriptionStatus.ACTIVE;
  }
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly stripe: Stripe | null;

  constructor(private readonly prisma: PrismaService) {
    const key = process.env.STRIPE_SECRET_KEY;
    this.stripe = key ? new Stripe(key) : null;
    if (!this.stripe) this.logger.warn('Stripe not configured — billing runs in preview mode');
  }

  get configured(): boolean {
    return this.stripe !== null;
  }

  async status(restaurantId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { restaurantId } });
    return {
      configured: this.configured,
      status: sub?.status ?? SubscriptionStatus.TRIALING,
      currentPeriodEnd: sub?.currentPeriodEnd?.toISOString() ?? null,
    };
  }

  async createCheckout(restaurantId: string): Promise<{ url: string | null }> {
    if (!this.stripe) throw new BadRequestException('Billing is not configured');
    const priceId = process.env.STRIPE_PRICE_ID;
    if (!priceId) throw new BadRequestException('STRIPE_PRICE_ID is not set');
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';

    const restaurant = await this.prisma.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      include: { subscription: true },
    });

    let customerId = restaurant.subscription?.stripeCustomerId || '';
    if (!customerId) {
      const customer = await this.stripe.customers.create({
        name: restaurant.name,
        metadata: { restaurantId },
      });
      customerId = customer.id;
      await this.prisma.subscription.upsert({
        where: { restaurantId },
        create: { restaurantId, stripeCustomerId: customerId, status: SubscriptionStatus.TRIALING },
        update: { stripeCustomerId: customerId },
      });
    }

    const session = await this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${webUrl}/billing?success=1`,
      cancel_url: `${webUrl}/billing?canceled=1`,
      metadata: { restaurantId },
    });
    return { url: session.url };
  }

  async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    if (!this.stripe) throw new BadRequestException('Billing is not configured');
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new BadRequestException('STRIPE_WEBHOOK_SECRET is not set');

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature ?? '', secret);
    } catch (e) {
      throw new BadRequestException(`Webhook signature verification failed: ${(e as Error).message}`);
    }

    if (
      event.type === 'checkout.session.completed' ||
      event.type.startsWith('customer.subscription.')
    ) {
      await this.sync(event);
    }
    return { received: true };
  }

  private async sync(event: Stripe.Event): Promise<void> {
    const obj = event.data.object as Record<string, any>;
    const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;

    let sub = customerId
      ? await this.prisma.subscription.findFirst({ where: { stripeCustomerId: customerId } })
      : null;
    if (!sub && obj.metadata?.restaurantId) {
      sub = await this.prisma.subscription.findUnique({
        where: { restaurantId: obj.metadata.restaurantId },
      });
    }
    if (!sub) return;

    let status = sub.status;
    let stripeSubId = sub.stripeSubId;
    let currentPeriodEnd = sub.currentPeriodEnd;

    if (event.type === 'checkout.session.completed') {
      status = SubscriptionStatus.ACTIVE;
      if (typeof obj.subscription === 'string') stripeSubId = obj.subscription;
    } else {
      status =
        event.type === 'customer.subscription.deleted'
          ? SubscriptionStatus.CANCELED
          : mapStatus(obj.status);
      stripeSubId = obj.id ?? stripeSubId;
      currentPeriodEnd = obj.current_period_end
        ? new Date(obj.current_period_end * 1000)
        : currentPeriodEnd;
    }

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { status, stripeSubId, currentPeriodEnd },
    });
  }
}
