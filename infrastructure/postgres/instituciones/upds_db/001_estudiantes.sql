-- UPDS (simulada). Fase 02: la API en NestJS usa esta tabla con TypeORM, sin synchronize.
CREATE TABLE IF NOT EXISTS estudiantes (
  matricula  VARCHAR(30)  PRIMARY KEY,
  documento  VARCHAR(20)  NOT NULL UNIQUE,
  nombres    VARCHAR(80)  NOT NULL,
  apellidos  VARCHAR(80)  NOT NULL,
  semestre   SMALLINT     NOT NULL CHECK (semestre BETWEEN 1 AND 12),
  correo     VARCHAR(254) NOT NULL UNIQUE CHECK (correo = lower(correo)),
  estado     VARCHAR(10)  NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo','inactivo','graduado'))
);
GRANT SELECT, INSERT, UPDATE ON estudiantes TO :"app_role";
