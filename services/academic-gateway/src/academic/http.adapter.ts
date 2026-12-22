import type { AcademicProvider, AcademicQuery, AcademicRecord, ProviderConfig, ListResult, VerifyResult } from './academic.types';

/** La respuesta de la institucion no cumple su contrato. */
export class InvalidResponse extends Error {}

export type Native = Record<string, unknown>;

export function text(data: Native, field: string): string {
  const value = data[field];
  if (typeof value !== 'string' || !value) throw new InvalidResponse(field);
  return value;
}

export function optionalText(data: Native, field: string): string | null {
  return data[field] === null ? null : text(data, field);
}

export function integer(data: Native, field: string): number {
  const value = data[field];
  if (!Number.isInteger(value)) throw new InvalidResponse(field);
  return value as number;
}

export function flag(data: Native, field: string): boolean {
  const value = data[field];
  if (typeof value !== 'boolean') throw new InvalidResponse(field);
  return value;
}

/** Parte comun de los adaptadores: llamada HTTP y traduccion de fallos. Cada uno solo mapea campos. */
export abstract class HttpAdapter implements AcademicProvider {
  constructor(private readonly config: ProviderConfig) {}

  protected abstract request(query: AcademicQuery): Record<string, string | undefined>;
  protected abstract record(data: Native): AcademicRecord;

  async list(): Promise<ListResult> {
    let body: string;
    try {
      const response = await fetch(`${this.config.url}/api/students`, {
        headers: { 'x-api-key': this.config.apiKey },
        redirect: 'error',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      if (!response.ok) return { result: 'UNAVAILABLE' };
      body = await response.text();
    } catch {
      return { result: 'UNAVAILABLE' };
    }
    try {
      return { result: 'OK', students: (JSON.parse(body) as Native[]).map((item) => this.record(item)) };
    } catch {
      return { result: 'INVALID_RESPONSE' };
    }
  }

  async verify(query: AcademicQuery): Promise<VerifyResult> {
    let response: Response;
    let body: string;
    try {
      response = await fetch(`${this.config.url}/api/students/lookup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': this.config.apiKey },
        body: JSON.stringify(this.request(query)),
        redirect: 'error', // la clave no viaja a otra direccion
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      body = await response.text();
    } catch {
      return { result: 'UNAVAILABLE' };
    }
    // 409: el documento no es de ese estudiante. No se revela que el codigo existe.
    if (response.status === 404 || response.status === 409) return { result: 'NOT_FOUND' };
    if (response.status === 401 || response.status === 403 || response.status >= 500) return { result: 'UNAVAILABLE' };
    if (response.status !== 200) return { result: 'INVALID_RESPONSE' };
    try {
      const record = this.record(JSON.parse(body) as Native);
      // Las universidades buscan por una sola clave: el documento se comprueba aqui.
      if (query.document && record.document?.toUpperCase() !== query.document.toUpperCase()) {
        return { result: 'NOT_FOUND' };
      }
      return { result: 'FOUND', record };
    } catch {
      return { result: 'INVALID_RESPONSE' };
    }
  }
}
