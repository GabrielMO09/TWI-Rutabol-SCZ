import type { DatabaseService } from '../database/database.service';
import type { Movement, Recharge, Ticket, Wallet } from '../micros/models';
import { WalletRepository } from '../shared/wallet.repository';
import { ensureCard, writeMovement, writeTicket } from './money.sql';
import { write } from './write';

// shortcut: si se confirma en la base pero se pierde la respuesta, memoria y base difieren hasta reiniciar.
export class PgWalletRepository extends WalletRepository {
  constructor(private readonly db: DatabaseService) {
    super();
  }

  saveCard(userId: string, wallet: Wallet) {
    return write(this.db, async (client) => {
      await ensureCard(client, userId, wallet);
      await client.query(
        'UPDATE rutabol.tarjeta_credicard SET estado=$2,tarjeta_fisica=$3 WHERE identificador=$1',
        [wallet.cardNumber, wallet.status, wallet.physicalLinked ?? null],
      );
    });
  }

  saveMovement(
    userId: string, wallet: Wallet, movement: Movement, extra: { ticket?: Ticket; recharge?: Recharge } = {},
  ) {
    return write(this.db, async (client) => {
      await ensureCard(client, userId, wallet);
      await writeMovement(client, userId, {
        ref: movement.ref, tipo: movement.type, monto: movement.amount, estado: movement.status,
        fecha: movement.at, canal: extra.recharge?.method, clave_cliente: extra.recharge?.idempotencyKey,
      });
      if (extra.ticket) await writeTicket(client, extra.ticket, userId);
    });
  }

  resolveRecharge(ref: string, status: Movement['status'], note?: string) {
    return write(this.db, async (client) => {
      await client.query('SELECT rutabol.resolver_movimiento($1,$2,$3)', [ref, status, note ?? null]);
    });
  }
}
