import { Body, Controller, Get, HttpCode, Param, Put, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from './api-key.guard';
import { CatalogRepository } from './catalog.repository';
import { lineBody, stopsBody, unitBody } from './validation';

/** Uso interno: solo el backend de Rutabol, con X-API-Key. Líneas y unidades nunca se borran. */
@Controller('api')
@UseGuards(ApiKeyGuard)
export class CatalogController {
  constructor(private readonly repository: CatalogRepository) {}

  @Get('catalog')
  catalog() {
    return this.repository.catalog();
  }

  @Put('lines/:id')
  @HttpCode(204)
  async saveLine(@Param('id') id: string, @Body() body: unknown) {
    await this.repository.saveLine(lineBody(id, body));
  }

  @Put('units/:line/:internal')
  @HttpCode(204)
  async saveUnit(@Param('line') line: string, @Param('internal') internal: string, @Body() body: unknown) {
    await this.repository.saveUnit(unitBody(line, internal, body));
  }

  @Put('stops')
  @HttpCode(204)
  async saveStops(@Body() body: unknown) {
    await this.repository.saveStops(stopsBody(body));
  }
}
