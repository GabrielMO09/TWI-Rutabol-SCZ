using Microsoft.EntityFrameworkCore;

namespace Adventista.Api.Students;

/// <summary>Al menos una de las dos claves tiene valor.</summary>
public record StudentQuery(string? RudeCode, string? IdentityDocument);

/// <summary>Patrón Repository: el servicio no sabe que detrás hay EF Core.</summary>
public interface IStudentRepository
{
    /// <summary>La fila de la gestión más reciente, por RUDE o, si no viene, por documento.</summary>
    Task<Student?> FindLatestAsync(StudentQuery query);

    /// <summary>Todas las filas, la gestión más reciente primero.</summary>
    Task<List<Student>> AllAsync();
}

public class EfStudentRepository(AdventistaDbContext db) : IStudentRepository
{
    public Task<List<Student>> AllAsync() => db.Students.AsNoTracking()
        .OrderByDescending(s => s.AcademicYear).ThenBy(s => s.FullName).ToListAsync();

    public Task<Student?> FindLatestAsync(StudentQuery query) => db.Students.AsNoTracking()
        .Where(s => query.RudeCode != null ? s.RudeCode == query.RudeCode : s.IdentityDocument == query.IdentityDocument)
        .OrderByDescending(s => s.AcademicYear)
        .FirstOrDefaultAsync();
}
