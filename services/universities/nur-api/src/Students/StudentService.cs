using System.Text.Json;
using System.Text.RegularExpressions;

namespace Nur.Api.Students;

public partial class StudentService(IStudentRepository students)
{
    // \z y no $: en .NET "$" acepta un salto de línea al final.
    [GeneratedRegex(@"^[A-Za-z0-9@._-]{3,30}\z")]
    private static partial Regex Allowed();

    /// <summary>Acepta exactamente una clave: StudentId o DocumentNumber. Null si la entrada es inválida.</summary>
    public static StudentKey? ParseKey(JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object) return null;
        var fields = body.EnumerateObject().ToArray();
        if (fields is not [{ Value.ValueKind: JsonValueKind.String } field]) return null;
        var value = field.Value.GetString()!;
        if (!Allowed().IsMatch(value)) return null;
        return field.Name switch
        {
            "StudentId" => new StudentKey(value, null),
            "DocumentNumber" when value.Length <= 20 => new StudentKey(null, value),
            _ => null,
        };
    }

    public Task<Student?> FindAsync(StudentKey key) => students.FindAsync(key);

    public Task<List<Student>> ListAsync() => students.AllAsync();
}
