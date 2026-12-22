import { ConflictException, HttpException, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database/database.service';

export const NOT_SAVED = 'No se pudo guardar en la base de datos. No se aplicó el cambio.';

/** Transacción cuyo fallo se le informa a quien hizo la petición, sin detalles de la base. */
export async function write(db: DatabaseService, work: (client: PoolClient) => Promise<void>, duplicated = 'El registro ya existe.') {
  try {
    await db.tx(work);
  } catch (error) {
    if (error instanceof HttpException) throw error;
    if ((error as { code?: string }).code === '23505') throw new ConflictException(duplicated);
    new Logger('Repository').error(`No se pudo guardar: ${(error as Error).message}`);
    throw new ServiceUnavailableException(NOT_SAVED);
  }
}
