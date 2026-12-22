import type { Incident } from '../micros/models';

/**
 * Patrón Repository de incidentes para las decisiones de control, que se guardan antes de aplicarse.
 * Los reportes del chofer no esperan a la base: los guarda la sincronización, con reintento.
 */
export abstract class IncidentRepository {
  abstract save(incident: Incident): Promise<void>;
}
