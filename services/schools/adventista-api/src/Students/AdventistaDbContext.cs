using Microsoft.EntityFrameworkCore;

namespace Adventista.Api.Students;

public class AdventistaDbContext(DbContextOptions<AdventistaDbContext> options) : DbContext(options)
{
    public DbSet<Student> Students => Set<Student>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        var student = model.Entity<Student>();
        student.ToTable("Students");
        student.HasKey(s => new { s.RudeCode, s.AcademicYear });
        student.Property(s => s.RudeCode).HasMaxLength(20);
        student.Property(s => s.IdentityDocument).HasMaxLength(20);
        student.Property(s => s.FullName).HasMaxLength(160);
        student.Property(s => s.GradeLevel).HasMaxLength(30);
    }
}
