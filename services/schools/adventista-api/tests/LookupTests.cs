using System.Net.Http.Json;
using System.Net;
using System.Text;
using System.Text.Json;
using Adventista.Api.Students;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Hosting;
using Xunit;

public class LookupTests : IDisposable
{
    private const string Key = "clave-solo-de-prueba-123";
    private static readonly IReadOnlyList<Student> All = Fixtures.For(DateTime.Now.Year);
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
        public Task<List<Student>> AllAsync() => Task.FromResult(All.ToList());

        public Task<Student?> FindLatestAsync(StudentQuery query) => Task.FromResult(All.FirstOrDefault(s =>
            query.RudeCode != null ? s.RudeCode == query.RudeCode : s.IdentityDocument == query.IdentityDocument));
    }

    private Task<HttpResponseMessage> Lookup(string json, string? key = Key)
    {
        var client = _factory.CreateClient();
        if (key is not null) client.DefaultRequestHeaders.Add("X-API-Key", key);
        return client.PostAsync("/api/students/lookup", new StringContent(json, Encoding.UTF8, "application/json"));
    }

    private static async Task<JsonElement> Body(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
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
        Assert.Equal(30, All.Select(s => s.RudeCode).Distinct().Count());
        var documents = All.Select(s => s.IdentityDocument).OfType<string>().ToList();
        Assert.Equal(documents.Count, documents.Distinct().Count());
    }

    [Theory]
    [InlineData("""{"RudeCode":"ad000001"}""")]
    [InlineData("""{"IdentityDocument":"94000001"}""")]
    [InlineData("""{"RudeCode":"AD000001","IdentityDocument":"94000001"}""")]
    public async Task RegistroValidoEstaVigente(string json)
    {
        var body = await Body(await Lookup(json));
        Assert.Equal("AD000001", body.GetProperty("RudeCode").GetString());
        Assert.True(body.GetProperty("IsCurrent").GetBoolean());
    }

    [Theory]
    [InlineData("AD000025")]
    [InlineData("AD000030")]
    public async Task NoInscritoOGestionVencidaNoEstaVigente(string rude) =>
        Assert.False((await Body(await Lookup($$"""{"RudeCode":"{{rude}}"}"""))).GetProperty("IsCurrent").GetBoolean());

    [Theory]
    [InlineData("AD000001")]
    [InlineData("AD000009")]
    public async Task IdentidadDiscordanteOSinDocumentoResponde409(string rude) =>
        Assert.Equal(HttpStatusCode.Conflict,
            (await Lookup($$"""{"RudeCode":"{{rude}}","IdentityDocument":"11111111"}""")).StatusCode);

    [Fact]
    public async Task InexistenteResponde404() =>
        Assert.Equal(HttpStatusCode.NotFound, (await Lookup("""{"RudeCode":"AD999999"}""")).StatusCode);

    [Theory]
    [InlineData("{}")]
    [InlineData("[]")]
    [InlineData("{mal")]
    [InlineData("""{"RudeCode":""}""")]
    [InlineData("""{"RudeCode":"abc\n"}""")]
    [InlineData("""{"RudeCode":{"x":1}}""")]
    [InlineData("""{"IdentityDocument":"123456789012345678901"}""")]
    [InlineData("""{"FullName":"Aaron"}""")]
    [InlineData("""{"RudeCode":"AD000001","extra":"1"}""")]
    public async Task EntradaInvalidaResponde400(string json) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await Lookup(json)).StatusCode);

    [Theory]
    [InlineData(null)]
    [InlineData("otra-clave-de-prueba-000")]
    public async Task SinClaveOConClaveEquivocadaResponde401(string? key) =>
        Assert.Equal(HttpStatusCode.Unauthorized, (await Lookup("""{"RudeCode":"AD000001"}""", key)).StatusCode);
}
