using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Adventista.Api.Students;

public class ApiKeyFilter(IConfiguration configuration) : IAuthorizationFilter
{
    public void OnAuthorization(AuthorizationFilterContext context)
    {
        var expected = configuration["API_KEY"] ?? "";
        var given = context.HttpContext.Request.Headers["X-API-Key"].ToString();
        // Sin clave configurada se cierra: nunca queda abierta por olvido.
        if (expected.Length < 16 || !CryptographicOperations.FixedTimeEquals(Hash(expected), Hash(given)))
        {
            context.Result = new ObjectResult(new { message = "No autorizado." }) { StatusCode = 401 };
        }
    }

    private static byte[] Hash(string value) => SHA256.HashData(Encoding.UTF8.GetBytes(value));
}
