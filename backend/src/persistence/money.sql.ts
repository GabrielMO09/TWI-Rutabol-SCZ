import type { PoolClient } from 'pg';
import type { Ticket, Wallet } from '../micros/models';

/** Escrituras de dinero compartidas por el repositorio y la sincronización; todas son idempotentes. */
type Client = Pick<PoolClient, 'query'>;

export const TICKET_TO_DB: Record<Ticket['status'], string> = {
  pagado: 'pagado', abordado: 'abordado', rechazado: 'rechazado', 'pase-temporal': 'pase_temporal',
};

export const round = (value: number) => Math.round(value * 100) / 100;

export function writeMovement(client: Client, userId: string, data: Record<string, unknown>) {
  return client.query('SELECT rutabol.registrar_movimiento($1::jsonb)', [JSON.stringify({ usuario: userId, ...data })]);
}

/** Crea la tarjeta si falta, con su saldo previo como apertura. */
export async function ensureCard(client: Client, userId: string, wallet: Wallet) {
  const created = await client.query(
    `INSERT INTO rutabol.tarjeta_credicard(id_usuario,identificador,estado,tarjeta_fisica)
     SELECT id_usuario,$2,$3,$4 FROM rutabol.usuario WHERE identificador=$1
     ON CONFLICT (identificador) DO NOTHING`,
    [userId, wallet.cardNumber, wallet.status, wallet.physicalLinked ?? null],
  );
  if (!created.rowCount) return;
  // Saldo con el que ya contaba la cuenta (demostración).
  const confirmed = wallet.movements
    .filter((item) => item.status === 'confirmado').reduce((sum, item) => sum + item.amount, 0);
  const opening = round(wallet.balance - confirmed);
  if (opening > 0) {
    await writeMovement(client, userId, {
      ref: `apertura:${wallet.cardNumber}`, tipo: 'ajuste', monto: opening, estado: 'confirmado',
      motivo: 'Saldo inicial', fecha: Date.now(),
    });
  }
}

export function writeTicket(client: Client, ticket: Ticket, userId: string | null) {
  const [destLine, ...rest] = ticket.transferredTo?.split('-') ?? [];
  return client.query('SELECT rutabol.registrar_ticket($1::jsonb)', [JSON.stringify({
    ref: ticket.id, usuario: userId, linea: ticket.line,
    interno: ticket.internal, metodo: ticket.method === 'Efectivo' ? 'efectivo' : 'credicard',
    monto: ticket.fare, categoria: ticket.category, razon: ticket.fareReason,
    comprobante: ticket.receiptNo, clave_cliente: ticket.idempotencyKey ?? null, fecha: ticket.at,
    estado_abordaje: TICKET_TO_DB[ticket.status], codigo_pase: ticket.passCode ?? null,
    linea_destino: destLine ?? null, interno_destino: rest.join('-') || null,
  })]);
}
