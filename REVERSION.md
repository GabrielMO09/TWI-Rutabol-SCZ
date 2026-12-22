# Reversión y respaldos

Nada se despliega solo: cualquier despliegue o reversión en un servidor lo decide y ejecuta una persona.

## Antes de cambiar algo

```powershell
scripts\backup.ps1                      # deja 3 copias en backups\
git log --oneline                       # cada fase es un commit
```

## Volver sin cambiar código

Se ponen en `backend/.env` (o `.env` con Docker) y se reinicia el backend.

| Si falla | Variable | Efecto |
|---|---|---|
| transport-api | `TRANSPORT_PROVIDER=legacy` | El backend usa `registro_transporte` directamente |
| academic-gateway o una institución | `ACADEMIC_PROVIDER=legacy` | Se consulta solo el registro académico |
| Repositorio de acreditaciones | `ACCREDITATION_STORE=legacy` | Vuelve la sincronización anterior |
| Sesiones persistidas | `SESSION_STORE=memory` | Las sesiones viven en el proceso (se pierden al reiniciar) |

`SESSION_STORE` no está en `docker-compose.yml`: solo aplica al backend local.

## Volver a una versión anterior del código

```bash
git revert <commit>            # deshace una fase sin borrar la historia
docker compose --profile full up -d --build
```

Revierte en orden inverso, del más nuevo al más viejo, y ejecuta las pruebas después de cada uno.

| Servicio | Reversión |
|---|---|
| backend, frontend | `git revert` y reconstruir. El frontend se reconstruye si cambia `NEXT_PUBLIC_API_URL` |
| transport-api | Variable `TRANSPORT_PROVIDER=legacy` |
| academic-gateway y APIs de instituciones | Variable `ACADEMIC_PROVIDER=legacy`; se pueden apagar |

## Base de datos

No hay herramienta de migraciones: `infrastructure/postgres/*/01_esquema.sql` y `02_datos.sql` solo se ejecutan con el volumen vacío. Revertir código **no** cambia una base ya creada.

Restaurar primero en una base aparte y revisarla:

```powershell
scripts\restore.ps1 -BackupFile backups\rutabol_scz_<fecha>.dump -TargetDb rutabol_scz_restore
```

Sobre una base real (con el backend apagado; reemplaza los datos actuales):

```powershell
scripts\restore.ps1 -BackupFile backups\<base>_<fecha>.dump -TargetDb <base> -Force
```

`<base>` es `rutabol_scz`, `registro_academico` o `registro_transporte`, y la copia debe ser de esa misma base. El script compara las filas y deja el permiso de conexión solo al rol de esa base.

No uses `docker compose down -v`: borra los volúmenes con todos los datos.

## Copias programadas

`scripts\schedule-backup.ps1` crea una tarea de Windows. Comprueba que se haya ejecutado revisando `backups\backup.log`.
