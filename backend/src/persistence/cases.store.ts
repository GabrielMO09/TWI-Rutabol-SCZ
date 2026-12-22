import type { DatabaseService } from '../database/database.service';
import type { MemoryService } from '../micros/memory.service';
import type { Accreditation, Claim } from '../micros/models';
import { PgAccreditationRepository } from './pg-accreditation.repository';
import { CLAIM_TO_DB } from './pg-claim.repository';

const CLAIM_FROM_DB = Object.fromEntries(
  Object.entries(CLAIM_TO_DB).map(([key, value]) => [value, key]),
) as Record<string, Claim['status']>;

/** Acreditación estudiantil y reclamos. */
export class CasesStore {
  private readonly accreditations = new Map<string, string>();

  private readonly repository: PgAccreditationRepository;

  constructor(private readonly db: DatabaseService, private readonly memory: MemoryService) {
    this.repository = new PgAccreditationRepository(db);
  }

  async hydrate() {
    for (const item of await this.repository.findLatest()) {
      this.memory.adopt(item.id);
      const old = this.memory.accreditations.findIndex((other) => other.userId === item.userId);
      if (old >= 0) this.memory.accreditations.splice(old, 1);
      this.memory.accreditations.push(item);
      this.accreditations.set(item.id, this.accreditationPrint(item));
    }

    const claims = await this.db.query<{
      ref_app: string; identificador: string; nombre_completo: string; linea: string; numero_interno: string;
      fecha_hecho: Date | null; descripcion: string; evidencia: string | null; ticket: string | null;
      estado: string; respuesta: string | null; monto: number | null; fecha: Date; actualizado_en: Date;
      historial: { at: number; status: string; by: string | null; note: string }[];
    }>(
      `SELECT r.ref_app,us.identificador,us.nombre_completo,l.numero AS linea,u.numero_interno,r.fecha_hecho,
              r.descripcion,r.evidencia,tp.ref_app AS ticket,r.estado,r.respuesta,r.monto_reembolso::float8 AS monto,
              r.fecha,r.actualizado_en,
              coalesce((SELECT json_agg(json_build_object(
                          'at',(extract(epoch from sg.fecha)*1000)::float8,'status',sg.estado_nuevo,
                          'by',su.identificador,'note',sg.accion) ORDER BY sg.fecha,sg.id_seguimiento)
                          FROM rutabol.seguimiento_reclamo sg
                          LEFT JOIN rutabol.usuario su ON su.id_usuario=sg.id_administrador
                         WHERE sg.id_reclamo=r.id_reclamo),'[]') AS historial
         FROM rutabol.reclamo r
         JOIN rutabol.usuario us ON us.id_usuario=r.id_usuario
         JOIN rutabol.unidad_transporte u ON u.id_unidad=r.id_unidad
         JOIN rutabol.linea l ON l.id_linea=u.id_linea
         LEFT JOIN rutabol.transaccion_pago tp ON tp.id_transaccion=r.id_transaccion
        ORDER BY r.fecha,r.id_reclamo`,
    );
    for (const row of claims.rows) {
      this.memory.adopt(row.ref_app);
      const history = row.historial.map((entry) => ({
        at: entry.at, status: CLAIM_FROM_DB[entry.status] ?? 'recibido', by: entry.by ?? 'desconocido',
        ...(entry.note ? { note: entry.note } : {}),
      }));
      const claim: Claim = {
        id: row.ref_app, userId: row.identificador, name: row.nombre_completo, line: row.linea,
        internal: row.numero_interno, tripAt: row.fecha_hecho?.getTime() ?? row.fecha.getTime(),
        description: row.descripcion, status: CLAIM_FROM_DB[row.estado] ?? 'recibido',
        at: row.fecha.getTime(), updatedAt: row.actualizado_en.getTime(), history,
        ...(row.evidencia ? { evidence: row.evidencia } : {}),
        ...(row.ticket ? { ticketId: row.ticket } : {}),
        ...(row.respuesta ? { response: row.respuesta } : {}),
        ...(row.monto ? { refund: row.monto } : {}),
      };
      this.memory.claims.push(claim);
    }
  }

  private accreditationPrint = (item: Accreditation) =>
    JSON.stringify([item.status, item.emailVerified, item.validUntil ?? null, item.note ?? null, item.decidedAt ?? null]);

  async runAccreditations() {
    const items = this.memory.accreditations.filter(
      (item) => this.accreditations.get(item.id) !== this.accreditationPrint(item),
    );
    if (!items.length) return;
    await this.db.tx(async (client) => {
      for (const item of items) {
        await this.repository.write(client, item, !this.accreditations.has(item.id));
      }
    });
    for (const item of items) this.accreditations.set(item.id, this.accreditationPrint(item));
  }
}
