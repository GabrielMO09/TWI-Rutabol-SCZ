using System.Text.Json;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Nur.Api.Students;
using Xunit;

public class LookupTests : IDisposable
{
    private const string Key = "clave-solo-de-prueba-123";
    private readonly WebApplicationFactory<Program> _factory;

    public LookupTests()
    {
        Environment.SetEnvironmentVariable("API_KEY", Key);
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(s => s.AddSingleton<IStudentRepository, InMemory>()));
    }

    public void Dispose() => _factory.Dispose();

    private sealed class InMemory : IStudentRepository
    {
        public Task<List<Student>> AllAsync() => Task.FromResult(Fixtures.All.ToList());

        public Task<Student?> FindAsync(StudentKey key) => Task.FromResult(Fixtures.All.FirstOrDefault(
            s => key.StudentId != null ? s.StudentId == key.StudentId : s.DocumentNumber == key.DocumentNumber));
    }

    private Task<HttpResponseMessage> Lookup(string json, string? key = Key)
    {
        var client = _factory.CreateClient();
        if (key is not null) client.DefaultRequestHeaders.Add("X-API-Key", key);
        return client.PostAsync("/api/students/lookup", new StringContent(json, Encoding.UTF8, "application/json"));
    }

    [Fact]
    public async Task ElListadoExigeLaClaveYDevuelveUnaFilaPorEstudiante()
    {
        var client = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/students")).StatusCode);
        client.DefaultRequestHeaders.Add("X-API-Key", Key);
        var rows = await client.GetFromJsonAsync<List<JsonElement>>("/api/students");
        Assert.Equal(30, rows!.Count);
    }

    [Fact]
    public void HayTreintaEstudiantesSinClavesRepetidas()
    {
        Assert.Equal(30, Fixtures.All.Select(s => s.StudentId).Distinct().Count());
        Assert.Equal(30, Fixtures.All.Select(s => s.DocumentNumber).Distinct().Count());
        Assert.Equal(30, Fixtures.All.Select(s => s.Email).Distinct().Count());
    }

    [Theory]
    [InlineData(1, "Enrolled")]
    [InlineData(25, "Withdrawn")]
    [InlineData(30, "Graduated")]
    public async Task EncuentraPorIdentificadorODocumento(int number, string status)
    {
        var expected = Fixtures.All[number - 1];
        foreach (var json in new[] { $$"""{"StudentId":"{{expected.StudentId}}"}""", $$"""{"DocumentNumber":"{{expected.DocumentNumber}}"}""" })
        {
            var response = await Lookup(json);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var body = await response.Content.ReadFromJsonAsync<Dictionary<string, object>>();
            Assert.Equal(status, body!["EnrollmentStatus"].ToString());
            Assert.Equal(expected.StudentId, body["StudentId"].ToString());
        }
    }

    [Fact]
    public async Task InexistenteResponde404() =>
        Assert.Equal(HttpStatusCode.NotFound, (await Lookup("""{"StudentId":"NUR-0000-0000"}""")).StatusCode);

    [Theory]
    [InlineData("{}")]
    [InlineData("[]")]
    [InlineData("{mal")]
    [InlineData("""{"StudentId":""}""")]
    [InlineData("""{"StudentId":"abc\n"}""")]
    [InlineData("""{"StudentId":{"x":1}}""")]
    [InlineData("""{"DocumentNumber":"123456789012345678901"}""")]
    [InlineData("""{"StudentId":"abc","DocumentNumber":"123"}""")]
    [InlineData("""{"Email":"a@b.co"}""")]
    public async Task EntradaInvalidaResponde400(string json) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await Lookup(json)).StatusCode);

    [Theory]
    [InlineData(null)]
    [InlineData("otra-clave-de-prueba-000")]
    public async Task SinClaveOConClaveEquivocadaResponde401(string? key) =>
        Assert.Equal(HttpStatusCode.Unauthorized, (await Lookup("""{"StudentId":"NUR-2026-0001"}""", key)).StatusCode);
}
