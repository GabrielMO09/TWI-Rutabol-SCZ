# nur-api — API académica simulada (Universidad NUR)

Simulación académica con **datos ficticios**. No es un sistema oficial ni está integrada con la universidad.

ASP.NET Core 10 + EF Core sobre `nur_db` (SQL Server). Capas: controlador → servicio → repositorio.

## Uso

```bash
# Desde la raíz del repositorio, con las contraseñas y NUR_API_KEY en .env
docker compose --profile nur up -d --build
```

Publica en `http://127.0.0.1:3013`. La siembra (`nur-seed`) crea 30 estudiantes y se puede repetir.
Pruebas sin base de datos, desde esta carpeta: `dotnet test tests`.

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}`, 503 |
| `POST /api/students/lookup` | cabecera `X-API-Key` | 200, 400, 401, 404 |

El cuerpo JSON lleva **solo una** clave: `StudentId` o `DocumentNumber` (respetando mayúsculas).

```bash
curl -X POST http://127.0.0.1:3013/api/students/lookup \
  -H "X-API-Key: $NUR_API_KEY" -H "Content-Type: application/json" \
  -d '{"StudentId":"NUR-2026-0001"}'
```

```json
{
  "StudentId": "NUR-2026-0001",
  "DocumentNumber": "97000001",
  "GivenName": "Alejandra",
  "FamilyName": "Arce Heredia",
  "Semester": 1,
  "Email": "alejandra.arce.1@nur.edu",
  "EnrollmentStatus": "Enrolled"
}
```

| Campo | Significado |
|---|---|
| `StudentId` | Identificador único (máx. 30) |
| `DocumentNumber` | Documento de identidad ficticio, único |
| `Semester` | 1 a 12 |
| `Email` | Correo institucional |
| `EnrollmentStatus` | `Enrolled`, `Withdrawn` o `Graduated` |

Datos sembrados: 24 `Enrolled`, 3 `Withdrawn` (`NUR-2026-0025` a `0027`) y 3 `Graduated` (`0028` a `0030`).
