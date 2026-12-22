import type { AuditEntry, Notification } from '../micros/models';

/**
 * Auditoría y avisos: se escriben al ocurrir, sin frenar la operación que los genera. Si la base
 * falla quedan en cola y se reintentan.
 */
export abstract class Journal {
  abstract audit(entry: AuditEntry): void;
  abstract notify(userId: string, note: Notification): void;
  /** Escribe lo pendiente. Nunca falla. */
  abstract flush(): Promise<void>;
  /** Marcar como leídas sí espera a la base y falla si no puede. */
  abstract markRead(userId: string): Promise<void>;
}
