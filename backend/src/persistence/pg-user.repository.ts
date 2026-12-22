import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database/database.service';
import type { Profile, Secret, Session } from '../micros/models';
import { ACCOUNT_CONFLICT } from '../shared/accreditation.repository';
import { UserRepository } from '../shared/user.repository';
import type { UserChanges } from '../shared/user.repository';
import { write } from './write';
import { encodeSecret, saveUser } from './users';

export const REVOKE_ALL = `UPDATE rutabol.sesion SET revocada_en=now()
  WHERE revocada_en IS NULL AND id_usuario=(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$1)`;
const REVOKE_ONE = 'UPDATE rutabol.sesion SET revocada_en=now() WHERE token_hash=$1 AND revocada_en IS NULL';

export class PgUserRepository extends UserRepository {
  /** SESSION_STORE=memory conserva las sesiones solo en el proceso. */
  private readonly persistSessions = process.env.SESSION_STORE !== 'memory';

  constructor(private readonly db: DatabaseService) {
    super();
  }

  create(profile: Profile, secret: Secret) {
    return write(this.db, (client) => saveUser(client, profile.userId, profile, secret, true), ACCOUNT_CONFLICT);
  }

  update(userId: string, { name, photo, status, secret }: UserChanges, revokeSessions = false) {
    return write(this.db, async (client) => {
      await client.query(
        `UPDATE rutabol.usuario SET nombre_completo=coalesce($2,nombre_completo),foto=coalesce($3,foto),
                estado=coalesce($4,estado),password_hash=coalesce($5,password_hash)
          WHERE identificador=$1`,
        [userId, name ?? null, photo ?? null, status ?? null, secret ? encodeSecret(secret) : null],
      );
      if (revokeSessions) await client.query(REVOKE_ALL, [userId]);
    });
  }

  openSession(key: string, session: Session, replaces?: string) {
    if (!this.persistSessions) return Promise.resolve();
    return write(this.db, async (client: PoolClient) => {
      if (replaces) await client.query(REVOKE_ONE, [replaces]);
      await client.query(
        `INSERT INTO rutabol.sesion(id_usuario,token_hash,creada_en,ultimo_uso,expira_en)
         VALUES((SELECT id_usuario FROM rutabol.usuario WHERE identificador=$2),$1,
                to_timestamp($3/1000.0),to_timestamp($4/1000.0),to_timestamp($5/1000.0))`,
        [key, session.userId, session.createdAt, session.lastSeenAt, session.expiresAt],
      );
    });
  }

  revokeSession(key: string) {
    if (!this.persistSessions) return Promise.resolve();
    return write(this.db, async (client) => { await client.query(REVOKE_ONE, [key]); });
  }
}
