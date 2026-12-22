using Microsoft.EntityFrameworkCore;

namespace Nur.Api.Students;

public class NurDbContext(DbContextOptions<NurDbContext> options) : DbContext(options)
{
    public DbSet<Student> Students => Set<Student>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        var student = model.Entity<Student>();
        student.ToTable("Students");
        student.HasKey(s => s.StudentId);
        student.Property(s => s.StudentId).HasMaxLength(30);
        student.Property(s => s.DocumentNumber).HasMaxLength(20);
        student.Property(s => s.GivenName).HasMaxLength(80);
        student.Property(s => s.FamilyName).HasMaxLength(80);
        student.Property(s => s.Email).HasMaxLength(254);
        student.Property(s => s.EnrollmentStatus).HasMaxLength(10);
    }
}
