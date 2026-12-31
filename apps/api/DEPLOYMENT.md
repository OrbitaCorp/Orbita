# Deploy — apps/api en Google Cloud

Desde el 31/08/2026 el backend corre en **Google Cloud Run**, no en Railway. Este
documento es la referencia para desplegar, debuggear y mantener esa infraestructura.
Para el resumen ejecutivo (costos, comparación con Railway, recomendación) ver el
reporte que se le pasó al CTO — este documento es el runbook técnico para el equipo.

## Arquitectura

```
Vercel (frontend, orbita.site + *.orbita.site)
        │  fetch() a NEXT_PUBLIC_API_URL
        ▼
api.orbita.site  (DNS: CNAME → orbita-api-corp.web.app, gestionado en Vercel)
        │
        ▼
Firebase Hosting (proxy gratis, "orbita-api-corp" — mismo GCP project)
        │  rewrite "**" → Cloud Run
        ▼
Cloud Run "orbita-api"  (región southamerica-east1 — São Paulo)
        │  Prisma
        ▼
Supabase Postgres (aws-1-sa-east-1 — no se tocó, sigue igual que siempre)
```

**Por qué Firebase Hosting en el medio:** Cloud Run no soporta mapeo directo de
dominio custom en `southamerica-east1` (ninguna región de Sudamérica lo soporta,
es una limitación de Google). Firebase Hosting sí puede apuntar (rewrite) a un
Cloud Run de cualquier región, y da dominio + SSL gratis. La alternativa hubiera
sido un Load Balancer HTTPS externo (~US$18-19/mes fijos) — se descartó por costo,
ver el reporte del CTO para el detalle de esa decisión.

**Por qué São Paulo:** la base de datos (Supabase) está en `aws-1-sa-east-1`
(AWS São Paulo). Correr el backend ahí minimiza la latencia de cada query de
Prisma — es más determinante que la latencia navegador↔API.

## Accesos necesarios para desplegar

Cualquiera que vaya a correr `deploy/deploy.sh` necesita, en el proyecto GCP
**`orbita-api-corp`**:

| Rol IAM | Para qué |
|---|---|
| `roles/run.developer` | Desplegar revisiones, ver logs del servicio |
| `roles/artifactregistry.writer` | Subir imágenes nuevas |
| `roles/cloudbuild.builds.editor` | Lanzar builds |
| `roles/logging.viewer` | Ver logs |
| `roles/iam.serviceAccountUser` (scoped a `681215569277-compute@developer.gserviceaccount.com`) | Necesario para desplegar "en nombre de" esa service account |
| `roles/secretmanager.secretAccessor` **solo sobre `DATABASE_URL` y `DIRECT_URL`** | El preflight (d) y `prisma-prod.sh` las leen para mirar y migrar la base de producción |

`gcloud run deploy` en sí no lee los secrets: solo los *referencia* por nombre
(`--set-secrets`). El rol de arriba es para el preflight (d), que necesita conectarse a
la base de producción. No hace falta darlo sobre el resto de los secrets; ese acceso se da solo a
quien necesite ver o rotar uno puntual.

Herramientas locales:
- [`gcloud` CLI](https://cloud.google.com/sdk/docs/install) instalado y autenticado
  (`gcloud auth login` con la cuenta `@orbita-corp.com`).
- `git` (el script tagea la imagen con el commit SHA y verifica que esté en `main`)
  y `pnpm` (el preflight corre typecheck, tests y `prisma migrate status`).
- `gh` (GitHub CLI) logueado, opcional: con él el preflight confirma que CI
  está en verde para el commit; sin él avisa y sigue.

## Deploy

Se despliega **lo que ya está en `main` con CI verde**, nunca una rama de
trabajo ni un árbol con cambios sin commitear. El orden completo (commit →
push de `main` → CI verde → `deploy.sh`) está en el `CLAUDE.md` de la raíz,
§ Commit y push; acá va la parte del script.

```bash
cd apps/api
git checkout main && git pull --ff-only origin main
./deploy/deploy.sh
```

Esto: corre el **preflight** (abajo), buildea la imagen con Cloud Build (no
hace falta Docker instalado localmente), la sube a Artifact Registry taggeada
con el SHA del commit actual + `:latest`, y despliega esa imagen a Cloud Run
con los recursos y secrets ya configurados. Al final imprime la URL directa de
Cloud Run y recuerda el dominio de producción.

No hay CI/CD automático (no se configuró GitHub Actions ni un Cloud Build
Trigger a propósito — decisión explícita para no sumar otro servicio con costo
propio). El deploy es manual, corriendo el script cuando haya algo nuevo para
publicar. Lo que sí hay es CI de verificación (`.github/workflows/ci.yml`:
typecheck + tests unitarios de la API en cada push a `main` y en PRs), y el
preflight del script es el puente entre las dos cosas: CI verifica, no
despliega; el script despliega, pero solo lo que CI verificó.

### Dos bases: desarrollo y producción, y cómo se migra cada una

Desde el 2026-09-20 hay dos proyectos Supabase. El `.env` local de `apps/api` apunta a
**desarrollo** (`hhaqlzrcskmwnvhgydon`, "orbitiando al backend"); Cloud Run usa
**producción** (`dgergykdihtvsglfumsb`, "Orbita Produccion") por los secrets `DATABASE_URL` /
`DIRECT_URL` de Secret Manager. Un `prisma migrate deploy` pelado migra dev, no producción.

`deploy.sh` no aplica migraciones. El flujo, cuando el cambio trae una carpeta nueva en
`prisma/migrations/`:

```bash
cd apps/api
# 1. En dev, al escribir la migración (el .env es dev):
pnpm exec prisma migrate deploy
# 2. Con el cambio ya en main, en PRODUCCIÓN. Si es aditiva (CREATE, ADD COLUMN que acepta
#    null o tiene DEFAULT), apenas se pushea, sin esperar el CI: la API vieja no la ve.
#    Si es destructiva, con CI verde y siguiendo § Rollback (dos releases).
./deploy/prisma-prod.sh migrate deploy
./deploy/prisma-prod.sh migrate status      # tiene que decir "Database schema is up to date"
# 3. Enseguida (el preflight espera solo a que el CI de ese sha dé verde):
./deploy/deploy.sh
```

`prisma-prod.sh` lee las dos URLs de Secret Manager (versión `latest`, la misma que monta
Cloud Run), aborta si alguna apunta a dev o no es la de producción, y se las pasa solo al
proceso de prisma por variables de entorno: no se escriben a disco ni se imprimen. Si producción
se muda a otro proyecto Supabase hay que actualizar `PROD_REF` en el script.

Hasta el 2026-09-30 el preflight (d) y esta documentación decían que "la base del `.env` es
producción". Era falso desde el corte: el preflight miraba dev y podía dar verde con una
migración pendiente en producción.

### Correr los e2e contra dev

Los e2e (`test/*.e2e-spec.ts`) crean negocios, pedidos y cuentas de verdad, y CI no los corre
(no tiene Postgres). Se corren a mano, antes del deploy, cuando el cambio toca algo que solo
Postgres prueba de verdad (por ejemplo `orbi-fase1`: el claim atómico de acciones, la cuota
diaria y el historial de Orbi). `test/e2e-guard.ts` los deja arrancar **solo** si
`E2E_DATABASE_URL` (y `E2E_DIRECT_URL`) contienen la ref de dev (`hhaqlzrcskmwnvhgydon`) y no
la de producción: es una lista blanca, no hay escape para producción. Las URLs se leen del
`.env` local (que es dev) dentro de `$(...)`, así no se imprimen nunca. Desde `apps/api`, en
Git Bash:

```bash
leer() { node -e 'require("dotenv").config({quiet:true});process.stdout.write(process.env[process.argv[1]]||"")' "$1"; }
E2E_DATABASE_URL="$(leer DATABASE_URL)" E2E_DIRECT_URL="$(leer DIRECT_URL)" pnpm test:e2e -- orbi-fase1
```

Sin el `-- orbi-fase1` corren todos. La base de dev es compartida: si dos personas corren el
mismo e2e a la vez, el barrido inicial de uno le borra los datos al otro. Nunca apuntarlos a
producción ni pegar las URLs en el chat.

### Preflight: qué chequea y por qué

Hallazgo `deploy-manual` de la auditoría interna (10/09/2026). Hasta el 15/09
el script buildeaba y publicaba lo que hubiera en el disco de quien lo corría:
con cambios sin commitear, desde una rama que nunca pasó por CI, o con una
migración sin aplicar. Ahora, antes del build, verifica en este orden y corta
con `exit 1` (sin buildear nada) en el primero que falla:

| # | Chequeo | Cómo | Si falla |
|---|---|---|---|
| a | Árbol de git limpio | `git status --porcelain` vacío | lista lo sucio; commitear o descartar |
| b | HEAD está en `main` | `git fetch origin` + `git merge-base --is-ancestor HEAD origin/main` | mergear a `main` (ff), pushear, esperar CI |
| c | CI verde en GitHub | `gh api repos/OrbitaCorp/Orbita/commits/<sha>/check-runs`: todo `completed` + `success`. Un check en rojo corta de inmediato; si siguen corriendo, **espera** hasta `DEPLOY_ESPERA_CI` segundos (900) | arreglar en `main`, o relanzar con más espera. Si `gh` no está o no está logueado, avisa y pasa al chequeo d |
| d | Misma red que CI, local | `pnpm typecheck` y `pnpm test` (**~10 minutos**). **Se omite si el chequeo c vio CI en verde** para ese sha: CI corre exactamente eso en un checkout limpio, así que repetirlo no agrega seguridad | arreglar en `main` |
| e | Migraciones al día en PRODUCCIÓN | `./deploy/prisma-prod.sh migrate status` (solo lectura; lee `DATABASE_URL` / `DIRECT_URL` de Secret Manager, verifica que sean las de producción) | primero `./deploy/prisma-prod.sh migrate deploy` (ver § Rollback si es destructiva) |

El orden (CI antes que los tests locales) es a propósito: si CI está en rojo
se entera en segundos, no después de 10 minutos de tests. Sin `gh` el script
sigue exigiendo typecheck + tests, corridos acá; la garantía es la misma, solo
más lenta (unos 15 minutos de deploy en vez de unos 5).

`Web — lint (informativo)` tiene `continue-on-error` en `ci.yml` y su check run
figura como `failure` aunque el workflow pase: el preflight lo ignora a
propósito. El job `API — typecheck + tests` tiene que existir y estar en verde.

Variables de entorno:

- `DEPLOY_TESTS_LOCALES=1 ./deploy/deploy.sh`: corre typecheck + tests acá
  aunque CI esté en verde (por ejemplo, para sospechas de diferencias entre
  esta máquina y el runner de GitHub).
- `DEPLOY_ESPERA_CI=1800 ./deploy/deploy.sh`: segundos máximos que espera a
  que CI termine antes de abortar (por defecto 900).

- `DEPLOY_SOLO_PREFLIGHT=1 ./deploy/deploy.sh`: corre el preflight y termina
  antes del build. Para probar el script o responder "¿se puede desplegar ya?"
  sin tocar nada.
- `DEPLOY_SIN_PREFLIGHT=1 ./deploy/deploy.sh`: **solo emergencias** (un hotfix
  con CI caído, o la excepción del `CLAUDE.md` de la raíz: desplegar la API
  desde `main` ya pusheado antes de que CI termine porque el frontend, que
  Vercel publica solo, necesita un endpoint nuevo ya). Imprime un aviso grande
  y pide confirmar escribiendo `si`; sin terminal interactiva (stdin que no es
  una tty) aborta, así ningún script ni agente lo puede usar sin una persona
  adelante. Dejar constancia en el reporte de la tarea de que se usó y por qué.

## Staging: probar en la nube sin tocar producción

Un entorno aparte, "el `.env` de dev en la nube", para probar una rama antes de que llegue a
`main`. Diseño y decisiones: `docs/superpowers/specs/2026-10-24-entorno-staging-design.md`.

```
https://caudaliguazu.com.ar (panel) · https://<subdominio>.caudaliguazu.com.ar (tiendas)
   Vercel, proyecto "orbita-staging" (equipo OrbitaCorp), SIN git conectado
        ▼
https://orbita-api-staging-681215569277.southamerica-east1.run.app/api/v1
   Cloud Run "orbita-api-staging" (mismo proyecto GCP), cuenta de servicio propia
        ▼
Base de DEV (hhaqlzrcskmwnvhgydon), la misma del .env local
```

```bash
cd apps/api
./deploy/staging.sh            # API + frontend, desde cualquier rama, sin push
./deploy/staging.sh --solo-api
./deploy/staging.sh --solo-web
```

- **Sube lo que está en el disco**, commiteado o no (la imagen queda con tag
  `staging-<sha>[-sucio]`). No exige `main` ni CI: para eso existe. No pushea nada, así que no
  interfiere con los deploys de producción de Vercel.
- **Aplica las migraciones pendientes en DEV** (`prisma migrate deploy` con el `.env` local)
  antes de desplegar la API. Producción no se toca.
- **Secrets `STAGING_*`** en Secret Manager. Los carga `./deploy/staging-secretos.sh` desde el
  `.env` de dev, sin imprimirlos, y se niega si las URLs de la base no son las de dev.
  `JWT_SECRET` y `CRON_SECRET` son propios de staging. Solo la cuenta de servicio
  `orbita-api-staging@` los puede leer, y esa cuenta **no** puede leer los de producción.
  Para agregar uno: sumarlo a `DESDE_ENV` en ese script y a `SECRETS` en `staging.sh`.
- **Variables no sensibles:** `deploy/env-vars.staging.yaml`. Diferencias con producción:
  `TRUST_PROXY_HOPS=1` (no hay Firebase delante), `MAIL_FROM=onboarding@resend.dev` (Resend solo
  entrega al dueño de la cuenta), WhatsApp/Instagram/TikTok apagados, sin `VERCEL_TOKEN` (daría
  de alta dominios en el proyecto de producción), Google y Mercado Pago con los valores de dev
  (la API no arranca sin ellos, pero el login con Google y la conexión con MP no andan).
- **Archivos:** las fotos van al Supabase Storage de **dev** (`STAGING_SUPABASE_URL` /
  `STAGING_SUPABASE_SERVICE_ROLE_KEY`; `staging-secretos.sh` pide la clave con el `SUPABASE_PAT`
  del `.env`, siempre para el ref de dev, y con `ACTUALIZAR_ENV_LOCAL=1` también la agrega al
  `.env` local). Los videos van al bucket R2 `orbita-dev` (cuenta de Cloudflare de Órbita, la misma
  del bucket `orbita`; región ENAM, URL pública `pub-0959482d4a3a49f98c6481f59c779ee5.r2.dev`, mismo
  CORS que producción), compartido con el entorno local. Su clave (`R2_ACCESS_KEY_ID` /
  `R2_SECRET_ACCESS_KEY` del `.env` → `STAGING_R2_*`) es un token de R2 *Object Read & Write*
  limitado a `orbita-dev`, sin vencimiento: contra `orbita` recibe AccessDenied (probado el
  24/10). Si hay que rotarla, crear otro igual en *R2 → Manage R2 API Tokens*, reemplazarla en el
  `.env` y correr `staging-secretos.sh`.
- **Sin crons:** no hay jobs de Cloud Scheduler para staging; se disparan a mano con su
  `CRON_SECRET`.
- **Frontend:** `vercel deploy --prod` desde `apps/web` con los IDs del proyecto (no con
  `vercel link`, que podría conectarle git). Lo que se sube lo filtra `apps/web/.vercelignore`.
  Variables del proyecto: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_ROOT_DOMAIN=caudaliguazu.com.ar` y
  `NOINDEX=1` (header `X-Robots-Tag: noindex` en todo el sitio, ver `next.config.ts`).
- **DNS** en Cloudflare (zona `caudaliguazu.com.ar`, todo en "DNS only"): `@` A a Vercel, `www` y
  `*` CNAME al proyecto, y `_acme-challenge` NS a `ns1/ns2.vercel-dns.com` para que Vercel
  renueve solo el certificado comodín. No borrar esos dos NS.
- **Links con `orbita.site` fijo** (cupones, URL de la tienda, mails de dominios): en staging
  apuntan a producción. Es conocido; no rompe nada.

## Actualizar secrets

Los valores sensibles (`DATABASE_URL`, `JWT_SECRET`, API keys, etc.) viven en
**Secret Manager**, no en el repo ni en variables de entorno planas. Para
rotar/actualizar uno:

```bash
echo -n "el-valor-nuevo" | gcloud secrets versions add NOMBRE_DEL_SECRET \
  --project=orbita-api-corp --data-file=-
```

**⚠️ Ojo con PowerShell:** si generás el valor con `$valor | gcloud secrets ...`
en PowerShell, el pipe puede insertar un **BOM (byte de orden de bytes)** al
principio del string sin que se note — rompió `RESEND_API_KEY` en la migración
inicial (crasheaba con `Cannot convert argument to a ByteString`, un error
totalmente críptico). Si usás PowerShell, escribí el valor a un archivo con
`[System.IO.File]::WriteAllText($path, $valor, (New-Object System.Text.UTF8Encoding $false))`
(el `$false` es "sin BOM") y usá `--data-file=$path`, nunca pipe directo a stdin.

Después de agregar una versión nueva, el próximo `deploy.sh` la toma automático
(los secrets están referenciados como `:latest`). Si necesitás que tome efecto
sin desplegar código nuevo, hay que forzar una revisión nueva:
```bash
gcloud run services update orbita-api --region=southamerica-east1 --project=orbita-api-corp
```

Para agregar un secret **nuevo** (una env var sensible que no existía):
1. `gcloud secrets create NOMBRE --project=orbita-api-corp --replication-policy=automatic --data-file=archivo-sin-bom.txt`
2. Agregarlo al mapeo `SECRETS=` en `deploy/deploy.sh`.
3. Dar acceso al runtime SA (una sola vez, ya está hecho para todos los actuales):
   `gcloud projects add-iam-policy-binding orbita-api-corp --member="serviceAccount:681215569277-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"`

### Rotación de secretos y quién tiene el `.env` de producción

Hallazgo `secretos-tarball-cloud-build` de la auditoría interna: 14 tarballs de
`gs://orbita-api-corp_cloudbuild/source/` (entre el 03/09 y el 10/09/2026)
incluían `apps/api/.env.bak2`, con `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` y
`SUPABASE_SERVICE_ROLE_KEY` en claro. La causa fue de una línea: el `.gitignore`
cubría `.env`, `.env.local` y `.env.*.local`, pero no `.env.bak2`, y el build
subía el directorio entero. El `.gcloudignore` del commit `8e17c` cortó la
serie. Para que no vuelva a pasar y para saber qué hacer si pasa:

**Quién tiene el `.env` de producción.** `apps/api/.env` apunta a la base REAL
(ver el `CLAUDE.md` de la raíz): no es un archivo de desarrollo. Hoy lo tienen,
en su máquina:

| Quién | Dónde | Desde |
|---|---|---|
| Ale (CPO) | `D:\Orbita-2026\Orbita-Frontendppspi\.env` | el inicio del proyecto |
| Mateo (CTO) | su clon del repo | el inicio del proyecto |

Nadie más. Cuando alguien entre o salga del equipo, se actualiza esta tabla **y**
se rotan los valores que esa persona tenía (abajo). Una copia en Drive, en un
chat o en un `.bak` fuera del `.gitignore` no cuenta como "tener el `.env`":
cuenta como una filtración y se trata como tal.

**Archivos que nunca pueden salir del repo local.** `apps/api/.gcloudignore` es
lo que decide qué sube `gcloud builds submit`, y excluye `.env` y `.env.*`; el
`.gitignore` de la raíz y el de `apps/api/` cubren `.env*` con la única
excepción de `.env.example`. Antes de tocar cualquiera de los tres, correr
`npx jest -c test/jest-unit.json --testPathPatterns secretos-fuera-del-build` —
el spec falla si los patrones dejan de cubrir una copia como `.env.bak2`.

**Cómo se rota un valor filtrado**, en este orden (el orden importa: si se
cambia el valor antes de que Cloud Run lo tome, la API queda con el viejo y
falla):

1. Generar el valor nuevo **en el proveedor** (Supabase, Mercado Pago, Resend,
   o `openssl rand -hex 32` para los propios).
2. Cargarlo como versión nueva del secret (ver arriba) — la anterior queda
   disponible por si hay que volver.
3. Forzar una revisión nueva de Cloud Run para que la tome:
   `gcloud run services update orbita-api --region=southamerica-east1 --project=orbita-api-corp`
4. Verificar que la revisión nueva sirve el 100% del tráfico y que
   `GET /api/v1/health` responde 200.
5. Recién ahí **invalidar el valor viejo** en el proveedor (rotar la clave,
   revocar el token). Si el valor vive también en Vercel (`BFF_IP_SECRET`) o en
   el `.env` de alguien, actualizarlo en la misma ventana.
6. Anotar la rotación en el tablero de Auditoría del super admin (qué valor,
   cuándo y por qué), que es donde vive el historial.

**Qué NO se rota solo por prolijidad:** `DATABASE_URL`/`DIRECT_URL` llevan la
contraseña de Postgres del proyecto de Supabase; cambiarla obliga a actualizar
el secret, el `.env` de cada uno y cualquier script suelto a la vez. Se rota
cuando hay motivo (una filtración fuera del equipo, alguien que se va), no en
cada revisión.

**Decisión de Ale del 12/09/2026 sobre los 14 tarballs:** no se rotan los
valores, no se borran los tarballs y no se borra el archivo. El bucket no es
público y al proyecto GCP tiene acceso humano una sola cuenta
(`contacto@orbita-corp.com`); `JWT_SECRET` y `SUPABASE_SERVICE_ROLE_KEY` ya se
habían rotado en julio por otro motivo. Queda documentado en el tablero, con la
evidencia completa. No re-proponerlo salvo que él lo pida.

### `BFF_IP_SECRET` — IP real del cliente detrás del BFF (pendiente de cargar)

Hallazgo `rate-limit-ip-proxy` de la auditoría interna (10/09). `TRUST_PROXY_HOPS`
(env-vars.yaml) arregla los pedidos que van del navegador a la API, pero login,
refresh, registro, alta y sesiones pasan por el BFF de Next.js en Vercel y le
llegan a la API con la IP de Vercel: todos compartían un balde de throttling y
las "sesiones activas" mostraban la IP del servidor. El BFF
(`apps/web/src/lib/auth/bff.ts`) reenvía la IP real en `X-Orbita-Client-Ip`
junto con `X-Orbita-Client-Ip-Secret`, y la API (`common/utils/proxy.ts`,
`ipDelCliente`) la usa **solo** si el secreto coincide en tiempo constante.
Es el MISMO valor en los dos lados, de 32+ caracteres (más corto se ignora).
**Mientras no esté cargado, todo sigue exactamente como hoy** (sin regresión,
solo sin el arreglo).

1. Generar el valor una sola vez (desde Git Bash, no PowerShell — ver el aviso del BOM arriba):
   ```bash
   openssl rand -hex 32 > /tmp/bff-ip-secret.txt
   ```
2. Crearlo en Secret Manager para la API:
   ```bash
   gcloud secrets create BFF_IP_SECRET --project=orbita-api-corp \
     --replication-policy=automatic --data-file=/tmp/bff-ip-secret.txt
   ```
   (el runtime SA ya tiene `secretmanager.secretAccessor` a nivel proyecto, no hace falta repetir el paso 3).
3. Sumarlo a `SECRETS=` en `deploy/deploy.sh` (`BFF_IP_SECRET=BFF_IP_SECRET:latest`)
   **recién cuando el secret exista** — si se referencia uno que no existe, el
   deploy falla — y correr `deploy.sh`.
4. Cargar el mismo valor en Vercel, proyecto web, como env var de servidor
   **`BFF_IP_SECRET`** (nunca `NEXT_PUBLIC_`), entornos Production (y Preview
   si se quiere probar ahí). Desde el panel: Settings → Environment Variables,
   o con el CLI logueado en la cuenta del proyecto:
   ```bash
   vercel env add BFF_IP_SECRET production < /tmp/bff-ip-secret.txt
   ```
   Después hace falta un deploy nuevo del frontend para que lo tome (un push a
   `main` alcanza). Borrar `/tmp/bff-ip-secret.txt` al terminar.
5. Verificar sin exponer el secreto, con `GET /api/v1/health/ip`:
   - Directo a la API desde dos redes distintas (por ejemplo wifi y 4G):
     `curl -s https://api.orbita.site/api/v1/health/ip` tiene que dar `clientIp`
     distinto en cada una e igual a la IP pública de esa red, con `viaBff: false`.
   - A través del BFF: un login desde el panel (DevTools → Network →
     `/api/auth/login`) tiene que crear en "Sesiones activas" (`/me/sessions`)
     una sesión con la IP pública real, no una de Vercel (`76.76.x.x`). Y si se
     repite el login de una cuenta desde dos redes, la segunda red NO tiene que
     recibir el 429 de la primera.
   Cuando el valor de `X-Orbita-Client-Ip-Secret` no coincide, la API ignora el
   header y sigue con `req.ip`: nunca se puede elegir la propia IP desde afuera.

## Actualizar variables NO sensibles

Editar `deploy/env-vars.yaml` (se commitea a git, no tiene secrets), llevar
el commit a `main` como cualquier otro cambio (el preflight no deja desplegar
con el árbol sucio ni desde una rama) y correr `deploy.sh` de nuevo.

### Orbi: cupo mensual y lectura de conversaciones

Cuatro variables NO sensibles (van comentadas en `deploy/env-vars.yaml` con su
default; se prenden descomentándolas y redesplegando). **Ojo: los dos
interruptores no usan el mismo valor para "prendido"**: uno es `true` y el
otro es `on`. Con el valor equivocado quedan apagados sin avisar.

| Variable | Default | Valores |
|---|---|---|
| `ORBI_CUPO_BLOQUEA` | apagado | Solo el valor exacto `true` prende el bloqueo: al 100 % del cupo del negocio (o del tope de un miembro), Orbi contesta 429 y no llama al modelo. Cualquier otra cosa (sin definir, `on`, `1`, `TRUE`) = apagado: el cupo se mide y se muestra, pero no corta. |
| `ORBI_LECTURA_CONVERSACIONES` | apagado | Solo el valor exacto `on` deja que el superadmin abra el texto (redactado) de una conversación, con motivo y registro. Cualquier otra cosa, `true` incluido, = apagado. **Prenderla recién después de actualizar la política de privacidad publicada.** |
| `ORBI_CREDITOS_MES_BASE` | `1500` | Créditos por mes del plan base (1 crédito = USD 0,001). Número mayor que 0 (se trunca a entero); vacío, `0` o inválido = el default. |
| `ORBI_CREDITOS_MES_AVANZADO` | `2000` | Ídem, para los negocios con el paquete Avanzado activo. |

Los rechazos quedan en `orbi_turns` con `status = 'quota'` y
`error_category` `cupo_mensual` (cupo mensual) o `tope_diario` (los 300
mensajes por día del negocio, que no dependen de estas variables); el
superadmin los ve separados en Orbi → Uso.

## Search Console: tiendas en Google, sin claves

Qué hace (código en `src/search-console/`): cuando un dominio propio queda ACTIVO lo
verifica en Google Search Console con una etiqueta `<meta>` que la portada de la tienda
muestra sola, y le envía el sitemap. A las tiendas en subdominio (`slug.orbita.site`) les
envía el sitemap bajo la propiedad de dominio `orbita.site`. Lo reintenta cada noche
(`nightly-subscriptions-maintenance`) y se ve por tienda en el superadmin ("Cómo te ve Google").

**No hay clave JSON ni secreto.** La organización tiene activa la política
`iam.disableServiceAccountKeyCreation` (no tocarla: es de seguridad). La API corre con la cuenta
de Cloud Run (`681215569277-compute@developer.gserviceaccount.com`) y **suplanta** a
`search-console@orbita-api-corp.iam.gserviceaccount.com`, pidiendo un token con los alcances
`webmasters` y `siteverification` (`GoogleSearchClient`, `Impersonated` de `google-auth-library`).
La variable `SEARCH_CONSOLE_SERVICE_ACCOUNT` (en `deploy/env-vars.yaml`) enciende el módulo; sin
ella (local, tests) queda apagado y no rompe nada.

Lo que tiene que existir (ya creado el 07/10/2026 en `orbita-api-corp`):

```bash
gcloud services enable searchconsole.googleapis.com siteverification.googleapis.com --project orbita-api-corp
gcloud iam service-accounts create search-console --project orbita-api-corp \
  --display-name="Orbita - Search Console (verificar dominios y enviar sitemaps)"
gcloud iam service-accounts add-iam-policy-binding search-console@orbita-api-corp.iam.gserviceaccount.com \
  --member="serviceAccount:681215569277-compute@developer.gserviceaccount.com" \
  --role="roles/iam.serviceAccountTokenCreator" --project orbita-api-corp
```

Y, a mano en la consola de Search Console (solo lo puede hacer quien sea propietario de la
propiedad): propiedad de dominio `orbita.site` → Configuración → Usuarios y permisos → agregar
`search-console@orbita-api-corp.iam.gserviceaccount.com` con permiso **Completo**. Sin eso, los
subdominios dan "la cuenta de Órbita no tiene permiso" en el superadmin.

Los dominios propios NO necesitan ese paso: la cuenta se vuelve propietaria de cada uno al
verificarlo por META. Si un dominio se queda en "pendiente", mirar `custom_domains.gsc_error`
(o el superadmin): casi siempre es que la portada todavía no muestra la etiqueta (la API guarda
el SEO ~1 minuto) o que el dominio no abre por HTTPS.

## TikTok: videos de marketing de Órbita

Qué hace (código en `src/marketing/tiktok/`): conecta la cuenta de TikTok de la EMPRESA (una sola) y
publica videos con la Content Posting API (Direct Post). Se maneja desde Superadmin → Marketing. Los
tokens van cifrados con `pgp_sym_encrypt` (igual que WhatsApp e Instagram) y se renuevan cada noche
dentro del mantenimiento nocturno (el de acceso dura 24 h, el de renovación 365 días).

**Mientras la app de TikTok no pase su auditoría, todo lo que se publique queda en privado
("Solo yo")** y la cuenta tiene que ser privada. Es una regla de TikTok: la única forma de levantarla
es la auditoría (video de demostración del flujo completo, que es esta misma pantalla).

Secretos (Secret Manager, proyecto `orbita-api-corp`; se cargan UNA vez y se agregan a `SECRETS=` en
`deploy/deploy.sh` — si se agregan a esa lista sin que existan, el deploy falla):

- `TIKTOK_CLIENT_KEY` y `TIKTOK_CLIENT_SECRET`: de la app en developers.tiktok.com (Manage apps).
- `TIKTOK_TOKEN_KEY`: clave con la que Postgres cifra los tokens. Una cadena larga al azar
  (`openssl rand -base64 32`). **Si se pierde, hay que volver a conectar la cuenta.**

```bash
printf '%s' 'VALOR' | gcloud secrets create TIKTOK_CLIENT_KEY --data-file=- --project orbita-api-corp
printf '%s' 'VALOR' | gcloud secrets create TIKTOK_CLIENT_SECRET --data-file=- --project orbita-api-corp
openssl rand -base64 32 | tr -d '\n' | gcloud secrets create TIKTOK_TOKEN_KEY --data-file=- --project orbita-api-corp
```

Configuración de la app en TikTok: tipo **Other**; productos **Login Kit** y **Content Posting API**
(con **Direct Post** activado); permisos `user.info.basic`, `video.publish` (Direct Post) y `video.upload` (borradores); dirección de redirección
exacta `https://api.orbita.site/api/v1/platform/marketing/tiktok/callback` (se puede cambiar con la
variable `TIKTOK_REDIRECT_URI`). Los videos se suben desde el servidor por trozos (FILE_UPLOAD), así
que no hace falta verificar ningún dominio. Hay dos formas de mandarlos: **publicar directo** (Direct Post) y
**enviar a borradores** (el video llega a la cuenta y una persona lo termina en la app de TikTok). Los permisos
que se piden al conectar salen de `TIKTOK_SCOPES` (por defecto los tres) y tienen que coincidir con los de la app.

**Ver los videos de la cuenta y sus números** (Marketing → TikTok → Videos de la cuenta) pide dos permisos más:
`video.list` (los videos, con vistas, me gusta, comentarios y compartidos) y `user.info.stats` (seguidores y totales).
Se activan en la app de TikTok (developers.tiktok.com → Products → Display API / Login Kit → Scopes), se suman a
`TIKTOK_SCOPES` en `deploy/env-vars.yaml` (`user.info.basic,video.publish,video.upload,video.list,user.info.stats`),
se despliega y se vuelve a conectar la cuenta desde Marketing. Mientras no estén, la pantalla muestra qué permiso
falta en vez de fallar. Los **comentarios** de los videos no se pueden leer ni contestar: la API de TikTok solo da
su cantidad.

Sin los tres secretos cargados, la pantalla de Marketing avisa que TikTok no está configurado y el resto
de la API sigue igual.

## Instagram: importación de las charlas al conectar

Al conectar una cuenta de Instagram (Difusión o Superadmin → Marketing, el mismo callback de OAuth), la API trae
las charlas que la cuenta ya tenía con la API de Conversaciones: las 50 más recientes, con sus últimos 20 mensajes
(Meta no da el detalle de más), leídas y sin disparar a Orbi ni al bot de ventas. Código y razones:
`src/instagram/instagram-importacion.service.ts`.

- **Corre en pedidos propios**, porque con `--cpu-throttling` lo que queda corriendo después de responder no tiene
  CPU: el callback le pega a `POST /api/v1/instagram/importacion/:businessId` (header `x-cron-secret` = `CRON_SECRET`,
  la misma dirección pública del callback) y no espera. Cada pedido trabaja hasta 40 s (Firebase Hosting corta a los
  60) y encadena el siguiente si quedan charlas. Sin `CRON_SECRET` (local) corre en el mismo proceso.
- **Volver a lanzarla:** `POST /api/v1/platform/instagram/importar/:businessId` (solo SUPERADMIN), o reconectar la
  cuenta. Es idempotente (el `mid` es `messages.external_id`).
- **Logs:** `Importación de Instagram (negocio …)` con charlas, mensajes y el corte si lo hubo (`limite` = Meta pidió
  frenar; `conexion` = token o permiso rechazado).
- Ajustes opcionales (no hace falta cargarlos): `INSTAGRAM_IMPORTAR_MAX`, `INSTAGRAM_IMPORTAR_PRESUPUESTO_MS`,
  `INSTAGRAM_IMPORTAR_PAUSA_MS`, `INSTAGRAM_IMPORTAR_URL`.

## Bot de ventas de Órbita en Instagram (Marketing → Instagram → Respuestas automáticas)

Contesta los mensajes directos y los comentarios de la cuenta de Instagram de la EMPRESA (la conectada al negocio
`MARKETING_NEGOCIO`) para llevar a la persona a crear su cuenta. Código: `src/marketing/instagram-ventas/` (lo que dice
está en `contenido.ts`). Las tiendas siguen con Orbi: el webhook único reparte por negocio (`InstagramRuteoService`).
Migración `20261124120000_marketing_instagram_bot` (dos tablas nuevas, con RLS). No usa secretos nuevos: la IA es la
misma cadena barata del bot de Orbi (Workers AI con Inkling 2 Small → Groq → Gemini) y el correo de aviso sale por Resend.

Para que ande de punta a punta hacen falta, una sola vez, dos cosas en Meta:

1. En la app de Meta (Instagram → Webhooks), además de `messages`, suscribir los campos **`messaging_postbacks`**
   (botones de las tarjetas y preguntas frecuentes) y **`comments`** (comentarios nuevos). Sin `comments`, el bot
   contesta los mensajes pero no se entera de los comentarios.
2. Que la cuenta tenga el permiso `instagram_business_manage_comments` (se pide al conectar con el kit: «Renovar la
   conexión» en Marketing si faltara).

Al guardar con el bot prendido, la API suscribe la cuenta a `messages,messaging_postbacks,comments` y carga las cuatro
preguntas frecuentes; el resultado queda a la vista en la pantalla. Mientras Meta no apruebe la revisión de la app,
la cuenta CONECTADA tiene que tener un rol en la app (la de Órbita lo tiene); quien le escribe o comenta puede ser
cualquier persona.

Límites de Instagram que el bot respeta: un solo mensaje privado por comentario y hasta 7 días después (por eso lleva
botones); responder solo dentro de las 24 h del último mensaje de la persona; tarjetas, botones y preguntas frecuentes
no se ven desde la computadora (cada respuesta trae los enlaces también en el texto). Topes de IA: 20 respuestas por
charla y 800 por día; pasados, contesta con los botones.

## Rol Marketing del super panel

Tercer rol de `platform_admins.role` (`MARKETING`, migración `20261021010000_platform_admin_rol_marketing`: agrega el valor al enum, no toca datos).
Es para quien lleva las redes y los videos (por ejemplo, Milagros). A diferencia del OPERATOR, que **lee todo** y no escribe lo sensible, un MARKETING
solo entra a lo que lo nombra a propósito (`PlatformAdminGuard`: sin `@SuperadminYMarketing()` / `@TodoElEquipo()` lo rechaza, también en lectura).
Hoy puede: Resumen (sin facturación: `overview` le saca el MRR y las suscripciones), Marketing (TikTok, Instagram con mensajes directos y
contenido, videos, tutoriales, prospección, el conector de Claude y la lista de Leads, que solo lee), Plantillas (el recorrido de las plantillas
de WhatsApp: `captacion/flujo`), Wizard (la analítica del alta; abrir o cerrar un módulo sigue siendo de SUPERADMIN) y Correo (ver, vista previa y
enviar; las casillas siguen siendo de SUPERADMIN).
De los negocios ve la **cartera** (en el panel, la sección «Clientes»: `GET /platform/cartera`, `src/platform/cartera.ts`, desde el 29/12; antes, desde el 12/11, solo el contacto):
los reales, sin los de prueba ni la demo, con su rubro, su plan, si pagan y si renovaron, cómo vienen armando, cómo venden, de qué tamaño son y
su contacto (dueño/a, email, WhatsApp, redes y la dirección de la tienda). Es una lectura aparte cuyo `select` no lee plata: ni lo que paga cada
negocio ni lo que vende (de los cobros, cuántos se aprobaron; de los pedidos, solo si ya vendió). La lista de Negocios y la ficha le siguen cerradas.
La cartera la ven también SUPERADMIN y OPERATOR.
Desde la cartera se les escribe a los negocios por correo (desde el 29/12; SUPERADMIN y MARKETING, los mismos que mandan un correo suelto;
`POST /platform/correo/negocios/enviar` y `.../vista-previa`, `GET /platform/correo/cupo`, reglas en `src/platform/correo/a-negocios.ts`):
a uno o a los que se están viendo. Cada negocio recibe su propio correo, con su nombre, su negocio y su tienda completados; el panel manda
ids y la dirección la resuelve la API (la cuenta de su dueño/a y, si no tiene, el email de contacto de la tienda), así que no sirve para
escribirle a una lista cualquiera; el mismo correo no se le repite al mismo negocio en 10 minutos, y cada uno cuenta para el tope de Correo
(`TOPE_DIARIO` en `correo.service.ts`: 100 correos en 24 horas entre todo el equipo). Van hasta 10 negocios por pedido porque salen de a uno
con una pausa y el proxy corta a los 60 segundos: el panel manda de a tandas de 5 y muestra el avance. Cada correo queda en Enviados y en Actividad.
**El WhatsApp de la empresa no lo ve** (desde el 29/12): `WhatsappVentasController` es solo de SUPERADMIN, también para leer, porque el
estado ya trae quién le escribe al número. Tampoco le llegan al teléfono los avisos de charlas de WhatsApp ni los de la captación (`rolesDelAviso`
y `sigueALaVista` en `notificaciones-app/avisos-del-equipo.ts`; los de Instagram y los de negocios nuevos, sí), y los leads los lee sin el rastro
de la captación (`leadParaLeer` en `marketing/leads/leads.service.ts`).
No ve Soporte, Costos, Admins, Actividad, Auditoría ni campañas. La lista exacta está fijada en `test/unit/platform.rol-marketing.unit-spec.ts`.
Dar el rol: Super panel → Admins → editar → Rol «Marketing». Ahí mismo se le saca el acceso total a quien lo tenga como SUPERADMIN.
Sus videos los aprueba la dirección (`politica-aprobacion.ts` sigue mandando por quién subió); los avisos por correo de videos también le llegan.

## Prospección: consulta de cuentas de Instagram y conector de Claude

Qué hace (código en `src/marketing/prospeccion/`): Superadmin → Marketing → Prospección consulta cuentas
profesionales de Instagram con Business Discovery (API de Meta), las puntúa con el criterio de cliente ideal y las
guarda en lotes. Cada superadmin analiza los lotes con SU propio Claude, por un **conector MCP remoto** que vive en
esta misma API (`/api/v1/mcp`, OAuth 2.1 con PKCE; metadata en `/.well-known/oauth-*`, que llega a la API
porque Firebase Hosting reescribe `**` a Cloud Run). No hay clave de Anthropic ni nada local. Claude lee lotes y guarda
análisis; **no tiene ninguna herramienta que envíe, contacte o borre**: los mensajes los manda una persona.

Acceso: solo un superadmin activo con correo de `orbita-corp.com` u `orbita.site`
(`MCP_DOMINIOS_PERMITIDOS`), verificado en CADA llamada del conector, no solo al conectar. La persona autoriza en
`orbita.site/superadmin/conectar-claude` (reusa el login con Google y 2FA del panel). Los tokens del conector se firman
con claves derivadas de `JWT_SECRET` con una etiqueta propia, así que no sirven como sesión del panel. «Desconectar
Claude» (Prospección) revoca todos los Claude de esa persona. Rotar `JWT_SECRET` desconecta a todos.

**Secreto `META_PROSPECCION_TOKEN`** (cargado el 14/10/2026, ya está en `SECRETS=` de `deploy.sh`). Business Discovery necesita un token de USUARIO de Facebook con
`instagram_basic`, `pages_show_list`, `pages_read_engagement` e `instagram_manage_insights` (los de Instagram Login no
sirven: devuelven «nonexisting field (business_discovery)»). Los de usuario normales duran 1–2 h, así que en producción
se usa el de un **usuario del sistema** (Meta Business Suite → Configuración → Usuarios del sistema → generar token,
sin vencimiento, con la app de Órbita y esos 4 permisos; activos: la página de Órbita, la cuenta de Instagram y la app):

```bash
printf '%s' 'TOKEN' | gcloud secrets create META_PROSPECCION_TOKEN --data-file=- --project orbita-api-corp
```

Si hay que rotarlo: `gcloud secrets versions add META_PROSPECCION_TOKEN --data-file=...` y redesplegar. Sin el secreto,
consultar cuentas responde un error claro y lo demás (conector, lotes ya guardados) sigue andando.

Variables opcionales (no sensibles, ya tienen valor por defecto; solo se ponen en `deploy/env-vars.yaml` para cambiarlas):
`MCP_PUBLIC_URL` (`https://api.orbita.site`), `MCP_CONSENT_URL` (`https://orbita.site/superadmin/conectar-claude`),
`MCP_DOMINIOS_PERMITIDOS` (`orbita-corp.com,orbita.site`), `MCP_RETORNOS_EXTRA` (direcciones de retorno extra, p. ej. otro
cliente MCP), `META_PROSPECCION_IG_ID` y `META_PROSPECCION_GRAPH_VERSION` (`v23.0`).

Migraciones (3, tablas `marketing_prospectos`, `marketing_prospeccion_lotes`, `marketing_mcp_codigos` y
`marketing_mcp_refresh`, todas con RLS): `20261014110000_marketing_prospeccion`, `20261014120000_marketing_mcp_oauth` y
`20261014130000_marketing_prospeccion_rls`. Son solo aditivas (tablas nuevas): se aplican en producción con
`./deploy/prisma-prod.sh migrate deploy` antes de `deploy.sh`.

### Cola de videos (Marketing → Videos)

Cada persona le pide a SU Claude, con el conector (por ejemplo «generame 3 videos» o «hacé el tutorial de Atender un pedido»);
Claude los hace en su computadora (HyperFrames; skills y agentes en el repo público `Orbita-Videos`: las instrucciones del conector le dicen a Claude Code que lo clone en `~/orbita-videos/repo` la primera vez, avisando antes; también existe como plugin de Claude Code, opcional) y por el conector: `videos_pedir_subida` (reserva un lugar y
devuelve una dirección firmada), sube el mp4 con un PUT directo a R2 (`marketing/videos/<uuid>.mp4`) y `videos_registrar` (lo deja
en la cola con su guion, texto sugerido y controles de calidad). No hay pedidos en el panel ni se renderiza nada en la nube.
Código en `src/marketing/videos/`; tablas `marketing_videos`, `marketing_video_comentarios` y `marketing_tutoriales`
(migraciones `20261014140000_marketing_videos`, `20261014180000_marketing_videos_tipos_y_tutoriales` y
`20261014190000_marketing_videos_comentarios`, todas con RLS).

- **Dos tipos que no se mezclan** (pestañas del panel): **MARKETING** (se usa afuera; se puede pasar como borrador a TikTok o
  Instagram; vence a los 7 días sin aprobar) y **TUTORIAL** (interno, no se pasa a redes; **entra APROBADO, sin aprobación ni
  correo**; puede cubrir un ítem de la lista de tutoriales, que queda HECHO). Lo normal para un tutorial es no subir el archivo:
  va a YouTube y se carga su link en la lista (abajo). **No hay tope de peso** en ninguno de los dos (R2 no lo pide); el único límite que queda es el de la
  vía de Instagram (50 MB, del bucket de la cuenta): un video más pesado se descarga y se sube a mano a Instagram.
- **Estados:** SUBIENDO (vence en 1 h) → PENDIENTE → APROBADO (queda como registro, con su archivo, sin vencer) → PUBLICADO (se
  pasó a un borrador). **Rechazar borra el archivo de R2, el registro y sus comentarios.**
- **Quién aprueba depende de QUIÉN LO SUBIÓ** (`politica-aprobacion.ts`, con tests). Es interno: el panel solo ofrece «Aprobar» a quien
  puede y nunca muestra quién aprobó ni qué falta.
  - Lo sube un **socio** (CEO, CTO o CPO): se aprueba a sí mismo, para verificar lo que hizo su Claude. **Ningún socio aprueba ni
    rechaza el video de otro socio.**
  - Lo sube **cualquier otra persona** (por ejemplo, Milagros, de marketing): lo aprueba la dirección. Alcanza con el CEO; el
    CTO y el CPO también pueden, pero entonces tienen que aprobar los dos. Quien lo subió nunca aprueba el suyo.
  - Quién es «la dirección» (`MARKETING_DIRECCION`): una lista de ROLES separados por coma (el primero es el CEO) y los correos de
    cada rol separados por `|`, porque cada socio tiene dos cuentas y son la misma persona. Por defecto
    `ceo@orbita-corp.com|ceo@orbita.site,cto@orbita-corp.com|cto@orbita.site,cpo@orbita-corp.com|cpo@orbita.site`. Con una cuenta no se
    aprueba lo que subió la otra del mismo rol, y las dos cuentas de un rol cuentan como una sola aprobación. **Si en producción
    usan otros correos, hay que fijarla en `deploy/env-vars.yaml`: si no coincide, nadie puede aprobar lo de Milagros** (falla del
    lado seguro).
- **Comentarios** (`/platform/marketing/videos/:id/comentarios`): cualquiera del equipo puede opinar sobre cualquier video en todas
  sus fases (para aprobar, aprobado, pasado a borrador) y borrar los suyos.
- **Mejorar un video:** el botón «Mejorar con Claude» abre Claude con el video si la persona tiene el conector
  (`GET /platform/mcp/estado`); si no, le explica cómo conectarlo. Claude lee el video y los comentarios con `videos_obtener` y
  registra la versión nueva con `videos_registrar` + `mejora_de`: queda como un video aparte que apunta al original, que no se toca
  (sirve también para videos ya aprobados). La mejora se aprueba según quién la subió.
- **Lista de tutoriales** (`marketing_tutoriales`, cargada en la migración con los 39 tutoriales definidos): estados FALTA,
  EN_PROCESO, HECHO (EN_REVISION es de cuando los tutoriales se aprobaban). La actualiza el Claude de cada persona
  (`tutoriales_listar` / `tutoriales_actualizar`). Cada tutorial tiene `youtube_id` (el video, subido como «No listado») y
  `pantallas` (las claves de «Ver tutorial» del panel donde se ofrece; migración `20261102120000_marketing_tutoriales_youtube`, que
  además las carga para la lista y aprueba los tutoriales que estaban pendientes en la cola). Cargar el link deja el tutorial HECHO.
  El panel de cada tienda los lee con `GET /business/tutoriales-video` (cualquier member). Estado y responsable también se corrigen
  desde el panel; el link, solo por el conector (o `PATCH /platform/marketing/tutoriales/:id` con `youtube` / `pantallas`).
  **Cada tutorial es de un módulo** (`modulo`: `tienda`, `turnos`, `alquileres` o `gimnasio`; migración
  `20261116120000_marketing_tutoriales_modulo`, aditiva e idempotente: los que existían quedan como `tienda`). El responsable de
  cada módulo nuevo carga su lista con `tutoriales_crear` (queda FALTA, al final de su grupo; `tutorial_crear` en el registro de
  acciones); `tutoriales_listar`, `tutoriales_actualizar`, `GET /platform/marketing/tutoriales` y el PATCH aceptan `modulo` (uno
  desconocido es 400). Fuera de Tienda cada pantalla empieza con `<modulo>/` (`gimnasio/clases`) y admite un tramo más que las
  de Tienda (`gimnasio/configuracion/equipo/invitar`); en Tienda ninguna puede empezar con el prefijo de otro módulo.
  `GET /business/tutoriales-video` sin `?modulo=` devuelve solo los de Tienda, igual que antes. El conector tiene 14 herramientas.
  **Lo cargado se corrige, no se borra:** `tutoriales_actualizar` acepta también `titulo` y `grupo` (solo por el conector: el
  PATCH no los recibe) y no hay borrado ni por REST ni por el conector. Los grupos se emparejan sin mirar mayúsculas ni acentos, y
  la respuesta de `tutoriales_crear` (y la de `tutoriales_actualizar` cuando cambia de grupo o de módulo) trae `grupoNuevo`
  (true si abrió un grupo que no existía en ese módulo). Un tutorial se ubica por su título con una comparación exacta sin
  distinguir mayúsculas (`lower("titulo") = lower($1)`; con el `mode: 'insensitive'` de Prisma, que arma un ILIKE, «%» y «_»
  eran comodines). Todo lo que toca un título o un lugar de la lista (crear; actualizar con `titulo`, `grupo` o `modulo`) corre en
  una transacción que empieza con `pg_advisory_xact_lock(hashtext('marketing_tutoriales'))`: dos altas a la vez no quedan en el
  mismo lugar ni con el mismo título. Nada de esto lleva migración.
  **El «Ver tutorial» de los paneles de Turnos, Alquileres y Gimnasio todavía no existe:** hoy solo el panel de Tienda pide
  `GET /business/tutoriales-video` (sin `?modulo=`). El link y las pantallas de un tutorial de otro módulo quedan guardados;
  cuando el panel de ese módulo tenga el botón, los pide con `?modulo=<módulo>`.
- **Aviso por correo a TODO el equipo (solo marketing; los tutoriales no avisan):** cuando entra un video, un correo (por Resend, con el diseño de Órbita) a los superadmins
  ACTIVOS con correo `@orbita.site` u `@orbita-corp.com` (`MCP_DOMINIOS_PERMITIDOS`) y también a su correo personal si lo cargó:
  «Hay N videos nuevos para ver y comentar», con los títulos y un botón al panel (el texto no habla de aprobaciones). Sale **uno por
  tanda y por tipo**: no repite si ya salió otro hace menos de 10 minutos, y al terminar Claude llama a `videos_avisar` (fin de tanda),
  que avisa solo si quedó algún pendiente sin anunciar. El último aviso se lee del registro de acciones (`video_aviso`). Es mejor
  esfuerzo: si el correo falla, el video queda registrado igual. El botón usa `FRONTEND_URL`.
- **Sin cron:** los vencidos se borran al listar la cola y al pedir una subida (`purgarVencidos`). Como los aprobados conservan su
  archivo, el almacenamiento solo crece con ellos (≈ 20–40 MB por video de marketing).
- **Tope de la cola:** 20 videos de cada tipo entre SUBIENDO y PENDIENTE; con más, `videos_pedir_subida` avisa que hay que revisar.
- **Pasar a TikTok / Instagram** (solo marketing aprobado): siempre como BORRADOR y solo por una persona (nada se publica solo).
  TikTok: borradores de la cuenta (la persona lo termina en la app). Instagram: borrador en Marketing → Instagram → Publicaciones,
  desde donde se publica o se programa. El video se copia al almacenamiento de Instagram (bucket de la cuenta de la empresa).
- Usa las variables de R2 que ya existen (`R2_*`, `R2_PUBLIC_URL`); no hay secretos nuevos.
- Migraciones aditivas (columnas con valor por defecto y tablas nuevas): `./deploy/prisma-prod.sh migrate deploy` antes de
  `deploy.sh`, como siempre. Los videos que ya existían quedan como MARKETING.

Para agregar el conector en Claude (una vez por persona): Configuración → Conectores → «Agregar conector personalizado»
con `https://api.orbita.site/api/v1/mcp`. Requiere un plan de Claude que permita conectores personalizados.

## Notificaciones de la app de celular

La app de iOS y Android (`apps/mobile`) es del equipo de Órbita y recibe en el teléfono los avisos de la
plataforma: quién escribe, una consulta de soporte, un negocio nuevo, un pago, algo que se cayó. Los manda esta API
(`src/notificaciones-app/`, `avisos-del-equipo.ts` y `NotificacionesEquipoService`) por el servicio de Expo, que
entrega a Apple y a Google con un solo pedido HTTP. Cómo funciona de punta a punta: `apps/mobile/README.md`
§ Notificaciones.

- **Migración** `20261222150000_dispositivos_equipo`: agrega la tabla `dispositivos_equipo` (un teléfono por fila,
  atado a la sesión del superadmin con la que se registró). Es aditiva: `./deploy/prisma-prod.sh migrate deploy`
  antes de `deploy.sh`, como siempre.
- **Migración** `20261227180000_avisos_del_equipo` (al 28/12/2026, sin aplicar en ninguna base): cuatro tablas nuevas y
  nada más. Son lo que cada persona apagó, los avisos que recibió (30 días), lo que ya salió (para no repetirlo) y lo que
  los chequeos recuerdan de una corrida a la otra. Va antes de la API: sin ella, la API nueva no manda ningún aviso (lo
  anota en el registro y lo que lo disparó sigue igual). La web puede salir antes o después.
- **Secretos: ninguno obligatorio.** El servicio de Expo no pide clave para mandar. `EXPO_ACCESS_TOKEN` hace falta
  solo si se prende "Enhanced Security for Push Notifications" en expo.dev; ese día se suma a Secret Manager y a
  `SECRETS=` de `deploy.sh`. `EXPO_PUSH_API` es solo para probar en local contra un servidor que hace de Expo
  (`apps/mobile/scripts/expo-de-prueba.cjs`): no va en producción ni en staging.
- **Sin un cron nuevo.** El aviso sale en el mismo pedido que lo dispara (el pedido a Expo va primero, porque con
  `--cpu-throttling` lo que queda para después de responder casi no recibe CPU). Lo que se revisa cada tanto (quién
  espera una respuesta, las tareas que fallaron, las suscripciones que vencieron, los resúmenes) va en el job de cada 5
  minutos. Los teléfonos de sesiones vencidas o revocadas y los de quien se desactivó en Admins se borran en el envío
  siguiente; los que Expo informa como desinstalados, también.
- **A quién le llega:** a quien puede abrir la pantalla del aviso, según su rol (`EVENTOS_DEL_EQUIPO`), menos los tipos
  que esa persona apagó en «Notificaciones», al pie del menú del superadmin. Lo de cobros, solo a los superadmin. El
  mail a soporte o a `ALERTAS_PLATAFORMA_EMAIL` sigue saliendo igual.
- **La sesión del equipo dura 60 días adentro de la app** (7 en el navegador): `APP_PLATFORM_ADMIN_REFRESH_DAYS` en
  `auth.service.ts`. El BFF de la web marca el pedido cuando viene de la app.
- **Para que lleguen a un teléfono real** faltan cuentas, no código (`apps/mobile/README.md` § Lo que falta para
  que salgan de verdad). El proyecto de Expo ya está (22/12/2026). Faltan Firebase para Android, que quedó en
  espera por decisión de Ale (23/12/2026: la organización de Google no deja crear la clave que pide Expo, la
  política `iam.disableServiceAccountKeyCreation`, y permitirlo lo decide él), y la clave de notificaciones de Apple
  para el iPhone. Sin teléfonos registrados el envío no hace ningún pedido a Expo; los avisos quedan igual en
  «Recibidas». Si en el registro aparece `InvalidCredentials`, falta esa clave o ya no vale.
- **Staging:** comparte la base de dev, así que un teléfono registrado contra staging recibe también lo que pase en
  local.
- **Dos avisos dependen de algo que corre afuera de la API** y no salen hasta que alguien lo prenda: Órbita caída
  (§ El vigía) y el gasto del mes (§ Freno de gasto automático). Las conexiones cortadas (nuestro WhatsApp,
  Instagram y Mercado Pago) y la calidad del número se miran en el job de cada 5 minutos, que ya existe.
- **Lo que quedó de cuando la app era de los negocios** (hasta el 22/12/2026) y ya no se usa: `NotificacionesAppService`,
  la tabla `dispositivos_app` (migración `20261207120000_dispositivos_app`, vacía), los `celular:` de
  `notifications.service.ts` y `APP_MEMBER_REFRESH_DAYS`. A `POST /app/dispositivos` ya no puede registrarse el
  teléfono de un negocio (responde 401). Se limpia en dos pasos: primero el código y, en otra versión, la tabla
  (§ Rollback).

## La cuenta de demostración para las tiendas (rol REVISOR)

Apple y Google piden un usuario y una contraseña para revisar una app que tiene inicio de sesión, y el superadmin
muestra los datos de todos los negocios. Por eso existe un rol de `platform_admins` que no es del equipo: `REVISOR`
(decisión de Ale, 23/12/2026).

- **Migración** `20261223150000_rol_revisor`: suma el valor `REVISOR` al enum `PlatformAdminRole`. Aditiva.
- **Qué puede:** nada, salvo su propia sesión. El `AuthGuard` global le responde 403 en toda ruta que no lleve
  `@AbiertoAlRevisor()`, del controlador que sea, y esa lista es cerrada: `GET /auth/me` y
  `POST /platform/me/change-password` (este solo mientras tiene la contraseña temporal). Una ruta nueva nace cerrada
  para ella. `test/unit/platform.rol-revisor.unit-spec.ts` fija la lista: si alguien abre otra ruta, se rompe.
- **Entra sin el código por mail** (`AuthService.segundoFactorOSesion`): quien revisa no tiene ese correo. Ningún
  otro rol hereda el atajo, tampoco en desarrollo.
- **Lo que ve:** un superadmin de demostración, con negocios y consultas inventados que arma la web sin pedirle
  nada a la API (`apps/web/src/lib/platform/demo`).
- **El teléfono:** puede registrarlo y mandarse la notificación de prueba (son rutas de su propia sesión), pero
  ningún aviso de verdad la tiene entre sus destinatarios (`EVENTOS_DEL_EQUIPO`).
- **Cómo se crea:** un superadmin, desde Superadmin → Admins → nuevo admin con el rol «Revisor de las tiendas».
  Le llega la contraseña temporal por mail; alguien del equipo entra una vez y elige la definitiva. Después esa
  cuenta ya no puede cambiarla sola: se la cambia un superadmin desde Admins (así quien revisa en una tienda no
  deja afuera a quien revisa en la otra).
- **Dónde viven el usuario y la contraseña:** solo en App Store Connect y en Google Play Console (Acceso a la
  app). Nunca en el repositorio, que es público. Conviene cambiarla cuando termina una revisión.
- **Si hay que cortarla:** desactivar la cuenta en Admins. Deja de valer en el pedido siguiente.

## Google Ads (Traslados, plan Avanzado)

El dueño conecta SU cuenta de Google Ads desde el panel (`src/google-ads/`) y crea, pausa y cambia anuncios de búsqueda de
sus destinos. Los anuncios los paga él a Google; Órbita no toca esa plata. API v26 por REST, sin librería.

**Estado al 30/12/2026:** la pantalla de permisos y el cliente OAuth ya están creados; falta que Google dé el nivel de acceso a la
API. Lo que sus políticas exigen decirle al dueño ya está escrito (panel, `/privacidad#google-ads`, eliminación de datos, página de
venta y el correo `google-ads-conectado`): si cambia qué datos se leen o se guardan, hay que cambiar también la privacidad.

**Está apagado hasta hacer esto, una sola vez:**

1. En Google Cloud (proyecto `orbita-api-corp`): habilitar **Google Ads API** y pedir el nivel de acceso **Explorer** (2.880
   operaciones por día entre todos los negocios; si no alcanza, Basic). Sin ese permiso Google contesta
   `CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION`.
2. En la pantalla de consentimiento OAuth, sumar el permiso `https://www.googleapis.com/auth/adwords` y publicarla. Google
   puede pedir una verificación: hasta que la apruebe, el dueño ve un aviso de «app no verificada».
3. Crear un cliente OAuth web nuevo (no el del login) con la vuelta `https://api.orbita.site/api/v1/google-ads/callback`.
4. En `deploy/env-vars.yaml`: `GOOGLE_ADS_CLIENT_ID` y `GOOGLE_ADS_REDIRECT_URI` (esa misma dirección).
5. En Secret Manager: `GOOGLE_ADS_CLIENT_SECRET` y `GOOGLE_ADS_TOKEN_KEY` (`openssl rand -hex 32`), con lectura para la cuenta
   de servicio de Cloud Run. **Recién después** sumarlos a `SECRETS=` en `deploy.sh`: con un secret que no existe, el deploy falla.
6. Migración `20261229150000_google_ads` (aditiva) y `deploy.sh`.
7. Probar con una cuenta propia entrando a `/admin/ventas/google-ads`: conectar, crear un anuncio con poco presupuesto, verlo en
   Google Ads y pausarlo.
8. Poner `GOOGLE_ADS_ABIERTO = true` en `apps/web/src/modules/turismo/googleAds.ts`: recién ahí aparece en el menú, en los
   planes y en la página de venta.

- Si la página se cae (falta de pago, pausa o baja), el mantenimiento nocturno pausa sus anuncios. No se prenden solos.
- Sin el Avanzado, el dueño puede pausar y desconectar, pero no crear ni reanudar.

## Facturación ARCA (cada negocio factura con su CUIT)

Sirve a Tienda (pedidos) y a Turnos (turnos atendidos), con las migraciones `20261214180000_facturacion_arca` y
`20261224210000_arca_turnos`. Cómo funciona: `src/arca/README.md`. Sin las variables de abajo el módulo **no aparece** en el panel.

| Variable | Qué es | Dónde va |
|---|---|---|
| `ARCA_ENTORNO` | `homologacion` (default) o `produccion` | `deploy/env-vars*.yaml` |
| `ARCA_CUIT_REPRESENTANTE` | CUIT dueño del certificado, 11 dígitos | Secret Manager |
| `ARCA_CERT` | certificado en PEM (o base64) | Secret Manager |
| `ARCA_KEY` | clave privada en PEM (o base64). **Nunca** en el repo ni en un chat | Secret Manager |
| `ARCA_TOPE_CONSUMIDOR_FINAL` | opcional: desde qué total hay que identificar al comprador | `deploy/env-vars*.yaml` |

> Los secrets se agregan a `SECRETS=` de `deploy.sh` / `staging.sh` **recién cuando existen** en Secret Manager: nombrar uno que no existe hace fallar el deploy.

### 1. Clave y pedido de certificado

Fuera del repo, en una carpeta propia:

```
openssl genrsa -out arca.key 2048
openssl req -new -key arca.key -subj "/C=AR/O=Orbita/CN=orbita/serialNumber=CUIT <11 dígitos>" -out arca.csr
```

### 2. Homologación (pruebas, sin validez fiscal)

1. ARCA con clave fiscal → servicio **WSASS** (se adhiere desde el Administrador de Relaciones).
2. "Nuevo certificado": pegar `arca.csr`. Guardar el certificado que devuelve como `arca.crt`.
3. "Crear autorización a servicio": ese certificado, el mismo CUIT, servicio `wsfe`.
4. En `apps/api/.env`: `ARCA_ENTORNO=homologacion`, `ARCA_CUIT_REPRESENTANTE`, `ARCA_CERT`, `ARCA_KEY`.
5. Probar de punta a punta: activar Facturas en una tienda de prueba, habilitar su CUIT en el superadmin y emitir una factura y su nota de crédito.

### 3. Producción

1. **Administración de Certificados Digitales** → agregar alias → subir el CSR (se puede generar otra clave).
2. **Administrador de Relaciones** → nueva relación → servicio "Facturación Electrónica" → representante: el certificado (computador fiscal).
3. Cargar los secrets **antes** de desplegar (`deploy.sh` ya los nombra y `env-vars.yaml` ya dice `ARCA_ENTORNO: "produccion"`):
   `gcloud secrets create ARCA_CERT --data-file=<certificado>.crt --project orbita-api-corp`, lo mismo con `ARCA_KEY` y la clave, y `ARCA_CUIT_REPRESENTANTE` por stdin. Después, migrar (`./deploy/prisma-prod.sh migrate deploy`) y desplegar.
   No pedir un ticket a producción desde otra máquina: ARCA da uno solo por certificado cada 12 horas y la API se queda sin poder entrar hasta que venza.
4. Anotar el vencimiento del certificado (2 años) y renovarlo 30 días antes: `openssl x509 -in arca.crt -noout -enddate`.

### 4. Por cada negocio que activa

El negocio (lo ve paso a paso en el panel): crea un punto de venta para web services ("Factura Electrónica - Monotributo - Web Services", o "RECE para aplicativo y web services" si es responsable inscripto), delega "Facturación Electrónica" al CUIT representante y carga sus datos.

Órbita: aceptar la delegación en el Administrador de Relaciones, asociar ese CUIT al certificado (computador fiscal) con el servicio `wsfe`, confirmar que el CUIT es de ese negocio y recién entonces **Habilitar CUIT** en el superadmin.

## Punto de venta: los cobros con posnet

Una sola aplicación de Órbita por cada marca; cada negocio vincula su cuenta desde Configuración, en la caja. Lo que falte
en el entorno hace que esa marca no se ofrezca: no rompe nada.

- **Clover:** `CLOVER_AMBIENTE`, `CLOVER_APP_ID`, `CLOVER_RAID` y `CLOVER_VUELTA` en `deploy/env-vars.yaml`;
  `CLOVER_APP_SECRET` en Secret Manager. Mientras no exista, `deploy.sh` avisa y despliega sin Clover; al crearlo, redesplegar.
  Sale del panel de Clover → la aplicación → App Settings. Si se cambia ahí: `versions add` y redesplegar.
- **Payway:** `PAYWAY_AMBIENTE`. **Nave:** `NAVE_AMBIENTE`, `NAVE_CLIENT_ID`, `NAVE_AUDIENCE` y el secreto
  `NAVE_CLIENT_SECRET`. Todavía sin cargar en producción.

**Kiosco piloto:** `POS_PILOTO_EMAIL=… ./deploy/seed-piloto-pos-prod.sh` crea `kiosco-piloto.orbita.site`, un negocio de
prueba del equipo con datos de ejemplo, sin abrir el alta.

**Traslados piloto:** `TRASLADOS_PILOTO_EMAIL=… ./deploy/seed-piloto-traslados-prod.sh` crea `traslados-piloto.orbita.site`, otro
negocio de prueba del equipo. Su panel muestra el cuadro de comentarios (`TURNOS_COMENTARIOS_NEGOCIOS`).

El alta del módulo se abre desde Superadmin → Wizard. Mientras está cerrada, su tarjeta no aparece en el alta.

## Ver logs

```bash
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="orbita-api"' \
  --project=orbita-api-corp --limit=100 --order=desc \
  --format="value(textPayload)"
```

O directo en la consola: [Cloud Run → orbita-api → Logs](https://console.cloud.google.com/run/detail/southamerica-east1/orbita-api/logs?project=orbita-api-corp).

## Rollback

Hallazgo `rollback-sin-simulacro` de la auditoría interna (10/09/2026): el
rollback estaba documentado (la variante por imagen, abajo) pero nunca se
había probado, y no decía nada de las migraciones, que son lo único que puede
hacer que "volver a la revisión anterior" no alcance. Hay dos variantes; la
primera es la que va casi siempre.

### Variante 1: mover el tráfico a una revisión anterior (sin redeploy)

Cloud Run guarda cada revisión desplegada con su imagen, env vars y secrets
tal como estaban en ese momento. Volver atrás es cambiar a qué revisión va el
100% del tráfico: tarda segundos, no rebuildea ni crea nada nuevo, y se
deshace con el mismo comando.

```bash
# 1. Ver las revisiones (la más nueva primero; ACTIVE = sirve tráfico ahora).
gcloud run revisions list --service orbita-api \
  --region southamerica-east1 --project orbita-api-corp --limit 10

# Qué commit tiene una revisión (la imagen está taggeada con el SHA corto):
gcloud run revisions describe orbita-api-000XX-abc \
  --region southamerica-east1 --project orbita-api-corp \
  --format="value(spec.containers[0].image)"

# 2. Mandar el 100% del tráfico a la revisión anterior.
gcloud run services update-traffic orbita-api \
  --region southamerica-east1 --project orbita-api-corp \
  --to-revisions orbita-api-000XX-abc=100

# 3. Verificar: reparto de tráfico y que la API responde por el dominio real.
gcloud run services describe orbita-api \
  --region southamerica-east1 --project orbita-api-corp \
  --format="yaml(status.traffic)"
curl -s -o /dev/null -w "%{http_code}\n" https://api.orbita.site/api/v1/health   # 200

# 4. Volver a la revisión más nueva cuando esté arreglada (o para deshacer el rollback).
gcloud run services update-traffic orbita-api \
  --region southamerica-east1 --project orbita-api-corp --to-latest
```

**Volver siempre con `--to-latest`, no con `--to-revisions <actual>=100`.**
Mientras el tráfico esté clavado en una revisión puntual, el servicio deja de
seguir a "la última": un `deploy.sh` posterior crea la revisión nueva pero le
manda **0%** del tráfico (gcloud lo avisa al final, fácil de pasar por alto).
`--to-latest` restablece el comportamiento normal de "cada deploy sirve el
100%". Si después de un rollback se despliega el arreglo y "no se ve", casi
seguro es esto.

### Variante 2: redesplegar una imagen anterior por tag

Cada deploy queda taggeado con el SHA del commit. Sirve cuando la revisión
que se necesita ya no está (Cloud Run conserva un número limitado de
revisiones viejas) o cuando hace falta la imagen vieja con env vars o secrets
nuevos:

```bash
gcloud run deploy orbita-api \
  --image southamerica-east1-docker.pkg.dev/orbita-api-corp/orbita-api/orbita-api:SHA_ANTERIOR \
  --region southamerica-east1 --project orbita-api-corp --quiet
```

(los flags de memoria/secrets/etc. no hace falta repetirlos — Cloud Run los
mantiene de la revisión anterior si no los especificás de nuevo). Esto crea
una revisión nueva con la imagen vieja; el rollback de código queda hecho pero
el historial de revisiones no "vuelve", avanza.

### Migraciones: un rollback de código NO revierte la base

Las dos variantes vuelven el **código** atrás; el schema de Postgres queda
como lo dejó la última `prisma migrate deploy` (Prisma no tiene migraciones
"down": deshacer una migración es escribir otra hacia adelante). Entonces el
rollback pone una **revisión vieja contra un schema nuevo**, y eso es seguro
o no según qué hizo la migración:

| Seguro (la revisión vieja no se entera) | NO seguro (la revisión vieja rompe) |
|---|---|
| columna agregada **nullable** o con `DEFAULT` | columna o tabla **borrada** |
| tabla nueva | columna o tabla **renombrada** (para el código viejo es lo mismo que borrada) |
| índice nuevo | valor de enum **quitado** o enum renombrado |
| valor de enum **agregado** (mientras ninguna fila lo use todavía: el cliente viejo de Prisma falla al leer un valor que no conoce) | columna que pasa a `NOT NULL` sin `DEFAULT` (los inserts viejos no la mandan) |
| | tipo de columna cambiado |

**Regla expand/contract: nunca borrar en la misma release que deja de usar.**
Un cambio destructivo se hace en dos releases: en la primera se agrega lo
nuevo y el código deja de leer y escribir lo viejo (queda compatible con los
dos schemas); en la segunda, cuando la primera ya está estable en producción
y no se va a volver atrás, va la migración que borra o renombra. Así, en
cualquier momento, la revisión anterior a la que está sirviendo funciona con
el schema actual, y el rollback por tráfico es siempre una opción. Si una
tarea necesita saltearse esto, hay que decirlo explícito en el reporte:
"este deploy no tiene rollback sin restaurar backup".

Antes de un rollback, confirmar que entre el commit que sirve y el commit al
que se vuelve no hubo migraciones destructivas:

```bash
git log --oneline SHA_ANTERIOR..SHA_ACTUAL -- apps/api/prisma/migrations
```

Si la lista está vacía, el rollback es seguro sin más. Si hay migraciones,
abrir cada `migration.sql` y buscar `DROP`, `RENAME`, `ALTER TYPE ... DROP`
y `SET NOT NULL`.

### Simulacro (corrido el 17/09)

Ya se corrió: **17/09, 15:47-15:52**, de `orbita-api-00118-7lv` (la actual, con
el fix de cobros) a `orbita-api-00117-ndg` y de vuelta. Se hizo con **1% del
tráfico**, no con el 100%: alcanza para probar el mecanismo y ningún cliente
queda servido por la revisión vieja.

| Paso | Cuánto tardó | Verificación |
|---|---|---|
| `--to-revisions=orbita-api-00117-ndg=1,orbita-api-00118-7lv=99` | ~40 s de reenrutado | 20 requests al health por `api.orbita.site` → **20/20 en 200**, media 304 ms, máx 540 ms |
| `--to-revisions=orbita-api-00118-7lv=100` (la vuelta) | ~20 s | reparto 100% en la actual, 15/15 requests OK |

**El rollback por tráfico se aplica en menos de un minuto, sin build ni
redeploy.** Lo que este simulacro NO probó: la variante 2 (redesplegar una
imagen anterior por tag) y el caso de una migración destructiva, que un rollback
de código no revierte (ver más abajo).

Para repetirlo: necesita `gcloud` logueado con `contacto@orbita-corp.com`
(`gcloud auth list` tiene que marcarla como activa). Elegir la revisión
**inmediatamente anterior** y confirmar con el `git log` de arriba que entre las
dos no hubo migración. Con el 100% del tráfico, hacerlo en un horario de poco
movimiento; con 1%, como acá, se puede en cualquier momento.

```bash
# 0. Cuenta correcta y revisión que sirve ahora (anotarla: es ACTUAL).
gcloud auth list
gcloud run services describe orbita-api --region southamerica-east1 --project orbita-api-corp \
  --format="value(status.latestReadyRevisionName)"

# 1. Listar revisiones; la segunda de la lista es ANTERIOR. Anotar su nombre.
gcloud run revisions list --service orbita-api --region southamerica-east1 --project orbita-api-corp --limit 5

# 2. Mover tráfico a ANTERIOR. Con 1% alcanza para probar el mecanismo; poner
#    100 solo si de verdad hay que sacar de servicio a la revisión actual.
gcloud run services update-traffic orbita-api --region southamerica-east1 --project orbita-api-corp \
  --to-revisions ANTERIOR=1,ACTUAL=99

# 3. Verificar que el tráfico cambió y que la API responde por el dominio real.
gcloud run services describe orbita-api --region southamerica-east1 --project orbita-api-corp \
  --format="yaml(status.traffic)"
curl -s -o /dev/null -w "%{http_code}\n" https://api.orbita.site/api/v1/health   # tiene que dar 200

# 4. Volver a la actual. Mejor nombrarla que confiar en --to-latest, que apunta
#    a la última CREADA y no siempre es la que venía sirviendo.
gcloud run services update-traffic orbita-api --region southamerica-east1 --project orbita-api-corp \
  --to-revisions ACTUAL=100

# 5. Verificar de nuevo: status.traffic con latestRevision: true y percent: 100, y health en 200.
gcloud run services describe orbita-api --region southamerica-east1 --project orbita-api-corp \
  --format="yaml(status.traffic)"
curl -s -o /dev/null -w "%{http_code}\n" https://api.orbita.site/api/v1/health
```

Al repetirlo, anotar acá la fecha, las dos revisiones usadas y cuánto tardó
cada `update-traffic`, como quedó anotado el del 17/09.

## Recursos configurados y por qué

| Parámetro | Valor | Motivo |
|---|---|---|
| CPU | 2 vCPU | `sharp` (procesamiento de imágenes) y `onnxruntime-node` (remoción de fondo) son CPU-intensivos |
| Memoria | 2 GiB | margen para procesar imágenes sin OOM |
| CPU throttling | **activado** (default de Cloud Run) | la CPU se apaga entre requests — es lo que mantiene el costo cerca de $0 en reposo. Antes se había desactivado por los `@Cron`, pero esos se sacaron del proceso (ver abajo), así que ya no hace falta. |
| Min instances | 0 | escala a cero sin tráfico. También revertido — ya no depende de tener una instancia siempre viva. |
| Max instances | 10 | techo de escalado, ajustable según tráfico real |
| Concurrency | 40 (default de Cloud Run es 80) | las tareas de imagen son pesadas, se bajó para que no se amontonen muchas en la misma instancia |

Subir CPU/memoria es un solo comando (`gcloud run services update --memory=4Gi
--cpu=4 ...`), sin rebuild ni downtime. Ver el reporte del CTO para el impacto
en costo de tocar estos números.

**⚠️ No reactives `--no-cpu-throttling` + `--min-instances 1` "para estar
tranquilos"** — esa combinación fue justamente la que generaba ~US$130-190/mes
de costo fijo (instancia de 2vCPU/2GiB corriendo 24/7). Si algún endpoint
necesita evitar cold starts en el futuro, subir `min-instances` a 1 sí tiene
sentido — pero **sin** `--no-cpu-throttling` no hace falta pagar la CPU
completa todo el día, solo mientras esa instancia atiende una request.

## Monitoreo — uptime check y alerta por mail

Configurado el 17/09 por CLI (hasta ese día el proyecto no tenía **ningún**
uptime check, canal de notificación ni política de alerta: una caída de la API
no le avisaba a nadie). Cierra el ítem `hallazgo.health-guard` de la auditoría.

| Recurso | Id | Qué hace |
|---|---|---|
| Uptime check `orbita-api health` | `projects/orbita-api-corp/uptimeCheckConfigs/orbita-api-health-JxHidDp2xKw` | `GET https://api.orbita.site/api/v1/health` cada 300 s, timeout 10 s, SSL, desde 6 regiones |
| Canal de notificación | `projects/orbita-api-corp/notificationChannels/3583552617709246352` | mail a `contacto@orbita-corp.com` |
| Política de alerta `API caida - uptime check api.orbita.site` | `projects/orbita-api-corp/alertPolicies/6792302556596087889` | salta si el check falla en más de una región durante 60 s; auto-cierra a los 30 min |

El check no se conforma con un 200: un **content matcher** exige que el cuerpo
contenga `"status":"ok"`, así que un 200 vacío de un balanceador o una página de
error igual dispara la alerta.

```bash
# Ver el check y si está pasando
gcloud monitoring uptime list-configs --project orbita-api-corp
gcloud monitoring uptime describe projects/orbita-api-corp/uptimeCheckConfigs/orbita-api-health-JxHidDp2xKw \
  --project orbita-api-corp --format=json
```

**Pendiente:** el canal de mail se creó por API, así que Google manda un correo
de verificación a `contacto@orbita-corp.com`. Hasta que alguien lo confirme, el
canal figura sin verificar y puede no entregar la alerta. `gcloud monitoring`
GA no lista canales: para revisarlos, `curl` a
`https://monitoring.googleapis.com/v3/projects/orbita-api-corp/notificationChannels`
con `Authorization: Bearer $(gcloud auth print-access-token)` (los grupos
`gcloud beta/alpha monitoring` no están instalados en la máquina de Ale).

### El vigía: el aviso al teléfono si se cae Órbita

El uptime check manda un correo y mira solo que la API conteste. El vigía (`deploy/vigia/`, sin dependencias) es una
Cloud Function que mira la API, la base y la web cada 2 minutos y le avisa al **teléfono** del equipo a la segunda falla
seguida, y otra vez cuando vuelve. Distingue la caída del freno por gasto. Los dos quedan: si falla uno, está el otro.

Va aparte de la API, y en otra región, porque una API caída no puede avisar de sí misma. Con la API bien le pide a ella
que avise; si no, manda directo por Expo a los teléfonos que la API le dio la última vez que anduvo (por eso sale también
con la base caída). Esa lista y lo último que vio quedan en un archivo privado de Cloud Storage.

**Todavía no está prendido.** Se hace una vez, después de publicar la API con `/sistema/telefonos` y con al menos un
teléfono recibiendo avisos:

```bash
P=orbita-api-corp; R=us-central1; SA=orbita-vigia@$P.iam.gserviceaccount.com

# 1. Su cuenta de servicio, que solo puede leer el secreto de los cron y escribir en su propio archivo.
gcloud iam service-accounts create orbita-vigia --project=$P --display-name="Vigia de Orbita"
gcloud storage buckets create gs://$P-vigia --project=$P --location=$R --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets add-iam-policy-binding gs://$P-vigia --member="serviceAccount:$SA" --role=roles/storage.objectUser
gcloud secrets add-iam-policy-binding CRON_SECRET --project=$P --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor

# 2. La función. Este mismo comando la actualiza si cambia el código.
cd apps/api/deploy/vigia
gcloud functions deploy orbita-vigia --gen2 --project=$P --region=$R --runtime=nodejs22 --source=. --entry-point=vigia \
  --trigger-http --no-allow-unauthenticated --service-account=$SA --memory=256Mi --timeout=120s --max-instances=1 \
  --set-env-vars=ESTADO_BUCKET=$P-vigia --set-secrets=CRON_SECRET=CRON_SECRET:latest

# 3. Quién lo despierta.
gcloud run services add-iam-policy-binding orbita-vigia --project=$P --region=$R --member="serviceAccount:$SA" --role=roles/run.invoker
URL=$(gcloud functions describe orbita-vigia --gen2 --project=$P --region=$R --format='value(serviceConfig.uri)')
gcloud scheduler jobs create http orbita-vigia --project=$P --location=$R --schedule="*/2 * * * *" --http-method=POST \
  --uri="$URL" --oidc-service-account-email=$SA --oidc-token-audience="$URL" --attempt-deadline=120s
```

**Para probarlo sin tirar nada**, se le hace mirar una página que no existe. En unos 4 minutos llega «Órbita no responde»
y, al sacarlo, «Órbita volvió»:

```bash
gcloud run services update orbita-vigia --project=$P --region=$R --update-env-vars=WEB_URL=https://orbita.site/no-existe
gcloud run services update orbita-vigia --project=$P --region=$R --remove-env-vars=WEB_URL
gcloud functions logs read orbita-vigia --gen2 --project=$P --region=$R --limit=20   # qué vio y qué avisó
```

Antes de una tarea que corte el servicio a propósito: `gcloud scheduler jobs pause orbita-vigia --project=$P
--location=$R` (y `resume` al terminar).

Si algún día se usa `EXPO_ACCESS_TOKEN` (§ Notificaciones de la app de celular), va también acá, en `--set-secrets` y con
su permiso para la cuenta `orbita-vigia`: sin él, Expo le rechaza lo que manda directo.

**Costo:** el job son US$0.10 por mes (es el quinto; los tres primeros son gratis) y lo demás, unos centavos: la función
entra en lo gratis y cada revisión es un pedido chico más a la API.

## Cron jobs — Cloud Scheduler, no @Cron in-process

Los `@Cron(...)` que tenía el backend (sweep de suscripciones, resumen
diario, reporte semanal) **se sacaron del código**. En Railway (una VM
siempre prendida) un cron in-process andaba bien; en Cloud Run, con el
servicio escalando a 0, no hay garantía de que exista una instancia viva a
las 3am para dispararlo.

En su lugar: **3 endpoints HTTP protegidos** (`src/internal-cron/`) que hacen
exactamente lo mismo, disparados por **Cloud Scheduler** a los mismos
horarios de siempre. Cloud Run "despierta" el servicio para atender esa
request como cualquier otra.

| Job de Scheduler | Horario (UTC) | Llama a |
|---|---|---|
| `nightly-subscriptions-maintenance` | 03:00 diario | `reconcileOverdueSubscriptions()` + `cleanupExpiredPendingSignups()` (antes eran 2 `@Cron` separados a las 3am/4am — se juntaron en 1 solo disparo, sin razón de negocio para separarlos). También sincroniza los costos de proveedores (`CostsService.syncAll()`) para la pantalla Costos del super admin |
| `resumen-diario` | 22:00 diario | `resumenDiario()` |
| `reporte-semanal` | 09:00 lunes | `reporteSemanal()` |
| `instagram-cada-5-minutos` | cada 5 minutos | `instagramCada5Minutos()`: lanza las publicaciones de Instagram **programadas** (Difusión → Publicaciones) que ya llegaron a su hora, sigue avanzando las que se están procesando y modera los comentarios de los negocios que prendieron la moderación. También vence las reservas retenidas, **manda los recordatorios de reservas por email** (`ReservasRecordatoriosService`: a los negocios que lo eligieron, las horas antes que pusieron; una vez por reserva) y **verifica solos los dominios propios pendientes** (`DomainsService.verificarPendientes()`: los pasa a activos apenas el DNS apunta y hay certificado, sin que el dueño toque "Verificar"; además CORS verifica en el momento el dominio por el que entra un visitante). **Es un 4º job: cuesta ~US$0.10/mes** (ver abajo). Al final de cada corrida, `VigilanciaService.revisar()` y `ConexionesService` mandan los avisos al teléfono del equipo que salen de controlar algo: quién espera una respuesta (WhatsApp e Instagram a los 30 minutos y a las 2 horas, y cuando están por cumplirse las 24 horas; Soporte a las 4), qué tarea automática falló, qué conexión nuestra se cortó, y los resúmenes (lo pendiente a las 9, el cierre del día a las 21, la semana y Orbi los lunes, el mes el día 1). Sin este job no salen ni las publicaciones programadas ni esos avisos |

**Por qué son 3 jobs y no 4:** Cloud Scheduler regala **3 jobs gratis por
proyecto/mes**; del 4to en adelante cobra **US$0.10/job/mes**. Consolidando
los dos de la madrugada en uno, los 3 jobs actuales entran 100% en el tier
gratis. Si en el futuro hace falta un 4to o 5to job de Scheduler (para lo que
sea, no necesariamente cron de este backend), el costo es literalmente
$0.10/mes cada uno — no es un límite duro, es solo el punto donde deja de
ser gratis.

**Seguridad:** estos endpoints son `@Public()` (no piden el JWT normal de
member/customer, porque Cloud Scheduler no tiene esa sesión) pero están
protegidos por un secret compartido (`CRON_SECRET`, en Secret Manager) que
Cloud Scheduler manda en el header `x-cron-secret`. Sin ese header exacto,
devuelven 401.

**Para agregar un cron job nuevo:**
1. Sacale el `@Cron(...)` al método si lo tiene (o escribilo directo sin él).
2. Agregá un endpoint en `src/internal-cron/internal-cron.controller.ts` que lo llame.
3. Creá el job de Scheduler:
   ```bash
   gcloud scheduler jobs create http NOMBRE_DEL_JOB \
     --project=orbita-api-corp --location=southamerica-east1 \
     --schedule="CRON_EXPRESSION" --time-zone="Etc/UTC" \
     --uri="https://api.orbita.site/api/v1/internal-cron/TU_ENDPOINT" \
     --http-method=POST --headers="x-cron-secret=$(gcloud secrets versions access latest --secret=CRON_SECRET --project=orbita-api-corp)"
   ```
4. Si ya hay 3 jobs activos, el nuevo cuesta US$0.10/mes — no es necesario evitarlo a toda costa, es un costo menor.

**Job de Instagram (cada 5 minutos)** — se crea una sola vez, después del primer deploy que trae las publicaciones programadas:
```bash
gcloud scheduler jobs create http instagram-cada-5-minutos \
  --project=orbita-api-corp --location=southamerica-east1 \
  --schedule="*/5 * * * *" --time-zone="Etc/UTC" \
  --uri="https://api.orbita.site/api/v1/internal-cron/instagram-cada-5-minutos" \
  --http-method=POST --headers="x-cron-secret=$(gcloud secrets versions access latest --secret=CRON_SECRET --project=orbita-api-corp)"
```
No pasa por `correrUnaVez` a propósito: es idempotente (cada publicación se toma con un candado propio en la base) y se dispara muchas veces por día. Una programada que no pudo lanzarse queda `FAILED` con el motivo y se ve en Difusión → Publicaciones.

**Para debuggear un job que no corrió:**
```bash
gcloud scheduler jobs describe NOMBRE_DEL_JOB --project=orbita-api-corp --location=southamerica-east1
gcloud scheduler jobs run NOMBRE_DEL_JOB --project=orbita-api-corp --location=southamerica-east1  # dispara ahora, a mano
```

## WhatsApp: conexión por Embedded Signup (cada negocio conecta su cuenta)

Órbita es **proveedor de tecnología** de Meta (app «Orbita», id `1634368494718041`): cada negocio conecta su WhatsApp
Business desde Mensajes → WhatsApp con el botón de Meta, sin pegar datos a mano.

- **Cómo funciona:** el panel abre `FB.login` con la configuración de inicio de sesión (`config_id` en
  `apps/web/src/lib/meta/embeddedSignup.ts`, o `NEXT_PUBLIC_WHATSAPP_CONFIG_ID`). Meta devuelve un código (vale unos
  segundos) y, por un mensaje de su ventana, los ids de la cuenta y el número. `POST /whatsapp/embedded-signup` canjea el
  código por el token del negocio (`/oauth/access_token` con `WHATSAPP_APP_ID` + `WHATSAPP_APP_SECRET`), **comprueba contra
  Meta que el número sea de esa cuenta**, registra el número en la Cloud API (PIN derivado del secreto: no se guarda),
  guarda el token cifrado y suscribe la app a la cuenta (`subscribed_apps`).
- **Variables:** `WHATSAPP_APP_ID` (no secreta, en `env-vars.yaml`) y `WHATSAPP_NEGOCIOS_HABILITADOS` (`*` = todos los
  negocios; una lista de subdominios la restringe). `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` y
  `WHATSAPP_TOKEN_KEY` siguen en Secret Manager.
- **En Meta (panel de la app):** el dominio de la web (`orbita.site`) tiene que estar en los dominios permitidos del
  inicio de sesión con Facebook / SDK de JavaScript, y el webhook de WhatsApp Business Account apunta a
  `https://api.orbita.site/api/v1/webhooks/whatsapp` (un solo webhook para todos los negocios: el negocio se resuelve por
  `phone_number_id`).
- **Coexistencia (el número sigue en la app WhatsApp Business):** el flujo del panel usa `featureType:
  whatsapp_business_app_onboarding` y `version: v4` (`embeddedSignup.ts`; `NEXT_PUBLIC_WHATSAPP_FEATURE_TYPE` lo cambia).
  Meta termina con `FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING` y solo da el id de la cuenta: la API busca el número que
  sigue en la app (`is_on_biz_app`), **no lo registra** y pide el volcado de contactos e historial
  (`POST /{phone}/smb_app_data`, una sola vez y dentro de las 24 h de conectar). Para que esto llegue, **en el panel de Meta
  (WhatsApp → Configuración → Webhook) hay que suscribir los campos `smb_message_echoes`, `history` y
  `smb_app_state_sync`** además de `messages`: los dos primeros los procesa `whatsapp.service.ts` (lo que el dueño escribe
  desde el celular y el historial de chats); `smb_app_state_sync` (contactos) todavía se ignora. Límites de Meta: la app tiene
  que ser WhatsApp Business ≥ 2.24.17, los grupos no se sincronizan, se desvinculan los dispositivos vinculados (Web y
  Desktop) y con ~14 días sin abrir la app en el celular Meta corta la conexión (`PARTNER_REMOVED`). Disponibilidad por país:
  confirmarla en la documentación de Meta.
- **Las dos bandejas de Mensajes no se mezclan:** `GET /conversations` devuelve `canales` (último mensaje y «sin leer» de
  cada canal), `GET /conversations/:id/messages?canal=` filtra por canal y `POST .../messages` acepta `canal` para
  responder siempre por el de la bandeja desde la que se contesta.
- **Fotos en los chats (solo imágenes):** las que mandan los clientes se bajan de Meta (`GET /{media_id}` → `url`, con el
  token del negocio) y las que manda el panel salen por `POST /conversations/:id/messages/image`; en los dos casos se
  guardan como JPEG (≤ 2048 px, ≤ 5 MB) en el bucket **`whatsapp-media`** de Supabase Storage, que se crea solo la primera
  vez (público, rutas con UUID: WhatsApp tiene que poder bajar la imagen por su dirección). No hace falta migración ni
  variable nueva. Audio, video y documentos no se guardan: siguen entrando como etiqueta en el texto.
- **Orbi como atención al público (paquete Avanzado):** el bot (`src/whatsapp/whatsapp-bot*.ts`) contesta los chats de
  WhatsApp donde el dueño lo activó. Corre DENTRO del pedido del webhook (Cloud Run corre con `--cpu-throttling`: lo que
  queda después de responder no recibe CPU), con una espera de ~3,5 s para juntar mensajes seguidos
  (`WHATSAPP_BOT_ESPERA_MS`). Modelo de IA con respaldos, del más barato al más caro: **Groq** (`GROQ_MODEL`,
  gpt-oss-120b) → **Workers AI de Cloudflare** (`CF_LLM_MODEL`, `@cf/openai/gpt-oss-120b`; usa `R2_ACCOUNT_ID` +
  `CF_WORKERS_AI_API_TOKEN`, que necesita el permiso de Workers AI) → **Gemini** (`ORBI_MODEL_WHATSAPP` →
  `ORBI_MODEL_PANEL` → `ORBI_MODEL`). Cada uno tiene 15 s para contestar; si se cae (429, 5xx, red) o no contesta,
  sigue el próximo, y los que no tienen credenciales se saltean (`cadenaDeRespaldos` en `llm-adapter.provider.ts`). Sin
  secrets nuevos. Herramientas de solo lectura: el catálogo sale de `StorefrontService` (lo mismo que ve un comprador) y
  los pedidos solo los de la persona que escribe. **Cupo aparte** del de Orbi del panel: `WHATSAPP_BOT_CREDITOS_MES`
  (2000 por defecto), con tope propio opcional del dueño; lo gastado sale de `whatsapp_bot_turns`. Habilitación: el
  addon `ADVANCED` activo; `WHATSAPP_BOT_SIN_PACK=true` lo salta y es SOLO para desarrollo (nunca en `env-vars.yaml`).
  Tablas nuevas: `whatsapp_bot_configs`, `whatsapp_bot_turns` y columnas en `conversations` (`bot_estado`, `bot_motivo`,
  `bot_cambiado_at`) y `messages` (`via_orbi`); migración `20261019010000_whatsapp_bot` (aplicar en producción con
  `prisma-prod.sh migrate deploy` ANTES de desplegar la API).
- **Modalidades de Orbi (las elige el dueño):** `CONVERSACIONAL` (todo con IA), `MENU_Y_CONVERSACION` (el primer contacto
  y los saludos abren con un menú; lo demás, IA) y `SOLO_MENU` (menú y respuestas fijas, sin IA: no gasta cupo y sigue
  andando con el cupo agotado). El menú sale como mensaje **interactivo** (lista de hasta 10 opciones o hasta 3 botones;
  no necesita plantilla aprobada, solo dentro de las 24 h) y, si WhatsApp lo rechaza, como texto numerado (el "2" suelto
  se entiende como la opción 2 solo si lo último que mandó Orbi fue ese menú). Lo que el cliente toca llega en el webhook
  como `interactive.list_reply` / `button_reply` con el `id` de la opción. Opciones y saludo en `whatsapp_bot_configs`
  (`menu_opciones`, `bienvenida`, `menu_estilo`, `modalidad`); migración `20261019020000_whatsapp_bot_modalidades`
  (aplicar en producción antes de desplegar la API). A confirmar con una cuenta real: cómo se ven los interactivos en la
  app WhatsApp Business del celular cuando el número está en coexistencia.
- **Orbi toma pedidos (el dueño lo enciende, apagado por defecto):** `whatsapp_bot_configs.toma_pedidos` + topes
  `max_unidades` / `max_monto`. Solo en las modalidades con IA. Flujo (`whatsapp-bot-pedidos.ts`): el modelo llama a
  `preparar_pedido`; el servicio valida contra la tienda (`StorefrontService.validateCart`: precios con descuentos y stock reales,
  nunca lo que diga el modelo) y deja un **borrador** en `conversations.bot_borrador` (vence a los 30 min). Al cliente le llega el
  resumen que arma el sistema, con botones `pedido-confirmar` / `pedido-cambiar` (o "sí" / "cambiar" en texto). Al confirmar, el
  borrador se **reclama** (updateMany; dos toques no crean dos pedidos) y se llama a `OrdersService.create` como el checkout
  público (`publicCheckout`, canal ONLINE, PENDIENTE, `TRANSFER` = "Coordinar por WhatsApp", o sin método si la tienda coordina el pago
  después) con la opción nueva `porWhatsapp` (el cliente de WhatsApp no tiene email: no se exige). Orbi nunca cobra ni pide dirección.
  Requiere tienda en modo FULL y `acceptsTransfer` o `acceptsCoordinateLater`.
- **Avisos al dueño por correo:** dos eventos nuevos del motor de notificaciones (`NOTIFICATION_EVENTS`): `orbi_necesita_atencion`
  (cada vez que un chat pasa a DERIVADO, a lo sumo uno por chat cada 30 min: `conversations.bot_aviso_at`) y `orbi_pedido_pendiente`.
  Llegan por panel **y** email aunque el dueño no haya configurado nada (`PREFS_POR_EVENTO`); él puede apagarlos en Notificaciones.
  Se despachan dentro del pedido del webhook (con `await`), no con el emisor de eventos: Cloud Run con `--cpu-throttling` no corre lo
  que queda después de responder. Migración `20261020010000_whatsapp_bot_pedidos` (aplicar en producción antes de desplegar la API).
- **Fotos de producto:** herramienta `mostrar_foto_producto` (hasta 3 por respuesta, sin repetir). Las fotos del catálogo están en WebP y WhatsApp
  no las acepta como imagen, así que `WhatsappMediosService.prepararFotoDeProducto` las baja (solo del host de `SUPABASE_URL`), las convierte a
  JPEG y las guarda en el bucket `whatsapp-media` en `<negocio>/productos/<hash de la URL>.jpg`: se convierte una sola vez por foto. No usa IA
  extra, pero cada foto es un mensaje de WhatsApp más (cuenta para los 1.000 gratis por mes). Se guarda en el chat con `attachments` y `viaOrbi`.
- **Números del dueño (cargar productos desde su WhatsApp):** tablas `whatsapp_owner_numbers` y `whatsapp_owner_codes` (migración
  `20261029010000_whatsapp_numeros_del_dueno`, con RLS). El dueño vincula OTROS números (hasta 5) desde Mensajes → WhatsApp → Orbi
  (`GET/POST/PATCH/DELETE /whatsapp/duenos`, solo owner/admin, paquete Avanzado): el panel genera un código de 6 dígitos (se guarda
  hasheado, 15 min, 5 intentos) y la persona manda `VINCULAR 123 456` por WhatsApp desde ese número. El webhook (`procesarWebhook`,
  `atenderNumeroDelDueno`) canjea el código y, para un número ya vinculado, NO guarda el mensaje como chat de cliente (no entra a la
  bandeja ni lo atiende el Orbi de atención al público): lo pasa a `WhatsappAsistenteDelDuenoService`. Se le contesta con
  `responderAlNumero` (ventana de 24 h medida con `last_inbound_at`). El número del negocio no puede escribirse a sí mismo: por eso se
  necesita otro número. Probable en el sandbox de Meta: el número de prueba hace de negocio y el celular personal, de dueño.
- **Cargar un producto por WhatsApp** (`whatsapp-dueno-*.ts`): migración `20261029020000_whatsapp_dueno_carga_de_productos`
  (`whatsapp_owner_numbers.borrador` + tabla `whatsapp_owner_messages`, con RLS). El dueño manda fotos y texto; se esperan ~3,5 s
  (`WHATSAPP_DUENO_ESPERA_MS`) y se atiende en UN turno (`whatsapp-dueno-turno.ts`, dos pasos: **extraer** los datos con una sola herramienta y
  **conversar**; si el borrador queda completo el SISTEMA muestra el resumen con botones, sin IA). El producto se crea recién al tocar
  Publicar / Guardar borrador, con `ProductsService.create` + `addImage` (mismo servicio y DTO que el formulario). Las fotos se bajan de Meta a
  `whatsapp-media/<negocio>/chats/` y de ahí se leen (solo esa carpeta) al crear. IA: `LLM_ADAPTER_DUENO` = Groq → Workers AI → Gemini (como el bot de atención)
  (`llmAdapterDelDuenoProvider`; `ORBI_MODEL_DUENO` para fijar el modelo). Cada turno cuenta en `whatsapp_bot_turns` (cupo del mes). Por ahora
  solo productos sin variantes. **Evaluación con el modelo de verdad:** `cd apps/api && pnpm test:evals:dueno` (20 casos; `--proveedor=gemini|groq|workers`,
  `--repeticiones=N`, `--caso=texto`); correrla antes y después de tocar `whatsapp-dueno-prompt.ts` o de cambiar de modelo. Con Groq solo,
  19 de 20 (el caso restante, una regex floja del propio caso, ya se corrigió). Aviso: la clave de Gemini del `.env` de desarrollo es de capa
  gratuita (20 pedidos por día), no sirve para medir Gemini.
- **Eliminar pedidos del listado:** `DELETE /orders/:id` (permiso `orders.manage`) hace soft-delete (`deletedAt`) y deja registro en
  `audit_logs`. Es solo de pantalla: no devuelve stock ni anula cobros; el pedido sigue en la base y sale de lista, detalle y reportes.
- **Probar sin un número real:** cuenta sandbox desde el panel de Meta (WhatsApp → Testear integraciones) o el formulario
  manual («Conectala a mano» en la pantalla de conectar).
- **Cobro:** en Embedded Signup cada cliente agrega su propio medio de pago en Meta y paga ahí sus conversaciones.
- **Recordatorio de reservas por WhatsApp (plantillas):** cuando un negocio elige el recordatorio por WhatsApp, el panel
  llama a `POST /whatsapp/plantillas/recordatorio` y la API crea en **su** cuenta de WhatsApp la plantilla
  `orbita_recordatorio_turno` (o `_reserva` / `_clase`; categoría UTILITY, `es_AR`, botón con el enlace personal de la
  reserva). Queda en la tabla `whatsapp_plantillas` (migración `20261203150000_whatsapp_plantillas`, antes de desplegar la
  API). Meta la revisa: el disparo de cada 5 minutos le pregunta cómo va (`revisarPlantillasPendientes`), así que **no
  hace falta suscribir el webhook de plantillas** en el panel de Meta. Con la plantilla aprobada, el mismo disparo manda
  los recordatorios (`WhatsappRecordatoriosService`); mientras no lo está, o si el celular no se lee o Meta rechaza el
  envío, salen por email. Cada mensaje lo cobra Meta a la cuenta del negocio.
- **Recordatorio de Turnos con botones:** en Turnos el disparo pide además `orbita_recordatorio_turno_botones` (Confirmo /
  Cambiar horario / Cancelar turno, sin el botón del link). Mientras Meta no la aprueba sigue saliendo la común; aprobada,
  sale esta. Cada botón llega al webhook como `button.payload` = `t:a|r|c:<reserva>` y lo contesta
  `TurnosPorBotones` (`src/orbi/atencion/turnos-botones.ts`) sin IA y aunque el negocio no tenga a Orbi. Sin migración.
- **Turnos por botones y listas (Avanzado):** «quiero un turno», un saludo o el botón «Sacar un turno» abren la reserva
  con listas (servicio → con quién → día → hora → confirmar), sin IA: cada toque lleva todo en su id (`t:…`) y se
  vuelve a validar contra el motor de reservas. Lo que no es eso, lo conversa la IA como antes.
- **Formulario de turnos (WhatsApp Flows, Avanzado):** si el negocio lo tiene publicado, en vez de las listas Orbi manda
  un formulario que se completa adentro del chat (`src/whatsapp/flows/`). Hace falta:
  1. **El secret `WHATSAPP_FLOWS_CLAVE_PRIVADA`** (clave RSA de 2048 bits en PEM, la misma para todos los negocios). Crearlo
     ANTES del próximo `deploy.sh` (está en su lista `SECRETS`: si no existe, el deploy falla):
     `openssl genrsa -out flows.pem 2048` y `gcloud secrets create WHATSAPP_FLOWS_CLAVE_PRIVADA --data-file=flows.pem
     --project orbita-api-corp`; después borrar `flows.pem`. **No va a staging** (no tiene WhatsApp; `staging.sh` no lo
     monta). Sin el secret no se crea ningún formulario y todo sigue con listas.
  2. Nada más a mano: el disparo de cada 5 minutos, a los negocios de Turnos con WhatsApp, Orbi prendido y el Avanzado
     (de a 5 por corrida), le registra al número la clave pública (`POST /{phone}/whatsapp_business_encryption`) y crea
     y publica el formulario (`POST /{waba}/flows`, `orbita_flow_reserva_turno`, categoría APPOINTMENT_BOOKING) con el
     endpoint `https://api.orbita.site/api/v1/webhooks/whatsapp/flows` (`WHATSAPP_FLOWS_ENDPOINT` lo cambia). Queda en
     `whatsapp_plantillas` (estado `PUBLISHED`, o `ERROR` con el motivo; se reintenta al día). Sin migración.
  3. El endpoint descifra cada pedido (RSA-OAEP SHA-256 + AES-128-GCM), valida la firma con `WHATSAPP_APP_SECRET` y un
     token firmado que dice de qué negocio, chat y número es (24 h). Al confirmar saca el turno con el mismo motor que el
     sitio; el resumen, la seña y el link llegan al chat como respuesta al formulario (`nfm_reply` → `t:flow:<reserva>`).
  Si Meta no publica el formulario (por ejemplo, porque pide la app conectada o la verificación del negocio), queda el
  motivo en `whatsapp_plantillas.motivo` y Orbi sigue con las listas. **No se probó todavía contra Meta.**

## Troubleshooting — problemas ya resueltos (para no repetir la pelea)

- **`prisma: not found` en el build** — `pnpm install --prod` (o `pnpm prune
  --prod`) saltea `devDependencies`, pero el `postinstall` de la raíz corre
  `prisma generate`, que necesita el CLI de `prisma` (que es, correctamente,
  una devDependency). Fix: `pnpm prune --prod --ignore-scripts` en la etapa
  `prod-deps` del Dockerfile — el cliente ya se generó en la etapa `deps`, no
  hace falta regenerarlo ahí.
- **Prisma engine con la versión de OpenSSL equivocada** — `node:22-slim` no
  trae el binario `openssl` instalado, y sin él Prisma no puede detectar la
  versión real de libssl del sistema (cae a un default que no matchea). Se
  instala `openssl` vía `apt-get` tanto en la etapa de build como en runtime.
- **`allUsers` rechazado al desplegar** — la organización `orbita-corp.com`
  tiene la política `iam.allowedPolicyMemberDomains` restringida por default
  (estándar en cuentas con Google Workspace). Se creó una excepción a nivel
  proyecto (`gcloud org-policies set-policy`, `allowAll: true`) — ver
  `apps/api/deploy/` si hace falta replicar esto en otro proyecto.
- **`firebase projects:addfirebase` con 403 genérico** — la cuenta nunca había
  aceptado los Términos de Servicio de Firebase. Se resuelve entrando una vez
  a [console.firebase.google.com](https://console.firebase.google.com) con esa
  cuenta y completando el asistente de "crear proyecto" (tildar el checkbox de
  condiciones), no hay forma de aceptarlo por CLI.
- **Remover `allUsers` del IAM del servicio no bloquea nada** — Cloud Run tiene
  un toggle separado, **"Invoker IAM check"** (`--invoker-iam-check` /
  `--no-invoker-iam-check` en `gcloud run services update`), independiente de
  los bindings de IAM. Si ese chequeo está desactivado, sacar `allUsers` no
  tiene ningún efecto — el servicio sigue público igual. Es la razón por la
  que el freno de gasto (abajo) NO usa este mecanismo, usa modo mantenimiento
  por env var en su lugar, que no depende de esto.
- **`iam.serviceaccounts.actAs` denegado al actualizar un servicio de Cloud
  Run por API** — para desplegar una revisión nueva programáticamente (no con
  `gcloud`, sino llamando la REST API directo, como hace `deploy/budget-guard`)
  hace falta `roles/iam.serviceAccountUser` sobre la service account con la
  que corre el servicio (`681215569277-compute@developer.gserviceaccount.com`),
  además de `roles/run.admin` y `roles/artifactregistry.reader`. Los tres
  permisos juntos, y encima con demora de propagación de varios minutos en
  este proyecto — si algo similar falla, no asumir que el permiso está mal
  simplemente porque no funcionó al toque.
- **`deploy.sh: line 45: syntax error near unexpected token '('` corriendo
  desde Windows** — el checkout con `core.autocrlf=true` convierte el script
  a CRLF, y bash lo rompe a mitad de ejecución (justo DESPUÉS de que el build
  y el push a Artifact Registry ya corrieron — no hace falta rebuildear si
  pasa). El repo ya tiene `.gitattributes` (`*.sh text eol=lf`) que fuerza
  LF sin importar `core.autocrlf`, así que un checkout nuevo no debería
  pisarlo — si aparece igual, correr una vez
  `git rm --cached apps/api/deploy/deploy.sh && git checkout apps/api/deploy/deploy.sh`
  para forzar la renormalización. Si el script ya murió a mitad de camino,
  la imagen suele estar bien construida y subida — confirmar con
  `gcloud builds list --project=orbita-api-corp --limit=3` y, si el build
  más reciente dice `SUCCESS`, terminar los dos pasos finales a mano
  (`gcloud artifacts docker tags add ... :latest` y `gcloud run deploy ...`,
  copiando los flags tal cual están en `deploy.sh`) en vez de re-correr todo
  el script desde cero.

## Freno de gasto automático

Si el gasto mensual del proyecto llega al presupuesto configurado, el
servicio deja de procesar requests reales — corta con un 503 + mensaje de
mantenimiento antes de gastar más cómputo. No apaga el proyecto ni corta la
facturación (esa alternativa, evaluada y descartada: puede tardar hasta 24hs
en revertirse y arriesga perder datos, ver el reporte del CTO).

**Cómo está armado:**

1. **Presupuesto** (`Cloud Billing → Presupuestos`, `orbita-api-corp`, $25/mes,
   ver `gcloud billing budgets create` en el historial): 2 umbrales.
   - **80% ($20):** manda email automático a los admins de facturación
     (default de Cloud Billing, sin código de por medio).
   - **100% ($25):** publica en el tópico de Pub/Sub `budget-alerts`.
2. **Cloud Function `pauseIfOverBudget`** (`deploy/budget-guard/`, gen2, disparada
   por ese tópico): valida que el mensaje sea realmente el del 100% (Cloud
   Billing manda un mensaje por cada umbral, no todos son para actuar), y si
   corresponde, activa `MAINTENANCE_MODE=true` en el servicio (crea una
   revisión nueva vía la API v1 de Cloud Run — no hay forma de tocar un solo
   env var sin mandar el spec completo de vuelta, ver `enableMaintenanceMode`
   en el código para el patrón exacto, verificado con `--log-http`).
3. **`main.ts`** lee esa env var al arrancar: si está en `true`, corta TODAS
   las requests con 503 antes de llegar a CORS/body-parser/guards/DB — no se
   genera gasto de cómputo real por request mientras esté activo.

**Para desactivarlo manualmente** (después de resolver lo que sea que generó
el gasto, o si se disparó por error):

```bash
gcloud run services update orbita-api --region=southamerica-east1 \
  --project=orbita-api-corp --remove-env-vars=MAINTENANCE_MODE
```

**Para probarlo sin esperar a gastar $25 de verdad**, publicar un mensaje
simulado en el tópico:

```bash
gcloud pubsub topics publish budget-alerts --project=orbita-api-corp \
  --message='{"costAmount":25,"budgetAmount":25,"alertThresholdExceeded":1.0}'
```

### El aviso al teléfono a los 50, 80 y 100 %

La función le pasa a la API lo que va del mes (`POST /sistema/gasto`) y la API le avisa al teléfono de los socios: uno
por mes a los 50, otro a los 80 y otro a los 100 %, ese **antes** de frenar. Si no se puede avisar, frena igual. No hay que
tocar el presupuesto: Cloud Billing publica en el tópico lo que va del mes varias veces por día, no solo al pasar un
umbral.

**Todavía no está prendido.** Se hace una vez, después de publicar la API. El código que está en la nube es el anterior:
hay que darle a la función el secreto de los cron y volver a publicarla, con el nombre y la región que muestre el primer
comando:

```bash
gcloud functions list --project=orbita-api-corp
gcloud secrets add-iam-policy-binding CRON_SECRET --project=orbita-api-corp \
  --member="serviceAccount:budget-guard@orbita-api-corp.iam.gserviceaccount.com" --role=roles/secretmanager.secretAccessor
cd apps/api/deploy/budget-guard
gcloud functions deploy NOMBRE --gen2 --project=orbita-api-corp --region=REGION --runtime=nodejs22 --source=. \
  --entry-point=pauseIfOverBudget --trigger-topic=budget-alerts \
  --service-account=budget-guard@orbita-api-corp.iam.gserviceaccount.com --set-secrets=CRON_SECRET=CRON_SECRET:latest
```

Para probar el aviso, un mensaje de un mes que ya pasó (así no gasta el de este mes) y por debajo del presupuesto (así no
frena nada). Tiene que llegar «El gasto llegó al 50%»:

```bash
gcloud pubsub topics publish budget-alerts --project=orbita-api-corp \
  --message='{"costAmount":13,"budgetAmount":25,"costIntervalStart":"2020-01-01T08:00:00Z"}'
```

**Service account de la función** (`budget-guard@orbita-api-corp.iam.gserviceaccount.com`)
tiene, a propósito, solo lo mínimo para esto: no puede tocar nada fuera de
Cloud Run, y de los secrets, con el aviso prendido, lee solo `CRON_SECRET`:
- `roles/run.admin` (proyecto)
- `roles/artifactregistry.reader` (proyecto)
- `roles/iam.serviceAccountUser` sobre `681215569277-compute@developer.gserviceaccount.com`

## Backups de la base, RPO y RTO

Decidido el 2026-09-16 (ítem `decision.rpo-rto` del tablero de auditoría;
hallazgo `backups-sin-verificar`). Los números son deliberadamente
conservadores: son lo que el backup diario de Supabase **ya** da hoy, no una
promesa que todavía no se puede cumplir.

| | Objetivo | Qué significa |
|---|---|---|
| **RPO** (Recovery Point Objective) | **24 horas** | En el peor caso se pierden hasta 24 h de datos: lo que haya entrado desde el último backup diario. |
| **RTO** (Recovery Time Objective) | **4 horas** | Desde que se decide restaurar hasta que la API vuelve a servir contra la base restaurada. |

**Se suben cuando, y solo cuando, se cumplan estas dos condiciones** (hoy
ninguna se cumple, así que prometer menos sería mentira):

1. Existe el proyecto de Supabase de prueba y la restauración está **probada**
   de punta a punta, no solo documentada (ver `docs/base-de-prueba.md` y el
   ítem `decision.crear-base-prueba`). Un RTO que nunca se midió es un número
   inventado.
2. Hay una copia de `MERCADOPAGO_TOKEN_KEY` y `JWT_SECRET` fuera de Cloud Run
   (ver § Rotación de secretos). **Sin esas dos claves, un backup íntegro de la
   base no alcanza:** los datos cifrados con `MERCADOPAGO_TOKEN_KEY` no se
   pueden descifrar y todas las sesiones firmadas con `JWT_SECRET` quedan
   muertas. Es el punto que convierte un RTO de 4 h en uno de "no se puede".

**Qué falta para cerrar el hallazgo**, además de lo de arriba: confirmar en el
dashboard de Supabase qué backups hay realmente y cada cuánto corren
(`decision.confirmar-backups`). Los números de esta tabla asumen el backup
diario del plan; si el plan da otra cosa, se corrigen acá.

## Retención de logs y registros

Hallazgo `logs-sin-retencion` de la auditoría interna (detectado el 10/09,
cerrado el 14/09). Nada crece para siempre: el mantenimiento nocturno
(`POST /internal-cron/nightly-subscriptions-maintenance`, ver § Cron jobs)
borra lo más viejo que la retención de cada tabla, justo después de la purga
de la analítica del wizard. Código:
`src/internal-cron/retencion-logs.service.ts` (`purgar()`).

### Tablas de la base

| Tabla | Variable | Default | Qué guarda |
|---|---|---|---|
| `platform_admin_logs` | `PLATFORM_ADMIN_LOGS_RETENTION_DAYS` | 365 días | acciones del super admin sobre negocios y suscripciones |
| `audit_logs` | `AUDIT_LOGS_RETENTION_DAYS` | 365 días | registro de solo agregado de cada negocio (quién cambió qué en el panel) |
| `email_logs` | `EMAIL_LOGS_RETENTION_DAYS` | 180 días | qué mail se le mandó a quién y si salió |
| `orbi_pending_actions` | `ORBI_PENDING_ACTIONS_RETENTION_DAYS` | 30 días | acciones que Orbi propuso al dueño, confirmadas, canceladas o vencidas |
| `orbi_turns` | `ORBI_TURNS_RETENTION_DAYS` | 400 días | métricas de cada turno del chat de Orbi (sin texto); 400 alcanzan para comparar año contra año |
| `daily_quota` | `DAILY_QUOTA_RETENTION_DAYS` | 30 días | contador diario compartido de Orbi, ayudas de IA y estudio de imágenes |
| `usage_events` | `USAGE_EVENTS_RETENTION_DAYS` | 400 días | gasto de cada llamada a un proveedor (tokens y costo); se corta por `timestamp` |
| `orbi_conversation_access` | `ORBI_CONVERSATION_ACCESS_RETENTION_DAYS` | 365 días | registro de quién leyó qué conversación de Orbi (acceso auditado) |
| `orbi_conversations` (no archivadas) | `ORBI_SESIONES_INACTIVAS_RETENTION_DAYS` | **apagada** | sesiones sin archivar y sin actividad; ver la nota de abajo |
| `meta_compras` | `META_COMPRAS_RETENTION_DAYS` | 30 días | compras de tiendas con píxel de Meta avisadas desde el servidor; una con Mercado Pago que nunca se pagó guarda cookies del píxel, IP y navegador |
| `wizard_events` / `wizard_ai_turns` | `WIZARD_ANALYTICS_RETENTION_DAYS` | 180 días | analítica del wizard (ya existía, `wizard-analytics.service.ts`) |

Reglas, iguales para todas (las tres primeras, de `logs-sin-retencion`; las
de Orbi, de la fase 1 y de medición y cupos):

- Se cuenta en días desde `created_at`, con el instante actual como referencia.
  La excepción es `daily_quota`, que no tiene `created_at`: corta por su
  columna `day` (texto `YYYY-MM-DD`, día de Argentina) y borra las filas con
  `day` anterior al día argentino de hoy menos N días.
- Nunca menos de **30** días: un valor menor se sube a 30. Por debajo de un
  mes se pierde la trazabilidad de cualquier reclamo reciente.
- `0` u `off` **apaga** la purga de esa tabla sola; las otras siguen.
- Vacía o inválida (`"un año"`) = el default.
- `orbi_conversations` sin archivar (`ORBI_SESIONES_INACTIVAS_RETENTION_DAYS`) es
  la única que viene **apagada**: su default es "ninguno", así que con la
  variable vacía el log dice `apagada` y no se borra nada. Se prende poniendo
  un número de días (mínimo 30), y entonces borra las sesiones NO archivadas
  sin actividad en ese plazo (incluye las de miembros ya borrados). Hasta que
  Alan fije el plazo (spec 2026-10-03, D11) queda así: las ARCHIVADAS siguen
  yéndose a los 180 días por `ORBI_SESIONES_ARCHIVADAS_RETENTION_DAYS`.
- `usage_events` corta por `timestamp` (no tiene `created_at`).
- La baja definitiva de un negocio borra sus cupos y lecturas de Orbi, y deja
  `usage_events` pero sin `memberId`, `conversationId` ni `turnId` en el
  `metadata` (el gasto se conserva, sin datos de personas).
- Cada corrida loguea por tabla `Retención de <tabla> (<n> días): <k> filas
  borradas` (o `apagada por <variable>`). Una tabla que falla se anota con
  `error` y no frena a las otras ni a la corrida nocturna: mañana vuelve a
  intentar y lo que no se borró hoy cae entonces.
- `audit_logs` es de solo agregado; esta purga por antigüedad es la única
  excepción permitida y `test/unit/audit.auditoria.unit-spec.ts` la vigila
  (borra por fecha y nada más, nunca por negocio, entidad ni acción).

Las variables NO son sensibles: van en `deploy/env-vars.yaml`, donde
están **comentadas con su default**. Para cambiar una, descomentarla, poner el
valor y volver a desplegar (§ Actualizar variables NO sensibles).

Al 14/09 en producción: `platform_admin_logs` 20 filas, `audit_logs` 0,
`email_logs` 676 (la más vieja del 30/07). Con estos defaults la primera noche
no borra nada; `email_logs` empieza a perder filas recién a fines de enero
de 2027.

### Cloud Logging (lo que la API escribe por consola)

Lo que sale por stdout/stderr (el `Logger` de Nest, los request logs de Cloud
Run) va al bucket `_Default` de Cloud Logging del proyecto, que retiene
**30 días** por defecto. El otro bucket, `_Required` (audit logs de
administración de GCP), retiene 400 días y no se puede cambiar. Para ver la
retención actual:

```bash
gcloud logging buckets describe _Default --location=global --project orbita-api-corp
```

Para cambiarla (`N` entre 1 y 3650; retener más de 30 días se cobra por GiB
según la tarifa vigente de Cloud Logging, la ingesta hasta el free tier no):

```bash
gcloud logging buckets update _Default --location=global --project orbita-api-corp --retention-days=N
```

Decisión: se deja en 30 días. Lo que vale más que un mes (quién hizo qué, qué
mail salió) ya queda en las tablas de arriba, con retención propia y más
larga; los logs de consola sirven para diagnosticar lo reciente, nada más.

### Baja de un negocio: qué se borra y qué se conserva

Hallazgo `businesses-sin-baja` de la auditoría interna, check c1 (criterio
decidido por el CEO el 16/09). Cuando el dueño da de baja su tienda arranca una
ventana de **60 días** reactivable; si nadie la reactiva, el barrido nocturno
(`processCancellationWindow()` en `src/subscriptions/subscriptions.service.ts`,
mismo job que el resto del mantenimiento — § Cron jobs) hace el borrado
**definitivo**: marca `businesses.deleted_at` y **purga los datos personales**
en la misma transacción.

La regla es **se borra la PERSONA, se conserva el COMPROBANTE**. No se
anonimiza nada: no quedan filas con "Cliente eliminado" ni mails tipo
`borrado+123@…`, las filas de cuenta dejan de existir.

**Se conserva (obligación fiscal — AFIP, 10 años):**

| Tabla | Por qué se queda |
|---|---|
| `businesses` | ancla de todo lo de abajo; queda con `deleted_at` y para el resto del sistema el negocio ya no existe |
| `orders`, `order_items` | comprobante de venta |
| `online_order_details` | el **snapshot** del comprador (nombre, mail, teléfono, DNI, dirección de envío en texto plano) — es parte del comprobante, sin eso la factura no es una factura |
| `payments` | cómo y cuándo se cobró cada pedido |
| `returns`, `credit_notes`, `cancellation_requests` | devoluciones y notas de crédito (también son comprobantes) |
| `subscription`, `subscription_payments` | lo que Órbita le facturó al negocio |
| `domain_purchase_orders` | compra de dominio con plata de por medio; el contacto WHOIS vive adentro del comprobante, mismo criterio que el snapshot del pedido |

**Se borra (dato de cuenta, no de comprobante):**

| Tabla | Qué se va |
|---|---|
| `customers` | mail, teléfono, DNI, fecha de nacimiento, avatar, hash de contraseña, `google_id` |
| `members` | ídem, del equipo del negocio |
| `addresses` | direcciones guardadas del cliente (la del pedido queda en el snapshot) |
| `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens` | sesiones y tokens |
| `conversations`, `messages` | chat cliente ↔ tienda |
| `reviews` | opiniones (contenido atado a una persona, no respalda ninguna factura) |
| `email_logs` | guardan el destinatario de cada mail |
| `audit_logs` | guardan `member_name`, el nombre del empleado que hizo cada cosa |
| `notifications`, `orbi_conversations` | pueden citar nombres de clientes / conversaciones del panel |
| `mp_credentials` | secreto que permite operar sobre la cuenta de MP de alguien que ya se fue |
| `google_ads_connections` | ídem, sobre su cuenta de Google Ads |

**El límite exacto:** si el dato personal vive DENTRO del comprobante fiscal,
se queda; si es un dato de la cuenta (login, contacto, preferencias,
historial), se va.

Antes de borrar a la persona se sueltan los punteros que le apuntan desde lo
que se conserva: `orders.customer_id`, `payments.verified_by`,
`stock_movements.created_by`, `online_order_details.shipping_address_id`,
`discounts.customer_id`, `game_sessions.customer_id` y las tres columnas que
**nunca tuvieron foreign key** (`credit_notes.customer_id`,
`cancellation_requests.customer_id`, `discount_redemptions.customer_id`), que
si no se nulean a mano quedan apuntando a un cliente inexistente.

Detalles operativos:

- Todo va en **una sola transacción** con el `deleted_at`: o el negocio queda
  borrado y sin datos personales, o no queda nada hecho y el barrido de mañana
  lo reintenta.
- Es **idempotente**: son `updateMany`/`deleteMany` con `where`, nunca un
  borrado por id. Un segundo pase afecta 0 filas.
- El mail de "tu tienda fue eliminada" sale **antes** de la purga a propósito:
  cada envío deja una fila en `email_logs` con el destinatario, y mandándolo
  antes esa fila cae en la misma purga. Si la transacción falla, el aviso se
  repite mañana — un mail repetido en un caso de error es preferible a un mail
  guardado para siempre.
- No hizo falta migración: las FK involucradas ya son `ON DELETE SET NULL` o
  `CASCADE`, y todas las columnas que se nulean ya eran nullable.
- Cobertura: `test/unit/purga-datos-baja.auditoria.unit-spec.ts` (el corte del
  débito de Mercado Pago lo cubre `baja-negocio.auditoria.unit-spec.ts`).
