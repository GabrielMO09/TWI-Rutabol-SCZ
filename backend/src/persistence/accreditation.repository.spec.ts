import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Db, DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import type { Accreditation, Profile } from '../micros/models';
import { HttpAcademicGateway } from '../shared/academic.gateway';
import { AccreditationFacade } from '../shared/accreditation.facade';
import { AccreditationService } from '../shared/accreditation.service';
import { AccreditationRepository, MemoryAccreditationRepository } from '../shared/accreditation.repository';
import type { NewAccount } from '../shared/accreditation.repository';
import { fixture } from '../test-support';
import { PgAccreditationRepository } from './pg-accreditation.repository';

/**
 * El mismo contrato contra los dos adaptadores. El de PostgreSQL solo corre si ACCREDITATION_TEST_DB
 * nombra una base DESECHABLE (copia de rutabol_scz): escribe filas en ella.
 */
const testDb = process.env.ACCREDITATION_TEST_DB;
let pool: Db | undefined;
const pg = () => {
  pool ??= new Db('prueba', {
    database: testDb!, user: process.env.DB_APP_USER!, password: process.env.DB_APP_PASSWORD!,
  }, () => undefined);
  return new PgAccreditationRepository(pool);
};
afterAll(() => pool?.end());

let sequence = 0;
/** Cuenta y solicitud únicas en cada llamada, también entre ejecuciones. */
function student(): { item: Accreditation; account: NewAccount } {
  const key = `${Date.now()}${sequence += 1}`;
  const userId = `t${key}@prueba.edu.bo`;
  const profile: Profile = {
    userId, role: 'pasajero', name: 'Estudiante Ficticio', category: 'universitario', code: userId,
    status: 'activo', ci: key.slice(-10), email: userId,
  };
  return {
    account: { profile, secret: { salt: 'salt', hash: Buffer.from('hash') } },
    item: {
      id: `T-${key}`, userId, type: 'universitario', institution: 'Universidad de prueba', code: userId,
      institutionalCode: `M${key}`, status: 'pendiente', emailVerified: false, requestedAt: Date.now(),
    },
  };
}

const adapters: [string, () => AccreditationRepository][] = [['memoria', () => new MemoryAccreditationRepository()]];
if (testDb) adapters.push(['PostgreSQL', pg]);

describe.each(adapters)('AccreditationRepository (%s)', (_name, create) => {
  let repository: AccreditationRepository;
  const stored = async (userId: string) => (await repository.findLatest()).find((item) => item.userId === userId);

  beforeAll(() => { repository = create(); });

  it('crea cuenta y solicitud, y la recupera igual', async () => {
    const { item, account } = student();
    await repository.create(item, account);
    expect(await stored(item.userId)).toEqual(item);
  });

  it('una solicitud nueva reemplaza a la abierta', async () => {
    const { item, account } = student();
    await repository.create(item, account);
    await repository.create({ ...item, id: `${item.id}-2`, requestedAt: item.requestedAt + 1000 });
    expect((await stored(item.userId))?.id).toBe(`${item.id}-2`);
    await expect(repository.update({ ...item, status: 'rechazada', decidedAt: Date.now() }, item))
      .rejects.toMatchObject({ status: 409 });
  });

  it('guarda confirmación y decisión', async () => {
    const { item, account } = student();
    await repository.create(item, account);
    const confirmed = { ...item, emailVerified: true };
    await repository.update(confirmed, item);
    const now = Date.now();
    const approved: Accreditation = {
      ...confirmed, status: 'aprobada', note: 'Correcto.', decidedAt: now, validUntil: now + 86_400_000,
    };
    await repository.update(approved, confirmed);
    expect(await stored(item.userId)).toEqual(approved);
  });

  it('de dos decisiones simultáneas solo gana una', async () => {
    const { item, account } = student();
    await repository.create(item, account);
    const results = await Promise.allSettled((['observada', 'rechazada'] as const).map(
      (status) => repository.update({ ...item, status, decidedAt: Date.now() }, item),
    ));
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('una cuenta repetida responde 409 y no guarda la solicitud', async () => {
    const { item, account } = student();
    await repository.create(item, account);
    await expect(repository.create({ ...item, id: `${item.id}-2` }, account)).rejects.toMatchObject({ status: 409 });
    expect((await stored(item.userId))?.id).toBe(item.id);
  });
});

(testDb ? describe : describe.skip)('PostgreSQL: todo o nada', () => {
  it('si la solicitud falla, tampoco queda la cuenta', async () => {
    const { item, account } = student();
    // La base no permite aprobar a un universitario sin correo verificado: falla después de crear la cuenta.
    await expect(pg().create({ ...item, status: 'aprobada', decidedAt: Date.now() }, account)).rejects.toThrow();
    const users = await pool!.query('SELECT 1 FROM rutabol.usuario WHERE identificador=$1', [item.userId]);
    expect(users.rowCount).toBe(0);
  });
});

@Global()
@Module({ providers: [{ provide: DatabaseService, useValue: {} }], exports: [DatabaseService] })
class FakeDatabaseModule {}

describe('Inyección del repositorio', () => {
  afterEach(() => { delete process.env.ACCREDITATION_STORE; });

  it.each([[undefined, PgAccreditationRepository], ['legacy', null]])(
    'ACCREDITATION_STORE=%s', async (store, expected) => {
      if (store) process.env.ACCREDITATION_STORE = store;
      const module = await Test.createTestingModule({ imports: [FakeDatabaseModule, MemoryModule] }).compile();
      const repository = module.get(AccreditationService)['repository'];
      if (expected) expect(repository).toBeInstanceOf(expected);
      else expect(repository).toBeNull();
      await module.close();
    },
  );
});

describe('Inyección del gateway', () => {
  afterEach(() => { delete process.env.GATEWAY_URL; });

  it('la fachada recibe el cliente solo si hay GATEWAY_URL', async () => {
    for (const url of [undefined, 'http://127.0.0.1:3010']) {
      if (url) process.env.GATEWAY_URL = url;
      const module = await Test.createTestingModule({ imports: [FakeDatabaseModule, MemoryModule] }).compile();
      const gateway = module.get(AccreditationFacade)['gateway'];
      if (url) expect(gateway).toBeInstanceOf(HttpAcademicGateway);
      else expect(gateway).toBeFalsy();
      await module.close();
    }
  });
});

describe('AccreditationService con repositorio', () => {
  let context: ReturnType<typeof fixture>;
  let repository: MemoryAccreditationRepository;
  let service: AccreditationService;
  let actor: Profile;
  const userId = 'lucia.vaca@upds.edu.bo';
  const input = { institution: 'UPDS', code: userId, institutionalCode: 'MAT-101' };

  beforeEach(async () => {
    context = fixture();
    await context.ready;
    repository = new MemoryAccreditationRepository();
    service = new AccreditationService(
      context.memory, context.audit, context.notifications, context.institutions, repository,
    );
    actor = service.profile('control@rutabol.bo');
  });

  afterEach(() => context.close());

  it('si guardar falla, la memoria no cambia y la petición falla', async () => {
    const before = service.get(userId);
    jest.spyOn(repository, 'create').mockRejectedValueOnce(new Error('sin base'));
    await expect(service.request(userId, input)).rejects.toThrow('sin base');
    expect(service.get(userId)).toEqual(before);

    const { accreditation } = await service.request(userId, input);
    jest.spyOn(repository, 'update').mockRejectedValueOnce(new Error('sin base'));
    await expect(service.decision(actor, accreditation.id, { status: 'rechazada' })).rejects.toThrow('sin base');
    expect(service.get(userId)?.status).toBe('pendiente');
    expect(context.memory.notifications.get(userId) ?? []).toHaveLength(0);
  });
});
