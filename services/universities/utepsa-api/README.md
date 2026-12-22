# utepsa-api — API académica simulada (UTEPSA)

Simulación académica con **datos ficticios**. No es un sistema oficial ni está integrada con la universidad.

Laravel + Eloquent sobre `utepsa_db` (MySQL). Capas: controlador → servicio → repositorio.

## Uso

```bash
# Desde la raíz del repositorio, con las contraseñas y UTEPSA_API_KEY en .env
docker compose --profile utepsa up -d --build
```

Publica en `http://127.0.0.1:3012`. La siembra (`utepsa-seed`) crea 30 estudiantes y se puede repetir.

Pruebas sin base de datos (Git Bash, desde esta carpeta):

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/app" -w /app composer:2 sh -c 'composer install && vendor/bin/phpunit'
```

## Contrato

| Método y ruta | Autenticación | Respuestas |
|---|---|---|
| `GET /health` | ninguna | 200 `{"status":"ok"}`, 503 |
| `POST /api/students/lookup` | cabecera `X-API-Key` | 200, 400, 401, 404 |

El cuerpo JSON lleva **solo una** clave: `student_code` o `identity_number`.

```bash
curl -X POST http://127.0.0.1:3012/api/students/lookup \
  -H "X-API-Key: $UTEPSA_API_KEY" -H "Content-Type: application/json" \
  -d '{"student_code":"UTP-2026-0001"}'
```

```json
{
  "student_code": "UTP-2026-0001",
  "identity_number": "98000001",
  "first_name": "Adriana",
  "last_name": "Antelo Herrera",
  "academic_level": 1,
  "institutional_email": "adriana.antelo.1@utepsa.edu",
  "academic_status": "active"
}
```

| Campo | Significado |
|---|---|
| `student_code` | Identificador único (máx. 30) |
| `identity_number` | Documento de identidad ficticio, único |
| `academic_level` | Nivel o semestre, 1 a 12 |
| `institutional_email` | Correo institucional |
| `academic_status` | `active`, `inactive` o `graduated` |

Datos sembrados: 24 `active`, 3 `inactive` (`UTP-2026-0025` a `0027`) y 3 `graduated` (`0028` a `0030`).
