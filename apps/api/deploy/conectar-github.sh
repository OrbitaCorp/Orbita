#!/usr/bin/env bash
# Conecta GitHub Actions con Google Cloud para el deploy automático de la API
# (.github/workflows/deploy-api.yml), SIN llaves: Workload Identity Federation.
# Se corre UNA vez, con una cuenta que sea Owner de orbita-api-corp. Sirve
# Cloud Shell (consola web → ícono ">_"), también desde el celular. Se puede
# volver a correr: lo que ya existe se deja como está.
#
# Qué crea:
#  - la cuenta de servicio github-deploy@orbita-api-corp, con lo mínimo para
#    lo que hace deploy.sh (ver DEPLOYMENT.md § Deploy automático desde GitHub)
#  - el pool "github" y el proveedor "orbita", que solo aceptan tokens del repo
#    OrbitaCorp/Orbita (por su id numérico) y de la rama main
#
# Después: en GitHub, variable del repo DEPLOY_API_AUTOMATICO = si.

set -uo pipefail

P=orbita-api-corp
REPO_ID=1240937252            # id numérico de OrbitaCorp/Orbita (no cambia si se renombra)
REPO=OrbitaCorp/Orbita
SA_NOMBRE=github-deploy
N="$(gcloud projects describe "$P" --format='value(projectNumber)')"
SA="${SA_NOMBRE}@${P}.iam.gserviceaccount.com"
COMPUTE_SA="${N}-compute@developer.gserviceaccount.com"

paso() { echo; echo "==> $*"; }

paso "APIs de credenciales temporales"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project "$P"

paso "Cuenta de servicio $SA"
gcloud iam service-accounts describe "$SA" --project "$P" >/dev/null 2>&1 \
  || gcloud iam service-accounts create "$SA_NOMBRE" --project "$P" \
       --display-name "Deploy de la API desde GitHub Actions"

paso "Pool y proveedor de identidad para GitHub"
gcloud iam workload-identity-pools describe github --project "$P" --location global >/dev/null 2>&1 \
  || gcloud iam workload-identity-pools create github --project "$P" --location global --display-name GitHub
gcloud iam workload-identity-pools providers describe orbita --project "$P" --location global \
    --workload-identity-pool github >/dev/null 2>&1 \
  || gcloud iam workload-identity-pools providers create-oidc orbita --project "$P" --location global \
       --workload-identity-pool github --display-name "OrbitaCorp/Orbita (main)" \
       --issuer-uri https://token.actions.githubusercontent.com \
       --attribute-mapping 'google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.ref=assertion.ref' \
       --attribute-condition "assertion.repository_id=='${REPO_ID}' && assertion.ref=='refs/heads/main'"

paso "GitHub (solo ese repo) puede actuar como $SA"
gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$P" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/${N}/locations/global/workloadIdentityPools/github/attribute.repository_id/${REPO_ID}" >/dev/null

paso "Permisos del proyecto"
# run.admin y no run.developer: `gcloud run deploy --allow-unauthenticated`
# toca la política IAM del servicio (lo mismo tiene budget-guard@).
# storage.bucketViewer: `gcloud builds submit` lista los buckets del proyecto para
# confirmar que el de Cloud Build es propio; sin eso corta con «forbidden from
# accessing the bucket» (primer deploy automático, 18/12/2026). Solo ve buckets,
# no los archivos.
for R in roles/run.admin roles/artifactregistry.writer roles/cloudbuild.builds.editor \
         roles/serviceusage.serviceUsageConsumer roles/logging.viewer roles/storage.bucketViewer; do
  gcloud projects add-iam-policy-binding "$P" --member "serviceAccount:$SA" --role "$R" --condition None >/dev/null \
    && echo "    $R"
done

paso "Mover la etiqueta :latest de la imagen (solo en el repositorio orbita-api)"
# artifactregistry.writer no alcanza: mover un tag pide artifactregistry.tags.delete.
gcloud artifacts repositories add-iam-policy-binding orbita-api --location southamerica-east1 --project "$P" \
  --member "serviceAccount:$SA" --role roles/artifactregistry.repoAdmin >/dev/null

paso "Desplegar en nombre de la cuenta de Cloud Run ($COMPUTE_SA)"
gcloud iam service-accounts add-iam-policy-binding "$COMPUTE_SA" --project "$P" \
  --member "serviceAccount:$SA" --role roles/iam.serviceAccountUser >/dev/null

paso "Buckets de Cloud Build (subir el código y leer el log del build)"
for B in "${P}_cloudbuild" "${P}-build-logs"; do
  gcloud storage buckets add-iam-policy-binding "gs://$B" --member "serviceAccount:$SA" \
    --role roles/storage.admin >/dev/null && echo "    gs://$B"
done

paso "Leer SOLO DATABASE_URL y DIRECT_URL (el preflight mira las migraciones de producción)"
for S in DATABASE_URL DIRECT_URL; do
  gcloud secrets add-iam-policy-binding "$S" --project "$P" --member "serviceAccount:$SA" \
    --role roles/secretmanager.secretAccessor >/dev/null && echo "    $S"
done

echo
echo "Listo. Proveedor: projects/${N}/locations/global/workloadIdentityPools/github/providers/orbita"
echo "Falta: en GitHub ($REPO) → Settings → Secrets and variables → Actions → Variables,"
echo "crear DEPLOY_API_AUTOMATICO con el valor: si"
