import { Module } from '@nestjs/common';
import { AcademicController } from './academic/academic.controller';
import { AcademicService } from './academic/academic.service';
import { FACTORIES, factoryRegistry } from './academic/factories';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, AcademicController],
  providers: [AcademicService, { provide: FACTORIES, useFactory: () => factoryRegistry() }],
})
export class AppModule {}
