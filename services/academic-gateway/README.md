# academic-gateway — centralizador académico (simulado)

Un solo contrato para consultar las seis instituciones **simuladas**. No decide tarifas ni aprobaciones.

## Patrones

- **Adapter** (`adapters.ts`): traduce el contrato de cada institución al registro unificado.
- **Factory Method** (`factories.ts`): `ProviderFactory.createProvider()` y un creador por institución.
  Un registro por `institutionId` elige la fábrica.

## Uso

```bash
# Desde la raíz del repositorio, con GATEWAY_API_KEY y las claves de las seis APIs en .env
docker compose --profile instituciones up -d --build
```

Publica en `http://127.0.0.1:3010`. Pruebas sin Docker ni bases: `npm ci && npm test`.

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}` |
| `POST /api/academic/verify` | cabecera `X-API-Key` | 200, 400, 401 |

Cuerpo: `institutionId` (`upds`, `utepsa`, `nur`, `lasalle`, `dsavio`, `adventista`) y `studentCode`,
`document` o ambos.

```bash
curl -X POST http://127.0.0.1:3010/api/academic/verify \
  -H "X-API-Key: $GATEWAY_API_KEY" -H "Content-Type: application/json" \
  -d '{"institutionId":"lasalle","studentCode":"RUDE80480123"}'
```

```json
{
  "result": "FOUND",
  "record": {
    "institutionId": "lasalle",
    "institutionType": "SCHOOL",
    "studentCode": "RUDE80480123",
    "document": null,
    "fullName": "Diego Salvatierra",
    "email": null,
    "rude": "RUDE80480123",
    "academicLevel": "6° A secundaria",
    "academicYear": 2026,
    "status": "ACTIVE"
  }
}
```

| `result` | Cuándo |
|---|---|
| `FOUND` | La institución encontró al estudiante |
| `NOT_FOUND` | No existe, o el documento no es de ese código |
| `UNAVAILABLE` | No responde en 3 s, está caída, responde 5xx o rechaza la clave |
| `INVALID_RESPONSE` | Respuesta fuera de contrato |

`status`: `ACTIVE`, `INACTIVE` (también gestión escolar vencida), `GRADUATED` o `UNKNOWN`.
