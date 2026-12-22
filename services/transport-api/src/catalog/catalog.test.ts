import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HealthController } from '../health.controller';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';

const KEY = 'clave-de-prueba-123456';
const saved: unknown[] = [];
const repository: CatalogRepository = {
  catalog: async () => ({ lines: [], units: [], stops: [] }),
  saveLine: async (line) => void saved.push(line),
  saveUnit: async (unit) => void saved.push(unit),
  saveStops: async (lines) => void saved.push(lines),
};
let app: INestApplication;
let url: string;

before(async () => {
  process.env.API_KEY = KEY;
  const module = await Test.createTestingModule({
    controllers: [HealthController, CatalogController],
    providers: [{ provide: CatalogRepository, useValue: repository }],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});
after(() => app.close());

const call = (path: string, body?: unknown, key: string = KEY) => fetch(url + path, {
  method: body === undefined ? 'GET' : 'PUT',
  headers: { 'content-type': 'application/json', 'x-api-key': key },
  body: body === undefined ? undefined : JSON.stringify(body),
});

test('salud abierta; el catálogo y las escrituras exigen la clave', async () => {
  assert.equal((await fetch(`${url}/health`)).status, 200);
  assert.equal((await call('/api/catalog', undefined, 'otra-clave-distinta-1')).status, 401);
  assert.equal((await call('/api/lines/17', {}, '')).status, 401);
  assert.deepEqual(await (await call('/api/catalog')).json(), { lines: [], units: [], stops: [] });
  assert.equal(saved.length, 0);
});

test('guarda línea, unidad y paradas válidas', async () => {
  const stop = { id: 'S1', name: 'Parada', reference: '', lat: -17.7, lng: -63.1, order: 1, active: true };
  assert.equal((await call('/api/lines/17', { name: 'Línea 17', active: true, waypoints: [[-17.7, -63.1]] })).status, 204);
  assert.equal((await call('/api/units/17/045', { plate: '2345-ABC', max: 20, active: false })).status, 204);
  assert.equal((await call('/api/stops', { lines: { 17: [stop], 44: [] } })).status, 204);
  assert.deepEqual(saved[1], { line: '17', internal: '045', plate: '2345-ABC', max: 20, active: false });
  assert.deepEqual(saved[2], { 17: [{ ...stop, line: '17' }], 44: [] });
});

test('rechaza datos inválidos sin tocar el registro', async () => {
  const count = saved.length;
  for (const [path, body] of [
    ['/api/lines/17', { name: 'x'.repeat(121), active: true, waypoints: [] }],
    ['/api/lines/17', { name: 'x', active: true, waypoints: [[91, 0]] }],
    ['/api/units/17/045', { plate: '2345-ABC', max: 0, active: true }],
    ['/api/stops', { lines: {} }],
    ['/api/stops', { lines: { 17: [{ id: 'S1' }] } }],
  ] as const) {
    assert.equal((await call(path, body)).status, 400, path);
  }
  assert.equal(saved.length, count);
});
