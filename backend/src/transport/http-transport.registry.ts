import {
  BadRequestException, ConflictException, ServiceUnavailableException,
} from '@nestjs/common';
import type { DatabaseService } from '../database/database.service';
import type { Stop } from '../stops/stops.store';
import { PgTransportRegistry } from './pg-transport.registry';
import { TransportRegistry } from './transport.registry';
import type { Catalog, RegistryLine, RegistryUnit } from './transport.registry';

export const REGISTRY_DOWN = 'El registro de transporte no responde. No se aplicó el cambio.';

/** Patrón Adapter: el contrato REST de transport-api visto como TransportRegistry. */
export class HttpTransportRegistry extends TransportRegistry {
  constructor(private readonly url: string, private readonly apiKey: string) {
    super();
  }

  async catalog(): Promise<Catalog> {
    try {
      const catalog = await (await this.call('GET', 'catalog')).json() as Catalog;
      if (![catalog.lines, catalog.units, catalog.stops].every(Array.isArray)) throw new Error('incompleto');
      return catalog;
    } catch {
      throw new Error('No se pudo leer el catálogo del registro de transporte. Levanta transport-api ' +
        '(docker compose up -d), revisa TRANSPORT_API_URL y TRANSPORT_API_KEY, o usa TRANSPORT_PROVIDER=legacy.');
    }
  }

  async saveLine({ id, name, active, waypoints }: RegistryLine) {
    await this.call('PUT', `lines/${encodeURIComponent(id)}`, { name, active, waypoints });
  }

  async saveUnit({ line, internal, plate, max, active }: RegistryUnit) {
    await this.call('PUT', `units/${encodeURIComponent(line)}/${encodeURIComponent(internal)}`, { plate, max, active });
  }

  async saveStops(lines: Record<string, Stop[]>) {
    await this.call('PUT', 'stops', { lines });
  }

  private async call(method: 'GET' | 'PUT', path: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${this.url.replace(/\/$/, '')}/api/${path}`, {
        method,
        headers: { 'content-type': 'application/json', 'x-api-key': this.apiKey },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new ServiceUnavailableException(REGISTRY_DOWN);
    }
    if (response.status === 409) throw new ConflictException('Ya existe otro registro con esa placa o identificador.');
    if (response.status === 400 || response.status === 404) {
      throw new BadRequestException('El registro de transporte rechazó los datos.');
    }
    if (!response.ok) throw new ServiceUnavailableException(REGISTRY_DOWN);
    return response;
  }
}

/** Con TRANSPORT_API_URL se usa transport-api; TRANSPORT_PROVIDER=legacy vuelve a la base directa. */
export function transportRegistryFromEnv(db: DatabaseService, env: NodeJS.ProcessEnv = process.env): TransportRegistry {
  if (env.TRANSPORT_PROVIDER === 'legacy' || !env.TRANSPORT_API_URL) return new PgTransportRegistry(db);
  return new HttpTransportRegistry(env.TRANSPORT_API_URL, env.TRANSPORT_API_KEY ?? '');
}
