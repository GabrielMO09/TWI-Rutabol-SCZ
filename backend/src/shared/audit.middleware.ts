import type { NextFunction, Request, Response } from 'express';
import type { Profile, Role } from '../micros/models';
import { auditScope, AuditService } from './audit.service';

const MUTATING = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
// Envíos automáticos cada pocos segundos: llenarían la auditoría sin decir nada.
const NOISE = [/\/location$/, /^\/api\/credentials\/me$/, /^\/api\/auth\/refresh$/];

const NAMES: [string, RegExp, string][] = [
  ['POST', /\/auth\/register$/, 'cuenta.registrar'],
  ['POST', /\/auth\/login\//, 'sesion.iniciar'],
  ['POST', /\/auth\/logout$/, 'sesion.cerrar'],
  ['DELETE', /\/auth\/sessions\//, 'sesion.revocar'],
  ['POST', /\/auth\/recovery\//, 'clave.recuperar'],
  ['POST', /\/profile\/password$/, 'clave.cambiar'],
  ['PATCH', /\/profile$/, 'perfil.actualizar'],
  ['POST', /\/accreditation\/request$/, 'acreditacion.solicitar'],
  ['POST', /\/accreditation\/confirm-email$/, 'acreditacion.confirmar'],
  ['POST', /\/wallet\/recharge$/, 'saldo.recargar'],
  ['POST', /\/wallet\/(block|unblock|link-physical)$/, 'tarjeta.gestionar'],
  ['POST', /\/tickets$/, 'pasaje.pagar'],
  ['POST', /\/claims$/, 'reclamo.presentar'],
  ['POST', /\/reqs\/[^/]+\/decision$/, 'abordaje.decidir'],
  ['POST', /\/disembark$/, 'aforo.bajada'],
  ['POST', /\/credentials\/verify$/, 'carnet.verificar'],
];

type Actor = { userId: string; role: Role };

/** Cuenta que intenta entrar o registrarse sin sesión; nunca se leen las claves. */
function claimed(path: string, body: unknown): Actor | undefined {
  if (!path.startsWith('/api/auth/')) return undefined;
  const data = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === 'string' ? value.slice(0, 120).toLowerCase() : '');
  if (path.endsWith('/driver')) return { userId: `chofer:${text(data.line)}-${text(data.internal)}`, role: 'chofer' };
  return {
    userId: text(data.id) || text(data.code) || text(data.email) || text(data.ci) || 'anónimo',
    role: path.endsWith('/control') ? 'control' : 'pasajero',
  };
}

/** Deja constancia de toda petición que cambia algo y que la operación no haya auditado por su cuenta. */
export function auditTrail(audit: AuditService, auth: { resolve(authorization?: string): Profile }) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const { method, path } = request;
    if (!MUTATING.has(method) || NOISE.some((pattern) => pattern.test(path))) return next();

    let session: Actor | undefined;
    try {
      session = auth.resolve(request.headers.authorization);
    } catch {
      session = undefined; // sin sesión válida: solo interesa en /api/auth
    }

    let reply: { profile?: Profile; message?: unknown } | undefined;
    const json = response.json.bind(response);
    response.json = (body) => {
      reply = body as typeof reply;
      return json(body);
    };

    const scope = { logged: false };
    response.on('finish', () => {
      // Al entrar o registrarse manda la cuenta nueva, no la sesión que ya estuviera abierta.
      const entering = /\/auth\/(register|login\/|recovery\/)/.test(path);
      const actor = entering ? reply?.profile ?? claimed(path, request.body) : session ?? claimed(path, request.body);
      if (scope.logged || !actor) return;
      const ok = response.statusCode < 400;
      const name = NAMES.find(([verb, pattern]) => verb === method && pattern.test(path))?.[2];
      audit.log(
        actor, name ?? `${method} ${path.replace('/api/', '')}`, path.replace('/api/', ''), ok ? 'ok' : 'error',
        ok ? 'Operación completada.'
          : typeof reply?.message === 'string' ? reply.message : `HTTP ${response.statusCode}`,
      );
    });
    auditScope.run(scope, () => next());
  };
}
