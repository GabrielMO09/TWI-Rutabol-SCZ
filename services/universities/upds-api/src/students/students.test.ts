import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { STUDENTS } from './fixtures';
import { StudentRepository } from './student.repository';
import type { StudentKey } from './student.repository';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

const KEY = 'clave-solo-de-prueba-123';
let app: INestApplication;
let url: string;

before(async () => {
  process.env.API_KEY = KEY;
  const memory = {
    all: async () => STUDENTS,
    find: async (key: StudentKey) =>
      STUDENTS.find((s) => Object.entries(key).every(([k, v]) => s[k as keyof typeof s] === v)) ?? null,
  };
  const module = await Test.createTestingModule({
    controllers: [StudentsController],
    providers: [StudentsService, { provide: StudentRepository, useValue: memory }],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = `${await app.getUrl()}/api/students/lookup`;
});

after(() => app.close());

const lookup = (body: unknown, key: string | null = KEY) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key === null ? {} : { 'x-api-key': key }) },
    body: JSON.stringify(body),
  });

test('hay 30 estudiantes sin claves repetidas', () => {
  assert.equal(STUDENTS.length, 30);
  for (const field of ['matricula', 'documento', 'correo'] as const) {
    assert.equal(new Set(STUDENTS.map((s) => s[field])).size, 30, field);
  }
});

test('encuentra activo, inactivo y graduado por matricula o documento', async () => {
  for (const estado of ['activo', 'inactivo', 'graduado']) {
    const student = STUDENTS.find((s) => s.estado === estado)!;
    for (const body of [{ matricula: student.matricula }, { documento: student.documento }]) {
      const response = await lookup(body);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), student);
    }
  }
});

test('inexistente responde 404', async () => {
  assert.equal((await lookup({ matricula: 'UPDS-0000-0000' })).status, 404);
});

test('entradas invalidas responden 400', async () => {
  const bad = [{}, { matricula: '' }, { matricula: { not: null } }, { documento: 'x'.repeat(21) },
    { matricula: 'abc', documento: '123' }, { correo: 'a@b.co' }, ['abc']];
  for (const body of bad) assert.equal((await lookup(body)).status, 400, JSON.stringify(body));
});

test('sin clave o con clave equivocada responde 401', async () => {
  for (const key of [null, '', 'otra-clave-de-prueba-000']) {
    assert.equal((await lookup({ matricula: 'UPDS-2026-0003' }, key)).status, 401);
  }
});

test('el listado exige la clave y devuelve a todos', async () => {
  const list = url.replace('/lookup', '');
  assert.equal((await fetch(list)).status, 401);
  const response = await fetch(list, { headers: { 'x-api-key': KEY } });
  assert.equal(((await response.json()) as unknown[]).length, STUDENTS.length);
});
