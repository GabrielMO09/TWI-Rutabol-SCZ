-- Colegio La Salle (simulado). Una fila por estudiante y gestion.
CREATE TABLE IF NOT EXISTS estudiantes (
  rude     VARCHAR(20) NOT NULL,
  ci       VARCHAR(20),                 -- puede faltar: no se inventa
  nombre   VARCHAR(80) NOT NULL,
  apellido VARCHAR(80) NOT NULL,
  curso    VARCHAR(20) NOT NULL,
  nivel    VARCHAR(12) NOT NULL CHECK (nivel IN ('primaria','secundaria')),
  gestion  SMALLINT    NOT NULL CHECK (gestion BETWEEN 2000 AND 2100),
  inscrito BOOLEAN     NOT NULL DEFAULT true,
  PRIMARY KEY (rude, gestion)
);
GRANT SELECT, INSERT, UPDATE ON estudiantes TO :"app_role";
