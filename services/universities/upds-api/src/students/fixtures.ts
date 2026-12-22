import type { Student } from './student.entity';

// 30 estudiantes FICTICIOS. Los dos primeros son las cuentas demo de Rutabol (matricula = correo,
// igual que en registro_academico); 24 activos, 3 inactivos y 3 graduados.
const demo: Student[] = [
  ['estudiante@upds.edu.bo', '99000001', 'Estudiante', 'de Prueba'],
  ['lucia.vaca@upds.edu.bo', '99000002', 'Lucía', 'Vaca'],
].map(([correo, documento, nombres, apellidos]) => ({
  matricula: correo, documento, nombres, apellidos, semestre: 7, correo, estado: 'activo' as const,
}));

const NOMBRES = ['Ana', 'Bruno', 'Camila', 'Diego', 'Elena', 'Fabio', 'Gabriela', 'Hugo', 'Ivana', 'Javier',
  'Karen', 'Luis', 'Mariana', 'Nicolás'];
const APELLIDOS = ['Aguilera', 'Barbery', 'Cuéllar', 'Dorado', 'Egüez', 'Flores', 'Gutiérrez', 'Hurtado',
  'Justiniano', 'Limpias', 'Melgar', 'Ortiz', 'Parada', 'Ribera'];

const ascii = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const generated: Student[] = Array.from({ length: 28 }, (_, i) => {
  const number = i + 3;
  const nombres = NOMBRES[i % NOMBRES.length];
  const apellidos = `${APELLIDOS[i % APELLIDOS.length]} ${APELLIDOS[(i * 3 + 5) % APELLIDOS.length]}`;
  return {
    matricula: `UPDS-2026-${String(number).padStart(4, '0')}`,
    documento: String(99000000 + number),
    nombres,
    apellidos,
    semestre: (i % 10) + 1,
    correo: `${ascii(nombres)}.${ascii(apellidos).split(' ')[0]}.${number}@upds.edu.bo`,
    estado: number <= 24 ? 'activo' : number <= 27 ? 'inactivo' : 'graduado',
  };
});

export const STUDENTS: Student[] = [...demo, ...generated];
