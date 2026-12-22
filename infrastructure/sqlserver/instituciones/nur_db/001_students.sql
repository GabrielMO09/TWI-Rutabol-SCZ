-- Universidad NUR (simulada). Fase 02: la API en ASP.NET Core usa esta tabla con EF Core.
IF OBJECT_ID(N'dbo.Students', N'U') IS NULL
CREATE TABLE dbo.Students (
  StudentId        NVARCHAR(30)  NOT NULL PRIMARY KEY,
  DocumentNumber   NVARCHAR(20)  NOT NULL UNIQUE,
  GivenName        NVARCHAR(80)  NOT NULL,
  FamilyName       NVARCHAR(80)  NOT NULL,
  Semester         TINYINT       NOT NULL CHECK (Semester BETWEEN 1 AND 12),
  Email            NVARCHAR(254) NOT NULL UNIQUE,
  EnrollmentStatus NVARCHAR(10)  NOT NULL DEFAULT N'Enrolled'
                   CHECK (EnrollmentStatus IN (N'Enrolled', N'Withdrawn', N'Graduated'))
);
GO
GRANT SELECT, INSERT, UPDATE ON dbo.Students TO [$(usr)];
GO
