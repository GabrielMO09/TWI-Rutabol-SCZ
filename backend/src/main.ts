import './env';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { InputPipe } from './shared/input.pipe';
import { sessionCookieAuthorization } from './shared/session-cookie';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module';
import { AuthService } from './auth/auth.service';
import { auditTrail } from './shared/audit.middleware';
import { AuditService } from './shared/audit.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });
  // Tras un proxy HTTPS (RNF-04): TRUST_PROXY=1 (nº de saltos) o una lista de IP/CIDR del proxy.
  if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isInteger(hops) ? hops : process.env.TRUST_PROXY);
  }
  // La API la consume el frontend desde otro origen: sin esto Firefox y Safari bloquean las respuestas (CORP same-origin).
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(sessionCookieAuthorization);
  app.useGlobalPipes(new InputPipe());
  app.useBodyParser('json', { limit: '5mb' });
  // Después de leer el cuerpo: antes se perdería el contexto de la petición.
  app.use(auditTrail(app.get(AuditService, { strict: false }), app.get(AuthService, { strict: false })));
  app.enableCors({
    origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    credentials: true,
  });
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3001);
}

void bootstrap();
