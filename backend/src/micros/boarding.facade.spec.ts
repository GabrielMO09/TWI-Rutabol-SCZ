import { fixture } from '../test-support';
import { fareStrategy } from '../shared/fare.strategies';

describe('Abordaje: Facade y Strategy de tarifas', () => {
  let context: ReturnType<typeof fixture>;
  let passenger: string;
  let other: string;
  let driver: string;

  beforeEach(async () => {
    context = fixture();
    await context.ready;
    const login = async (id: string) => `Bearer ${(await context.auth.loginPassenger({ id, password: '123456' })).token}`;
    passenger = await login('estudiante@upds.edu.bo');
    other = await login('7654321');
    driver = `Bearer ${(await context.auth.loginDriver({ line: '17', internal: '045', pin: '1234' })).token}`;
    context.memory.reqs.length = 0; // las solicitudes de demostración aparecen al entrar el chofer
  });

  afterEach(() => context.close());

  const buy = (token: string, key: string) => context.micros.createTicket({ busId: '17-045', idempotencyKey: key }, token);

  it('la tarifa preferencial exige acreditación de su categoría y usa el precio vigente', async () => {
    const school = fareStrategy('escolar', context.fares);
    expect([school.allows(undefined), school.allows('universitario'), school.allows('escolar')])
      .toEqual([false, false, true]);
    expect(fareStrategy('general', context.fares).allows(undefined)).toBe(true);
    const actor = context.accreditation.profile('control@rutabol.bo');
    await context.fares.update(actor, { escolar: 2.5, reason: 'Nueva tarifa.' });
    expect(school.price()).toBe(2.5);
  });

  it('dos pasajeros no pueden pagar el último asiento', async () => {
    context.memory.buses[0].occupancy = 24;
    const results = await Promise.allSettled([buy(passenger, 'a'), buy(other, 'b')]);
    expect(results.map((item) => item.status)).toEqual(['fulfilled', 'rejected']);
    expect(context.memory.tickets).toHaveLength(1);
  });

  it('una venta en efectivo no ocupa el asiento de un pago que se está guardando', async () => {
    context.memory.buses[0].occupancy = 24;
    const paying = buy(passenger, 'a');
    let cash: unknown;
    const debit = context.wallet.debitFare.bind(context.wallet);
    context.wallet.debitFare = (...args) => {
      try {
        context.ops.cash('17-045', { category: 'general' }, driver);
      } catch (error) {
        cash = error;
      }
      return debit(...args);
    };
    await paying;
    expect(String(cash)).toContain('La unidad está llena');
    expect(context.memory.pendingSeats('17-045')).toBe(1);
  });

  const requestOf = (ticketId: string) => context.memory.reqs.find((item) => item.ticketId === ticketId)!.id;

  it('rechazar devuelve el importe una sola vez, con aviso y auditoría; aceptar no devuelve', async () => {
    const balance = () => context.wallet.get('estudiante@upds.edu.bo').balance;
    const before = balance();
    const accepted = await buy(passenger, 'aceptado');
    await context.micros.decide(requestOf(accepted.id), { accept: true }, driver);
    expect(balance()).toBe(before - accepted.fare);
    const rejected = await buy(passenger, 'rechazado');
    const id = requestOf(rejected.id);
    const results = await Promise.allSettled([
      context.micros.decide(id, { accept: false }, driver), context.micros.decide(id, { accept: false }, driver),
    ]);
    expect(results.map((item) => item.status)).toEqual(['fulfilled', 'rejected']);
    expect(balance()).toBe(before - accepted.fare);
    expect(context.memory.notifications.get('estudiante@upds.edu.bo')!.filter((n) => n.kind === 'devolucion'))
      .toHaveLength(1);
    expect(context.memory.audit.some((entry) => entry.action === 'abordaje.rechazar')).toBe(true);
  });

  it('si la devolución no se puede guardar, el abordaje sigue pendiente', async () => {
    const ticket = await buy(passenger, 'pendiente');
    const balance = context.wallet.get('estudiante@upds.edu.bo').balance;
    context.wallet.refundFare = () => Promise.reject(new Error('sin base'));
    await expect(context.micros.decide(requestOf(ticket.id), { accept: false }, driver)).rejects.toThrow('sin base');
    expect(context.micros.myTickets(passenger)[0].status).toBe('pagado');
    expect(requestOf(ticket.id)).toBeDefined();
    expect(context.wallet.get('estudiante@upds.edu.bo').balance).toBe(balance);
  });

  it('la misma solicitud repetida a la vez cobra una sola vez, y un cobro fallido libera el asiento', async () => {
    const [first, second] = await Promise.all([buy(passenger, 'doble'), buy(passenger, 'doble')]);
    expect(second.id).toBe(first.id);
    expect(context.wallet.get('estudiante@upds.edu.bo').movements).toHaveLength(1);
    context.memory.wallets.get('7654321')!.balance = 0;
    await expect(buy(other, 'sin-saldo')).rejects.toThrow('Saldo insuficiente');
    expect(context.memory.pendingSeats('17-045')).toBe(1);
  });
});
