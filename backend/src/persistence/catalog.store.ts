import { Logger } from '@nestjs/common';
import type { DatabaseService } from '../database/database.service';
import type { MemoryService } from '../micros/memory.service';
import type { Bus, Fares, Line } from '../micros/models';
import { interpolate } from '../shared/geo';
import type { TransportRegistry } from '../transport/transport.registry';
import { PgDriverRepository, PgFareRepository } from './pg-operative.repository';

interface FareRow { nombre: keyof Omit<Fares, 'validFrom'>; monto: number; vigente_desde: Date }

/**
 * Líneas, unidades, conductores y tarifas. Mismo patrón que PersistenceService: carga y guarda diferencias.
 * Líneas, recorridos y unidades son del registro de transporte (fuente oficial). Rutabol guarda un espejo
 * mínimo (linea y unidad_transporte) para dar integridad a pagos, incidencias y reclamos, y allí queda
 * el estado operativo de cada unidad.
 */
export class CatalogStore {
  private readonly lines = new Map<string, string>();
  private readonly buses = new Map<string, string>();
  private readonly drivers = new Set<string>();
  private hasFares = false;

  private readonly logger = new Logger(CatalogStore.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly memory: MemoryService,
    private readonly registry: TransportRegistry,
  ) {}

  async hydrate() {
    const registry = await this.registry.catalog();
    for (const { id, ...values } of registry.lines) {
      const existing = this.memory.lines.find((line) => line.id === id);
      if (existing) Object.assign(existing, values);
      else this.memory.lines.push({ id, ...values });
      this.lines.set(id, this.linePrint(this.memory.lines.find((line) => line.id === id)!));
    }
    const operative = await this.db.query<{ linea: string; numero_interno: string; estado_operativo: Bus['status'] }>(
      `SELECT l.numero AS linea,u.numero_interno,u.estado_operativo
         FROM rutabol.unidad_transporte u JOIN rutabol.linea l ON l.id_linea=u.id_linea`,
    );
    const status = new Map(operative.rows.map((row) => [`${row.linea}-${row.numero_interno}`, row.estado_operativo]));
    for (const { line: lineId, internal, plate, max, active } of registry.units) {
      const id = `${lineId}-${internal}`;
      const values = { plate, max, active, status: status.get(id) ?? 'activo' };
      let bus = this.memory.buses.find((item) => item.id === id);
      if (bus) Object.assign(bus, values);
      else {
        const line = this.memory.lines.find((item) => item.id === lineId)!;
        bus = {
          id, line: lineId, internal, occupancy: 0, progress: 0,
          direction: 'ida', pos: interpolate(line.waypoints, 0), source: 'simulado',
          lastSeen: Date.now(), stale: false, onDuty: false, ...values,
        };
        this.memory.buses.push(bus);
      }
      this.buses.set(id, this.busPrint(bus));
    }
    // El espejo de Rutabol se alimenta del registro: las unidades nuevas del registro quedan disponibles para pagos y reclamos.
    await this.mirror(
      registry.lines.map((line) => ({ numero: line.id, nombre: line.name, estado: line.active ? 'activa' : 'inactiva' })),
      this.memory.buses.filter((bus) => this.buses.has(bus.id)),
    );
    const drivers = await this.db.query<{ identificador: string }>(
      `SELECT us.identificador FROM rutabol.conductor c JOIN rutabol.usuario us ON us.id_usuario=c.id_usuario`,
    );
    for (const { identificador } of drivers.rows) this.drivers.add(identificador);
    const fares = await this.db.query<FareRow>(
      `SELECT cp.nombre,t.monto::float8 AS monto,t.vigente_desde
         FROM rutabol.tarifa t JOIN rutabol.categoria_pasajero cp ON cp.id_categoria=t.id_categoria
        ORDER BY t.vigente_desde`,
    );
    const history = new Map<number, Fares>();
    for (const row of fares.rows) {
      const at = row.vigente_desde.getTime();
      const entry = history.get(at) ?? { general: 0, escolar: 0, universitario: 0, validFrom: at };
      entry[row.nombre] = row.monto;
      history.set(at, entry);
    }
    if (history.size) {
      this.memory.fareHistory.splice(0, this.memory.fareHistory.length, ...history.values());
      this.hasFares = true;
    }
  }

  private linePrint = (line: Line) => JSON.stringify([line.name, line.active, line.waypoints]);
  private busPrint = (bus: Bus) => JSON.stringify([bus.plate, bus.max, bus.active, bus.status]);

  /** Solo al arrancar: choferes de demostración y primera tarifa que la base aún no tenga. */
  async seed() {
    const missing = [...this.memory.users.values()].map(({ profile }) => profile)
      .filter((profile) => profile.role === 'chofer' && profile.busId && !this.drivers.has(profile.userId));
    if (missing.length) await new PgDriverRepository(this.db).seed(missing);
    if (!this.hasFares) await new PgFareRepository(this.db).add(this.memory.fareHistory[0]);
  }

  /** Refleja líneas y unidades del registro en las tablas espejo de Rutabol (idempotente). */
  private async mirror(lines: { numero: string; nombre: string; estado: string }[], buses: Bus[]) {
    if (!lines.length && !buses.length) return;
    await this.db.tx(async (client) => {
      if (lines.length) {
        await client.query(
          `INSERT INTO rutabol.linea(numero,nombre,estado)
           SELECT * FROM unnest($1::text[],$2::text[],$3::text[])
           ON CONFLICT (numero) DO UPDATE SET nombre=EXCLUDED.nombre,estado=EXCLUDED.estado`,
          [lines.map((l) => l.numero), lines.map((l) => l.nombre), lines.map((l) => l.estado)],
        );
      }
      if (buses.length) {
        await client.query(
          `INSERT INTO rutabol.unidad_transporte(id_linea,numero_interno,placa,capacidad_maxima,estado,estado_operativo)
           SELECT l.id_linea,b.interno,b.placa,b.capacidad,b.estado,b.operativo
             FROM unnest($1::text[],$2::text[],$3::text[],$4::integer[],$5::text[],$6::text[])
                  AS b(linea,interno,placa,capacidad,estado,operativo)
             JOIN rutabol.linea l ON l.numero=b.linea
           ON CONFLICT (id_linea,numero_interno) DO UPDATE SET placa=EXCLUDED.placa,
             capacidad_maxima=EXCLUDED.capacidad_maxima,estado=EXCLUDED.estado,
             estado_operativo=EXCLUDED.estado_operativo`,
          [
            buses.map((b) => b.line), buses.map((b) => b.internal), buses.map((b) => b.plate),
            buses.map((b) => b.max), buses.map((b) => (b.active ? 'habilitada' : 'deshabilitada')),
            buses.map((b) => b.status),
          ],
        );
      }
    });
  }

  async run() {
    const lines = this.memory.lines.filter((line) => this.lines.get(line.id) !== this.linePrint(line));
    const buses = this.memory.buses.filter((bus) => this.buses.get(bus.id) !== this.busPrint(bus));
    if (!lines.length && !buses.length) return;
    // Si el registro no responde se reintenta después, sin frenar el resto de la sincronización.
    let registered = true;
    try {
      for (const { id, name, active, waypoints } of lines) await this.registry.saveLine({ id, name, active, waypoints });
      for (const { line, internal, plate, max, active } of buses) {
        await this.registry.saveUnit({ line, internal, plate, max, active });
      }
    } catch (error) {
      registered = false;
      this.logger.error(`No se pudo guardar en el registro de transporte: ${(error as Error).message}`);
    }
    await this.db.tx(async (client) => {
      for (const line of lines) {
        await client.query(
          `INSERT INTO rutabol.linea(numero,nombre,estado) VALUES($1,$2,$3)
           ON CONFLICT (numero) DO UPDATE SET nombre=EXCLUDED.nombre,estado=EXCLUDED.estado`,
          [line.id, line.name, line.active ? 'activa' : 'inactiva'],
        );
      }
      for (const bus of buses) {
        await client.query(
          `INSERT INTO rutabol.unidad_transporte(id_linea,numero_interno,placa,capacidad_maxima,estado,estado_operativo)
           SELECT id_linea,$2,$3,$4,$5,$6 FROM rutabol.linea WHERE numero=$1
           ON CONFLICT (id_linea,numero_interno) DO UPDATE SET placa=EXCLUDED.placa,
             capacidad_maxima=EXCLUDED.capacidad_maxima,estado=EXCLUDED.estado,
             estado_operativo=EXCLUDED.estado_operativo`,
          [bus.line, bus.internal, bus.plate, bus.max, bus.active ? 'habilitada' : 'deshabilitada', bus.status],
        );
      }
    });
    if (registered) {
      for (const line of lines) this.lines.set(line.id, this.linePrint(line));
      for (const bus of buses) this.buses.set(bus.id, this.busPrint(bus));
    }
  }
}
