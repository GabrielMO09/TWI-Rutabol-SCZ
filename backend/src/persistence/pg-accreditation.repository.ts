import { ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { Db } from '../database/database.service';
import type { Accreditation } from '../micros/models';
import { ACCOUNT_CONFLICT, AccreditationRepository, CHANGED } from '../shared/accreditation.repository';
import type { NewAccount, Previous } from '../shared/accreditation.repository';
import { saveUser } from './users';

// El disparador validar_solicitud nombra "estudiante" sin esquema: sin esto, ninguna aprobación se guarda.
const SEARCH_PATH = 'SET LOCAL search_path TO rutabol, public';

/** Adaptador PostgreSQL sobre el pool y las transacciones existentes. */
export class PgAccreditationRepository extends AccreditationRepository {
  constructor(private readonly db: Pick<Db, 'query' | 'tx'>) {
    super();
  }

  async findLatest(): Promise<Accreditation[]> {
    const rows = await this.db.query<{
      ref_app: string; identificador: string; nivel: 'secundario' | 'universitario'; institucion: string;
      rude: string | null; correo_institucional: string | null; estado: Accreditation['status'];
      correo_verificado: boolean; vigencia_hasta: Date | null; nota: string | null;
      fecha_solicitud: Date; fecha_resolucion: Date | null;
      id_institucion: string | null; codigo_institucional: string | null;
    }>(
      `SELECT DISTINCT ON (e.id_estudiante) s.ref_app,us.identificador,e.nivel,e.institucion_nombre AS institucion,e.rude,
              e.id_institucion,e.codigo_institucional,e.correo_institucional,s.estado,s.correo_verificado,s.vigencia_hasta,s.nota,
              s.fecha_solicitud,s.fecha_resolucion
         FROM rutabol.solicitud_validacion s
         JOIN rutabol.estudiante e ON e.id_estudiante=s.id_estudiante
         JOIN rutabol.usuario us ON us.id_usuario=e.id_usuario
        ORDER BY e.id_estudiante,s.fecha_solicitud DESC,s.id_solicitud DESC`,
    );
    return rows.rows.map((row) => {
      const item: Accreditation = {
        id: row.ref_app, userId: row.identificador,
        type: row.nivel === 'secundario' ? 'escolar' : 'universitario', institution: row.institucion,
        ...(row.id_institucion === null ? {} : { institutionId: String(row.id_institucion) }),
        ...(row.codigo_institucional ? { institutionalCode: row.codigo_institucional } : {}),
        code: row.rude ?? row.correo_institucional ?? '', status: row.estado,
        emailVerified: row.correo_verificado, requestedAt: row.fecha_solicitud.getTime(),
        ...(row.vigencia_hasta ? { validUntil: row.vigencia_hasta.getTime() } : {}),
        ...(row.nota ? { note: row.nota } : {}),
        ...(row.fecha_resolucion ? { decidedAt: row.fecha_resolucion.getTime() } : {}),
      };
      return item;
    });
  }

  async create(item: Accreditation, account?: NewAccount) {
    try {
      await this.db.tx(async (client) => {
        if (account) await saveUser(client, item.userId, account.profile, account.secret, true);
        await this.write(client, item, true);
      });
    } catch (error) {
      // 23505: cuenta repetida u otra solicitud abierta creada a la vez.
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException(account ? ACCOUNT_CONFLICT : CHANGED);
      }
      throw error;
    }
  }

  async update(item: Accreditation, previous: Previous) {
    const result = await this.db.tx(async (client) => {
      await client.query(SEARCH_PATH);
      return client.query(
      `UPDATE rutabol.solicitud_validacion
          SET estado=$4,correo_verificado=$5,fecha_resolucion=to_timestamp($6/1000.0),nota=$7,
              vigencia_hasta=to_timestamp($8/1000.0)
        WHERE ref_app=$1 AND estado=$2 AND correo_verificado=$3`,
      [
        item.id, previous.status, previous.emailVerified, item.status, item.emailVerified,
        item.decidedAt ?? null, item.note ?? null, item.validUntil ?? null,
      ],
      );
    });
    if (!result.rowCount) throw new ConflictException(CHANGED);
  }

  /** Escribe una solicitud dentro de una transacción ya abierta. También lo usa la sincronización anterior. */
  async write(client: Pick<PoolClient, 'query'>, item: Accreditation, isNew: boolean) {
    await client.query(SEARCH_PATH);
    // Solo una solicitud nueva escribe al estudiante: una decisión o confirmación posterior
    // no vuelve a validar contra un dominio que pudo cambiar desde el alta.
    if (isNew) {
      const level = item.type === 'escolar' ? 'secundario' : 'universitario';
      // Solo el vínculo: el registro oficial del estudiante vive en registro_academico.
      await client.query(
        `INSERT INTO rutabol.estudiante(id_usuario,id_institucion,institucion_nombre,nivel,rude,
                                        codigo_institucional,correo_institucional)
         SELECT id_usuario,$2,$3,$4,$5,$6,$7 FROM rutabol.usuario WHERE identificador=$1
         ON CONFLICT (id_usuario) DO UPDATE SET id_institucion=EXCLUDED.id_institucion,
           institucion_nombre=EXCLUDED.institucion_nombre,nivel=EXCLUDED.nivel,
           rude=EXCLUDED.rude,codigo_institucional=EXCLUDED.codigo_institucional,
           correo_institucional=EXCLUDED.correo_institucional`,
        [
          item.userId, item.institutionId ?? null, item.institution.slice(0, 180), level,
          item.type === 'escolar' ? item.code : null,
          item.type === 'universitario' ? item.institutionalCode ?? item.code : null,
          item.type === 'universitario' ? item.code : null,
        ],
      );
    }
    // Una nueva solicitud reemplaza a la anterior: se cierra la que siga abierta.
    await client.query(
      `UPDATE rutabol.solicitud_validacion s
          SET estado=CASE WHEN s.estado='aprobada' THEN 'revocada' ELSE 'vencida' END,
              fecha_resolucion=coalesce(s.fecha_resolucion,now())
         FROM rutabol.estudiante e JOIN rutabol.usuario u ON u.id_usuario=e.id_usuario
        WHERE s.id_estudiante=e.id_estudiante AND u.identificador=$1 AND s.ref_app<>$2
          AND s.estado IN ('pendiente','aprobada')`,
      [item.userId, item.id],
    );
    const saved = await client.query(
      `INSERT INTO rutabol.solicitud_validacion(ref_app,id_estudiante,fecha_solicitud,estado,correo_verificado,
                                                fecha_resolucion,nota,vigencia_hasta)
       SELECT $2,e.id_estudiante,to_timestamp($3/1000.0),$4,$5,to_timestamp($6/1000.0),$7,to_timestamp($8/1000.0)
         FROM rutabol.estudiante e JOIN rutabol.usuario u ON u.id_usuario=e.id_usuario WHERE u.identificador=$1
       ON CONFLICT (ref_app) DO UPDATE SET estado=EXCLUDED.estado,correo_verificado=EXCLUDED.correo_verificado,
         fecha_resolucion=EXCLUDED.fecha_resolucion,nota=EXCLUDED.nota,vigencia_hasta=EXCLUDED.vigencia_hasta`,
      [
        item.userId, item.id, item.requestedAt, item.status, item.emailVerified,
        item.decidedAt ?? null, item.note ?? null, item.validUntil ?? null,
      ],
    );
    // Sin fila del usuario el INSERT ... SELECT no inserta nada: no se da por guardado.
    if (saved.rowCount === 0) throw new Error(`No se guardó la acreditación ${item.id}.`);
  }
}
