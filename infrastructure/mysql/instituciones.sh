#!/bin/sh
# Bases de las instituciones en MySQL. Se puede repetir. Datos FICTICIOS (simulacion academica).
# shortcut: las contrasenas se interpolan en SQL; no admiten comilla simple.
set -e
: "${UTEPSA_DB_PASSWORD:?Define UTEPSA_DB_PASSWORD en .env}"
: "${DSAVIO_DB_PASSWORD:?Define DSAVIO_DB_PASSWORD en .env}"
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"

crear() { # base usuario password
  mysql -h mysql -uroot <<SQL
CREATE DATABASE IF NOT EXISTS \`$1\` CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS '$2'@'%' IDENTIFIED BY '$3';
ALTER USER '$2'@'%' IDENTIFIED BY '$3';
GRANT SELECT, INSERT, UPDATE ON \`$1\`.* TO '$2'@'%';
SQL
  for archivo in /bd/instituciones/"$1"/*.sql; do
    mysql -h mysql -uroot "$1" < "$archivo"
  done
}

crear utepsa_db "$UTEPSA_DB_USER" "$UTEPSA_DB_PASSWORD"
crear colegio_dsavio_db "$DSAVIO_DB_USER" "$DSAVIO_DB_PASSWORD"
