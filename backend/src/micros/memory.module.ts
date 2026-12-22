import { Module } from '@nestjs/common';
import { MemoryService } from './memory.service';
import { EventsService } from '../shared/events.service';
import { AuditService } from '../shared/audit.service';
import { NotificationsService } from '../shared/notifications.service';
import { FaresService } from '../shared/fares.service';
import { StopsStore } from '../stops/stops.store';
import { InstitutionsService } from '../institutions/institutions.service';
import { InstitutionsStore } from '../institutions/institutions.store';
import { AccreditationService } from '../shared/accreditation.service';
import { WalletService } from '../shared/wallet.service';
import { AcademicGateway, gatewayFromEnv } from '../shared/academic.gateway';
import { transportRegistryFromEnv } from '../transport/http-transport.registry';
import { TransportRegistry } from '../transport/transport.registry';
import { UserRepository } from '../shared/user.repository';
import { ClaimRepository } from '../shared/claim.repository';
import { Journal } from '../shared/journal';
import { WalletRepository } from '../shared/wallet.repository';
import { PgWalletRepository } from '../persistence/pg-wallet.repository';
import { IncidentRepository } from '../shared/incident.repository';
import { PgIncidentRepository } from '../persistence/pg-incident.repository';
import { PgClaimRepository } from '../persistence/pg-claim.repository';
import { PgJournal } from '../persistence/pg-journal';
import { PgUserRepository } from '../persistence/pg-user.repository';
import { DriverRepository, FareRepository } from '../shared/operative.repository';
import { PgDriverRepository, PgFareRepository } from '../persistence/pg-operative.repository';
import { AccreditationFacade } from '../shared/accreditation.facade';
import { DatabaseService } from '../database/database.service';
import { PgAccreditationRepository } from '../persistence/pg-accreditation.repository';
import { AccreditationRepository, legacyAccreditations } from '../shared/accreditation.repository';

const services = [
  EventsService,
  MemoryService,
  AuditService,
  NotificationsService,
  FaresService,
  InstitutionsStore,
  StopsStore,
  InstitutionsService,
  AccreditationService,
  AccreditationFacade,
  WalletService,
];

const accreditationRepository = {
  provide: AccreditationRepository,
  // Opcional: las pruebas de un solo módulo no cargan la base.
  inject: [{ token: DatabaseService, optional: true }],
  useFactory: (db?: DatabaseService) => db && !legacyAccreditations() ? new PgAccreditationRepository(db) : null,
};

const academicGateway = { provide: AcademicGateway, useFactory: () => gatewayFromEnv() };

const transportRegistry = {
  provide: TransportRegistry,
  inject: [{ token: DatabaseService, optional: true }],
  useFactory: (db?: DatabaseService) => (db?.transport ? transportRegistryFromEnv(db) : null),
};

const operativeRepositories = [
  [FareRepository, PgFareRepository], [DriverRepository, PgDriverRepository], [UserRepository, PgUserRepository],
  [ClaimRepository, PgClaimRepository], [Journal, PgJournal],
  [IncidentRepository, PgIncidentRepository], [WalletRepository, PgWalletRepository],
] as const;
const operative = operativeRepositories.map(([provide, Repository]) => ({
  provide,
  inject: [{ token: DatabaseService, optional: true }],
  useFactory: (db?: DatabaseService) => (db?.tx ? new Repository(db) : null),
}));

@Module({
  providers: [...services, accreditationRepository, academicGateway, transportRegistry, ...operative],
  exports: [...services, TransportRegistry, DriverRepository, UserRepository, ClaimRepository, Journal, IncidentRepository, WalletRepository],
})
export class MemoryModule {}
