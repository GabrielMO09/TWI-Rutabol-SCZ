import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Tabla creada por infrastructure/postgres/instituciones/upds_db: TypeORM solo la usa. */
@Entity('estudiantes')
export class Student {
  @PrimaryColumn({ type: 'varchar', length: 30 }) matricula: string;
  @Column({ type: 'varchar', length: 20 }) documento: string;
  @Column({ type: 'varchar', length: 80 }) nombres: string;
  @Column({ type: 'varchar', length: 80 }) apellidos: string;
  @Column({ type: 'smallint' }) semestre: number;
  @Column({ type: 'varchar', length: 254 }) correo: string;
  @Column({ type: 'varchar', length: 10 }) estado: 'activo' | 'inactivo' | 'graduado';
}
