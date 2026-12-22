import { Test } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import { OpsService } from '../ops/ops.service';
import { IncidentRepository } from '../shared/incident.repository';
import { fixture } from '../test-support';
import { PersistenceService } from './persistence.service';
import { PgIncidentRepository } from './pg-incident.repository';
import { NOT_SAVED } from './write';

describe('Incidentes, alertas y ocupación', () => {
  let context: ReturnType<typeof fixture>;
  const actor = () => context.accreditation.profile('control@rutabol.bo');
  const driver = async () => `Bearer ${(await context.auth.loginDriver({ line: '17', internal: '045', pin: '1234' })).token}`;
  const report = { type: 'accidente', severity: 'alta', description: 'Choque leve en la avenida.' };

  beforeEach(async () => {
    context = fixture();
    await context.ready;
  });

  afterEach(() => context.close());

  it('si control no puede guardar, el incidente, la alerta y la unidad no cambian', async () => {
    const down: IncidentRepository = { save: () => Promise.reject(new Error(NOT_SAVED)) };
    const incident = context.ops.reportIncident(report, await driver());
    const ops = new OpsService(
      context.memory, context.auth, context.audit, context.fares, context.notifications, context.credentials, down,
    );
    const alerts = context.memory.alerts.length;
    await expect(ops.updateIncident(actor(), incident.id, { status: 'resuelto' })).rejects.toThrow(NOT_SAVED);
    expect(context.memory.incidents[0]).toMatchObject({ status: 'reportado', history: [{ status: 'reportado' }] });
    expect(context.memory.alerts).toHaveLength(alerts);
    expect(context.memory.buses.find((bus) => bus.id === '17-045')!.status).toBe('emergencia');
  });

  it('el chofer reporta con la base caída y se guarda cuando vuelve, aunque el catálogo falle', async () => {
    let down = false;
    const log: string[] = [];
    const query = (sql: string) => {
      log.push(sql);
      if (down || sql.includes('rutabol.unidad_transporte(')) return Promise.reject(new Error('sin conexión'));
      return Promise.resolve({ rows: sql.includes('count(*)::int') ? [{ n: 0 }] : [], rowCount: 1 });
    };
    const db = { query, tx: (work: (c: { query: typeof query }) => unknown) => work({ query }), transport: { query, tx: () => Promise.resolve() } };
    const persistence = new PersistenceService(db as unknown as DatabaseService, context.memory);
    down = true;
    const incident = context.ops.reportIncident(report, await driver());
    await persistence.sync();
    expect(context.memory.incidents).toContainEqual(expect.objectContaining({ id: incident.id }));
    down = false;
    log.length = 0;
    await persistence.sync();
    expect(log.filter((sql) => sql.includes('INSERT INTO rutabol.incidencia('))).toHaveLength(1);
    expect(log.some((sql) => sql.includes('INSERT INTO rutabol.alerta'))).toBe(true);
  });

  it('el módulo entrega el repositorio fuera de MemoryModule', async () => {
    const db = { tx: () => Promise.resolve() };
    const module = await Test.createTestingModule({ imports: [MemoryModule] })
      .useMocker((token) => (token === DatabaseService ? db : undefined)).compile();
    expect(module.get(IncidentRepository)).toBeInstanceOf(PgIncidentRepository);
    await module.close();
  });
});
