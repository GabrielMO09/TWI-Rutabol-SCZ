import type { PoolClient } from 'pg';
import type { Profile, Secret } from '../micros/models';

/** Hash de la semilla SQL: ninguna contraseña lo cumple. */
export const LOCKED_HASH = `scrypt$bloqueada$${'0'.repeat(128)}`;

export const encodeSecret = (secret: Secret) => `scrypt$${secret.salt}$${secret.hash.toString('hex')}`;
export function decodeSecret(text: string): Secret {
  const [, salt, hash] = text.split('$');
  return { salt, hash: Buffer.from(hash, 'hex') };
}

/** Guarda un usuario y su rol. Con `insertOnly` un identificador repetido falla en vez de sobrescribir. */
export async function saveUser(
  client: Pick<PoolClient, 'query'>, id: string, profile: Profile, secret: Secret, insertOnly = false,
) {
  await client.query(
    `INSERT INTO rutabol.usuario(identificador,nombre_completo,codigo,correo,foto,categoria,
                                 password_hash,estado,ci,telefono,acepto_terminos_en)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,to_timestamp($11/1000.0))${insertOnly ? '' : `
     ON CONFLICT (identificador) DO UPDATE SET nombre_completo=EXCLUDED.nombre_completo,
       codigo=EXCLUDED.codigo,foto=EXCLUDED.foto,categoria=EXCLUDED.categoria,
       password_hash=EXCLUDED.password_hash,estado=EXCLUDED.estado,
       ci=coalesce(EXCLUDED.ci,usuario.ci),correo=coalesce(EXCLUDED.correo,usuario.correo),
       telefono=coalesce(EXCLUDED.telefono,usuario.telefono),
       acepto_terminos_en=coalesce(EXCLUDED.acepto_terminos_en,usuario.acepto_terminos_en)`}`,
    [
      id, profile.name, profile.code ?? profile.busId ?? null,
      profile.email ?? (profile.role !== 'chofer' && id.includes('@') ? id : null),
      profile.photo ?? null, profile.category ?? null,
      encodeSecret(secret), profile.status, profile.ci ?? null,
      profile.phone ?? null, profile.acceptedTermsAt ?? null,
    ],
  );
  await client.query(
    `INSERT INTO rutabol.usuario_rol(id_usuario,id_rol)
     SELECT u.id_usuario,r.id_rol FROM rutabol.usuario u, rutabol.rol r
      WHERE u.identificador=$1 AND r.nombre=$2 ON CONFLICT DO NOTHING`,
    [id, profile.role],
  );
}
