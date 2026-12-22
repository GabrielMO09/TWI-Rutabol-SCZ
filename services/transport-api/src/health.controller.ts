import { Controller, Get } from '@nestjs/common';

/** Solo dice que el servicio responde. */
@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'ok' };
  }
}
