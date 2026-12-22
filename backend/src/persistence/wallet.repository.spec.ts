import { Test } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import type { Wallet } from '../micros/models';
import type { WalletRepository } from '../shared/wallet.repository';
import { WalletService } from '../shared/wallet.service';
import { fixture } from '../test-support';
import { PgWalletRepository } from './pg-wallet.repository';
import { NOT_SAVED } from './write';

describe('Dinero: primero la base', () => {
  let context: ReturnType<typeof fixture>;
  let down: boolean;
  let saved: string[];
  let wallets: WalletService;
  const save = (what: string) => () => {
    if (down) return Promise.reject(new Error(NOT_SAVED));
    saved.push(what);
    return Promise.resolve();
  };

  beforeEach(async () => {
    context = fixture();
    await context.ready;
    down = false;
    saved = [];
    const repository: WalletRepository = {
      saveCard: save('tarjeta'), saveMovement: save('movimiento'), resolveRecharge: save('recarga'),
    };
    wallets = new WalletService(context.memory, context.audit, context.notifications, repository);
  });

  afterEach(() => {
    jest.useRealTimers();
    wallets.onModuleDestroy();
    context.close();
  });

  const snapshot = () => JSON.stringify([context.wallet.get('7654321'), context.memory.recharges.get('7654321')]);

  it('si la base falla no cambia saldo, tarjeta ni recargas', async () => {
    const before = snapshot();
    const actor = context.accreditation.profile('control@rutabol.bo');
    down = true;
    await expect(wallets.debitFare('7654321', 1, 'T-1')).rejects.toThrow(NOT_SAVED);
    await expect(wallets.setBlocked('7654321', true)).rejects.toThrow(NOT_SAVED);
    await expect(wallets.linkPhysical('7654321', { cardNumber: '1234567890123456' })).rejects.toThrow(NOT_SAVED);
    await expect(wallets.adjust(actor, { userId: '7654321', amount: 5, reason: 'Corrección.' }))
      .rejects.toThrow(NOT_SAVED);
    await expect(wallets.recharge('7654321', { amount: 10, method: 'qr', idempotencyKey: 'r-1' }))
      .rejects.toThrow(NOT_SAVED);
    expect(snapshot()).toBe(before);
  });

  it('una recarga que no se puede confirmar queda pendiente y se reintenta', async () => {
    jest.useFakeTimers();
    await wallets.recharge('7654321', { amount: 10, method: 'qr', idempotencyKey: 'r-2' });
    down = true;
    await jest.advanceTimersByTimeAsync(2000);
    expect(wallets.recharges('7654321')[0].status).toBe('pendiente');
    expect(wallets.get('7654321').balance).toBe(30);
    down = false;
    await jest.advanceTimersByTimeAsync(10_000);
    expect(wallets.recharges('7654321')[0].status).toBe('confirmada');
    expect(wallets.get('7654321').balance).toBe(40);
    expect(saved).toEqual(['movimiento', 'recarga']);
  });

  it('dos cobros a la vez no gastan el mismo saldo', async () => {
    const pay = (ref: string) => wallets.exclusive(() => wallets.debitFare('7654321', 20, ref));
    const results = await Promise.allSettled([pay('T-1'), pay('T-2')]);
    expect(results.map((item) => item.status)).toEqual(['fulfilled', 'rejected']);
    expect(wallets.get('7654321').balance).toBe(10);
  });

  it('el cobro y el pasaje van juntos, y la tarjeta nueva se crea con su saldo previo', async () => {
    const log: string[] = [];
    let transactions = 0;
    const client = { query: (sql: string) => { log.push(sql); return Promise.resolve({ rows: [], rowCount: 1 }); } };
    const db = { tx: (work: (c: typeof client) => unknown) => { transactions += 1; return work(client); } };
    const wallet: Wallet = { cardNumber: 'CRD-1', balance: 30, status: 'activa', movements: [] };
    await new PgWalletRepository(db as unknown as DatabaseService).saveMovement(
      '7654321', wallet,
      { id: 'MOV-1', at: 1, type: 'pasaje', amount: -1, status: 'confirmado', ref: 'T-1', balanceAfter: 29 },
      { ticket: {
        id: 'T-1', busId: '17-045', line: '17', internal: '045', fare: 1, category: 'general', fareReason: '',
        method: 'Credicard', at: 1, status: 'pagado', receiptNo: 'R-1',
      } },
    );
    expect(transactions).toBe(1);
    expect(log.filter((sql) => sql.includes('registrar_movimiento'))).toHaveLength(2); // apertura y cobro
    expect(log.at(-1)).toContain('registrar_ticket');
  });

  it('el módulo entrega el repositorio a la billetera y al abordaje', async () => {
    const module = await Test.createTestingModule({ imports: [MemoryModule] })
      .useMocker((token) => (token === DatabaseService ? { tx: () => Promise.resolve() } : undefined)).compile();
    expect(module.get(WalletService)['repository']).toBeInstanceOf(PgWalletRepository);
    await module.close();
  });
});
