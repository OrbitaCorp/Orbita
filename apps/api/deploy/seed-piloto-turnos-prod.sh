#!/usr/bin/env bash
# Crea en PRODUCCIÓN la barbería de prueba del equipo (barberia-piloto.orbita.site), con datos de ejemplo, un año de
# cortesía, marcada de prueba y oculta de Google. No toca ningún otro negocio: ver prisma/seed-turnos-prueba.ts.
#
# Mismo criterio que prisma-prod.sh: lee las URLs de Secret Manager, verifica que sean las de producción y se las pasa
# solo al proceso del seed. No se escriben a disco ni se imprimen.
#
# Uso (desde apps/api):
#   TURNOS_PRUEBA_DUENO_EMAIL=quien@ejemplo.com ./deploy/seed-piloto-turnos-prod.sh
#   Si esa cuenta es nueva, su contraseña es TURNOS_PILOTO_PASSWORD (por el entorno, nunca escrita acá). Sin ella, se
#   elige con «¿Olvidaste tu contraseña?». A una cuenta que ya existe no se le cambia.
#   ... ./deploy/seed-piloto-turnos-prod.sh --rehacer    # BORRA lo que se cargó en ese negocio y lo arma de nuevo
#
# Los comentarios del panel (TURNOS_COMENTARIOS_NEGOCIOS en env-vars.yaml) van por ese mismo subdominio.

set -euo pipefail

PROJECT_ID="orbita-api-corp"
PROD_REF="dgergykdihtvsglfumsb"
DEV_REF="hhaqlzrcskmwnvhgydon"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -z "${TURNOS_PRUEBA_DUENO_EMAIL:-}" ]]; then
  echo "Falta TURNOS_PRUEBA_DUENO_EMAIL: el email de quien va a ser el dueño." >&2
  exit 1
fi

leer_url() {
  local nombre="$1" valor
  if ! valor="$(gcloud secrets versions access latest --secret="$nombre" --project="$PROJECT_ID" 2>/dev/null)"; then
    echo "No se pudo leer el secret ${nombre}. ¿gcloud está logueado con la cuenta @orbita-corp.com (gcloud auth login)?" >&2
    exit 1
  fi
  valor="$(printf '%s' "$valor" | tr -d '\r')"
  if [[ "$valor" == *"$DEV_REF"* || "$valor" != *"$PROD_REF"* ]]; then
    echo "El secret ${nombre} no apunta a producción (${PROD_REF}). Se aborta." >&2
    exit 1
  fi
  printf '%s' "$valor"
}

DATABASE_URL="$(leer_url DATABASE_URL)"
DIRECT_URL="$(leer_url DIRECT_URL)"
export DATABASE_URL DIRECT_URL TURNOS_PRUEBA_DUENO_EMAIL TURNOS_PILOTO=1

echo "==> barbería piloto en PRODUCCIÓN (${PROD_REF})" >&2
cd "$(dirname "$SCRIPT_DIR")"
exec pnpm seed:turnos-prueba "$@"
