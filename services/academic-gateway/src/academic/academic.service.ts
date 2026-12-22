import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { AcademicQuery } from './academic.types';
import { FACTORIES } from './factories';
import type { ProviderFactory } from './factories';

const PATTERNS = { studentCode: /^[A-Za-z0-9@._-]{3,30}$/, document: /^[A-Za-z0-9-]{3,20}$/ };

/** Acepta { institutionId, studentCode y/o document } y nada mas. */
export function parseRequest(body: unknown): { institutionId: string; query: AcademicQuery } {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const { institutionId, ...query } = body as Record<string, unknown>;
    const entries = Object.entries(query);
    const valid = entries.length > 0 && entries.every(([field, value]) =>
      Object.hasOwn(PATTERNS, field) && typeof value === 'string' &&
      PATTERNS[field as keyof typeof PATTERNS].test(value));
    if (typeof institutionId === 'string' && valid) return { institutionId, query: query as AcademicQuery };
  }
  throw new BadRequestException('Envia "institutionId" y "studentCode", "document" o ambos, con valores validos.');
}

@Injectable()
export class AcademicService {
  constructor(@Inject(FACTORIES) private readonly factories: ReadonlyMap<string, ProviderFactory>) {}

  /** Todas las instituciones; una caida se informa sin tumbar al resto. */
  students() {
    return Promise.all([...this.factories].map(async ([institutionId, factory]) =>
      ({ institutionId, ...await factory.createProvider().list() })));
  }

  verify(body: unknown) {
    const { institutionId, query } = parseRequest(body);
    const factory = this.factories.get(institutionId);
    if (!factory) throw new BadRequestException('Institucion desconocida.');
    return factory.createProvider().verify(query);
  }
}
