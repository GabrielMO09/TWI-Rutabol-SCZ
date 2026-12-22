#!/bin/sh
# Bases de las instituciones en PostgreSQL. Se puede repetir: sirve tambien sobre un volumen ya inicializado.
# Datos FICTICIOS: simulacion academica, sin integracion oficial con las instituciones.
set -e
: "${UPDS_DB_PASSWORD:?Define UPDS_DB_PASSWORD en .env}"
: "${LASALLE_DB_PASSWORD:?Define LASALLE_DB_PASSWORD en .env}"

crear() { # base rol password
  psql -v ON_ERROR_STOP=1 -v db="$1" -v usr="$2" -v pass="$3" -d "$POSTGRES_DB" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'usr', :'pass')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'usr') \gexec
SELECT format('ALTER ROLE %I LOGIN PASSWORD %L', :'usr', :'pass') \gexec
SELECT format('CREATE DATABASE %I', :'db')
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
SELECT format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', :'db') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', :'db', :'usr') \gexec
SQL
  for archivo in /bd/instituciones/"$1"/*.sql; do
    psql -v ON_ERROR_STOP=1 -v app_role="$2" -d "$1" -f "$archivo"
  done
}

crear upds_db "$UPDS_DB_USER" "$UPDS_DB_PASSWORD"
crear colegio_lasalle_db "$LASALLE_DB_USER" "$LASALLE_DB_PASSWORD"
