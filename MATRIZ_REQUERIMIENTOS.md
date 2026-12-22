# Matriz de requisitos — RUTABOL-SCZ 2.0

Revisada contra el código el 21/12/2026. **21 cumplen, 30 parciales, 0 faltan** (de 51).

"CUMPLE" significa implementado y con evidencia en el código; las integraciones académicas son simuladas.

| ID | Requisito (resumido) | Estado | Evidencia | Qué falta |
|---|---|---|---|---|
| RF-01 | Registro, inicio y cierre de sesión, y recuperación de cuenta | PARCIAL | `backend/src/auth/auth.service.ts:57`, `backend/src/auth/auth.service.ts:365` | Entregar el código de recuperación por un canal real (no hay envío de correo). |
| RF-02 | Roles diferenciados y permisos administrables | PARCIAL | `backend/src/auth/roles.guard.ts:37` | Asignar roles y editar permisos desde la interfaz. |
| RF-03 | Acreditación secundaria mediante RUDE | CUMPLE | `backend/src/shared/accreditation.service.ts:65`, `services/academic-gateway/src/academic/adapters.ts:28` | — (contra instituciones simuladas). |
| RF-04 | Acreditación universitaria mediante credenciales institucionales | PARCIAL | `backend/src/shared/accreditation.service.ts:56`, `backend/src/shared/accreditation.service.ts:168` | Enviar el código de verificación al correo institucional. |
| RF-05 | Catálogo administrable de instituciones educativas | CUMPLE | `backend/src/institutions/institutions.controller.ts:6`, `frontend/app/control/instituciones/page.tsx:17` | — |
| RF-06 | Alta, edición y habilitación de conductores | PARCIAL | `backend/src/control/control.service.ts:114` | Capturar CI, licencia, teléfono y fotografía. |
| RF-07 | Alta, validación, asignación y estado de unidades | PARCIAL | `backend/src/control/control.service.ts:217`, `backend/src/control/control.service.ts:240` | Registrar marca y modelo y exigir conductor asignado para habilitar. |
| RF-08 | Administración de líneas, recorridos, paradas y unidades | CUMPLE | `backend/src/control/control.service.ts:190`, `backend/src/stops/stops.controller.ts:6` | — |
| RF-09 | Monitoreo GPS interactivo en un radio de 5 km | PARCIAL | `backend/src/ops/ops.service.ts:84`, `backend/src/micros/memory.service.ts:288` | Deducir el sentido del recorrido del GPS real. |
| RF-10 | Consulta pública de buses cercanos por distancia y línea | CUMPLE | `backend/src/public/public.service.ts:58`, `frontend/components/MapExplorer.tsx:59` | — |
| RF-11 | Gestión de tarifas y aplicación automática según acreditación | CUMPLE | `backend/src/shared/fare.strategies.ts:29`, `backend/src/ops/ops.service.ts:157` | — |
| RF-12 | Credicard, vínculo, saldo, movimientos, recargas y bloqueo | PARCIAL | `backend/src/shared/wallet.service.ts:197`, `backend/src/shared/wallet.service.ts:111` | Validar titularidad de la tarjeta física e integrar una pasarela real (la recarga es simulada). |
| RF-13 | Cobro electrónico al abordar con registro completo | PARCIAL | `backend/src/micros/boarding.facade.ts:82` | Leer la tarjeta a bordo y registrar el conductor en cada cobro. |
| RF-14 | Aforo configurable, registro de ocupación y alertas | PARCIAL | `backend/src/ops/occupancy.ts:24` | Consulta histórica de ocupación en el panel de control. |
| RF-15 | Inicio y cierre de recorrido con conductor, unidad y GPS válidos | CUMPLE | `backend/src/ops/ops.service.ts:59`, `backend/src/persistence/operations.store.ts:21` | — |
| RF-16 | Reporte de incidentes, aviso a responsables y cambio de estado | PARCIAL | `backend/src/ops/ops.service.ts:188` | Notificar directamente a los responsables. |
| RF-17 | Trasbordo autorizado, trazable y sin segundo cobro | PARCIAL | `backend/src/micros/micros.service.ts:196`, `backend/src/micros/micros.service.ts:234` | Registrar los importes reales trasladados (hoy se estiman con la tarifa general). |
| RF-18 | Notificaciones operativas y de pagos según rol | PARCIAL | `backend/src/micros/boarding.facade.ts:137` | Avisos por cercanía y por cambios de ruta. |
| RF-19 | Historial personal de viajes, pagos y trasbordos | CUMPLE | `frontend/app/pasajero/historial/page.tsx:601` | — |
| RF-20 | Reclamos ciudadanos y gestión administrativa | PARCIAL | `backend/src/claims/claims.service.ts:40` | Permitir reclamos sin línea o interno cuando no correspondan. |
| RF-21 | Panel y reportes con filtros operativos | PARCIAL | `backend/src/control/reports.service.ts:29` | Filtros por unidad y categoría. |
| RF-22 | Bienvenida, beneficios y navegación inicial | PARCIAL | `frontend/app/page.tsx:58` | Explicar cómo se identifican unidades y conductores. |
| RF-23 | Consulta pública de rutas, tarifas, buses y estado operativo | CUMPLE | `backend/src/rutabol.controller.ts:40`, `frontend/components/MapExplorer.tsx:65` | — |
| RNF-01 | Navegación sencilla y formularios claros | PARCIAL | `frontend/app/registro/page.tsx:294` | Validar con usuarios reales. |
| RNF-02 | Identidad verde y blanca, tipografía legible e iconos | CUMPLE | `frontend/app/globals.css:10` | — |
| RNF-03 | Respuestas de hasta 3 segundos y mapa fluido | PARCIAL | `backend/src/app.module.ts:5` | Medir bajo carga. |
| RNF-04 | Seguridad de cuentas, comunicaciones y datos financieros | PARCIAL | `backend/src/shared/security.ts:1`, `backend/src/shared/session-cookie.ts:51`, `backend/src/main.ts:19` | Verificar HTTPS en un despliegue y permisos administrables. |
| RNF-05 | Disponibilidad del 99 % y recuperación del servicio | PARCIAL | `backend/src/database/database.service.ts:19` | Medir disponibilidad; hay una sola instancia. |
| RNF-06 | Compatibilidad con Chrome, Firefox, Edge y Safari | PARCIAL | `frontend/playwright.config.ts:9` | Probar Firefox, Safari y dispositivos reales. |
| RNF-07 | Disposición adaptable sin pérdida de funciones | CUMPLE | `frontend/e2e/pasajero-responsive.spec.ts:17` | — (probado en Chromium emulado, de 320 a 1920 px). |
| RNF-08 | GPS configurable y aviso de pérdida de señal | PARCIAL | `frontend/components/DriverTools.tsx:66` | Hacer configurable el intervalo de 8 segundos. |
| RNF-09 | Datos íntegros e idempotencia de pagos y trasbordos | PARCIAL | `backend/src/persistence/pg-wallet.repository.ts:32` | Unicidad global del interno. |
| RNF-10 | Escalabilidad de catálogo, usuarios e integraciones | PARCIAL | `backend/src/persistence/persistence.service.ts:41` | El backend trabaja en memoria y admite una sola instancia. |
| RNF-11 | Código modular, mantenible y documentado | CUMPLE | `backend/src/app.module.ts:16`, `.github/workflows/ci.yml:44` | — |
| RNF-12 | Copias periódicas y procedimiento de restauración | PARCIAL | `scripts/schedule-backup.ps1:63`, `scripts/restore.ps1:180` | Incluir las bases de las instituciones y comprobar la tarea programada. |
| RNF-13 | Privacidad de identificadores, pagos y ubicación | CUMPLE | `backend/src/public/public.service.ts:38`, `backend/src/credentials/credentials.service.ts:34` | — |
| RNF-14 | Pagos confiables y consultables tras interrupciones | CUMPLE | `backend/src/persistence/pg-wallet.repository.ts:28` | — |
| RNF-15 | Accesibilidad básica en textos, controles y formularios | PARCIAL | `frontend/app/globals.css:152` | Auditoría de contraste, teclado y lector de pantalla. |
| RNF-16 | Auditoría persistente y protegida | PARCIAL | `backend/src/shared/audit.service.ts:10`, `infrastructure/postgres/rutabol/01_esquema.sql:463` | Auditar el alta y la edición de cuentas e instituciones. |
| RN-01 | Tarifa general de Bs 3,50 sin acreditación vigente | CUMPLE | `backend/src/shared/fare.strategies.ts:13` | — |
| RN-02 | Tarifa de Bs 1 con acreditación aprobada y vigente | CUMPLE | `backend/src/shared/fare.strategies.ts:29` | — |
| RN-03 | Beneficio secundario solo con RUDE válido y aprobación | CUMPLE | `backend/src/shared/accreditation.service.ts:65` | — (contra instituciones simuladas). |
| RN-04 | Beneficio universitario solo con código y correo verificados | PARCIAL | `backend/src/shared/accreditation.service.ts:168` | Verificar que el correo pertenezca a la persona (no hay envío). |
| RN-05 | Interno único y asociado a una línea | PARCIAL | `backend/src/control/control.service.ts:222` | El interno solo es único dentro de su línea. |
| RN-06 | Recorrido reservado a conductores habilitados con unidad | CUMPLE | `backend/src/auth/roles.guard.ts:37`, `backend/src/ops/ops.service.ts:59` | — |
| RN-07 | La ocupación no supera la capacidad autorizada | CUMPLE | `backend/src/ops/occupancy.ts:36`, `backend/src/micros/boarding.facade.ts:114` | — |
| RN-08 | Consulta de ubicación GPS activa dentro de 5 km | PARCIAL | `backend/src/public/public.service.ts:61` | El cliente puede pedir un radio mayor y hay posiciones simuladas. |
| RN-09 | Cobro de la tarifa de la categoría y registro de cada operación | CUMPLE | `backend/src/ops/ops.service.ts:157`, `backend/src/micros/boarding.facade.ts:71` | — |
| RN-10 | Conservar y trasladar pagos al reemplazo sin recobro | PARCIAL | `backend/src/micros/boarding.facade.ts:60` | Vincular el trasbordo a los importes reales. |
| RN-11 | Consulta general sin registro | CUMPLE | `backend/src/rutabol.controller.ts:35` | — |
| RN-12 | Datos personales, académicos y financieros solo para autorizados | CUMPLE | `backend/src/auth/roles.guard.ts:37`, `backend/src/public/public.service.ts:51` | — |
