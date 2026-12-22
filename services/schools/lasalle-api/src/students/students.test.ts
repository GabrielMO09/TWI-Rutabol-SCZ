import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { studentsFor } from './fixtures';
import { StudentRepository } from './student.repository';
import type { StudentKey } from './student.repository';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

const KEY = 'clave-solo-de-prueba-123';
const STUDENTS = studentsFor(new Date().getFullYear());
let app: INestApplication;
let url: string;

before(async () => {
  process.env.API_KEY = KEY;
  const memory = {
    all: async () => STUDENTS,
    findLatest: async (key: StudentKey) =>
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

test('hay 30 estudiantes sin RUDE ni CI repetidos', () => {
  assert.equal(new Set(STUDENTS.map((s) => s.rude)).size, 30);
  const cis = STUDENTS.flatMap((s) => (s.ci ? [s.ci] : []));
  assert.equal(new Set(cis).size, cis.length);
});

test('RUDE valido responde vigente, sin importar mayusculas', async () => {
  const response = await lookup({ rude: 'rude80480123' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ...STUDENTS[0], vigente: true });
});

test('por CI, y por RUDE + CI que coinciden', async () => {
  const { rude, ci } = STUDENTS[1];
  for (const body of [{ ci }, { rude, ci }]) assert.equal((await lookup(body)).status, 200);
});

test('no inscrito y gestion vencida no estan vigentes', async () => {
  for (const student of [STUDENTS[24], STUDENTS[29]]) {
    const body = await (await lookup({ rude: student.rude })).json();
    assert.equal(body.vigente, false);
  }
});

test('identidad discordante o sin CI registrado responde 409', async () => {
  assert.equal((await lookup({ rude: STUDENTS[1].rude, ci: '11111111' })).status, 409);
  assert.equal((await lookup({ rude: 'RUDE80480123', ci: '11111111' })).status, 409);
});

test('inexistente responde 404', async () => {
  assert.equal((await lookup({ rude: 'LS999999' })).status, 404);
});

test('entradas invalidas responden 400', async () => {
  const bad = [{}, { rude: '' }, { rude: { not: null } }, { ci: 'x'.repeat(21) }, { nombre: 'Diego' },
    { rude: 'LS000002', extra: '1' }, ['abc']];
  for (const body of bad) assert.equal((await lookup(body)).status, 400, JSON.stringify(body));
});

test('sin clave o con clave equivocada responde 401', async () => {
  for (const key of [null, '', 'otra-clave-de-prueba-000']) {
    assert.equal((await lookup({ rude: 'RUDE80480123' }, key)).status, 401);
  }
});

test('el listado exige la clave y devuelve una fila por estudiante', async () => {
  const list = url.replace('/lookup', '');
  assert.equal((await fetch(list)).status, 401);
  const response = await fetch(list, { headers: { 'x-api-key': KEY } });
  const rows = (await response.json()) as { rude: string; vigente: boolean }[];
  assert.equal(new Set(rows.map((row) => row.rude)).size, rows.length);
  assert.equal(rows.length, 30);
  assert.equal(typeof rows[0].vigente, 'boolean');
});
