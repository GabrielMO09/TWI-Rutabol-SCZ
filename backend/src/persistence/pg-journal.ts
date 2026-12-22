import { Logger } from '@nestjs/common';
import type { DatabaseService } from '../database/database.service';
import type { AuditEntry, Notification } from '../micros/models';
import { Journal } from '../shared/journal';
import { serial } from '../shared/serial';
import { write } from './write';

// shortcut: la cola vive en memoria; si el backend se reinicia con la base caída, se pierde.
export class PgJournal extends Journal {
  private readonly logger = new Logger(PgJournal.name);
  private readonly audits: AuditEntry[] = [];
  private readonly notes: [string, Notification][] = [];
  private readonly queue = serial();

  constructor(private readonly db: DatabaseService) {
    super();
  }

  audit(entry: AuditEntry) {
    this.audits.push(entry);
    void this.flush();
  }

  notify(userId: string, note: Notification) {
    this.notes.push([userId, note]);
    void this.flush();
  }

  flush() {
    return this.queue(() => this.drain());
  }

  markRead(userId: string) {
    return this.queue(async () => {
      // Primero los pendientes: así quedan marcados también.
      await this.drain();
      await write(this.db, async (client) => {
        await client.query(
          `UPDATE rutabol.notificacion SET leida=true
            WHERE NOT leida AND id_usuario=(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$1)`,
          [userId],
        );
      });
    });
  }

  private async drain() {
    const audits = [...this.audits];
    const notes = [...this.notes];
    if (!audits.length && !notes.length) return;
    try {
      await this.db.tx(async (client) => {
        for (const entry of audits) {
          await client.query(
            `INSERT INTO rutabol.auditoria(ref_app,id_usuario,rol_actor,entidad,accion,objetivo,resultado,detalle,fecha)
             VALUES($1,(SELECT id_usuario FROM rutabol.usuario WHERE identificador=$2),$3,$4,$5,$6,$7,$8::jsonb,
                    to_timestamp($9/1000.0)) ON CONFLICT (ref_app) DO NOTHING`,
            [
              entry.id, entry.actorId, entry.actorRole, entry.action.split('.')[0].slice(0, 100),
              entry.action.slice(0, 50), entry.target, entry.result,
              JSON.stringify({ detail: entry.detail, actorId: entry.actorId }), entry.at,
            ],
          );
        }
        for (const [userId, note] of notes) {
          await client.query(
            `INSERT INTO rutabol.notificacion(ref_app,id_usuario,tipo,titulo,mensaje,fecha,leida)
             SELECT $1,id_usuario,$3,$4,$5,to_timestamp($6/1000.0),$7 FROM rutabol.usuario WHERE identificador=$2
             ON CONFLICT (ref_app) DO NOTHING`,
            [note.id, userId, note.kind.slice(0, 50), note.title.slice(0, 160), note.body, note.at, note.read],
          );
        }
      });
      this.audits.splice(0, audits.length);
      this.notes.splice(0, notes.length);
    } catch (error) {
      this.logger.error(`No se pudo guardar la auditoría o los avisos (se reintentará): ${(error as Error).message}`);
    }
  }
}
