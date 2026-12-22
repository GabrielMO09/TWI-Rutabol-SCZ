namespace Adventista.Api.Students;

/// <summary>Tabla creada por infrastructure/sqlserver/instituciones/colegio_adventista_db: una fila por estudiante y gestión.</summary>
public class Student
{
    public required string RudeCode { get; init; }
    public string? IdentityDocument { get; init; }
    public required string FullName { get; init; }
    public required string GradeLevel { get; init; }
    public short AcademicYear { get; init; }
    public bool IsEnrolled { get; init; }
}

public record StudentResult(string RudeCode, string? IdentityDocument, string FullName, string GradeLevel,
    short AcademicYear, bool IsEnrolled, bool IsCurrent)
{
    /// <summary>La gestión escolar es el año calendario.</summary>
    public static StudentResult From(Student s, int year) => new(s.RudeCode, s.IdentityDocument, s.FullName,
        s.GradeLevel, s.AcademicYear, s.IsEnrolled, s.IsEnrolled && s.AcademicYear == year);
}
