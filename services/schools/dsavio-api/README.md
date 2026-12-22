# dsavio-api — API escolar simulada (Colegio Domingo Savio)

Simulación académica con **datos ficticios**. No es un sistema oficial ni está integrada con el colegio.

Laravel + Eloquent sobre `colegio_dsavio_db` (MySQL). Capas: controlador → servicio → repositorio.

## Uso

```bash
# Desde la raíz del repositorio, con las contraseñas y DSAVIO_API_KEY en .env
docker compose --profile dsavio up -d --build
```

Publica en `http://127.0.0.1:3022`. La siembra (`dsavio-seed`) crea 30 estudiantes en la gestión
del año actual y se puede repetir.

Pruebas sin base de datos (Git Bash, desde esta carpeta):

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/app" -w /app composer:2 sh -c 'composer install && vendor/bin/phpunit'
```

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}`, 503 |
| `POST /api/students/lookup` | cabecera `X-API-Key` | 200, 400, 401, 404, 409 |

El cuerpo JSON lleva `registration_code`, `document` o ambos. Con ambos, si no son de la misma persona
responde 409 (también cuando el estudiante no tiene documento registrado). No hay listados.

```bash
curl -X POST http://127.0.0.1:3022/api/students/lookup \
  -H "X-API-Key: $DSAVIO_API_KEY" -H "Content-Type: application/json" \
  -d '{"registration_code":"DS000001"}'
```

```json
{
  "registration_code": "DS000001",
  "document": "95000001",
  "full_name": "Abril Arteaga Foianini",
  "grade": "1° A",
  "education_level": "primary",
  "school_year": 2026,
  "enrollment_status": "enrolled",
  "is_current": true
}
```

| Campo | Significado |
|---|---|
| `registration_code` | Registro escolar ficticio |
| `document` | Puede ser `null`: no se inventa. No se exige correo |
| `grade`, `education_level` | Curso y `primary` o `secondary` |
| `school_year` | Año escolar; se devuelve el más reciente registrado |
| `enrollment_status` | `enrolled` o `withdrawn` en esa gestión |
| `is_current` | Calculado: `enrolled` y `school_year` igual al año actual |

Datos sembrados: 24 vigentes, 3 retirados (`DS000025` a `000027`) y 3 con gestión vencida
(`DS000028` a `000030`).
