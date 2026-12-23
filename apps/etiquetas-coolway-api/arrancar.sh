#!/bin/sh
# Arranque de la API en App Platform (AUTO-81).
#
# Primero aplica las migraciones. Si fallan SOLO porque la base de datos no tiene conexiones libres
# («remaining connection slots…»), es porque la versión anterior de la app aún está viva y las tiene ocupadas:
# DigitalOcean no la apaga hasta que esta arranque, y esta no arrancaba sin migrar → bloqueo (23-dic-2026).
# En ese caso se arranca igualmente y se reintenta la migración en segundo plano hasta que entre.
# Cualquier otro error de migración para el arranque, como siempre.
set -u
LOG=/tmp/migracion.log

if npm run db:migrate > "$LOG" 2>&1; then
  cat "$LOG"
else
  cat "$LOG"
  if grep -q "remaining connection slots" "$LOG"; then
    echo "AVISO: migración aplazada (sin conexiones libres en la base de datos); se reintenta en segundo plano."
    (
      n=0
      until npm run db:migrate > "$LOG" 2>&1; do
        n=$((n + 1))
        echo "AVISO: migración aplazada, intento $n fallido; nuevo intento en 20 s."
        sleep 20
      done
      cat "$LOG"
      echo "Migración aplicada tras $n reintentos."
    ) &
  else
    echo "ERROR: la migración ha fallado por otro motivo; no se arranca."
    exit 1
  fi
fi

exec npm run serve -w @yorga/etiquetas-coolway-api
