import type { Claim } from '../micros/models';

/** Devolución de saldo que acompaña a un reclamo; `ref` evita acreditarla dos veces. */
export interface Credit { ref: string; amount: number }

/** Patrón Repository de reclamos: se guarda en la base antes de cambiar la memoria. */
export abstract class ClaimRepository {
  /** Guarda el reclamo, su seguimiento nuevo y la devolución en una sola transacción. */
  abstract save(claim: Claim, credit?: Credit): Promise<void>;
}
