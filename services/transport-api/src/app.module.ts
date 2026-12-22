import { Module } from '@nestjs/common';
import { CatalogController } from './catalog/catalog.controller';
import { CatalogRepository, PgCatalogRepository } from './catalog/catalog.repository';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, CatalogController],
  providers: [{ provide: CatalogRepository, useFactory: () => new PgCatalogRepository() }],
})
export class AppModule {}
