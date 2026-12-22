import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database';
import { STUDENTS } from './students/fixtures';
import { Student } from './students/student.entity';

// Registros locales con el ORM. Se puede repetir: no pisa las filas que ya existen.
async function seed() {
  const db = await new DataSource(databaseOptions()).initialize();
  try {
    await db.createQueryBuilder().insert().into(Student).values(STUDENTS).orIgnore().execute();
    console.log(`Estudiantes en la base: ${await db.getRepository(Student).count()}.`);
  } finally {
    await db.destroy();
  }
}

void seed();
