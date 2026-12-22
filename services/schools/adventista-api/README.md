# adventista-api — API escolar simulada (U.E. Adventista Plan Tres Mil)

Simulación académica con **datos ficticios**. No es un sistema oficial ni está integrada con la unidad educativa.

ASP.NET Core 10 + EF Core sobre `colegio_adventista_db` (SQL Server). Capas: controlador → servicio → repositorio.

## Uso

```bash
# Desde la raíz del repositorio, con las contraseñas y ADVENTISTA_API_KEY en .env
docker compose --profile adventista up -d --build
```

Publica en `http://127.0.0.1:3023`. La siembra (`adventista-seed`) crea 30 estudiantes en la gestión
del año actual y se puede repetir. Pruebas sin base de datos, desde esta carpeta: `dotnet test tests`.

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}`, 503 |
| `POST /api/students/lookup` | cabecera `X-API-Key` | 200, 400, 401, 404, 409 |

El cuerpo JSON lleva `RudeCode`, `IdentityDocument` o ambos (respetando mayúsculas en los nombres).
Con ambos, si no son de la misma persona responde 409 (también cuando no hay documento registrado).
No hay listados.

```bash
curl -X POST http://127.0.0.1:3023/api/students/lookup \
  -H "X-API-Key: $ADVENTISTA_API_KEY" -H "Content-Type: application/json" \
  -d '{"RudeCode":"AD000001"}'
```

```json
{
  "RudeCode": "AD000001",
  "IdentityDocument": "94000001",
  "FullName": "Aarón Aponte Frías",
  "GradeLevel": "1° Primaria A",
  "AcademicYear": 2026,
  "IsEnrolled": true,
  "IsCurrent": true
}
```

| Campo | Significado |
|---|---|
| `RudeCode` | Registro Único de Estudiante, ficticio |
| `IdentityDocument` | Puede ser `null`: no se inventa. No se exige correo |
| `GradeLevel` | Curso, nivel y paralelo |
| `AcademicYear` | Año escolar; se devuelve el más reciente registrado |
| `IsEnrolled` | Inscrito en esa gestión |
| `IsCurrent` | Calculado: `IsEnrolled` y `AcademicYear` igual al año actual |

Datos sembrados: 24 vigentes, 3 no inscritos (`AD000025` a `000027`) y 3 con gestión vencida
(`AD000028` a `000030`).
