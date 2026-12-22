import type { Category } from '../micros/models';
import type { FaresService } from './fares.service';

/** Patrón Strategy de tarifas: cada estrategia decide quién puede usarla; el precio es la tarifa vigente. */
export interface FareStrategy {
  readonly category: Category;
  readonly cashReason: string;
  /** `accredited` es la categoría acreditada y vigente del pasajero, si se comprobó. */
  allows(accredited?: Category): boolean;
  price(): number;
}

export class GeneralFare implements FareStrategy {
  readonly category = 'general';
  readonly cashReason = 'Tarifa general en efectivo';

  constructor(private readonly fares: FaresService) {}

  allows() {
    return true;
  }

  price() {
    return this.fares.amount(this.category);
  }
}

/** Escolar y universitaria comparten la regla: exigen acreditación de su misma categoría. */
export class AccreditedFare implements FareStrategy {
  readonly cashReason = 'Tarifa en efectivo con credencial acreditada';

  constructor(private readonly fares: FaresService, readonly category: 'escolar' | 'universitario') {}

  allows(accredited?: Category) {
    return accredited === this.category;
  }

  price() {
    return this.fares.amount(this.category);
  }
}

export const fareStrategy = (category: Category, fares: FaresService): FareStrategy =>
  category === 'general' ? new GeneralFare(fares) : new AccreditedFare(fares, category);
