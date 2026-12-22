# Arquitectura

## Componentes

```mermaid
flowchart LR
  F["frontend<br/>Next.js :3000"] --> B["backend<br/>NestJS :3001"]
  B --> OP[("PostgreSQL<br/>rutabol_scz")]
  B --> AC[("PostgreSQL<br/>registro_academico")]
  B --> T["transport-api<br/>:3030"] --> TR[("PostgreSQL<br/>registro_transporte")]
  B --> G["academic-gateway<br/>:3010"]
  G --> U1["upds-api<br/>NestJS + TypeORM"] --> P1[("PostgreSQL")]
  G --> U2["utepsa-api<br/>Laravel + Eloquent"] --> M1[("MySQL")]
  G --> U3["nur-api<br/>ASP.NET Core + EF Core"] --> S1[("SQL Server")]
  G --> C1["lasalle-api<br/>NestJS + TypeORM"] --> P2[("PostgreSQL")]
  G --> C2["dsavio-api<br/>Laravel + Eloquent"] --> M2[("MySQL")]
  G --> C3["adventista-api<br/>ASP.NET Core + EF Core"] --> S2[("SQL Server")]
```

Cada aplicación entra solo a su base, con su propio usuario. El backend usa `pg` con repositorios propios; los ORM están en las APIs de las instituciones.

## Patrones de diseño

| Patrón | Para qué | Dónde |
|---|---|---|
| Repository | Aislar la persistencia de las reglas de negocio | `backend/src/shared/*.repository.ts`, `backend/src/persistence/pg-*.ts` |
| Adapter | Traducir el contrato de cada institución a uno común | `services/academic-gateway/src/academic/adapters.ts` |
| Factory Method | Crear el adaptador según la institución | `services/academic-gateway/src/academic/factories.ts` |
| Facade | Un punto de entrada para acreditar y para abordar | `backend/src/shared/accreditation.facade.ts`, `backend/src/micros/boarding.facade.ts` |
| Strategy | Variar la acreditación y la tarifa según el tipo | `backend/src/shared/accreditation.strategies.ts`, `backend/src/shared/fare.strategies.ts` |

## Acreditación estudiantil

```mermaid
sequenceDiagram
  actor P as Pasajero
  participant B as backend
  participant G as academic-gateway
  participant I as API de la institución
  P->>B: solicita acreditación
  B->>G: POST /api/academic/verify
  G->>I: POST /api/students/lookup
  I-->>G: registro o no encontrado
  G-->>B: respuesta unificada
  alt proveedor caído
    B-->>P: solicitud pendiente
  else verificado
    B-->>P: pendiente o aprobada según el caso
  end
```

## Abordaje con Credicard

```mermaid
sequenceDiagram
  actor P as Pasajero
  participant B as backend
  participant D as PostgreSQL
  actor C as Chofer
  P->>B: POST /api/tickets (con clave de idempotencia)
  B->>B: reserva el asiento y calcula la tarifa
  B->>D: débito y pasaje en una sola transacción
  B-->>P: pasaje pagado
  C->>B: POST /api/reqs/:id/decision
  alt acepta
    B->>B: suma la ocupación
  else rechaza
    B->>D: devuelve el importe
  end
```

## Qué se guarda y cuándo

- **Al instante, en transacción:** dinero, pasajes con tarjeta, cuentas, sesiones, reclamos, incidentes del control, auditoría y avisos.
- **Sincronizado después de cada cambio y cada 10 s:** reportes del chofer, ocupación, ventas en efectivo, pases y trasbordos.
- **Al arrancar:** se carga todo en memoria; la ocupación sale de `registro_ocupacion` y la jornada de la auditoría.
