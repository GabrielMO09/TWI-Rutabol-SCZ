#!/bin/bash
# Bases de las instituciones en SQL Server. Se puede repetir. Datos FICTICIOS (simulacion academica).
set -e
: "${NUR_DB_PASSWORD:?Define NUR_DB_PASSWORD en .env}"
: "${ADVENTISTA_DB_PASSWORD:?Define ADVENTISTA_DB_PASSWORD en .env}"
export SQLCMDPASSWORD="$MSSQL_SA_PASSWORD"
sql() { /opt/mssql-tools18/bin/sqlcmd -C -b -S sqlserver -U sa "$@"; }

crear() { # base usuario password
  sql -v db="$1" usr="$2" pass="$3" -i /bd/crear_base.sql
  for archivo in /bd/instituciones/"$1"/*.sql; do
    sql -d "$1" -v usr="$2" -i "$archivo"
  done
}

# El healthcheck pasa antes de que SQL Server termine de abrir las bases (error 904): se reintenta,
# y como cada paso se puede repetir no hay riesgo. En subshell para que "set -e" siga activo dentro.
reintentar() {
  for intento in 1 2 3 4 5 6 7 8 9 10; do
    set +e; ( set -e; "$@" ); estado=$?; set -e
    [ "$estado" -eq 0 ] && return 0
    echo "Reintento $intento de 10..."; sleep 3
  done
  return 1
}

reintentar crear nur_db "$NUR_DB_USER" "$NUR_DB_PASSWORD"
reintentar crear colegio_adventista_db "$ADVENTISTA_DB_USER" "$ADVENTISTA_DB_PASSWORD"
