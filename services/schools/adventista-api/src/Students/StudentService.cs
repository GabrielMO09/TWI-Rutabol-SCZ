using System.Text.Json;
using System.Text.RegularExpressions;

namespace Adventista.Api.Students;

public partial class StudentService(IStudentRepository students)
{
    // \z y no $: en .NET "$" acepta un salto de línea al final.
    [GeneratedRegex(@"^[A-Za-z0-9-]{3,20}\z")]
    private static partial Regex Allowed();

    /// <summary>Acepta RudeCode, IdentityDocument o ambos. Null si la entrada es inválida.</summary>
    public static StudentQuery? Parse(JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object) return null;
        string? rude = null, document = null;
        foreach (var field in body.EnumerateObject())
        {
            if (field.Value.ValueKind != JsonValueKind.String) return null;
            var value = field.Value.GetString()!;
            if (!Allowed().IsMatch(value)) return null;
            if (field.Name == "RudeCode") rude = value.ToUpperInvariant();
            else if (field.Name == "IdentityDocument") document = value.ToUpperInvariant();
            else return null;
        }
        return rude is null && document is null ? null : new StudentQuery(rude, document);
    }

    public Task<Student?> FindAsync(StudentQuery query) => students.FindLatestAsync(query);

    /// <summary>La fila más reciente de cada estudiante.</summary>
    public async Task<List<Student>> ListAsync() => (await students.AllAsync()).DistinctBy(s => s.RudeCode).ToList();
}
