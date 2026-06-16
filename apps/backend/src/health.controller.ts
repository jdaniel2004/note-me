import { Controller, Get } from '@nestjs/common';

/** Unauthenticated reachability check — open http://<lan-ip>:3001/api/health. */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'noteme-api', time: new Date().toISOString() };
  }
}
