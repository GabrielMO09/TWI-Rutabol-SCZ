# lasalle-api — API escolar simulada (Colegio La Salle)

Simulación académica con **datos ficticios**. No es un sistema oficial ni está integrada con el colegio.

NestJS + TypeORM sobre `colegio_lasalle_db` (PostgreSQL). Capas: controlador → servicio → repositorio.

## Uso

```bash
# Desde la raíz del repositorio, con las contraseñas y LASALLE_API_KEY en .env
docker compose --profile lasalle up -d --build
```

Publica en `http://127.0.0.1:3021`. La siembra (`lasalle-seed`) crea 30 estudiantes en la gestión
del año actual y se puede repetir. Pruebas sin base de datos: `npm ci && npm test`.

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}`, 503 |
| `POST /api/students/lookup` | cabecera `X-API-Key` | 200, 400, 401, 404, 409 |

El cuerpo JSON lleva `rude`, `ci` o ambos. Con ambos, si no son de la misma persona responde 409
(también cuando el estudiante no tiene CI registrado). No hay listados.

```bash
curl -X POST http://127.0.0.1:3021/api/students/lookup \
  -H "X-API-Key: $LASALLE_API_KEY" -H "Content-Type: application/json" \
  -d '{"rude":"RUDE80480123"}'
```

```json
{
  "rude": "RUDE80480123",
  "ci": null,
  "nombre": "Diego",
  "apellido": "Salvatierra",
  "curso": "6° A",
  "nivel": "secundaria",
  "gestion": 2026,
  "inscrito": true,
  "vigente": true
}
```

| Campo | Significado |
|---|---|
| `rude` | Registro Único de Estudiante, ficticio |
| `ci` | Puede ser `null`: no se inventa. No se exige correo |
| `curso`, `nivel` | Curso y `primaria` o `secundaria` |
| `gestion` | Año escolar; se devuelve la más reciente registrada |
| `inscrito` | Estado de inscripción en esa gestión |
| `vigente` | Calculado: `inscrito` y `gestion` igual al año actual |

Datos sembrados: 24 vigentes, 3 no inscritos (`LS000025` a `000027`) y 3 con gestión vencida
(`LS000028` a `000030`). `RUDE80480123` es la cuenta demo escolar de Rutabol.
