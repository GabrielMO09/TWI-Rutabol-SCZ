-- Unidad Educativa Adventista Plan Tres Mil (simulada). Una fila por estudiante y gestion.
IF OBJECT_ID(N'dbo.Students', N'U') IS NULL
CREATE TABLE dbo.Students (
  RudeCode         NVARCHAR(20)  NOT NULL,
  IdentityDocument NVARCHAR(20)  NULL,        -- puede faltar: no se inventa
  FullName         NVARCHAR(160) NOT NULL,
  GradeLevel       NVARCHAR(30)  NOT NULL,
  AcademicYear     SMALLINT      NOT NULL CHECK (AcademicYear BETWEEN 2000 AND 2100),
  IsEnrolled       BIT           NOT NULL DEFAULT 1,
  PRIMARY KEY (RudeCode, AcademicYear)
);
GO
GRANT SELECT, INSERT, UPDATE ON dbo.Students TO [$(usr)];
GO
