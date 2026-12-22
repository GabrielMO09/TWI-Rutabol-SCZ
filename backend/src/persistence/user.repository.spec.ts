import { Test } from '@nestjs/testing';
import { AuthService } from '../auth/auth.service';
import { ControlService } from '../control/control.service';
import { DatabaseService } from '../database/database.service';
import { MemoryModule } from '../micros/memory.module';
import { ACCOUNT_CONFLICT } from '../shared/accreditation.repository';
import { EventsService } from '../shared/events.service';
import type { UserRepository } from '../shared/user.repository';
import { fixture } from '../test-support';
import { PgUserRepository } from './pg-user.repository';
import { NOT_SAVED } from './write';

const general = {
  acceptTerms: true, name: 'Ana Vaca', category: 'general', ci: '8123456', email: 'ana@example.com',
  phone: '70000000', photo: 'data:image/png;base64,iVBORw0KGgo=', password: 'clave-segura-9',
  passwordConfirmation: 'clave-segura-9',
};

describe('UserRepository', () => {
  let context: ReturnType<typeof fixture>;
  let failing: Set<string>;
  let auth: AuthService;
  let control: ControlService;
  const passenger = { id: '7654321', password: '123456' };

  beforeEach(async () => {
    context = fixture();
    await context.ready;
    failing = new Set();
    const step = (name: string) => () =>
      failing.has(name) ? Promise.reject(new Error(NOT_SAVED)) : Promise.resolve();
    const users: UserRepository = {
      create: step('create'), update: step('update'), openSession: step('open'), revokeSession: step('revoke'),
    };
    auth = new AuthService(context.memory, context.accreditation, context.audit, context.facade, users);
    control = new ControlService(
      context.memory, context.accreditation, context.audit, context.notifications, undefined, undefined, users,
    );
  });

  afterEach(() => context.close());

  it('sin guardar no hay sesión, y la sesión sigue si no se pudo revocar', async () => {
    failing.add('open');
    await expect(auth.loginPassenger(passenger)).rejects.toThrow(NOT_SAVED);
    expect(context.memory.sessions.size).toBe(0);
    failing.clear();
    const bearer = `Bearer ${(await auth.loginPassenger(passenger)).token}`;
    failing = new Set(['revoke', 'open']);
    await expect(auth.logout(bearer)).rejects.toThrow(NOT_SAVED);
    await expect(auth.refresh(bearer)).rejects.toThrow(NOT_SAVED);
    expect(auth.resolve(bearer).userId).toBe('7654321');
  });

  it('sin guardar no cambian la contraseña, el perfil ni el estado; el código de recuperación sigue válido', async () => {
    const bearer = `Bearer ${(await auth.loginPassenger(passenger)).token}`;
    const actor = context.accreditation.profile('control@rutabol.bo');
    const recovery = auth.recoveryRequest({ id: passenger.id });
    failing.add('update');
    const confirm = { id: passenger.id, code: recovery.devCode, newPassword: 'nueva123' };
    await expect(auth.recoveryConfirm(confirm)).rejects.toThrow(NOT_SAVED);
    await expect(auth.changePassword({ current: '123456', next: 'nueva123' }, bearer)).rejects.toThrow(NOT_SAVED);
    await expect(auth.updateProfile({ name: 'Otro Nombre' }, bearer)).rejects.toThrow(NOT_SAVED);
    await expect(control.setUserStatus(actor, passenger.id, { status: 'suspendido' })).rejects.toThrow(NOT_SAVED);
    expect(auth.resolve(bearer)).toMatchObject({ status: 'activo', name: 'Pasajero General' });
    failing.clear();
    await expect(auth.recoveryConfirm(confirm)).resolves.toEqual({ ok: true });
  });

  it('registro: sin guardar no hay cuenta; si falla solo la sesión, la cuenta ya sirve', async () => {
    failing.add('create');
    await expect(auth.register(general)).rejects.toThrow(NOT_SAVED);
    expect(context.memory.users.has('8123456')).toBe(false);
    failing = new Set(['open']);
    await expect(auth.register(general)).rejects.toThrow(NOT_SAVED);
    failing.clear();
    await expect(auth.loginPassenger({ id: '8123456', password: general.password })).resolves.toHaveProperty('token');
    await expect(auth.register(general)).rejects.toThrow(ACCOUNT_CONFLICT);
  });

  it('un login que coincide con un cambio de contraseña no deja sesión viva', async () => {
    const user = context.memory.users.get(passenger.id)!;
    const slow: UserRepository = {
      create: async () => undefined, update: async () => undefined, revokeSession: async () => undefined,
      openSession: async () => { user.secret = Promise.resolve({ salt: 'x', hash: Buffer.alloc(64) }); },
    };
    const racing = new AuthService(context.memory, context.accreditation, context.audit, context.facade, slow);
    await expect(racing.loginPassenger(passenger)).rejects.toThrow('incorrectos');
    expect(context.memory.sessions.size).toBe(0);
  });

  it('el módulo entrega el repositorio fuera de MemoryModule; SESSION_STORE=memory no escribe sesiones', async () => {
    const tx = jest.fn();
    const db = { tx } as unknown as DatabaseService;
    const module = await Test.createTestingModule({ imports: [MemoryModule], providers: [EventsService, AuthService, ControlService] })
      .useMocker((token) => (token === DatabaseService ? db : undefined)).compile();
    expect(module.get(AuthService)['users']).toBeInstanceOf(PgUserRepository);
    expect(module.get(ControlService)['userRepository']).toBeInstanceOf(PgUserRepository);
    await module.close();
    process.env.SESSION_STORE = 'memory';
    const repository = new PgUserRepository(db);
    delete process.env.SESSION_STORE;
    await repository.openSession('k', { id: 'k', userId: 'u', createdAt: 1, lastSeenAt: 1, expiresAt: 2 });
    await repository.revokeSession('k');
    expect(tx).not.toHaveBeenCalled();
  });
});
