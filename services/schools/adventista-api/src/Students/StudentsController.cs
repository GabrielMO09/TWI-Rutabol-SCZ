using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace Adventista.Api.Students;

[ApiController]
[Route("api/students")]
[ServiceFilter(typeof(ApiKeyFilter))]
public class StudentsController(StudentService students) : ControllerBase
{
    // Solo consulta, para el panel del Centro de Control.
    [HttpGet]
    public async Task<IActionResult> List() =>
        Ok((await students.ListAsync()).Select(s => StudentResult.From(s, DateTime.Now.Year)));

    // POST y no GET: el RUDE o el documento no quedan en URLs ni en logs.
    [HttpPost("lookup")]
    public async Task<IActionResult> Lookup([FromBody] JsonElement body)
    {
        var query = StudentService.Parse(body);
        if (query is null)
        {
            return BadRequest(new { message = "Envia \"RudeCode\", \"IdentityDocument\" o ambos, con valores validos." });
        }
        var student = await students.FindAsync(query);
        if (student is null) return NotFound(new { message = "Estudiante no encontrado." });
        // Sin documento registrado no se puede confirmar la identidad: también es discordante.
        if (query.IdentityDocument is not null && student.IdentityDocument != query.IdentityDocument)
        {
            return Conflict(new { message = "El documento no coincide con el RUDE." });
        }
        return Ok(StudentResult.From(student, DateTime.Now.Year));
    }
}
