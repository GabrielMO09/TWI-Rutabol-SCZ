-- UTEPSA (simulada). Fase 02: la API en Laravel usa esta tabla con Eloquent.
CREATE TABLE IF NOT EXISTS students (
  student_code        VARCHAR(30)  PRIMARY KEY,
  identity_number     VARCHAR(20)  NOT NULL UNIQUE,
  first_name          VARCHAR(80)  NOT NULL,
  last_name           VARCHAR(80)  NOT NULL,
  academic_level      TINYINT UNSIGNED NOT NULL CHECK (academic_level BETWEEN 1 AND 12),
  institutional_email VARCHAR(254) NOT NULL UNIQUE,
  academic_status     ENUM('active','inactive','graduated') NOT NULL DEFAULT 'active'
);
