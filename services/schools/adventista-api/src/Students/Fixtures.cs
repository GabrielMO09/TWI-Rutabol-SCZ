namespace Adventista.Api.Students;

/// <summary>
/// 30 estudiantes FICTICIOS: 24 vigentes, 3 no inscritos (25-27) y 3 con la gestión vencida (28-30).
/// Los múltiplos de 9 no tienen documento: no se inventa.
/// </summary>
public static class Fixtures
{
    private static readonly string[] Names =
        ["Aarón", "Brenda", "César", "Débora", "Eliseo", "Florencia", "Gerson", "Keren",
         "Josué", "Lidia", "Moisés", "Noemí", "Samuel"];

    private static readonly string[] Surnames =
        ["Aponte", "Barba", "Camacho", "Dávalos", "Espinoza", "Frías", "Galarza", "Hinojosa",
         "Jordán", "Lino", "Montaño", "Ontiveros", "Pereyra", "Rocha", "Soliz"];

    public static IReadOnlyList<Student> For(int year) =>
        Enumerable.Range(1, 30).Select(number => Create(number, year)).ToList();

    private static Student Create(int number, int year)
    {
        var i = number - 1;
        return new Student
        {
            RudeCode = $"AD{number:D6}",
            IdentityDocument = number % 9 == 0 ? null : (94000000 + number).ToString(),
            FullName = $"{Names[i % Names.Length]} {Surnames[i % Surnames.Length]} {Surnames[(i + 5) % Surnames.Length]}",
            GradeLevel = $"{i % 6 + 1}° {(i % 3 == 0 ? "Primaria" : "Secundaria")} {(i % 2 == 0 ? "A" : "B")}",
            AcademicYear = (short)(number <= 27 ? year : year - 1),
            IsEnrolled = number <= 24 || number > 27,
        };
    }
}
