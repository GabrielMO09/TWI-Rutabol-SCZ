import type { Profile, Secret, Session } from '../micros/models';

/** Solo se escriben los campos indicados: dos cambios a la vez no se pisan. */
export interface UserChanges {
  name?: string;
  photo?: string;
  status?: Profile['status'];
  secret?: Secret;
}

/** Patrón Repository de cuentas y sesiones: se guarda en la base antes de cambiar la memoria. */
export abstract class UserRepository {
  /** Falla si el identificador ya existe. */
  abstract create(profile: Profile, secret: Secret): Promise<void>;
  abstract update(userId: string, changes: UserChanges, revokeSessions?: boolean): Promise<void>;
  /** `replaces` es la sesión que deja de valer en la misma transacción. */
  abstract openSession(key: string, session: Session, replaces?: string): Promise<void>;
  abstract revokeSession(key: string): Promise<void>;
}
