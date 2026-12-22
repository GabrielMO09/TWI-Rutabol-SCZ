import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Student } from './student.entity';

export type StudentKey = { matricula: string } | { documento: string };

/** Patron Repository: el servicio no sabe que detras hay TypeORM. */
export abstract class StudentRepository {
  abstract find(key: StudentKey): Promise<Student | null>;
  abstract all(): Promise<Student[]>;
}

@Injectable()
export class TypeOrmStudentRepository extends StudentRepository {
  constructor(@InjectRepository(Student) private readonly students: Repository<Student>) {
    super();
  }

  all() {
    return this.students.find({ order: { apellidos: 'ASC', nombres: 'ASC' } });
  }

  find(key: StudentKey) {
    return this.students.findOneBy(key);
  }
}
