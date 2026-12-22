import type { Student } from './student.entity';

const NOMBRES = ['Alan', 'Belén', 'Carlos', 'Daniela', 'Emilio', 'Fátima', 'Gael', 'Inés', 'Julián', 'Luciana',
  'Martín', 'Noelia', 'Pablo'];
const APELLIDOS = ['Áñez', 'Balcázar', 'Chávez', 'Durán', 'Fernández', 'Justiniano', 'Méndez', 'Pedraza',
  'Roda', 'Salvatierra', 'Suárez', 'Terrazas', 'Vaca', 'Zambrana', 'Peña'];

/**
 * 30 estudiantes FICTICIOS: 24 vigentes, 3 no inscritos (25-27) y 3 con la gestion vencida (28-30).
 * El primero es la cuenta demo escolar de Rutabol; los multiplos de 9 no tienen CI.
 */
export function studentsFor(year: number): Student[] {
  const demo: Student = {
    rude: 'RUDE80480123', ci: null, nombre: 'Diego', apellido: 'Salvatierra',
    curso: '6° A', nivel: 'secundaria', gestion: year, inscrito: true,
  };
  const generated = Array.from({ length: 29 }, (_, i): Student => {
    const number = i + 2;
    return {
      rude: `LS${String(number).padStart(6, '0')}`,
      ci: number % 9 === 0 ? null : String(96000000 + number),
      nombre: NOMBRES[i % NOMBRES.length],
      apellido: `${APELLIDOS[i % APELLIDOS.length]} ${APELLIDOS[(i + 5) % APELLIDOS.length]}`,
      curso: `${(i % 6) + 1}° ${i % 2 ? 'B' : 'A'}`,
      nivel: i % 3 === 0 ? 'primaria' : 'secundaria',
      gestion: number <= 27 ? year : year - 1,
      inscrito: number <= 24 || number > 27,
    };
  });
  return [demo, ...generated];
}
