# Endpoints

Backend (`http://localhost:3001`): 90 rutas, la misma lista que devuelve `GET /api/docs`.

Autenticación: cookie de sesión `rutabol_sid` (la usa el frontend) o `Authorization: Bearer <token>`. Las fechas van en milisegundos desde Unix epoch.

| Método | Ruta | Quién |
|---|---|---|
| POST | `/api/accreditation/confirm-email` | pasajero |
| GET | `/api/accreditation/me` | pasajero |
| POST | `/api/accreditation/request` | pasajero |
| DELETE | `/api/alerts/:id` | chofer |
| POST | `/api/auth/login/control` | visitante |
| POST | `/api/auth/login/driver` | visitante |
| POST | `/api/auth/login/passenger` | visitante |
| POST | `/api/auth/logout` | pasajero, chofer, control |
| GET | `/api/auth/me` | pasajero, chofer, control |
| POST | `/api/auth/recovery/confirm` | visitante |
| POST | `/api/auth/recovery/request` | visitante |
| POST | `/api/auth/refresh` | pasajero, chofer, control |
| POST | `/api/auth/register` | visitante |
| GET | `/api/auth/sessions` | pasajero, chofer, control |
| DELETE | `/api/auth/sessions/:id` | pasajero, chofer, control |
| POST | `/api/claims` | pasajero |
| GET | `/api/claims/me` | pasajero |
| GET | `/api/control/accreditations` | control |
| POST | `/api/control/accreditations/:id/decision` | control |
| GET | `/api/control/audit` | control |
| GET | `/api/control/academic-students` | control |
| GET | `/api/control/buses` | control |
| POST | `/api/control/buses` | control |
| PATCH | `/api/control/buses/:id` | control |
| GET | `/api/control/claims` | control |
| POST | `/api/control/claims/:id` | control |
| GET | `/api/control/drivers` | control |
| POST | `/api/control/drivers` | control |
| PATCH | `/api/control/drivers/:id` | control |
| GET | `/api/control/fares` | control |
| PATCH | `/api/control/fares` | control |
| GET | `/api/control/incidents` | control |
| PATCH | `/api/control/incidents/:id` | control |
| GET | `/api/control/institutions` | control |
| PATCH | `/api/control/institutions` | control |
| POST | `/api/control/institutions` | control |
| GET | `/api/control/lines` | control |
| POST | `/api/control/lines` | control |
| PATCH | `/api/control/lines/:id` | control |
| GET | `/api/control/overview` | control |
| GET | `/api/control/reports` | control |
| GET | `/api/control/stops` | control |
| POST | `/api/control/stops` | control |
| DELETE | `/api/control/stops/:id` | control |
| PATCH | `/api/control/stops/:id` | control |
| GET | `/api/control/users` | control |
| POST | `/api/control/users/:id/status` | control |
| POST | `/api/control/wallet/adjust` | control |
| POST | `/api/credentials/me` | pasajero |
| POST | `/api/credentials/verify` | chofer |
| GET | `/api/docs` | visitante |
| GET | `/api/driver/state` | chofer |
| GET | `/api/events` | visitante |
| GET | `/api/health/db` | visitante |
| POST | `/api/incidents` | chofer |
| POST | `/api/jornada/end` | chofer |
| GET | `/api/jornada/me` | chofer |
| POST | `/api/jornada/start` | chofer |
| GET | `/api/micros` | visitante |
| GET | `/api/micros/:id` | visitante |
| POST | `/api/micros/:id/cash` | chofer |
| POST | `/api/micros/:id/disembark` | chofer |
| POST | `/api/micros/:id/emergency` | chofer |
| POST | `/api/micros/:id/emergency/resolve` | chofer |
| POST | `/api/micros/:id/emergency/transfer` | chofer |
| POST | `/api/micros/:id/location` | chofer |
| PATCH | `/api/micros/:id/max` | chofer |
| POST | `/api/micros/:id/occupancy/correct` | chofer |
| POST | `/api/micros/:id/rest-transfer` | chofer |
| POST | `/api/micros/:id/resume` | chofer |
| GET | `/api/notifications/me` | pasajero |
| POST | `/api/notifications/read-all` | pasajero |
| POST | `/api/passes/redeem` | chofer |
| PATCH | `/api/profile` | pasajero, chofer, control |
| POST | `/api/profile/password` | pasajero, chofer, control |
| GET | `/api/public/fares` | visitante |
| GET | `/api/public/incidents` | visitante |
| GET | `/api/public/institutions` | visitante |
| GET | `/api/public/lines` | visitante |
| GET | `/api/public/nearby` | visitante |
| GET | `/api/public/stops` | visitante |
| POST | `/api/reqs/:id/decision` | chofer |
| POST | `/api/tickets` | pasajero |
| GET | `/api/tickets/me` | pasajero |
| POST | `/api/wallet/block` | pasajero |
| POST | `/api/wallet/link-physical` | pasajero |
| GET | `/api/wallet/me` | pasajero |
| POST | `/api/wallet/recharge` | pasajero |
| GET | `/api/wallet/recharges` | pasajero |
| POST | `/api/wallet/unblock` | pasajero |
| GET | `/api/world` | visitante |

## Servicios internos

Todos exigen la cabecera `X-API-Key` salvo `GET /health`, y solo escuchan en `127.0.0.1`.

| Servicio | Puerto | Ruta |
|---|---|---|
| transport-api | 3030 | `GET /api/catalog`, `PUT /api/lines/:id`, `PUT /api/units/:line/:internal`, `PUT /api/stops` |
| academic-gateway | 3010 | `POST /api/academic/verify` |
| upds-api | 3011 | `POST /api/students/lookup` |
| utepsa-api | 3012 | `POST /api/students/lookup` |
| nur-api | 3013 | `POST /api/students/lookup` |
| lasalle-api | 3021 | `POST /api/students/lookup` |
| dsavio-api | 3022 | `POST /api/students/lookup` |
| adventista-api | 3023 | `POST /api/students/lookup` |
