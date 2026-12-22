import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor() {
    const key = process.env.API_KEY ?? '';
    // Sin clave la API no arranca: nunca queda abierta por olvido.
    if (key.length < 16) throw new Error('Define API_KEY (16 caracteres o mas).');
    this.expected = digest(key);
  }

  canActivate(context: ExecutionContext): boolean {
    const given: unknown = context.switchToHttp().getRequest().headers['x-api-key'];
    if (typeof given !== 'string' || !timingSafeEqual(digest(given), this.expected)) {
      throw new UnauthorizedException('No autorizado.');
    }
    return true;
  }
}
