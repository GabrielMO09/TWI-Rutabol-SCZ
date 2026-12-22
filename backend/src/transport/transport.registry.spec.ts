import { createServer } from 'node:http';
import { Test } from '@nestjs/testing';
import { ControlService } from '../control/control.service';
import { DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import { MemoryService } from '../micros/memory.service';
import { PersistenceService } from '../persistence/persistence.service';
import { EventsService } from '../shared/events.service';
import { StopsService } from '../stops/stops.service';
import { StopsStore } from '../stops/stops.store';
import { fixture } from '../test-support';
import { HttpTransportRegistry, REGISTRY_DOWN, transportRegistryFromEnv } from './http-transport.registry';
import { PgTransportRegistry } from './pg-transport.registry';

/** transport-api falso: responde el estado que pida cada prueba y anota las llamadas. */
async function api() {
  const state = { status: 204, calls: [] as { method: string; url: string; key: unknown; body: string }[] };
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      state.calls.push({ method: req.method!, url: req.url!, key: req.headers['x-api-key'], body });
      if (req.method === 'GET') res.writeHead(200).end('{"lines":[],"units":[],"stops":[]}');
      else res.writeHead(state.status).end();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const close = () => {
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  };
  return { state, url, close };
}

describe('Registro de transporte', () => {
  let server: Awaited<ReturnType<typeof api>>;
  let registry: HttpTransportRegistry;
  let context: ReturnType<typeof fixture>;

  beforeEach(async () => {
    server = await api();
    registry = new HttpTransportRegistry(server.url, 'clave');
    context = fixture();
    await context.ready;
  });

  afterEach(async () => {
    context.close();
    await server.close();
  });

  const actor = () => context.accreditation.profile('control@rutabol.bo');
  const control = () => new ControlService(
    context.memory, context.accreditation, context.audit, context.notifications, registry,
  );
  const line = { id: '99', name: 'Línea 99', waypoints: [[-17.78, -63.18], [-17.79, -63.19]] };

  it('control guarda primero en el registro, con la clave y el número de línea e interno', async () => {
    const service = control();
    await service.createLine(actor(), line);
    await service.createBus(actor(), { line: '99', internal: '001', plate: '9999-AAA', max: 20 });
    expect(server.state.calls.map((call) => [call.method, call.url, call.key])).toEqual([
      ['PUT', '/api/lines/99', 'clave'], ['PUT', '/api/units/99/001', 'clave'],
    ]);
  });

  it('con el registro caído no se aplica nada, pero la emergencia de una unidad sí', async () => {
    const service = control();
    await server.close();
    await expect(service.createLine(actor(), line)).rejects.toThrow(REGISTRY_DOWN);
    await expect(service.updateBus(actor(), '17-045', { plate: '1111-ZZZ' })).rejects.toThrow(REGISTRY_DOWN);
    expect(context.memory.lines.some((item) => item.id === '99')).toBe(false);
    expect(context.memory.buses.find((item) => item.id === '17-045')!.plate).toBe('2345-ABC');
    await expect(service.updateBus(actor(), '17-045', { status: 'emergencia' }))
      .resolves.toMatchObject({ status: 'emergencia' });
    expect(context.memory.audit.filter((item) => item.result === 'error')).toHaveLength(2);
  });

  it('las paradas se guardan juntas y un rechazo no cambia la memoria', async () => {
    const store = new StopsStore(registry);
    const stops = new StopsService(context.memory, context.audit, store);
    const stop = await stops.create(actor(), { line: '17', name: 'A', lat: -17.7, lng: -63.1, order: 1 });
    await stops.update(actor(), stop.id, { line: '44' });
    expect(Object.keys(JSON.parse(server.state.calls.at(-1)!.body).lines).sort()).toEqual(['17', '44']);
    server.state.status = 500;
    await expect(stops.remove(actor(), stop.id)).rejects.toThrow(REGISTRY_DOWN);
    expect(stops.list()).toHaveLength(1);
  });

  it('el backend no arranca sin catálogo y lo dice claro', async () => {
    await server.close();
    await expect(new StopsStore(registry).hydrate()).rejects.toThrow('transport-api');
  });

  it('si el registro falla al sincronizar, lo demás se guarda y se reintenta', async () => {
    const queries: string[] = [];
    const query = (sql: string) => {
      queries.push(sql);
      return Promise.resolve({ rows: [], rowCount: 0 });
    };
    const db = { query, tx: (work: (client: { query: typeof query }) => unknown) => work({ query }) };
    server.state.status = 503;
    const persistence = new PersistenceService(
      db as unknown as DatabaseService, context.memory, undefined, undefined, registry,
    );
    await persistence.sync();
    expect(queries.some((sql) => sql.includes('rutabol.unidad_transporte'))).toBe(true);
    const writes = () => server.state.calls.filter((call) => call.method === 'PUT').length;
    const failed = writes();
    server.state.status = 204;
    await persistence.sync();
    expect(writes()).toBeGreaterThan(failed);
  });

  it('elige el adaptador según el entorno y el módulo lo inyecta', async () => {
    const db = { transport: {} } as DatabaseService;
    expect(transportRegistryFromEnv(db, {})).toBeInstanceOf(PgTransportRegistry);
    expect(transportRegistryFromEnv(db, { TRANSPORT_API_URL: server.url })).toBeInstanceOf(HttpTransportRegistry);
    expect(transportRegistryFromEnv(db, { TRANSPORT_API_URL: server.url, TRANSPORT_PROVIDER: 'legacy' }))
      .toBeInstanceOf(PgTransportRegistry);
    const module = await Test.createTestingModule({
      imports: [MemoryModule],
      providers: [EventsService, ControlService],
    }).useMocker((token) => (token === DatabaseService ? db : undefined)).compile();
    // Los consumidores de fuera de MemoryModule deben recibirlo, no solo existir en el módulo.
    expect(module.get(ControlService)['registry']).toBeInstanceOf(PgTransportRegistry);
    await module.close();
  });

  it('sin datos de demostración solo existen las líneas 17, 44 y 11', () => {
    const before = process.env.ENABLE_DEMO_SEED;
    process.env.ENABLE_DEMO_SEED = 'false';
    const memory = new MemoryService(new EventsService());
    process.env.ENABLE_DEMO_SEED = before;
    expect(memory.lines.map((item) => item.id).sort()).toEqual(['11', '17', '44']);
    expect(memory.buses).toHaveLength(5);
    expect(memory.users.size).toBe(0);
    memory.onModuleDestroy();
  });
});
