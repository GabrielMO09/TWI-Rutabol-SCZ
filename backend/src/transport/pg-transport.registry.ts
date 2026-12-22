import type { DatabaseService } from '../database/database.service';
import type { Stop } from '../stops/stops.store';
import { TransportRegistry } from './transport.registry';
import type { Catalog, RegistryLine, RegistryUnit } from './transport.registry';

/** Acceso directo a registro_transporte (TRANSPORT_PROVIDER=legacy o sin transport-api). */
export class PgTransportRegistry extends TransportRegistry {
  constructor(private readonly db: DatabaseService) {
    super();
  }

  async catalog(): Promise<Catalog> {
    const lines = await this.db.transport.query<RegistryLine>(
      `SELECT l.numero AS id,l.nombre AS name,l.estado='activa' AS active,
              coalesce(json_agg(json_build_array(p.latitud::float8,p.longitud::float8) ORDER BY p.orden)
                       FILTER (WHERE p.id_punto IS NOT NULL),'[]') AS waypoints
         FROM transporte.linea l
         LEFT JOIN transporte.ruta r ON r.id_linea=l.id_linea AND r.nombre='Recorrido'
         LEFT JOIN transporte.punto_ruta p ON p.id_ruta=r.id_ruta
        GROUP BY l.id_linea`,
    );
    const units = await this.db.transport.query<RegistryUnit>(
      `SELECT l.numero AS line,u.numero_interno AS internal,u.placa AS plate,u.capacidad_maxima AS max,
              u.estado='habilitada' AS active
         FROM transporte.unidad_transporte u JOIN transporte.linea l ON l.id_linea=u.id_linea`,
    );
    const stops = await this.db.transport.query<Stop>(
      `SELECT p.id_parada AS id, l.numero AS line, p.nombre AS name, p.referencia AS reference,
              p.latitud::float8 AS lat, p.longitud::float8 AS lng, p.orden AS "order", p.activa AS active
         FROM transporte.parada p
         JOIN transporte.linea l ON l.id_linea = p.id_linea`,
    );
    return { lines: lines.rows, units: units.rows, stops: stops.rows };
  }

  async saveLine({ id, name, active, waypoints }: RegistryLine) {
    await this.db.transport.tx(async (client) => {
      await client.query(
        `INSERT INTO transporte.linea(numero,nombre,estado) VALUES($1,$2,$3)
         ON CONFLICT (numero) DO UPDATE SET nombre=EXCLUDED.nombre,estado=EXCLUDED.estado`,
        [id, name, active ? 'activa' : 'inactiva'],
      );
      await client.query(
        `INSERT INTO transporte.ruta(id_linea,nombre,origen,destino,sentido)
         SELECT id_linea,'Recorrido','Inicio de línea','Final de línea','circular'
           FROM transporte.linea WHERE numero=$1
         ON CONFLICT (id_linea,nombre,sentido) DO NOTHING`,
        [id],
      );
      await client.query(
        `DELETE FROM transporte.punto_ruta WHERE id_ruta=
           (SELECT r.id_ruta FROM transporte.ruta r JOIN transporte.linea l ON l.id_linea=r.id_linea
             WHERE l.numero=$1 AND r.nombre='Recorrido')`,
        [id],
      );
      await client.query(
        `INSERT INTO transporte.punto_ruta(id_ruta,orden,latitud,longitud,tipo)
         SELECT r.id_ruta,p.ord,p.lat,p.lng,
                CASE WHEN p.ord=1 THEN 'inicio' WHEN p.ord=cardinality($2::float8[]) THEN 'destino' ELSE 'parada' END
           FROM transporte.ruta r JOIN transporte.linea l ON l.id_linea=r.id_linea,
                unnest($2::float8[],$3::float8[]) WITH ORDINALITY AS p(lat,lng,ord)
          WHERE l.numero=$1 AND r.nombre='Recorrido'`,
        [id, waypoints.map(([lat]) => lat), waypoints.map(([, lng]) => lng)],
      );
    });
  }

  async saveUnit({ line, internal, plate, max, active }: RegistryUnit) {
    await this.db.transport.tx(async (client) => {
      // Desactivar no pisa un estado de taller o fuera de servicio.
      await client.query(
        `INSERT INTO transporte.unidad_transporte AS u (id_linea,numero_interno,placa,capacidad_maxima,estado)
         SELECT id_linea,$2,$3,$4,CASE WHEN $5 THEN 'habilitada' ELSE 'deshabilitada' END
           FROM transporte.linea WHERE numero=$1
         ON CONFLICT (id_linea,numero_interno) DO UPDATE SET placa=EXCLUDED.placa,
           capacidad_maxima=EXCLUDED.capacidad_maxima,
           estado=CASE WHEN $5 THEN 'habilitada' WHEN u.estado='habilitada' THEN 'deshabilitada' ELSE u.estado END`,
        [line, internal, plate, max, active],
      );
    });
  }

  async saveStops(lines: Record<string, Stop[]>) {
    await this.db.transport.tx(async (client) => {
      const inserts: [string, Stop[]][] = [];
      // Primero se vacían todas: así una parada puede cambiar de línea.
      for (const [line, stops] of Object.entries(lines)) {
        const found = await client.query<{ id: string }>(
          'SELECT id_linea::text AS id FROM transporte.linea WHERE numero = $1', [line],
        );
        const lineId = found.rows[0]?.id;
        if (!lineId) throw new Error(`No se encontró la línea ${line} al guardar sus paradas.`);
        await client.query('DELETE FROM transporte.parada WHERE id_linea = $1', [lineId]);
        if (stops.length) inserts.push([lineId, stops]);
      }
      for (const [lineId, stops] of inserts) {
        await client.query(
          `INSERT INTO transporte.parada (id_parada, id_linea, nombre, referencia, latitud, longitud, orden, activa)
           SELECT p.id, $1::bigint, p.name, p.reference, p.lat, p.lng, p.ord, p.active
             FROM unnest($2::text[], $3::text[], $4::text[], $5::numeric[], $6::numeric[], $7::integer[], $8::boolean[])
                  AS p(id, name, reference, lat, lng, ord, active)`,
          [
            lineId,
            stops.map((stop) => stop.id),
            stops.map((stop) => stop.name),
            stops.map((stop) => stop.reference),
            stops.map((stop) => stop.lat),
            stops.map((stop) => stop.lng),
            stops.map((stop) => stop.order),
            stops.map((stop) => stop.active),
          ],
        );
      }
    });
  }
}
