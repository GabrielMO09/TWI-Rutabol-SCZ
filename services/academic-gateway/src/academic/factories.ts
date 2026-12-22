/** Patron Factory Method: cada creador decide que proveedor concreto construye. */
import { AdventistaAdapter, DomingoSavioAdapter, LaSalleAdapter, NurAdapter, UpdsAdapter, UtepsaAdapter } from './adapters';
import type { AcademicProvider, ProviderConfig } from './academic.types';

export abstract class ProviderFactory {
  constructor(protected readonly config: ProviderConfig) {}

  abstract createProvider(): AcademicProvider;
}

class UpdsFactory extends ProviderFactory {
  createProvider() { return new UpdsAdapter(this.config); }
}
class UtepsaFactory extends ProviderFactory {
  createProvider() { return new UtepsaAdapter(this.config); }
}
class NurFactory extends ProviderFactory {
  createProvider() { return new NurAdapter(this.config); }
}
class LaSalleFactory extends ProviderFactory {
  createProvider() { return new LaSalleAdapter(this.config); }
}
class DomingoSavioFactory extends ProviderFactory {
  createProvider() { return new DomingoSavioAdapter(this.config); }
}
class AdventistaFactory extends ProviderFactory {
  createProvider() { return new AdventistaAdapter(this.config); }
}

export const FACTORIES = Symbol('FACTORIES');

/** Registro por institutionId. Solo elige la fabrica; no es parte del patron. */
export function factoryRegistry(env: NodeJS.ProcessEnv = process.env): ReadonlyMap<string, ProviderFactory> {
  const config = (prefix: string): ProviderConfig => {
    const url = env[`${prefix}_API_URL`];
    const apiKey = env[`${prefix}_API_KEY`];
    if (!url || !apiKey) throw new Error(`Faltan ${prefix}_API_URL o ${prefix}_API_KEY.`);
    return { url: url.replace(/\/$/, ''), apiKey, timeoutMs: Number(env.PROVIDER_TIMEOUT_MS ?? 3000) };
  };
  return new Map<string, ProviderFactory>([
    ['upds', new UpdsFactory(config('UPDS'))],
    ['utepsa', new UtepsaFactory(config('UTEPSA'))],
    ['nur', new NurFactory(config('NUR'))],
    ['lasalle', new LaSalleFactory(config('LASALLE'))],
    ['dsavio', new DomingoSavioFactory(config('DSAVIO'))],
    ['adventista', new AdventistaFactory(config('ADVENTISTA'))],
  ]);
}
