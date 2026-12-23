import { fixText, repairEncoding } from './repair-encoding';

const broken = (text: string) => Buffer.from(text, 'utf8').toString('latin1');

describe('textos mal codificados', () => {
  it('devuelve las tildes y no toca lo que ya está bien', () => {
    for (const text of ['Lucía Vaca', 'Raúl', 'José Taborga', 'validación ¿está?', 'Muñoz']) {
      expect(fixText(broken(text))).toBe(text);
      expect(fixText(text)).toBe(text);
    }
    expect(fixText('Ã‘uflo de ChÃ¡vez')).toBe('Ñuflo de Chávez');
  });

  it('actualiza solo filas dañadas y suma las reparadas', async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 1 });
    expect(await repairEncoding({ query })).toBe(query.mock.calls.length);
    for (const [sql] of query.mock.calls) expect(sql).toContain("~ '[ÃÂ]'");
  });
});
