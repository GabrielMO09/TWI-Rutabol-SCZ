#!/usr/bin/env bash
# Comprueba que cada usuario entra a su base y a ninguna otra. Uso (Git Bash, contenedores arriba):
#   bash scripts/check-instituciones.sh
# Toma las contrasenas del entorno o del .env de la raiz; nunca las imprime.
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.." || exit 1
fallos=0

for v in MYSQL_ROOT_PASSWORD UPDS_DB_PASSWORD LASALLE_DB_PASSWORD UTEPSA_DB_PASSWORD DSAVIO_DB_PASSWORD NUR_DB_PASSWORD ADVENTISTA_DB_PASSWORD; do
  [ -n "${!v}" ] || declare "$v=$(grep -E "^$v=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r')"
  [ -n "${!v}" ] || { echo "Falta $v (ver .env.example)"; exit 2; }
done

pg() { docker compose exec -T -e PGPASSWORD="$2" postgres psql -h 127.0.0.1 -U "$1" -d "$3" -Atc "$4" >/dev/null 2>&1; }
my() { docker compose exec -T -e MYSQL_PWD="$2" mysql mysql -h 127.0.0.1 -u "$1" "$3" -e "$4" >/dev/null 2>&1; }
ms() { docker compose exec -T -e SQLCMDPASSWORD="$2" sqlserver /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U "$1" -d "$3" -Q "$4" >/dev/null 2>&1; }

espera() { # ok|no descripcion comando...
  local esperado=$1 desc=$2 real=no
  shift 2
  "$@" && real=ok
  if [ "$real" = "$esperado" ]; then echo "OK    $desc"; else echo "FALLA $desc"; fallos=$((fallos + 1)); fi
}

motor() { # funcion tabla "usuario:password:base" x2 base_ajena...
  local fn=$1 tabla=$2 a=$3 b=$4
  shift 4
  for par in "$a|$b" "$b|$a"; do
    IFS=: read -r usr pass base <<< "${par%|*}"
    IFS=: read -r _ _ otra <<< "${par#*|}"
    espera ok "$usr lee $base" "$fn" "$usr" "$pass" "$base" "SELECT COUNT(*) FROM $tabla"
    espera no "$usr no borra en $base" "$fn" "$usr" "$pass" "$base" "DELETE FROM $tabla WHERE 1=0"
    for ajena in "$otra" "$@"; do
      espera no "$usr no entra a $ajena" "$fn" "$usr" "$pass" "$ajena" "SELECT 1"
    done
  done
}

motor pg estudiantes \
  "${UPDS_DB_USER:-upds_app}:$UPDS_DB_PASSWORD:upds_db" \
  "${LASALLE_DB_USER:-lasalle_app}:$LASALLE_DB_PASSWORD:colegio_lasalle_db" \
  rutabol_scz registro_academico registro_transporte
motor my students \
  "${UTEPSA_DB_USER:-utepsa_app}:$UTEPSA_DB_PASSWORD:utepsa_db" \
  "${DSAVIO_DB_USER:-dsavio_app}:$DSAVIO_DB_PASSWORD:colegio_dsavio_db"
motor ms dbo.Students \
  "${NUR_DB_USER:-nur_app}:$NUR_DB_PASSWORD:nur_db" \
  "${ADVENTISTA_DB_USER:-adventista_app}:$ADVENTISTA_DB_PASSWORD:colegio_adventista_db"

echo "Fallos: $fallos"
[ "$fallos" -eq 0 ]
