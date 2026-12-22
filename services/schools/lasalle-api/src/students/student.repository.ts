import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Student } from './student.entity';

export type StudentKey = { rude: string } | { ci: string };

/** Patron Repository: el servicio no sabe que detras hay TypeORM. */
export abstract class StudentRepository {
  /** La fila de la gestion mas reciente. */
  abstract findLatest(key: StudentKey): Promise<Student | null>;
  /** Todas las filas, la gestion mas reciente primero. */
  abstract all(): Promise<Student[]>;
}

@Injectable()
export class TypeOrmStudentRepository extends StudentRepository {
  constructor(@InjectRepository(Student) private readonly students: Repository<Student>) {
    super();
  }

  all() {
    return this.students.find({ order: { gestion: 'DESC', rude: 'ASC' } });
  }

  findLatest(key: StudentKey) {
    return this.students.findOne({ where: key, order: { gestion: 'DESC' } });
  }
}
