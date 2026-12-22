import { Controller, Get } from '@nestjs/common';

/** Solo dice que el gateway responde: una institucion caida no lo vuelve enfermo. */
@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'ok' };
  }
}
