-- Colegio Domingo Savio (simulado). Una fila por estudiante y gestion.
CREATE TABLE IF NOT EXISTS students (
  registration_code VARCHAR(20)  NOT NULL,
  document          VARCHAR(20),          -- puede faltar: no se inventa
  full_name         VARCHAR(160) NOT NULL,
  grade             VARCHAR(20)  NOT NULL,
  education_level   ENUM('primary','secondary') NOT NULL,
  school_year       SMALLINT UNSIGNED NOT NULL CHECK (school_year BETWEEN 2000 AND 2100),
  enrollment_status ENUM('enrolled','withdrawn') NOT NULL DEFAULT 'enrolled',
  PRIMARY KEY (registration_code, school_year)
);
