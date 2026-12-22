import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { after, before, test } from 'node:test';
import { AcademicController } from './academic.controller';
import { AcademicService } from './academic.service';
import { FACTORIES, factoryRegistry } from './factories';

const KEY = 'clave-solo-de-prueba-123';
const IDS = ['upds', 'utepsa', 'nur', 'lasalle', 'dsavio', 'adventista'];

// Contratos de consumidor: los ejemplos publicados en el README de cada API.
const NATIVE: Record<string, object> = {
  upds: { matricula: 'UPDS-2026-0003', documento: '99000003', nombres: 'Ana', apellidos: 'Aguilera Flores',
    semestre: 1, correo: 'ana.aguilera.3@upds.edu.bo', estado: 'activo' },
  utepsa: { student_code: 'UTP-2026-0001', identity_number: '98000001', first_name: 'Adriana',
    last_name: 'Antelo Herrera', academic_level: 1, institutional_email: 'adriana.antelo.1@utepsa.edu',
    academic_status: 'inactive' },
  nur: { StudentId: 'NUR-2026-0001', DocumentNumber: '97000001', GivenName: 'Alejandra', FamilyName: 'Arce Heredia',
    Semester: 1, Email: 'alejandra.arce.1@nur.edu', EnrollmentStatus: 'Graduated' },
  lasalle: { rude: 'RUDE80480123', ci: null, nombre: 'Diego', apellido: 'Salvatierra', curso: '6° A',
    nivel: 'secundaria', gestion: 2026, inscrito: true, vigente: true },
  dsavio: { registration_code: 'DS000001', document: '95000001', full_name: 'Abril Arteaga Foianini',
    grade: '1° A', education_level: 'primary', school_year: 2025, enrollment_status: 'enrolled', is_current: false },
  adventista: { RudeCode: 'AD000001', IdentityDocument: '94000001', FullName: 'Aarón Aponte Frías',
    GradeLevel: '1° Primaria A', AcademicYear: 2026, IsEnrolled: true, IsCurrent: true },
};

// Institucion falsa: responde lo que cada prueba le ordene y anota lo que recibio.
let reply: { status?: number; body?: string; delayMs?: number } = {};
let received: { url?: string; key?: unknown; body?: unknown } = {};
let fake: Server;
let app: INestApplication;
let url: string;

before(async () => {
  fake = createServer((req, res) => {
    let sent = '';
    req.on('data', (chunk) => (sent += chunk));
    req.on('end', () => {
      received = { url: req.url, key: req.headers['x-api-key'], body: JSON.parse(sent || 'null') };
      const id = req.url!.split('/')[1];
      const native = req.method === 'GET' ? [NATIVE[id]] : NATIVE[id];
      setTimeout(() => {
        res.writeHead(reply.status ?? 200, { 'content-type': 'application/json' });
        res.end(reply.body ?? JSON.stringify(native));
      }, reply.delayMs ?? 0);
    });
  });
  await new Promise<void>((done) => fake.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${(fake.address() as { port: number }).port}`;
  const env: NodeJS.ProcessEnv = { PROVIDER_TIMEOUT_MS: '300' };
  for (const id of IDS) {
    env[`${id.toUpperCase()}_API_URL`] = `${base}/${id}`;
    env[`${id.toUpperCase()}_API_KEY`] = `clave-de-${id}`;
  }
  process.env.API_KEY = KEY;
  const module = await Test.createTestingModule({
    controllers: [AcademicController],
    providers: [AcademicService, { provide: FACTORIES, useValue: factoryRegistry(env) }],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = `${await app.getUrl()}/api/academic/verify`;
});

after(async () => {
  await app.close();
  fake.closeAllConnections();
  fake.close();
});

const post = (body: unknown, key: string | null = KEY) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key === null ? {} : { 'x-api-key': key }) },
    body: JSON.stringify(body),
  });

async function verify(body: object, next: typeof reply = {}) {
  reply = next;
  const response = await post(body);
  assert.equal(response.status, 200);
  return response.json();
}

test('cada institucion usa su adaptador, su clave y su contrato', async () => {
  const expected: Record<string, [string, object]> = {
    upds: ['ACTIVE', { matricula: 'X-1' }],
    utepsa: ['INACTIVE', { student_code: 'X-1' }],
    nur: ['GRADUATED', { StudentId: 'X-1' }],
    lasalle: ['ACTIVE', { rude: 'X-1' }],
    dsavio: ['INACTIVE', { registration_code: 'X-1' }],
    adventista: ['ACTIVE', { RudeCode: 'X-1' }],
  };
  for (const [id, [status, sent]] of Object.entries(expected)) {
    const { result, record } = await verify({ institutionId: id, studentCode: 'X-1' });
    assert.equal(result, 'FOUND', id);
    assert.equal(record.institutionId, id);
    assert.equal(record.status, status, id);
    assert.deepEqual(received, { url: `/${id}/api/students/lookup`, key: `clave-de-${id}`, body: sent });
  }
});

test('mapea a un registro unificado sin inventar campos', async () => {
  assert.deepEqual((await verify({ institutionId: 'lasalle', studentCode: 'RUDE80480123' })).record, {
    institutionId: 'lasalle', institutionType: 'SCHOOL', studentCode: 'RUDE80480123', document: null,
    fullName: 'Diego Salvatierra', email: null, rude: 'RUDE80480123', academicLevel: '6° A secundaria',
    academicYear: 2026, status: 'ACTIVE',
  });
  assert.deepEqual((await verify({ institutionId: 'upds', document: '99000003' })).record, {
    institutionId: 'upds', institutionType: 'UNIVERSITY', studentCode: 'UPDS-2026-0003', document: '99000003',
    fullName: 'Ana Aguilera Flores', email: 'ana.aguilera.3@upds.edu.bo', rude: null, academicLevel: '1',
    academicYear: null, status: 'ACTIVE',
  });
});

test('estado desconocido es UNKNOWN', async () => {
  const body = JSON.stringify({ ...NATIVE.upds, estado: 'suspendido' });
  assert.equal((await verify({ institutionId: 'upds', studentCode: 'X-1' }, { body })).record.status, 'UNKNOWN');
});

test('documento que no coincide es NOT_FOUND (universidad) y 409 tambien (colegio)', async () => {
  assert.deepEqual(await verify({ institutionId: 'nur', studentCode: 'X-1', document: '11111111' }), { result: 'NOT_FOUND' });
  assert.deepEqual(await verify({ institutionId: 'dsavio', studentCode: 'X-1', document: '11111111' }, { status: 409 }), { result: 'NOT_FOUND' });
});

test('404, 5xx, clave rechazada, timeout y contrato roto', async () => {
  const cases: [typeof reply, string][] = [
    [{ status: 404 }, 'NOT_FOUND'],
    [{ status: 500 }, 'UNAVAILABLE'],
    [{ status: 401 }, 'UNAVAILABLE'],
    [{ delayMs: 600 }, 'UNAVAILABLE'],
    [{ status: 400 }, 'INVALID_RESPONSE'],
    [{ body: '{mal' }, 'INVALID_RESPONSE'],
    [{ body: 'null' }, 'INVALID_RESPONSE'],
    [{ body: JSON.stringify({ ...NATIVE.adventista, IsCurrent: 'si' }) }, 'INVALID_RESPONSE'],
  ];
  for (const [next, result] of cases) {
    assert.deepEqual(await verify({ institutionId: 'adventista', studentCode: 'X-1' }, next), { result }, JSON.stringify(next));
  }
});

test('institucion desconocida y entradas invalidas responden 400', async () => {
  const bad = [{ institutionId: 'uagrm', studentCode: 'X-1' }, { institutionId: '__proto__', studentCode: 'X-1' },
    { institutionId: 'upds' }, { studentCode: 'X-1' }, { institutionId: 'upds', studentCode: { not: null } },
    { institutionId: 'upds', studentCode: 'X-1', extra: '1' }, []];
  for (const body of bad) assert.equal((await post(body)).status, 400, JSON.stringify(body));
});

test('sin clave o con clave equivocada responde 401', async () => {
  for (const key of [null, '', 'otra-clave-de-prueba-000']) {
    assert.equal((await post({ institutionId: 'upds', studentCode: 'X-1' }, key)).status, 401);
  }
});

test('el listado traduce las seis instituciones y exige la clave', async () => {
  reply = {};
  const list = url.replace('/verify', '/students');
  assert.equal((await fetch(list)).status, 401);
  const rows = (await (await fetch(list, { headers: { 'x-api-key': KEY } })).json()) as
    { institutionId: string; result: string; students: { fullName: string }[] }[];
  assert.deepEqual(rows.map((row) => row.institutionId), IDS);
  assert.ok(rows.every((row) => row.result === 'OK' && row.students.length === 1 && row.students[0].fullName));
});

test('una institucion caida no tumba el listado', async () => {
  reply = { status: 503 };
  const response = await fetch(url.replace('/verify', '/students'), { headers: { 'x-api-key': KEY } });
  const rows = (await response.json()) as { result: string }[];
  assert.equal(response.status, 200);
  assert.ok(rows.every((row) => row.result === 'UNAVAILABLE'));
  reply = {};
});
