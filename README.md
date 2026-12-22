# RUTABOL-SCZ 2.0

Sistema de transporte urbano para Santa Cruz: micros en el mapa, cobro con Credicard o efectivo, tarifas según acreditación estudiantil, panel del chofer y Centro de Control. Proyecto académico para aplicar **patrones de diseño** y **ORM locales**.

> Las universidades y colegios son **APIs simuladas con datos ficticios**: no hay integración oficial con ninguna institución.

## Documentos

- [Arquitectura y patrones](ARQUITECTURA.md)
- [Endpoints](ENDPOINTS.md)
- [Guía de reversión y respaldos](REVERSION.md)
- [Matriz de requisitos](MATRIZ_REQUERIMIENTOS.md)

## Requisitos

Docker Desktop y Node.js 24. Para ejecutar fuera de Docker las pruebas de PHP y .NET: PHP 8.4 y .NET 10.

## Levantar el sistema

1. Copia `.env.example` como `.env` y completa como mínimo `CREDENTIAL_SECRET`, `TRANSPORT_API_KEY` (16 caracteres o más) y `CONTROL_PASSWORD` (8 o más).
2. Elige una forma.

### Todo en Docker

```bash
docker compose --profile full up -d --build
```

Frontend en `http://localhost:3000`, backend en `http://localhost:3001/api`. Solo escuchan en este equipo; `APP_BIND=0.0.0.0` los abre a tu red.

### Desarrollo local

```bash
docker compose up -d postgres transport-api
cp backend/.env.example backend/.env      # completa contraseñas, TRANSPORT_API_URL=http://127.0.0.1:3030 y su clave
cd backend && npm ci && npm run start:dev
cd frontend && npm ci && npm run dev      # NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

`transport-api` debe estar encendido antes que el backend. Sin él, usa `TRANSPORT_PROVIDER=legacy`.

### Instituciones simuladas

Define en `.env` las contraseñas y claves del bloque de instituciones y `GATEWAY_API_KEY`:

```bash
docker compose --profile instituciones up -d --build
bash scripts/check-instituciones.sh
```

Para que el backend las consulte: `GATEWAY_URL=http://127.0.0.1:3010` en `backend/.env` (en Docker, `DOCKER_GATEWAY_URL=http://academic-gateway:3000` en `.env`) y la misma `GATEWAY_API_KEY`. Sin eso se consulta solo el registro académico.

## Cuentas

- **Control:** `control@rutabol.bo` con la clave de `CONTROL_PASSWORD`. Solo se aplica si la cuenta aún no tiene una.
- **Pasajeros:** se registran desde la aplicación.
- **Demostración:** con `ENABLE_DEMO_SEED=true` funcionan las cuentas de prueba definidas en `backend/src/micros/memory.service.ts`. No la actives fuera de tu equipo.

Una base creada antes de la fase 11.1 conserva las claves de demostración: cámbialas.

## Opciones de desarrollo

Se ponen en `backend/.env`. `docker-compose.yml` no las pasa al backend, así que en Docker siempre están apagadas (también `ENABLE_DEMO_SEED`).

| Variable | Para qué | Por defecto |
|---|---|---|
| `ENABLE_DEMO_RECHARGE` | Recargas simuladas (no hay pasarela de pago) | `false` |
| `EXPOSE_DEV_CODE` | Devuelve los códigos de verificación en la respuesta (no hay envío de correo) | `false` |

Con ambas apagadas no se puede recargar, confirmar el correo universitario ni recuperar la contraseña.

## Pruebas

```bash
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm run build && npx playwright test
```

Playwright necesita el frontend y el backend encendidos, con la demo activa. En cada servicio de `services/`: `npm test`, `dotnet test tests` o `vendor/bin/phpunit`. La CI (`.github/workflows/ci.yml`) cubre backend, frontend y los 8 servicios; no ejecuta Playwright.

## Limitaciones conocidas

- No está preparado para producción: sin envío de correo, pagos reales ni verificación de HTTPS.
- Una sola instancia del backend (trabaja en memoria y guarda en PostgreSQL).
- La posición GPS no se guarda: tras reiniciar, cada micro espera la siguiente ubicación del chofer.
- Con la base caída se sigue cobrando en efectivo; si el backend se reinicia antes de que vuelva, esos datos se pierden.
- Los respaldos no incluyen las bases de las instituciones (datos de prueba que se vuelven a sembrar).
