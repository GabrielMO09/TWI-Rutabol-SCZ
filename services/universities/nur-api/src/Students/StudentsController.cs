using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace Nur.Api.Students;

[ApiController]
[Route("api/students")]
[ServiceFilter(typeof(ApiKeyFilter))]
public class StudentsController(StudentService students) : ControllerBase
{
    // Solo consulta, para el panel del Centro de Control.
    [HttpGet]
    public async Task<IActionResult> List() => Ok(await students.ListAsync());

    // POST y no GET: el identificador o el documento no quedan en URLs ni en logs.
    [HttpPost("lookup")]
    public async Task<IActionResult> Lookup([FromBody] JsonElement body)
    {
        var key = StudentService.ParseKey(body);
        if (key is null)
        {
            return BadRequest(new { message = "Envia solo \"StudentId\" o solo \"DocumentNumber\", con un valor valido." });
        }
        var student = await students.FindAsync(key);
        return student is null ? NotFound(new { message = "Estudiante no encontrado." }) : Ok(student);
    }
}
