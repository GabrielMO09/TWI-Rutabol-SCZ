import { Injectable, Logger, Optional } from '@nestjs/common';
import type {
  CallHandler, ExecutionContext, NestInterceptor, BeforeApplicationShutdown, OnModuleInit,
} from '@nestjs/common';
import { mergeMap } from 'rxjs';
import { DatabaseService } from '../database/database.service';
import { MemoryService } from '../micros/memory.service';
import type { Profile, Role } from '../micros/models';
import { InstitutionsStore } from '../institutions/institutions.store';
import { StopsStore } from '../stops/stops.store';
import { CatalogStore } from './catalog.store';
import { Journal } from '../shared/journal';
import { PgTransportRegistry } from '../transport/pg-transport.registry';
import { TransportRegistry } from '../transport/transport.registry';
import { CasesStore } from './cases.store';
import { MoneyStore } from './money.store';
import { OperationsStore } from './operations.store';
import { decodeSecret, encodeSecret, LOCKED_HASH, saveUser } from './users';
import { password } from '../micros/input';
import { demoSeed, hashPassword } from '../shared/security';
import { repairEncoding } from './repair-encoding';
import { legacyAccreditations } from '../shared/accreditation.repository';

interface UserRow {
  identificador: string; nombre_completo: string; codigo: string | null; foto: string | null;
  categoria: Profile['category'] | null; password_hash: string; estado: Profile['status'];
  creado_en: Date; rol: Role;
  ci: string | null; correo: string | null; telefono: string | null; acepto_terminos_en: Date | null;
}
interface SessionRow {
  token_hash: string; identificador: string; creada_en: Date; ultimo_uso: Date; expira_en: Date;
}

export { decodeSecret, encodeSecret };

const CONTROL_ID = 'control@rutabol.bo';

/**
 * La memoria es el conjunto de trabajo y PostgreSQL la fuente de verdad para los datos persistidos.
 * SESSION_STORE=memory conserva las sesiones solo en el proceso.
 * Al arrancar se carga desde la BD; después de cada petición que modifica datos se guardan
 * solo las diferencias. shortcut: una sola instancia del backend; con varias habría que leer
 * de la BD en cada petición.
 */
@Injectable()
export class PersistenceService implements OnModuleInit, BeforeApplicationShutdown {
  private readonly logger = new Logger(PersistenceService.name);
  private readonly savedSessions = new Map<string, string>();
  private readonly persistSessions = process.env.SESSION_STORE !== 'memory';
  private readonly catalog: CatalogStore;
  private readonly operations: OperationsStore;
  private readonly money: MoneyStore;
  private readonly cases: CasesStore;
  private timer?: ReturnType<typeof setInterval>;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly db: DatabaseService,
    private readonly memory: MemoryService,
    @Optional() private readonly institutions?: InstitutionsStore,
    @Optional() private readonly stops?: StopsStore,
    @Optional() registry?: TransportRegistry,
    @Optional() private readonly journal?: Journal,
  ) {
    this.catalog = new CatalogStore(db, memory, registry ?? new PgTransportRegistry(db));
    this.operations = new OperationsStore(db, memory);
    this.money = new MoneyStore(db, memory);
    this.cases = new CasesStore(db, memory);
  }

  async onModuleInit() {
    await this.hydrate();
    // Cambios que no vienen de una petición (recargas que se confirman solas, etc.).
    this.timer = setInterval(() => void this.sync(), 10000);
    this.timer.unref();
  }

  // Antes del apagado: DatabaseService cierra las conexiones recién en onApplicationShutdown.
  async beforeApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
    await this.sync();
  }

  async hydrate() {
    // Antes de cargar la memoria, para que no conserve los textos dañados.
    await this.step('los textos mal codificados', async () => {
      const repaired = await repairEncoding(this.db);
      if (repaired) this.logger.log(`Textos reparados: ${repaired}.`);
    });
    const users = await this.db.query<UserRow>(
      `SELECT u.identificador,u.nombre_completo,u.codigo,u.foto,u.categoria,u.password_hash,
              u.estado,u.creado_en,u.ci,u.correo,u.telefono,u.acepto_terminos_en,r.nombre AS rol
         FROM rutabol.usuario u
         JOIN rutabol.usuario_rol ur ON ur.id_usuario=u.id_usuario
         JOIN rutabol.rol r ON r.id_rol=ur.id_rol`,
    );
    for (const row of users.rows) this.load(row);
    if (this.persistSessions) await this.hydrateSessions();
    const storedUsers = new Set(users.rows.map((row) => row.identificador));
    await this.catalog.hydrate();
    await this.stops?.hydrate();
    await this.institutions?.hydrate();
    await this.operations.hydrate();
    await this.money.hydrate();
    await this.cases.hydrate();
    // Las cuentas de demostración que falten: el resto ya se guarda al crearse.
    await this.step('las cuentas iniciales', () => this.seedUsers(storedUsers));
    const controlHash = users.rows.find((row) => row.identificador === CONTROL_ID)?.password_hash;
    await this.step('la cuenta de control', () => this.bootstrapControl(controlHash));
    await this.sync();
    await this.step('las tarifas y choferes iniciales', () => this.catalog.seed());
    // Con el repositorio como único escritor, aquí solo se guardan las de demostración que falten.
    if (!legacyAccreditations()) await this.step('las acreditaciones', () => this.cases.runAccreditations());
    this.logger.log(`Usuarios cargados: ${this.memory.users.size}.`);
  }

  /** Da al control su clave desde CONTROL_PASSWORD solo si no tiene una propia; nunca la sobrescribe. */
  private async bootstrapControl(storedHash?: string) {
    if (storedHash && storedHash !== LOCKED_HASH) return;
    const value = process.env.CONTROL_PASSWORD;
    const existing = this.memory.users.get(CONTROL_ID);
    if (!value) {
      if (!demoSeed()) {
        this.logger.warn('El control no tiene contraseña: define CONTROL_PASSWORD en .env.');
      }
      return;
    }
    const profile: Profile = existing?.profile ??
      { userId: CONTROL_ID, role: 'control', name: 'Centro de Control', status: 'activo' };
    const secret = await hashPassword(password(value));
    await this.db.tx((client) => saveUser(client, CONTROL_ID, profile, secret));
    if (existing) existing.secret = Promise.resolve(secret);
    else this.memory.addUser(profile, secret);
  }

  private async hydrateSessions() {
    const sessions = await this.db.query<SessionRow>(
      `SELECT s.token_hash,u.identificador,s.creada_en,s.ultimo_uso,s.expira_en
         FROM rutabol.sesion s JOIN rutabol.usuario u ON u.id_usuario=s.id_usuario
        WHERE s.revocada_en IS NULL AND s.expira_en>now()`,
    );
    for (const row of sessions.rows) {
      if (!this.memory.users.has(row.identificador)) continue;
      const session = {
        id: row.token_hash.slice(0, 16), userId: row.identificador,
        createdAt: row.creada_en.getTime(), lastSeenAt: row.ultimo_uso.getTime(),
        expiresAt: row.expira_en.getTime(),
      };
      this.memory.sessions.set(row.token_hash, session);
      this.savedSessions.set(row.token_hash, this.sessionPrint(session));
    }
  }

  /** Aplica una fila de la BD sobre la memoria (la BD manda sobre los datos de demostración). */
  private load(row: UserRow) {
    const secret = decodeSecret(row.password_hash);
    const identity = {
      ci: row.ci ?? undefined,
      email: row.correo?.toLowerCase(),
      phone: row.telefono ?? undefined,
      acceptedTermsAt: row.acepto_terminos_en?.getTime(),
    };
    const existing = this.memory.users.get(row.identificador);
    if (existing) {
      Object.assign(existing.profile, {
        ...identity,
        name: row.nombre_completo, status: row.estado, photo: row.foto ?? undefined,
      });
      // Cuenta bloqueada en la BD: con la demo activa conserva la clave de demostración.
      if (row.password_hash !== LOCKED_HASH) existing.secret = Promise.resolve(secret);
      existing.createdAt = row.creado_en.getTime();
      return;
    }
    const profile: Profile = {
      ...identity,
      userId: row.identificador, role: row.rol, name: row.nombre_completo, status: row.estado,
      ...(row.categoria ? { category: row.categoria } : {}),
      ...(row.foto ? { photo: row.foto } : {}),
    };
    if (row.rol === 'chofer' && row.codigo) {
      const [line, internal] = row.codigo.split('-');
      Object.assign(profile, { busId: row.codigo, line, internal });
    } else if (row.codigo) {
      profile.code = row.codigo;
    }
    this.memory.addUser(profile, secret).createdAt = row.creado_en.getTime();
  }

  // El último uso se redondea al minuto para no escribir en la BD en cada petición.
  private sessionPrint(session: { expiresAt: number; lastSeenAt: number }) {
    return `${session.expiresAt}|${Math.floor(session.lastSeenAt / 60000)}`;
  }

  /** Guarda en PostgreSQL lo que cambió desde la última vez. Los errores se registran y se reintentan. */
  sync(): Promise<void> {
    this.queue = this.queue.then(() => this.runAll());
    return this.queue;
  }

  /** Cada paso aislado: si uno falla se registra y se reintenta. */
  private async step(name: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.error(`No se pudo guardar ${name} en PostgreSQL: ${error instanceof Error ? error.message : error}`);
    }
  }

  private async runAll() {
    await this.step('el último uso de las sesiones', () => this.run());
    // Cada paso reintenta por su cuenta: que uno falle no deja sin guardar a los demás.
    await this.step('el catálogo', () => this.catalog.run());
    if (this.stops) {
      const stops = this.stops;
      await this.step('las paradas', () => stops.run());
    }
    await this.step('la operación', () => this.operations.run());
    await this.step('el dinero (tarjetas y pasajes)', () => this.money.runMoney());
    // Reintenta la auditoría y los avisos que hayan quedado en cola.
    await this.journal?.flush();
    if (legacyAccreditations()) await this.step('las acreditaciones', () => this.cases.runAccreditations());
  }

  private async seedUsers(stored: Set<string>) {
    const missing = [...this.memory.users].filter(([id]) => !stored.has(id));
    if (!missing.length) return;
    await this.db.tx(async (client) => {
      for (const [id, user] of missing) await saveUser(client, id, user.profile, await user.secret);
    });
  }

  /** Las sesiones se abren y revocan en UserRepository; aquí solo se actualiza su último uso. */
  private async run() {
    if (!this.persistSessions) return;
    for (const key of this.savedSessions.keys()) {
      if (!this.memory.sessions.has(key)) this.savedSessions.delete(key);
    }
    const changed = [...this.memory.sessions].flatMap(([key, session]) => {
      const print = this.sessionPrint(session);
      return this.savedSessions.get(key) === print ? [] : [[key, session, print] as const];
    });
    if (!changed.length) return;
    await this.db.tx(async (client) => {
      for (const [key, session] of changed) {
        await client.query(
          `UPDATE rutabol.sesion SET ultimo_uso=to_timestamp($2/1000.0),expira_en=to_timestamp($3/1000.0)
            WHERE token_hash=$1 AND revocada_en IS NULL`,
          [key, session.lastSeenAt, session.expiresAt],
        );
      }
    });
    for (const [key, , print] of changed) this.savedSessions.set(key, print);
  }
}

/** Tras cada petición que modifica datos (POST/PATCH/PUT/DELETE) guarda los cambios antes de responder. */
@Injectable()
export class PersistInterceptor implements NestInterceptor {
  constructor(private readonly persistence: PersistenceService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const method: string = context.switchToHttp().getRequest().method;
    if (method === 'GET' || method === 'HEAD') return next.handle();
    return next.handle().pipe(mergeMap(async (value) => {
      await this.persistence.sync();
      return value;
    }));
  }
}
