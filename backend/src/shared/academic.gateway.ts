import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Institution } from '../institutions/institutions.store';

/** Lo que Rutabol necesita del registro unificado del academic-gateway. */
export interface AcademicRecord {
  document: string | null;
  email: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'UNKNOWN';
}
export type Verification =
  | { result: 'FOUND'; record: AcademicRecord }
  | { result: 'NOT_FOUND' | 'UNAVAILABLE' | 'INVALID_RESPONSE' };

export abstract class AcademicGateway {
  abstract verify(institutionId: string, studentCode: string): Promise<Verification>;
}

const UNIVERSITIES: Record<string, string> = { 'upds.edu.bo': 'upds', 'utepsa.edu': 'utepsa', 'nur.edu': 'nur' };
// shortcut: los colegios se reconocen por nombre; con más instituciones, guardar el id en el catálogo.
const SCHOOLS: Record<string, string> = {
  'Colegio La Salle': 'lasalle',
  'Colegio Domingo Savio': 'dsavio',
  'Unidad Educativa Adventista Plan Tres Mil': 'adventista',
};

/** Id en el gateway de una institución del catálogo; undefined = sigue en el registro académico. */
export function gatewayId(institution: Institution): string | undefined {
  return institution.type === 'universidad'
    ? UNIVERSITIES[institution.emailDomain ?? '']
    : SCHOOLS[institution.name];
}

export class HttpAcademicGateway extends AcademicGateway {
  private readonly logger = new Logger(HttpAcademicGateway.name);

  constructor(private readonly url: string, private readonly apiKey: string) {
    super();
  }

  async verify(institutionId: string, studentCode: string): Promise<Verification> {
    try {
      const response = await fetch(`${this.url.replace(/\/$/, '')}/api/academic/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': this.apiKey },
        body: JSON.stringify({ institutionId, studentCode }),
        redirect: 'error',
        signal: AbortSignal.timeout(5000), // el gateway espera 3 s a la institución
      });
      if (response.status !== 200) throw new Error(`respondió ${response.status}`);
      const body = await response.json() as Verification;
      if (body.result === 'FOUND' && typeof body.record?.status !== 'string') throw new Error('respuesta sin registro');
      return body;
    } catch (error) {
      // Sin datos del estudiante en el log: el error de un JSON roto cita su contenido.
      const reason = error instanceof SyntaxError ? 'JSON inválido' : (error as Error).message;
      this.logger.warn(`Gateway académico no disponible (${institutionId}): ${reason}`);
      return { result: 'UNAVAILABLE' };
    }
  }
}

/** Sin GATEWAY_URL, o con ACADEMIC_PROVIDER=legacy, se consulta solo el registro académico. */
export function gatewayFromEnv(env: NodeJS.ProcessEnv = process.env): AcademicGateway | null {
  if (env.ACADEMIC_PROVIDER === 'legacy' || !env.GATEWAY_URL) return null;
  return new HttpAcademicGateway(env.GATEWAY_URL, env.GATEWAY_API_KEY ?? '');
}

/** Listado de estudiantes de las seis instituciones, solo para consulta del Centro de Control. */
export async function listAcademicStudents(env: NodeJS.ProcessEnv = process.env): Promise<unknown> {
  if (!env.GATEWAY_URL) throw new ServiceUnavailableException('El gateway académico no está configurado.');
  try {
    const response = await fetch(`${env.GATEWAY_URL.replace(/\/$/, '')}/api/academic/students`, {
      headers: { 'x-api-key': env.GATEWAY_API_KEY ?? '' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`respondió ${response.status}`);
    return await response.json();
  } catch {
    throw new ServiceUnavailableException('No se pudo consultar las instituciones. Intenta de nuevo.');
  }
}
