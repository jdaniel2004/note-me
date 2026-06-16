import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { RealtimeModule } from './realtime/realtime.module';
import { StockModule } from './stock/stock.module';
import { OrdersModule } from './orders/orders.module';
import { MenuModule } from './menu/menu.module';
import { FloorModule } from './floor/floor.module';
import { IngredientsModule } from './ingredients/ingredients.module';
import { PaymentsModule } from './payments/payments.module';
import { AdminModule } from './admin/admin.module';
import { CatalogModule } from './catalog/catalog.module';
import { BillingModule } from './billing/billing.module';
import { OpSettingsModule } from './settings/op-settings.module';
import { PushModule } from './push/push.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    RealtimeModule,
    StockModule,
    OrdersModule,
    MenuModule,
    FloorModule,
    IngredientsModule,
    PaymentsModule,
    AdminModule,
    CatalogModule,
    BillingModule,
    OpSettingsModule,
    PushModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
