# upds-api — API académica simulada (UPDS)

Simulación académica con **datos ficticios**. No es un sistema oficial ni está integrada con la universidad.

NestJS + TypeORM sobre `upds_db` (PostgreSQL). Capas: controlador → servicio → repositorio.

## Uso

```bash
# Desde la raíz del repositorio, con las contraseñas y UPDS_API_KEY en .env
docker compose --profile upds up -d --build
```

Publica en `http://127.0.0.1:3011`. La siembra (`upds-seed`) crea 30 estudiantes y se puede repetir.
Pruebas sin base de datos: `npm ci && npm test`.

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}`, 503 |
| `POST /api/students/lookup` | cabecera `X-API-Key` | 200, 400, 401, 404 |

El cuerpo lleva **solo una** clave: `matricula` o `documento`.

```bash
curl -X POST http://127.0.0.1:3011/api/students/lookup \
  -H "X-API-Key: $UPDS_API_KEY" -H "Content-Type: application/json" \
  -d '{"matricula":"UPDS-2026-0003"}'
```

```json
{
  "matricula": "UPDS-2026-0003",
  "documento": "99000003",
  "nombres": "Ana",
  "apellidos": "Aguilera Flores",
  "semestre": 1,
  "correo": "ana.aguilera.3@upds.edu.bo",
  "estado": "activo"
}
```

| Campo | Significado |
|---|---|
| `matricula` | Identificador único (máx. 30) |
| `documento` | Documento de identidad ficticio, único |
| `semestre` | 1 a 12 |
| `correo` | Correo institucional, en minúsculas |
| `estado` | `activo`, `inactivo` o `graduado` |

Datos sembrados: 24 activos, 3 inactivos (`UPDS-2026-0025` a `0027`) y 3 graduados (`0028` a `0030`).
