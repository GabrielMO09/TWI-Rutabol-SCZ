using Microsoft.EntityFrameworkCore;

namespace Nur.Api.Students;

/// <summary>Exactamente una de las dos claves tiene valor.</summary>
public record StudentKey(string? StudentId, string? DocumentNumber);

/// <summary>Patrón Repository: el servicio no sabe que detrás hay EF Core.</summary>
public interface IStudentRepository
{
    Task<Student?> FindAsync(StudentKey key);
    Task<List<Student>> AllAsync();
}

public class EfStudentRepository(NurDbContext db) : IStudentRepository
{
    public Task<List<Student>> AllAsync() => db.Students.AsNoTracking().OrderBy(s => s.FamilyName).ToListAsync();

    public Task<Student?> FindAsync(StudentKey key) => db.Students.AsNoTracking().FirstOrDefaultAsync(
        s => key.StudentId != null ? s.StudentId == key.StudentId : s.DocumentNumber == key.DocumentNumber);
}
