import { Test } from '@nestjs/testing';
import { ControlService } from '../control/control.service';
import { DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import { EventsService } from '../shared/events.service';
import { FaresService } from '../shared/fares.service';
import type { DriverRepository, FareRepository } from '../shared/operative.repository';
import { fixture } from '../test-support';
import { PgDriverRepository, PgFareRepository } from './pg-operative.repository';
import { NOT_SAVED } from './write';
import { PersistenceService } from './persistence.service';

const profile = {
  userId: 'chofer:17-078', name: 'Ana', role: 'chofer' as const, status: 'activo' as const,
  line: '17', internal: '078', busId: '17-078',
};
const secret = { salt: 's', hash: Buffer.from('ab', 'hex') };

/** Base falsa: anota las consultas y falla donde se le pida. */
function fakeDb(fail?: { on: string; code?: string }) {
  const log: string[] = [];
  const client = {
    query: (sql: string) => {
      log.push(sql);
      if (fail && sql.includes(fail.on)) {
        return Promise.reject(Object.assign(new Error('detalle interno'), { code: fail.code }));
      }
      return Promise.resolve({ rows: [], rowCount: sql.includes('asignacion_conductor') ? 0 : 1 });
    },
  };
  const tx = (work: (c: typeof client) => Promise<unknown>) => work(client);
  return { db: { tx } as unknown as DatabaseService, log };
}

describe('Repositorios del catálogo operativo', () => {
  let context: ReturnType<typeof fixture>;
  const actor = () => context.accreditation.profile('control@rutabol.bo');
  const down = () => Promise.reject(new Error(NOT_SAVED));
  const fares: FareRepository = { add: down };
  const drivers: DriverRepository = { create: down, update: down };

  beforeEach(async () => {
    context = fixture();
    await context.ready;
  });

  afterEach(() => context.close());

  it('si la base no guarda, ni la tarifa ni el chofer cambian', async () => {
    const service = new FaresService(context.memory, context.audit, fares);
    const before = service.current();
    await expect(service.update(actor(), { general: 9, reason: 'nueva tarifa' })).rejects.toThrow(NOT_SAVED);
    expect(service.current()).toEqual(before);

    const control = new ControlService(
      context.memory, context.accreditation, context.audit, context.notifications, undefined, drivers,
    );
    const data = { name: 'Ana Vaca', line: '17', internal: '078', pin: '4321' };
    await expect(control.createDriver(actor(), data)).rejects.toThrow(NOT_SAVED);
    expect(context.memory.users.has('chofer:17-078')).toBe(false);
    await expect(control.updateDriver(actor(), 'chofer:17-045', { name: 'Otro Nombre', active: false }))
      .rejects.toThrow(NOT_SAVED);
    await expect(control.setUserStatus(actor(), 'chofer:17-045', { status: 'suspendido' }))
      .rejects.toThrow(NOT_SAVED);
    expect(context.memory.users.get('chofer:17-045')!.profile).toMatchObject({
      name: 'Carlos Mamani', status: 'activo',
    });
  });

  it('no devuelve detalles de la base y distingue el duplicado', async () => {
    const broken = new PgFareRepository(fakeDb({ on: 'tarifa' }).db);
    await expect(broken.add({ general: 1, escolar: 1, universitario: 1, validFrom: 1 })).rejects.toThrow(NOT_SAVED);
    const duplicated = new PgDriverRepository(fakeDb({ on: 'INSERT INTO rutabol.usuario(', code: '23505' }).db);
    await expect(duplicated.create(profile, secret)).rejects.toThrow('ya están registrados');
  });

  it('crear un chofer sin unidad asignable falla entero; actualizarlo no exige reasignar', async () => {
    const { db, log } = fakeDb();
    await expect(new PgDriverRepository(db).create(profile, secret)).rejects.toThrow('La unidad aún no está registrada');
    log.length = 0;
    await new PgDriverRepository(db).update(profile, secret);
    expect(log.some((sql) => sql.includes('rutabol.conductor('))).toBe(true);
  });

  it('el módulo entrega los repositorios también fuera de MemoryModule', async () => {
    const module = await Test.createTestingModule({
      imports: [MemoryModule],
      providers: [EventsService, ControlService],
    }).useMocker((token) => (token === DatabaseService ? fakeDb().db : undefined)).compile();
    expect(module.get(ControlService)['driverRepository']).toBeInstanceOf(PgDriverRepository);
    expect(module.get(FaresService)['repository']).toBeInstanceOf(PgFareRepository);
    await module.close();
  });

  it('al apagar guarda antes de que se cierre la base', async () => {
    const order: string[] = [];
    class Database {
      onApplicationShutdown() { order.push('cerrar base'); }
    }
    const persistence = new PersistenceService({} as DatabaseService, context.memory);
    persistence.sync = async () => { order.push('guardar'); };
    const module = await Test.createTestingModule({
      providers: [Database, { provide: PersistenceService, useValue: persistence }],
    }).compile();
    persistence.onModuleInit = async () => undefined;
    const app = module.createNestApplication();
    await app.init();
    await app.close();
    expect(order).toEqual(['guardar', 'cerrar base']);
  });
});
