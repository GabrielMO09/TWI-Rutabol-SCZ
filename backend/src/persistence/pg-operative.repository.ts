import { ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database/database.service';
import type { Fares, Profile, Secret } from '../micros/models';
import { DriverRepository, FareRepository } from '../shared/operative.repository';
import { REVOKE_ALL } from './pg-user.repository';
import { write } from './write';
import { saveUser } from './users';

const DUPLICATED = 'La unidad o el chofer ya están registrados.';

export class PgFareRepository extends FareRepository {
  constructor(private readonly db: DatabaseService) {
    super();
  }

  add(fares: Fares) {
    return write(this.db, async (client) => {
      await client.query(
        `UPDATE rutabol.tarifa SET vigente_hasta=to_timestamp($1/1000.0)
          WHERE vigente_hasta IS NULL AND vigente_desde<to_timestamp($1/1000.0)`,
        [fares.validFrom],
      );
      for (const category of ['general', 'escolar', 'universitario'] as const) {
        await client.query(
          `INSERT INTO rutabol.tarifa(id_categoria,monto,vigente_desde)
           SELECT id_categoria,$2,to_timestamp($3/1000.0) FROM rutabol.categoria_pasajero WHERE nombre=$1`,
          [category, fares[category], fares.validFrom],
        );
      }
    }, DUPLICATED);
  }
}

export class PgDriverRepository extends DriverRepository {
  constructor(private readonly db: DatabaseService) {
    super();
  }

  create(profile: Profile, secret: Secret) {
    return write(this.db, async (client) => {
      await saveUser(client, profile.userId, profile, secret, true);
      // Sin asignación no hay chofer: se revierte también la cuenta.
      if (!await this.link(client, profile)) {
        throw new ServiceUnavailableException('La unidad aún no está registrada. Intenta de nuevo.');
      }
    }, DUPLICATED);
  }

  update(profile: Profile, secret: Secret, revokeSessions = false) {
    return write(this.db, async (client) => {
      await saveUser(client, profile.userId, profile, secret);
      await this.link(client, profile);
      if (revokeSessions) await client.query(REVOKE_ALL, [profile.userId]);
    }, DUPLICATED);
  }

  /** Cuentas de demostración ya guardadas que aún no tienen ficha. */
  seed(profiles: Profile[]) {
    return write(this.db, async (client) => {
      for (const profile of profiles) await this.link(client, profile);
    }, DUPLICATED);
  }

  /** Ficha y asignación. Devuelve cuántas asignaciones creó. */
  private async link(client: PoolClient, profile: Profile): Promise<number> {
    await client.query(
      `INSERT INTO rutabol.conductor(id_usuario,habilitado)
       SELECT id_usuario,$2 FROM rutabol.usuario WHERE identificador=$1
       ON CONFLICT (id_usuario) DO UPDATE SET habilitado=EXCLUDED.habilitado`,
      [profile.userId, profile.status === 'activo'],
    );
    const assigned = await client.query(
      `INSERT INTO rutabol.asignacion_conductor(id_conductor,id_unidad)
       SELECT c.id_conductor,u.id_unidad
         FROM rutabol.conductor c
         JOIN rutabol.usuario us ON us.id_usuario=c.id_usuario,
              rutabol.unidad_transporte u JOIN rutabol.linea l ON l.id_linea=u.id_linea
        WHERE us.identificador=$1 AND l.numero=$2 AND u.numero_interno=$3
          AND NOT EXISTS (SELECT 1 FROM rutabol.asignacion_conductor a
                           WHERE a.id_conductor=c.id_conductor AND a.estado='activa')`,
      [profile.userId, profile.line, profile.internal],
    );
    return assigned.rowCount ?? 0;
  }
}
