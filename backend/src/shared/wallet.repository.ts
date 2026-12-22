import type { Movement, Recharge, Ticket, Wallet } from '../micros/models';

/** Patrón Repository del saldo: todo lo que mueve dinero se guarda antes de aplicarse en memoria. */
export abstract class WalletRepository {
  /** Estado y tarjeta física. */
  abstract saveCard(userId: string, wallet: Wallet): Promise<void>;
  /** Movimiento de saldo; con `ticket`, el cobro y el pasaje se confirman juntos o ninguno. */
  abstract saveMovement(
    userId: string, wallet: Wallet, movement: Movement, extra?: { ticket?: Ticket; recharge?: Recharge },
  ): Promise<void>;
  /** Confirma o rechaza una recarga pendiente. */
  abstract resolveRecharge(ref: string, status: Movement['status'], note?: string): Promise<void>;
}
