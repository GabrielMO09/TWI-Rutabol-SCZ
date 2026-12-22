import { Test } from '@nestjs/testing';
import { ClaimsService } from '../claims/claims.service';
import { DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import type { ClaimRepository, Credit } from '../shared/claim.repository';
import { AuditService } from '../shared/audit.service';
import { EventsService } from '../shared/events.service';
import { NotificationsService } from '../shared/notifications.service';
import { WalletService } from '../shared/wallet.service';
import { fixture } from '../test-support';
import { PgClaimRepository } from './pg-claim.repository';
import { PgJournal } from './pg-journal';
import { NOT_SAVED } from './write';

/** Base falsa que puede caerse y volver. */
function fakeDb() {
  const state = { down: false, log: [] as string[] };
  const client = {
    query: (sql: string) => {
      state.log.push(sql);
      return Promise.resolve({ rows: [{ n: 0 }], rowCount: 1 });
    },
  };
  const tx = (work: (c: typeof client) => Promise<unknown>) =>
    state.down ? Promise.reject(new Error('sin conexión')) : work(client);
  return { db: { tx } as unknown as DatabaseService, state };
}
const count = (log: string[], fragment: string) => log.filter((sql) => sql.includes(fragment)).length;

describe('Reclamos, avisos y auditoría', () => {
  let context: ReturnType<typeof fixture>;
  const passenger = () => context.accreditation.profile('7654321');
  const control = () => context.accreditation.profile('control@rutabol.bo');
  const data = () => ({ line: '17', internal: '045', tripAt: Date.now() - 1000, description: 'No paró en la parada.' });

  beforeEach(async () => {
    context = fixture();
    await context.ready;
  });

  afterEach(() => context.close());

  it('sin guardar no hay reclamo ni devolución; el importe va a centavos', async () => {
    let fail = true;
    const credits: (Credit | undefined)[] = [];
    const repository: ClaimRepository = {
      save: (_claim, credit) => {
        if (fail) return Promise.reject(new Error(NOT_SAVED));
        credits.push(credit);
        return Promise.resolve();
      },
    };
    const service = new ClaimsService(context.memory, context.wallet, context.audit, context.notifications, repository);
    await expect(service.create(passenger(), data())).rejects.toThrow(NOT_SAVED);
    expect(context.memory.claims).toHaveLength(0);
    fail = false;
    const claim = await service.create(passenger(), data());
    const before = context.wallet.get('7654321').balance;
    fail = true;
    const solve = (refund: number) => service.update(control(), claim.id, { status: 'resuelto', response: 'ok', refund });
    await expect(solve(5.1)).rejects.toThrow(NOT_SAVED);
    expect(context.wallet.get('7654321').balance).toBe(before);
    expect(context.memory.claims[0].status).toBe('recibido');
    fail = false;
    await solve(5.1);
    await solve(5.3);
    expect(credits.at(-1)).toEqual({ ref: `reclamo:${claim.id}:5.3`, amount: 0.2 });
    expect(context.wallet.get('7654321').movements.at(-1)!.amount).toBe(0.2);
  });

  it('reclamo, seguimiento y devolución van en la misma transacción', async () => {
    const { db, state } = fakeDb();
    const at = Date.now();
    await new PgClaimRepository(db).save({
      id: 'CL-1', userId: '7654321', name: 'x', line: '17', internal: '045', tripAt: at, description: 'd',
      status: 'resuelto', at, updatedAt: at, refund: 2, history: [{ at, status: 'resuelto', by: 'c' }],
    }, { ref: 'r', amount: 2 });
    expect(count(state.log, 'seguimiento_reclamo(')).toBe(1);
    expect(count(state.log, 'registrar_movimiento')).toBe(1);
  });

  it('auditoría y avisos no fallan con la base caída y se escriben cuando vuelve', async () => {
    const { db, state } = fakeDb();
    const journal = new PgJournal(db);
    const audit = new AuditService(context.memory, journal);
    const notifications = new NotificationsService(context.memory, journal);
    state.down = true;
    audit.log(control(), 'prueba.auditar', 'x', 'ok', 'd');
    notifications.push('7654321', 'saldo', 'Aviso', 'm');
    await journal.flush();
    await expect(notifications.readAll('7654321')).rejects.toThrow(NOT_SAVED);
    expect(context.memory.notifications.get('7654321')![0].read).toBe(false);
    state.down = false;
    await notifications.readAll('7654321');
    expect(count(state.log, 'INSERT INTO rutabol.auditoria')).toBe(1);
    expect(count(state.log, 'INSERT INTO rutabol.notificacion')).toBe(1);
    expect(state.log.at(-1)).toContain('SET leida=true');
    expect(context.memory.notifications.get('7654321')![0].read).toBe(true);
    state.log.length = 0;
    await journal.flush();
    expect(state.log).toHaveLength(0);
  });

  it('el módulo entrega repositorio y bitácora a quienes están fuera de él', async () => {
    const module = await Test.createTestingModule({
      imports: [MemoryModule], providers: [EventsService, ClaimsService],
    }).useMocker((token) => (token === DatabaseService ? fakeDb().db : undefined)).compile();
    expect(module.get(ClaimsService)['repository']).toBeInstanceOf(PgClaimRepository);
    expect(module.get(AuditService)['journal']).toBeInstanceOf(PgJournal);
    expect(module.get(NotificationsService)['journal']).toBeInstanceOf(PgJournal);
    expect(module.get(WalletService)).toBeDefined();
    await module.close();
  });
});
