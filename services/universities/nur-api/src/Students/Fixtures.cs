using System.Globalization;
using System.Text;

namespace Nur.Api.Students;

/// <summary>30 estudiantes FICTICIOS: 24 Enrolled, 3 Withdrawn y 3 Graduated.</summary>
public static class Fixtures
{
    private static readonly string[] Given =
        ["Alejandra", "Benjamín", "Cecilia", "David", "Estefanía", "Gonzalo", "Helena", "Ignacio",
         "Julieta", "Kevin", "Lorena", "Mateo", "Natalia"];

    private static readonly string[] Family =
        ["Arce", "Bejarano", "Céspedes", "Daza", "Eyzaguirre", "Fernández", "Gil", "Heredia",
         "Iriarte", "Jiménez", "Lazcano", "Molina", "Ortubé", "Paz", "Quiroga"];

    public static IReadOnlyList<Student> All { get; } = Enumerable.Range(1, 30).Select(Create).ToList();

    private static Student Create(int number)
    {
        var given = Given[(number - 1) % Given.Length];
        var first = Family[(number - 1) % Family.Length];
        return new Student
        {
            StudentId = $"NUR-2026-{number:D4}",
            DocumentNumber = (97000000 + number).ToString(CultureInfo.InvariantCulture),
            GivenName = given,
            FamilyName = $"{first} {Family[(number * 3 + 4) % Family.Length]}",
            Semester = (byte)((number - 1) % 10 + 1),
            Email = $"{Ascii(given)}.{Ascii(first)}.{number}@nur.edu",
            EnrollmentStatus = number <= 24 ? "Enrolled" : number <= 27 ? "Withdrawn" : "Graduated",
        };
    }

    private static string Ascii(string value) => new string(value.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray())
        .ToLowerInvariant();
}
