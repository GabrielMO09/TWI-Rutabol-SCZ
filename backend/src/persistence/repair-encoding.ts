import type { Db } from '../database/database.service';

// Textos cargados como Latin-1 siendo UTF-8 ("LucÃ­a" en vez de "Lucía").
const PAIRS = [...'áéíóúüñÁÉÍÓÚÑ¿¡°·'].map((char) => [Buffer.from(char, 'utf8').toString('latin1'), char]);
// Con WIN1252 el segundo byte de las mayúsculas se ve distinto que con Latin-1.
PAIRS.push(...[...'ÁÉÍÓÚÑ'].map((char) => [new TextDecoder('windows-1252').decode(Buffer.from(char, 'utf8')), char]));

export const fixText = (value: string): string =>
  PAIRS.reduce((text, [bad, good]) => text.replaceAll(bad, good), value);

// transaccion_pago.razon_tarifa no está: el rol de la app no puede modificarla; se corrige al leer.
const COLUMNS = [
  ['usuario', 'nombre_completo'], ['viaje', 'ruta_nombre'], ['notificacion', 'titulo'],
  ['notificacion', 'mensaje'], ['alerta', 'mensaje'], ['reclamo', 'descripcion'],
  ['incidencia', 'descripcion'], ['seguimiento_reclamo', 'accion'],
];

/** Repara en la base los textos mal codificados. Sin filas dañadas no escribe nada. */
export async function repairEncoding(db: Pick<Db, 'query'>): Promise<number> {
  let repaired = 0;
  for (const [table, column] of COLUMNS) {
    const expression = PAIRS.reduce((sql, _, i) => `replace(${sql},$${i * 2 + 1},$${i * 2 + 2})`, column);
    const result = await db.query(
      `UPDATE rutabol.${table} SET ${column}=${expression} WHERE ${column} ~ '[ÃÂ]'`,
      PAIRS.flat(),
    );
    repaired += result.rowCount ?? 0;
  }
  return repaired;
}
