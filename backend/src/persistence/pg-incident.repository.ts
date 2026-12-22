import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database/database.service';
import type { Incident } from '../micros/models';
import { IncidentRepository } from '../shared/incident.repository';
import { write } from './write';

export const TYPE_TO_DB: Record<Incident['type'], string> = {
  accidente: 'accidente', 'falla-mecanica': 'falla_mecanica', bloqueo: 'bloqueo',
  averia: 'averia', otro: 'otra',
};
export const STATUS_TO_DB: Record<Incident['status'], string> = {
  reportado: 'reportada', 'en-atencion': 'en_atencion', resuelto: 'resuelta',
};

/** Incidente e historial. Idempotente: la comparten el repositorio y la sincronización. */
export async function writeIncident(client: Pick<PoolClient, 'query'>, incident: Incident) {
  const [first] = incident.history;
  // El upsert bloquea la fila: dos escrituras a la vez no duplican el historial.
  await client.query(
    `INSERT INTO rutabol.incidencia(ref_app,id_unidad,id_reportante,tipo,severidad,descripcion,latitud,longitud,fecha,estado)
     SELECT $1,u.id_unidad,(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$2),$3,$4,$5,$6,$7,
            to_timestamp($8/1000.0),$9
       FROM rutabol.unidad_transporte u JOIN rutabol.linea l ON l.id_linea=u.id_linea
      WHERE l.numero=$10 AND u.numero_interno=$11
     ON CONFLICT (ref_app) DO UPDATE SET estado=EXCLUDED.estado,severidad=EXCLUDED.severidad`,
    [
      incident.id, first?.by ?? null, TYPE_TO_DB[incident.type], incident.severity,
      incident.description, incident.pos?.[0] ?? null, incident.pos?.[1] ?? null, incident.at,
      STATUS_TO_DB[incident.status], incident.line, incident.internal,
    ],
  );
  // El historial es solo de adición: se insertan las entradas que aún no están.
  const saved = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM rutabol.historial_incidencia h
       JOIN rutabol.incidencia i ON i.id_incidencia=h.id_incidencia WHERE i.ref_app=$1`,
    [incident.id],
  );
  for (const item of incident.history.slice(saved.rows[0].n)) {
    await client.query(
      `INSERT INTO rutabol.historial_incidencia(id_incidencia,estado,id_usuario,fecha)
       SELECT i.id_incidencia,$2,(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$3),
              to_timestamp($4/1000.0)
         FROM rutabol.incidencia i WHERE i.ref_app=$1`,
      [incident.id, STATUS_TO_DB[item.status], item.by, item.at],
    );
  }
}

export class PgIncidentRepository extends IncidentRepository {
  constructor(private readonly db: DatabaseService) {
    super();
  }

  save(incident: Incident) {
    return write(this.db, (client) => writeIncident(client, incident), 'El incidente ya está registrado.');
  }
}
