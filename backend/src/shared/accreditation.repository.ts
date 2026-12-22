import { ConflictException } from '@nestjs/common';
import type { Accreditation, Profile, Secret } from '../micros/models';

export const ACCOUNT_CONFLICT = 'Ya existe una cuenta con esos datos de identificación.';
export const CHANGED = 'La acreditación cambió mientras la editabas. Recarga e inténtalo de nuevo.';

/** Cuenta que se crea junto con su primera solicitud. */
export type NewAccount = { profile: Profile; secret: Secret };
/** Estado que tenía la solicitud cuando se decidió cambiarla. */
export type Previous = Pick<Accreditation, 'status' | 'emailVerified'>;

/** `ACCREDITATION_STORE=legacy` devuelve la escritura a la sincronización anterior. */
export const legacyAccreditations = () => process.env.ACCREDITATION_STORE === 'legacy';

/** Patrón Repository: el dominio no sabe dónde se guardan las acreditaciones. */
export abstract class AccreditationRepository {
  /** La solicitud más reciente de cada estudiante. */
  abstract findLatest(): Promise<Accreditation[]>;
  /** Solicitud nueva: reemplaza a la abierta. Con `account` crea también la cuenta: todo o nada. */
  abstract create(item: Accreditation, account?: NewAccount): Promise<void>;
  /** Guarda una confirmación o decisión solo si nadie cambió la solicitud; si no, 409. */
  abstract update(item: Accreditation, previous: Previous): Promise<void>;
}

/** Adaptador en memoria, para pruebas. */
export class MemoryAccreditationRepository extends AccreditationRepository {
  private readonly latest = new Map<string, Accreditation>();
  private readonly accounts = new Set<string>();

  findLatest() {
    return Promise.resolve([...this.latest.values()].map((item) => ({ ...item })));
  }

  create(item: Accreditation, account?: NewAccount) {
    if (account) {
      if (this.accounts.has(item.userId)) return Promise.reject(new ConflictException(ACCOUNT_CONFLICT));
      this.accounts.add(item.userId);
    }
    this.latest.set(item.userId, { ...item });
    return Promise.resolve();
  }

  update(item: Accreditation, previous: Previous) {
    const saved = this.latest.get(item.userId);
    if (saved?.id !== item.id || saved.status !== previous.status || saved.emailVerified !== previous.emailVerified) {
      return Promise.reject(new ConflictException(CHANGED));
    }
    this.latest.set(item.userId, { ...item });
    return Promise.resolve();
  }
}
