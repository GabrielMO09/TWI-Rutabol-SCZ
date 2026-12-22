using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Nur.Api.Students;

// La imagen de ASP.NET no trae curl: el healthcheck del contenedor usa el propio binario.
if (args is ["health"])
{
    using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
    var port = Environment.GetEnvironmentVariable("ASPNETCORE_HTTP_PORTS") ?? "8080";
    var response = await http.GetAsync($"http://127.0.0.1:{port}/health");
    return response.IsSuccessStatusCode ? 0 : 1;
}

var builder = WebApplication.CreateBuilder(args);
// Sin trazas de cada petición ni de consultas: podrían llevar datos personales.
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
builder.Logging.AddFilter("Microsoft.EntityFrameworkCore", LogLevel.Warning);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

builder.Services.AddDbContext<NurDbContext>((services, options) =>
{
    var configuration = services.GetRequiredService<IConfiguration>();
    string Required(string name) =>
        configuration[name] is { Length: > 0 } value ? value : throw new InvalidOperationException($"Falta {name}.");
    options.UseSqlServer(new SqlConnectionStringBuilder
    {
        DataSource = Required("DB_HOST"),
        InitialCatalog = Required("DB_NAME"),
        UserID = Required("DB_USER"),
        Password = Required("DB_PASSWORD"),
        // Cifrado activo; el contenedor local usa un certificado autofirmado.
        TrustServerCertificate = true,
    }.ConnectionString);
});
builder.Services.AddScoped<IStudentRepository, EfStudentRepository>();
builder.Services.AddScoped<StudentService>();
builder.Services.AddScoped<ApiKeyFilter>();
// Los nombres de campo son los propios de la NUR (PascalCase), sin convertirlos.
builder.Services.AddControllers().AddJsonOptions(o => o.JsonSerializerOptions.PropertyNamingPolicy = null);

var app = builder.Build();

// Registros locales con el ORM. Se puede repetir: no pisa las filas que ya existen.
if (args is ["seed"])
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<NurDbContext>();
    var existing = (await db.Students.Select(s => s.StudentId).ToListAsync()).ToHashSet();
    db.Students.AddRange(Fixtures.All.Where(s => !existing.Contains(s.StudentId)));
    await db.SaveChangesAsync();
    Console.WriteLine($"Estudiantes en la base: {await db.Students.CountAsync()}.");
    return 0;
}

if ((app.Configuration["API_KEY"] ?? "").Length < 16)
{
    Console.Error.WriteLine("Define API_KEY (16 caracteres o mas).");
    return 1;
}

app.MapGet("/health", async (NurDbContext db) => await db.Database.CanConnectAsync()
    ? Results.Ok(new { status = "ok" })
    : Results.Json(new { message = "Base de datos no disponible." }, statusCode: 503));
app.MapControllers();
await app.RunAsync();
return 0;

public partial class Program;
