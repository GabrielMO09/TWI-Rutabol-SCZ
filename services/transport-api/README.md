# transport-api

Dueña de la base `registro_transporte` (datos de prueba): líneas, recorridos, paradas y unidades oficiales.
La asignación de choferes, el estado operativo, el GPS y la ocupación siguen en el backend de Rutabol.

Uso interno, con `X-API-Key` (`TRANSPORT_API_KEY` en el `.env` de la raíz, 16 caracteres o más).

| Método | Ruta | Para qué |
| --- | --- | --- |
| GET | `/api/catalog` | Líneas con recorrido, unidades y paradas |
| PUT | `/api/lines/:linea` | Crear o actualizar una línea y su recorrido |
| PUT | `/api/units/:linea/:interno` | Crear o actualizar una unidad |
| PUT | `/api/stops` | Reemplazar las paradas de las líneas enviadas |
| GET | `/health` | Estado del servicio |

Líneas y unidades no se borran. Los identificadores compartidos son el número de línea y el interno.

```
docker compose up -d --build     # queda en http://127.0.0.1:3030
npm ci && npm test
```
