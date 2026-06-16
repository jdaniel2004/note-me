import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  // rawBody enables Stripe webhook signature verification.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  // Auth uses bearer tokens (no cookies), so reflecting the origin is safe.
  // In production, restrict to the configured CORS_ORIGIN list.
  const corsEnv = process.env.CORS_ORIGIN;
  const isProd = process.env.NODE_ENV === 'production';
  app.enableCors({
    origin: isProd && corsEnv ? corsEnv.split(',') : true,
  });
  app.setGlobalPrefix('api');
  const port = Number(process.env.PORT ?? 3001);
  // Bind to 0.0.0.0 so phones on the same Wi-Fi can reach the API (not just localhost).
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(
    `NoteMe API listening on http://0.0.0.0:${port}/api (reachable on your LAN IP)`,
  );
}

void bootstrap();
