import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { MemoryService } from '../micros/memory.service';
import { auditTrail } from './audit.middleware';
import { AuditService } from './audit.service';
import { EventsService } from './events.service';

describe('Rastro de auditoría por petición', () => {
  const profile = { userId: '7654321', role: 'pasajero' as const, name: 'P', status: 'activo' as const };
  let memory: MemoryService;
  let audit: AuditService;

  beforeEach(() => {
    memory = new MemoryService(new EventsService());
    audit = new AuditService(memory);
  });
  afterEach(() => memory.onModuleDestroy());

  function send(method: string, path: string, status = 201, options: {
    session?: boolean; reply?: unknown; body?: unknown; handler?: () => void;
  } = {}) {
    const auth = {
      resolve: () => {
        if (!options.session) throw new Error('sin sesión');
        return profile;
      },
    };
    const request = { method, path, headers: {}, body: options.body } as unknown as Request;
    const response = Object.assign(new EventEmitter(), {
      statusCode: status, json: (value: unknown) => value,
    }) as unknown as Response;
    auditTrail(audit, auth)(request, response, () => {
      options.handler?.();
      response.json(options.reply ?? {});
    });
    response.emit('finish');
    return memory.audit;
  }

  it('anota quién hizo un pago, con un nombre legible', () => {
    expect(send('POST', '/api/tickets', 201, { session: true })).toMatchObject([
      { actorId: '7654321', actorRole: 'pasajero', action: 'pasaje.pagar', result: 'ok' },
    ]);
  });

  it('anota el inicio de sesión con la cuenta que respondió el servidor', () => {
    expect(send('POST', '/api/auth/login/passenger', 201, {
      body: { id: 'P@X.BO' }, reply: { profile },
    })).toMatchObject([{ actorId: '7654321', action: 'sesion.iniciar', result: 'ok' }]);
  });

  it('con otra sesión abierta, el acceso se anota a la cuenta que entra', () => {
    const other = { userId: 'otra@x.bo', role: 'pasajero' as const };
    expect(send('POST', '/api/auth/login/passenger', 201, {
      session: true, body: { id: 'otra@x.bo' }, reply: { profile: other },
    })).toMatchObject([{ actorId: 'otra@x.bo' }]);
    expect(send('POST', '/api/auth/login/control', 401, { session: true, body: { id: 'c@x.bo' } }).at(-1))
      .toMatchObject({ actorId: 'c@x.bo', actorRole: 'control', result: 'error' });
  });

  it('anota un inicio de sesión fallido sin guardar la clave', () => {
    const [entry] = send('POST', '/api/auth/login/driver', 401, {
      body: { line: '17', internal: '045', pin: '9999' }, reply: { message: 'Incorrectos.' },
    });
    expect(entry).toMatchObject({ actorId: 'chofer:17-045', actorRole: 'chofer', result: 'error', detail: 'Incorrectos.' });
    expect(JSON.stringify(entry)).not.toContain('9999');
  });

  it('no repite lo que la operación ya auditó', () => {
    const entries = send('POST', '/api/incidents', 201, {
      session: true, handler: () => audit.log(profile, 'incidente.reportar', 'x', 'ok', 'd'),
    });
    expect(entries).toHaveLength(1);
  });

  it('ignora consultas, el GPS, el QR y las peticiones anónimas', () => {
    send('GET', '/api/tickets/me', 200, { session: true });
    send('POST', '/api/micros/17-045/location', 201, { session: true });
    send('POST', '/api/credentials/me', 201, { session: true });
    send('POST', '/api/tickets', 401);
    expect(memory.audit).toEqual([]);
  });
});
