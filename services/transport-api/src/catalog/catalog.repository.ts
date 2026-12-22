import { ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import type { PoolClient } from 'pg';
import type { Line, Stop, Unit } from './validation';

export interface Catalog { lines: Line[]; units: Unit[]; stops: Stop[] }

/** Patrón Repository: el único acceso a la base registro_transporte. */
export abstract class CatalogRepository {
  abstract catalog(): Promise<Catalog>;
  abstract saveLine(line: Line): Promise<void>;
  abstract saveUnit(unit: Unit): Promise<void>;
  /** Reemplaza las paradas de las líneas indicadas, todas en una transacción. */
  abstract saveStops(lines: Record<string, Stop[]>): Promise<void>;
}

export class PgCatalogRepository extends CatalogRepository implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    super();
    for (const name of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
      if (!env[name]) throw new Error(`Falta la variable ${name}.`);
    }
    this.pool = new Pool({
      host: env.DB_HOST, port: Number(env.DB_PORT ?? 5432), database: env.DB_NAME,
      user: env.DB_USER, password: env.DB_PASSWORD, max: 5,
    });
    // Un reinicio de PostgreSQL no debe tumbar el proceso.
    this.pool.on('error', () => undefined);
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  async catalog(): Promise<Catalog> {
    const lines = await this.pool.query<Line>(
      `SELECT l.numero AS id,l.nombre AS name,l.estado='activa' AS active,
              coalesce(json_agg(json_build_array(p.latitud::float8,p.longitud::float8) ORDER BY p.orden)
                       FILTER (WHERE p.id_punto IS NOT NULL),'[]') AS waypoints
         FROM transporte.linea l
         LEFT JOIN transporte.ruta r ON r.id_linea=l.id_linea AND r.nombre='Recorrido'
         LEFT JOIN transporte.punto_ruta p ON p.id_ruta=r.id_ruta
        GROUP BY l.id_linea`,
    );
    const units = await this.pool.query<Unit>(
      `SELECT l.numero AS line,u.numero_interno AS internal,u.placa AS plate,u.capacidad_maxima AS max,
              u.estado='habilitada' AS active
         FROM transporte.unidad_transporte u JOIN transporte.linea l ON l.id_linea=u.id_linea`,
    );
    const stops = await this.pool.query<Stop>(
      `SELECT p.id_parada AS id,l.numero AS line,p.nombre AS name,p.referencia AS reference,
              p.latitud::float8 AS lat,p.longitud::float8 AS lng,p.orden AS "order",p.activa AS active
         FROM transporte.parada p JOIN transporte.linea l ON l.id_linea=p.id_linea`,
    );
    return { lines: lines.rows, units: units.rows, stops: stops.rows };
  }

  async saveLine({ id, name, active, waypoints }: Line) {
    await this.tx(async (client) => {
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

  async saveUnit({ line, internal, plate, max, active }: Unit) {
    await this.tx(async (client) => {
      // Desactivar no pisa un estado de taller o fuera de servicio.
      const saved = await client.query(
        `INSERT INTO transporte.unidad_transporte AS u (id_linea,numero_interno,placa,capacidad_maxima,estado)
         SELECT id_linea,$2,$3,$4,CASE WHEN $5 THEN 'habilitada' ELSE 'deshabilitada' END
           FROM transporte.linea WHERE numero=$1
         ON CONFLICT (id_linea,numero_interno) DO UPDATE SET placa=EXCLUDED.placa,
           capacidad_maxima=EXCLUDED.capacidad_maxima,
           estado=CASE WHEN $5 THEN 'habilitada' WHEN u.estado='habilitada' THEN 'deshabilitada' ELSE u.estado END`,
        [line, internal, plate, max, active],
      );
      if (!saved.rowCount) throw new NotFoundException('Línea no encontrada.');
    });
  }

  async saveStops(lines: Record<string, Stop[]>) {
    await this.tx(async (client) => {
      const inserts: [string, Stop[]][] = [];
      // Primero se vacían todas: así una parada puede cambiar de línea.
      for (const [line, stops] of Object.entries(lines)) {
        const found = await client.query<{ id: string }>(
          'SELECT id_linea::text AS id FROM transporte.linea WHERE numero=$1', [line],
        );
        const id = found.rows[0]?.id;
        if (!id) throw new NotFoundException('Línea no encontrada.');
        await client.query('DELETE FROM transporte.parada WHERE id_linea=$1', [id]);
        if (stops.length) inserts.push([id, stops]);
      }
      for (const [id, stops] of inserts) {
        await client.query(
          `INSERT INTO transporte.parada (id_parada,id_linea,nombre,referencia,latitud,longitud,orden,activa)
           SELECT p.id,$1::bigint,p.name,p.reference,p.lat,p.lng,p.ord,p.active
             FROM unnest($2::text[],$3::text[],$4::text[],$5::numeric[],$6::numeric[],$7::integer[],$8::boolean[])
                  AS p(id,name,reference,lat,lng,ord,active)`,
          [id, stops.map((s) => s.id), stops.map((s) => s.name), stops.map((s) => s.reference),
            stops.map((s) => s.lat), stops.map((s) => s.lng), stops.map((s) => s.order), stops.map((s) => s.active)],
        );
      }
    });
  }

  private async tx(work: (client: PoolClient) => Promise<void>) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await work(client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      const code = (error as { code?: string }).code;
      if (code === '23505') throw new ConflictException('Ya existe otro registro con esa placa o identificador.');
      if (code === '23514' || code === '22001') throw new BadRequestException('Datos fuera de los límites del registro.');
      throw error;
    } finally {
      client.release();
    }
  }
}
