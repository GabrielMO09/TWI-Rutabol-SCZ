import type { Fares, Profile, Secret } from '../micros/models';

/** Patrón Repository del catálogo operativo: se guarda en la base antes de cambiar la memoria. */
export abstract class FareRepository {
  abstract add(fares: Fares): Promise<void>;
}

/** Un chofer es su cuenta, su ficha de conductor y su asignación a una unidad: se guardan juntas. */
export abstract class DriverRepository {
  abstract create(profile: Profile, secret: Secret): Promise<void>;
  abstract update(profile: Profile, secret: Secret, revokeSessions?: boolean): Promise<void>;
}
