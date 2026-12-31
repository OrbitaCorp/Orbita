#!/usr/bin/env bash
# Crea en PRODUCCIÓN el negocio de Traslados de prueba del equipo (traslados-piloto.orbita.site), con datos de ejemplo, un año
# de cortesía, marcado de prueba y oculto de Google. No toca ningún otro negocio: ver prisma/seed-traslados-prueba.ts.
#
# Mismo criterio que prisma-prod.sh: lee las URLs de Secret Manager, verifica que sean las de producción y se las pasa
# solo al proceso del seed. No se escriben a disco ni se imprimen.
#
# Uso (desde apps/api):
#   TRASLADOS_PILOTO_EMAIL=quien@ejemplo.com ./deploy/seed-piloto-traslados-prod.sh
#   Si esa cuenta ya es dueña de otro negocio, entra con su contraseña de siempre. Si es nueva, la elige con
#   «¿Olvidaste tu contraseña?».
#   ... ./deploy/seed-piloto-traslados-prod.sh --rehacer    # BORRA lo que se cargó en ese negocio y lo arma de nuevo
#
# Los comentarios del panel (TURNOS_COMENTARIOS_NEGOCIOS en env-vars.yaml) van por ese mismo subdominio.

set -euo pipefail

PROJECT_ID="orbita-api-corp"
PROD_REF="dgergykdihtvsglfumsb"
DEV_REF="hhaqlzrcskmwnvhgydon"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -z "${TRASLADOS_PILOTO_EMAIL:-}" ]]; then
  echo "Falta TRASLADOS_PILOTO_EMAIL: el email de quien va a ser el dueño." >&2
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
export DATABASE_URL DIRECT_URL TRASLADOS_PILOTO_EMAIL TRASLADOS_PILOTO=1

echo "==> Traslados piloto en PRODUCCIÓN (${PROD_REF})" >&2
cd "$(dirname "$SCRIPT_DIR")"
exec pnpm seed:traslados-prueba "$@"
