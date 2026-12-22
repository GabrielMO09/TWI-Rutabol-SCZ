import { ServiceUnavailableException } from '@nestjs/common';
import type { DatabaseService } from '../database/database.service';
import type { Claim } from '../micros/models';
import { ClaimRepository } from '../shared/claim.repository';
import type { Credit } from '../shared/claim.repository';
import { write } from './write';

export const CLAIM_TO_DB: Record<Claim['status'], string> = {
  recibido: 'recibido', 'en-revision': 'en_revision', resuelto: 'resuelto', rechazado: 'rechazado',
};

export class PgClaimRepository extends ClaimRepository {
  constructor(private readonly db: DatabaseService) {
    super();
  }

  save(claim: Claim, credit?: Credit) {
    return write(this.db, async (client) => {
      const saved = await client.query(
        `INSERT INTO rutabol.reclamo(ref_app,id_usuario,id_linea,id_unidad,id_transaccion,descripcion,evidencia,
                                     fecha_hecho,fecha,actualizado_en,estado,respuesta,monto_reembolso)
         SELECT $1,(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$2),l.id_linea,u.id_unidad,
                (SELECT id_transaccion FROM rutabol.transaccion_pago WHERE ref_app=$3),$4,$5,
                to_timestamp($6/1000.0),to_timestamp($7/1000.0),to_timestamp($8/1000.0),$9,$10,$11
           FROM rutabol.unidad_transporte u JOIN rutabol.linea l ON l.id_linea=u.id_linea
          WHERE l.numero=$12 AND u.numero_interno=$13
         ON CONFLICT (ref_app) DO UPDATE SET estado=EXCLUDED.estado,respuesta=EXCLUDED.respuesta,
           monto_reembolso=EXCLUDED.monto_reembolso,actualizado_en=EXCLUDED.actualizado_en`,
        [
          claim.id, claim.userId, claim.ticketId ?? null, claim.description, claim.evidence ?? null,
          claim.tripAt, claim.at, claim.updatedAt, CLAIM_TO_DB[claim.status], claim.response ?? null,
          claim.refund ?? null, claim.line, claim.internal,
        ],
      );
      if (!saved.rowCount) throw new ServiceUnavailableException('La unidad aún no está registrada. Intenta de nuevo.');
      // El seguimiento es solo de adición.
      const known = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM rutabol.seguimiento_reclamo s
           JOIN rutabol.reclamo r ON r.id_reclamo=s.id_reclamo WHERE r.ref_app=$1`,
        [claim.id],
      );
      for (const entry of claim.history.slice(known.rows[0].n)) {
        await client.query(
          `INSERT INTO rutabol.seguimiento_reclamo(id_reclamo,id_administrador,estado_nuevo,accion,fecha)
           SELECT r.id_reclamo,(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$2),$3,$4,
                  to_timestamp($5/1000.0)
             FROM rutabol.reclamo r WHERE r.ref_app=$1`,
          [claim.id, entry.by, CLAIM_TO_DB[entry.status], entry.note ?? '', entry.at],
        );
      }
      if (credit) {
        await client.query('SELECT rutabol.registrar_movimiento($1::jsonb)', [JSON.stringify({
          usuario: claim.userId, ref: credit.ref, tipo: 'devolucion', monto: credit.amount,
          estado: 'confirmado', fecha: claim.updatedAt,
        })]);
      }
    }, 'El reclamo ya está registrado.');
  }
}
