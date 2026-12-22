namespace Nur.Api.Students;

/// <summary>Tabla creada por infrastructure/sqlserver/instituciones/nur_db: EF Core solo la usa.</summary>
public class Student
{
    public required string StudentId { get; init; }
    public required string DocumentNumber { get; init; }
    public required string GivenName { get; init; }
    public required string FamilyName { get; init; }
    public byte Semester { get; init; }
    public required string Email { get; init; }
    public required string EnrollmentStatus { get; init; }
}
