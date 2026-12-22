import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { StudentRepository } from './student.repository';
import type { StudentKey } from './student.repository';

/** Acepta exactamente una clave: { matricula } o { documento }. */
export function parseKey(body: unknown): StudentKey {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const entries = Object.entries(body);
    const [field, value] = entries[0] ?? [];
    if (entries.length === 1 && (field === 'matricula' || field === 'documento') && typeof value === 'string') {
      const text = value.trim();
      // Lista blanca: ademas evita que un objeto o un valor vacio lleguen a la consulta.
      if (/^[A-Za-z0-9@._-]{3,30}$/.test(text) && (field === 'matricula' || text.length <= 20)) {
        return field === 'matricula' ? { matricula: text } : { documento: text };
      }
    }
  }
  throw new BadRequestException('Envia solo "matricula" o solo "documento", con un valor valido.');
}

@Injectable()
export class StudentsService {
  constructor(private readonly students: StudentRepository) {}

  list() {
    return this.students.all();
  }

  async lookup(body: unknown) {
    const student = await this.students.find(parseKey(body));
    if (!student) throw new NotFoundException('Estudiante no encontrado.');
    return student;
  }
}
