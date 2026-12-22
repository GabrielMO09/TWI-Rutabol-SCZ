import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Tabla creada por infrastructure/postgres/instituciones/colegio_lasalle_db: una fila por estudiante y gestion. */
@Entity('estudiantes')
export class Student {
  @PrimaryColumn({ type: 'varchar', length: 20 }) rude: string;
  @Column({ type: 'varchar', length: 20, nullable: true }) ci: string | null;
  @Column({ type: 'varchar', length: 80 }) nombre: string;
  @Column({ type: 'varchar', length: 80 }) apellido: string;
  @Column({ type: 'varchar', length: 20 }) curso: string;
  @Column({ type: 'varchar', length: 12 }) nivel: 'primaria' | 'secundaria';
  @PrimaryColumn({ type: 'smallint' }) gestion: number;
  @Column({ type: 'boolean' }) inscrito: boolean;
}
