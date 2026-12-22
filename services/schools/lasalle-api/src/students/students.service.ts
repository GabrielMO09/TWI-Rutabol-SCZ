import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { StudentRepository } from './student.repository';

const PATTERNS = { rude: /^[A-Za-z0-9-]{3,20}$/, ci: /^[A-Za-z0-9-]{3,20}$/ };

/** Acepta { rude }, { ci } o ambos (para comprobar que son de la misma persona). */
export function parseQuery(body: unknown): { rude?: string; ci?: string } {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const entries = Object.entries(body);
    // Lista blanca: ademas evita que un objeto o un valor vacio lleguen a la consulta.
    const valid = entries.every(([field, value]) =>
      (field === 'rude' || field === 'ci') && typeof value === 'string' && PATTERNS[field].test(value));
    if (entries.length > 0 && valid) {
      const { rude, ci } = body as { rude?: string; ci?: string };
      return { rude: rude?.toUpperCase(), ci: ci?.toUpperCase() };
    }
  }
  throw new BadRequestException('Envia "rude", "ci" o ambos, con valores validos.');
}

/** La gestion escolar es el año calendario. */
const withValidity = <T extends { inscrito: boolean; gestion: number }>(student: T) =>
  ({ ...student, vigente: student.inscrito && student.gestion === new Date().getFullYear() });

@Injectable()
export class StudentsService {
  constructor(private readonly students: StudentRepository) {}

  async list() {
    const latest = new Map<string, Awaited<ReturnType<StudentRepository['all']>>[number]>();
    for (const student of await this.students.all()) if (!latest.has(student.rude)) latest.set(student.rude, student);
    return [...latest.values()].map(withValidity);
  }

  async lookup(body: unknown) {
    const { rude, ci } = parseQuery(body);
    const student = await this.students.findLatest(rude ? { rude } : { ci: ci! });
    if (!student) throw new NotFoundException('Estudiante no encontrado.');
    // Sin CI registrado no se puede confirmar la identidad: tambien es discordante.
    if (ci && student.ci !== ci) throw new ConflictException('El CI no coincide con el RUDE.');
    return withValidity(student);
  }
}
