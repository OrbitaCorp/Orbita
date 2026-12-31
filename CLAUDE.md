# Órbita — contexto del proyecto

## Entornos: local, staging y producción (leer antes de tocar deploy, base o infra)

| | Local | Staging | Producción |
|---|---|---|---|
| Frontend | `localhost:3001` / `*.orbita.local:3001` | `caudaliguazu.com.ar`, tiendas `<sub>.caudaliguazu.com.ar` (Vercel `orbita-staging`, sin git) | `orbita.site`, tiendas `<sub>.orbita.site` (Vercel `orbita-frontend`) |
| API | `localhost:3000` | Cloud Run `orbita-api-staging` (`*.run.app`) | `api.orbita.site` → Firebase Hosting → Cloud Run `orbita-api` |
| Base (Supabase) | **dev** "orbitiando al backend" `hhaqlzrcskmwnvhgydon` | **dev** (la misma) | "Orbita Produccion" `dgergykdihtvsglfumsb` |
| Fotos (Supabase Storage) | proyecto de dev | proyecto de dev | proyecto de producción |
| Videos (Cloudflare R2) | bucket `orbita-dev` | bucket `orbita-dev` | bucket `orbita` |
| Secrets | `apps/api/.env` | Secret Manager `STAGING_*` | Secret Manager (sin prefijo) |
| Cómo se sube | — | `cd apps/api && ./deploy/staging.sh` (cualquier rama, sin push) | push a `main` (frontend) + `./deploy/deploy.sh` (API) |

- **El `.env` local es DEV.** `pnpm exec prisma migrate deploy`, `pnpm seed` y los e2e tocan dev.
  Producción solo con `apps/api/deploy/prisma-prod.sh migrate status|deploy` (lee las URLs de
  Secret Manager, verifica que sean las de producción y no las imprime). Nunca leer, copiar ni
  pegar en el chat el valor de una URL de base.
- **Staging** es "el `.env` de dev en la nube": misma base, Resend que solo entrega al dueño de la
  cuenta, sin WhatsApp/Instagram/TikTok, sin crons, y login con Google y conexión con Mercado
  Pago que no andan. Nunca toca producción ni exige `main`/CI. Su cuenta de servicio solo lee los
  secrets `STAGING_*`. Detalle: `apps/api/DEPLOYMENT.md` § Staging.
- **Backend en Google Cloud Run** (proyecto GCP `orbita-api-corp`, `southamerica-east1`) desde el
  2026-08-31. **No es Railway**: si algo lo menciona, está desactualizado.
- **El backend no tiene CI/CD, a propósito.** Un push a `main` publica solo el frontend. La API se
  despliega a mano con `deploy.sh`, y solo lo que ya está en `main` con CI verde: el preflight
  lo exige (árbol limpio, HEAD en `origin/main`, CI en verde para ese sha esperando hasta 15 min,
  sin migraciones pendientes **en producción**; typecheck + tests locales solo si no puede
  verificar CI o con `DEPLOY_TESTS_LOCALES=1`). `DEPLOY_SOLO_PREFLIGHT=1` = "¿se puede desplegar
  ya?". `DEPLOY_SIN_PREFLIGHT=1` es la salida de emergencia: pide escribir `si` en la consola, así
  que la corre una persona, nunca un agente.
- **Secrets:** Secret Manager, montados con `--set-secrets` (`SECRETS=` en `deploy.sh` y en
  `staging.sh`, siempre `:latest`). Un secret nuevo va también a esa lista. Lo no sensible:
  `deploy/env-vars.yaml` y `deploy/env-vars.staging.yaml` (se commitean).
- **Cron:** no hay `@Cron` en el proceso. Son endpoints de `src/internal-cron/` disparados por Cloud
  Scheduler (3 jobs, solo en producción).
- **Freno de gasto:** al llegar al presupuesto mensual, una Cloud Function pone la API en 503
  (`deploy/budget-guard/`).
- **Rollback:** `gcloud run services update-traffic` a la revisión anterior (segundos). No revierte la
  base: las migraciones destructivas van en dos releases (`DEPLOYMENT.md` § Rollback).
- **Accesos:** `gcloud auth login` con `contacto@orbita-corp.com`. La CLI de Vercel tiene que estar en
  el equipo **OrbitaCorp** (`vercel teams ls`), no en una cuenta personal. En Git Bash, `vercel api`
  necesita `MSYS_NO_PATHCONV=1`.

Runbook completo (accesos, secrets, logs, rollback, cron, troubleshooting): `apps/api/DEPLOYMENT.md`.

## Auth: propia, NO Supabase Auth

Aunque documentación vieja o tickets de Jira lo mencionen, **no se usa Supabase Auth**: contraseñas
con **argon2id**, **JWT propio HS256**, tablas `refresh_tokens` y `password_reset_tokens`. Cada
negocio (`businessId`) tiene credenciales **aisladas**: el mismo email puede ser `member` en un
negocio y `customer` en otro, con contraseñas distintas. Una persona puede tener **varios espacios**
con la misma cuenta (elige al entrar y cambia desde el panel): son los `members` con el mismo email y
**el mismo hash**, que solo se copia cuando demostró que sabe la contraseña; nunca se vinculan solo
por email ([`espacios.ts`](apps/api/src/auth/espacios.ts)). Fuente de verdad:
[`auth.service.ts`](apps/api/src/auth/auth.service.ts) y
[`auth.guard.ts`](apps/api/src/common/guards/auth.guard.ts). No proponer volver a Supabase Auth.

## App de iOS y Android (`apps/mobile`)

Es **del equipo de Órbita y de nadie más**: quienes administran la plataforma (Alan, Mateo, Mili y
Ale; cualquier `platform_admin`). Es un armazón nativo (Expo) que muestra **el superadmin de esta
web** adentro de una vista web. Se entra por `orbita.site/app` (`apps/web/src/pages/app/index.tsx`), que pide
email, contraseña y el código por mail, y manda al superadmin; la cuenta de un negocio no entra (se
le dice que su panel está en el navegador). La sesión es la cookie de siempre (dura 60 días adentro
de la app, 7 en el navegador). La app no llama a la API ni guarda tokens. Le manda notificaciones
al equipo (quién escribe, una consulta de soporte, un negocio nuevo, un pago, algo que se cayó): las
envía la API (`apps/api/src/notificaciones-app/`, `avisos-del-equipo.ts`) y el teléfono queda atado a
la sesión del superadmin. No son las de los negocios: esas siguen en la campana y el mail de cada
negocio. En iPhone está todo cargado desde el 28/12/2026 (falta confirmar que una llegue a un
teléfono de verdad); en Android falta Firebase, en espera por decisión de Ale.
Todo el detalle: [`apps/mobile/README.md`](apps/mobile/README.md).

Si tocás `apps/web`, esto es lo que la app necesita que siga igual (la tabla completa está en ese
README, § El contrato con la web):

- **`/app` existe** en el dominio raíz (es la puerta cuando no hay una sesión hecha; con sesión la app
  abre `/superadmin` directo), y la sesión vencida o cerrada termina en una navegación a
  **`/login`** (la app la intercepta y vuelve a `/app`; el login común nunca se muestra adentro).
  `/app?ir=<pantalla del superadmin>` lleva a esa pantalla: es lo que abre una notificación tocada,
  y trae el lugar justo (`&canal=whatsapp&charla=<id>` en Marketing, `&consulta=<número>` en Soporte).
- **El superadmin vive bajo `/superadmin`.** Es lo único que la app abre adentro
  (`apps/mobile/src/navegacion/clasificar.ts`); todo lo demás va al navegador. El panel de un
  negocio (`/admin`, `/panel`) no se abre en la app: una pantalla nueva de Tienda, Turnos,
  Alquileres o Gimnasio no tiene que pensar en ella.
- **Lo que se abre encima del superadmin (un cuadro, una hoja, el cajón del menú) lleva
  `role="dialog"` y se cierra con Escape.** Es lo que usa el botón atrás de Android para cerrarlo;
  sin eso, atrás saca de la pantalla con el cuadro abierto.
- **Nada decorativo se anima sin parar adentro de la app.** Una animación que no termina hace que
  el teléfono redibuje la pantalla todo el tiempo, y eso es batería. El satélite del logo, Orbi y
  el cielo de estrellas ya se quedan quietos con `useEnApp()` (`apps/web/src/lib/app/enApp.ts`);
  una animación infinita nueva en el superadmin o en `/app` se apaga igual.
- **El superadmin queda detrás del bloqueo del teléfono** (huella, cara, patrón o PIN;
  `apps/mobile/src/bloqueo`). Para eso la web le dice a la app que hay una sesión del equipo y la
  cierra cuando la app se lo pide: `lib/app/cuenta.ts` (montado en `_app.tsx`) y la entrada,
  `pages/app/index.tsx`, que es la única que puede decir "recién entró con su contraseña". La
  sesión del equipo dura 60 días adentro de la app: `APP_PLATFORM_ADMIN_REFRESH_DAYS` en
  `auth.service.ts`.
- **Cada versión de la app lleva su entrada en el cartel de novedades** (pedido de Ale, 28/12):
  `apps/web/src/modules/superadmin/novedades/lista.ts`. Al abrir la app sale «La app se actualizó» con
  dos o tres cambios, una vez por teléfono. `pnpm test` de `apps/web` falla si la versión de
  `apps/mobile/app.json` no tiene la suya. Lo que se publica solo en la web se suma si vale la pena contarlo.
- **Un suceso nuevo que el equipo tenga que mirar decide si va al teléfono**: se suma a
  `EVENTOS_DEL_EQUIPO` en `apps/api/src/notificaciones-app/avisos-del-equipo.ts`, con su tipo (lo que
  cada persona prende o apaga), cuánto molesta, su canal, la pantalla del superadmin que abre y los
  roles que lo reciben (los que pueden abrir esa pantalla). Se dispara con
  `await NotificacionesEquipoService.avisar()`, que nunca tira. Cómo se escribe (título corto con qué
  pasó y con quién, cuerpo con el dato que falta) está junto a `AvisoAlEquipo`. Lo que escribió alguien va con
  `citar()` y la plata con `fmtPesos()`: así se tapan para quien eligió no verlos con el teléfono
  bloqueado. En «Notificaciones», al pie del menú del superadmin (`modules/superadmin/EsteTelefono.tsx`
  y `avisos/`), cada persona elige cuáles recibe y encuentra las que ya le llegaron. A quien abre la app
  sin tenerlas activadas se lo dice la web, una vez por día (`avisos/Invitacion.tsx`).

- **Resumen, Negocios (con la ficha) y Soporte también se ven con datos de ejemplo.** Apple y Google
  revisan la app con una cuenta de demostración (rol `REVISOR`): la API le niega todo salvo su
  propia sesión y la web le contesta esas tres secciones con negocios y consultas inventados
  (`apps/web/src/lib/platform/demo`). Si sumás un pedido a una de esas pantallas, sumale su
  respuesta ahí: `pnpm test` de `apps/web` avisa cuál falta. Una ruta nueva de la API nace cerrada
  para esa cuenta; no le pongas `@AbiertoAlRevisor()` salvo que sea de su propia sesión.

**Lo que quedó de cuando la app era también para los negocios** (hasta el 22/12/2026), para no
confundirse al leerlo: los `useEnApp()` de las pantallas de Tienda y Turnos que escondían una
invitación a pagar ya no hacen nada (esas pantallas no se abren en la app) y se pueden sacar al
tocar cada una; y en la API quedó sin uso el envío al celular de los negocios
(`NotificacionesAppService`, los `celular:` de `notifications.service.ts`, la tabla
`dispositivos_app`, `APP_MEMBER_REFRESH_DAYS`), que se limpia aparte. Lo que está en uso es
`NotificacionesEquipoService` y la tabla `dispositivos_equipo`.

La app no se despliega con nada de lo de más abajo: se compila con EAS y se publica en las tiendas
a mano (README, § Compilar y publicar). Lo de `apps/web` sí sale con el push a `main` de siempre.

## Commit y push: cómo llevar un cambio a producción (OBLIGATORIO)

Cuando alguien pida "hacé commit y pusheá", "subilo", "metelo en producción" o similar, el objetivo
es que quede **en producción**, no en un preview. Este orden, sin saltear pasos:

0. **Sesiones, antes de empezar.** Si el cambio toca `apps/api/`, `gcloud auth print-access-token`
   y `gh auth status`. Si gcloud pide reautenticarse, pedirle a la persona `gcloud auth login` **una
   sola vez, en una sola terminal**, y esperar el "You are now logged in as…": dos a la vez se
   pisan el puerto y fallan con "CSRF Warning! State not equal" (si se repite:
   `gcloud auth login --no-browser`). Descubrirlo al final frena la publicación con todo listo.
1. **Commitear en la rama de trabajo.** Antes, `git fetch origin` y, si `origin/main` avanzó,
   `git merge origin/main` y resolver conflictos. Typecheck (`tsc --noEmit` en `apps/web` y
   `apps/api`) y tests unitarios de la API si se tocó `apps/api`. **Una sola corrida completa
   sobre el commit final:** si ese mismo sha ya pasó (y el árbol está limpio), no se repite antes
   del push; se vuelve a correr solo si el código cambió, también por un merge de `origin/main`
   que trajo algo. Son unos 10 minutos cada vez, y después CI corre lo mismo.
2. **Migraciones (`apps/api/prisma/migrations/`): dos bases, dos aplicaciones.** Ahora, en la rama,
   en **dev** (`cd apps/api && pnpm exec prisma migrate deploy`) y probar ahí. La de producción, en
   el paso 4. Si es destructiva (borra o renombra), leer antes `DEPLOYMENT.md` § Rollback. Si el
   cambio toca algo que solo Postgres prueba (por ejemplo Orbi: acciones, cuota, historial),
   correr sus e2e contra dev (`DEPLOYMENT.md` § Correr los e2e contra dev; nunca contra producción).
3. **Se pushea SOLO `main`; la rama de trabajo NO.** Vercel construye cada commit una sola vez: si
   llega primero por la rama, queda como *Preview*, y cuando `main` avanza al mismo commit por
   fast-forward lo ignora y producción queda vieja.
   ```
   git checkout main && git merge --ff-only <rama> && git push origin main
   git checkout <rama>
   ```
   Pushear la rama solo si lo piden explícitamente (para un PR, por ejemplo). Si ya se pusheó antes
   que `main`: `git commit --allow-empty -m "chore: forzar deploy de producción"` en `main` y
   pushearlo. (Staging no tiene este problema: `staging.sh` no pushea nada.)
4. **Si se tocó `apps/api/src/` o `apps/api/prisma/`: la API, apenas se pushea, sin esperar a mano
   al CI.**
   - **Migraciones aditivas** (solo `CREATE TABLE`/`TYPE`/`INDEX`, `ADD COLUMN` que acepta null o
     tiene `DEFAULT`): aplicarlas ya, mientras corre el CI, con `./deploy/prisma-prod.sh migrate
     deploy` y confirmar con `migrate status`. La API vieja no las ve, así que no rompen nada
     aunque el CI falle. **Las destructivas** (borran, renombran, cambian un tipo, `NOT NULL` sin
     `DEFAULT`) esperan el CI verde y siguen `DEPLOYMENT.md` § Rollback (dos releases).
   - Enseguida, `cd apps/api && ./deploy/deploy.sh`: su preflight espera solo a que el CI de ese sha
     dé verde (hasta 15 minutos) y corta si da rojo, así que no hace falta esperarlo antes. Con
     esto la API sale casi junto con el frontend.
   - Verificar con `gcloud run services describe orbita-api --region southamerica-east1 --project
     orbita-api-corp` que la revisión nueva tenga el 100% del tráfico.
   - Si el storefront rompe sin un endpoint nuevo y ni esos minutos se toleran, la excepción es
     desplegar la API primero, desde `main` ya pusheado, con `DEPLOY_SIN_PREFLIGHT=1` (lo corre una
     persona; decirlo en el reporte).
5. **Verificar que el frontend fue a producción y que el CI quedó verde** (en paralelo con el paso
   4). "Vercel success" no alcanza (un preview también da success):
   ```
   gh api "repos/OrbitaCorp/Orbita/deployments?sha=<sha completo de main>" --jq '.[] | "\(.environment) \(.sha[0:5])"'
   gh api "repos/OrbitaCorp/Orbita/commits/<sha completo de main>/check-runs" --jq '.check_runs[] | "\(.name) \(.status) \(.conclusion)"'
   ```
   Tiene que decir `Production`, y `API — typecheck + tests` y `Web — typecheck` tienen que estar
   en `completed success` (`Web — lint (informativo)` puede fallar: no bloquea).
6. **Reportar:** sha en `main`, entorno del deployment de Vercel, CI, y si aplica la revisión de
   Cloud Run y si la migración quedó aplicada en **producción** (y en dev).

## El manual del panel es lo que sabe Orbi

Si tocás una pantalla del panel, actualizá su tema en
`apps/web/src/modules/ventas/panel/manual/contenido.ts` y regenerá con
`cd apps/web && pnpm manual:generar` (commiteando `apps/api/src/orbi/manual/manual.generated.ts`).
`pnpm test` de `apps/web` falla si el manual nombra un botón que no existe o si el artefacto quedó
viejo. Detalle en `.claude/rules/manual.md`.

## Módulos nuevos (Turnos, Alquileres, Gimnasio): qué no puede faltar en cada avance

Cada avance en un módulo deja, además del código: su entrada en Superadmin → Módulos → Auditoría,
el estilo del rubro al estándar, el cambio en el manual que lee Orbi (solo conocimiento, sin usar
Orbi: no pagamos IA por los módulos) y, al terminar el módulo, sus tutoriales como los de Tienda.
Cada responsable decide lo de su módulo; Ale, lo transversal (cobro online de la seña, WhatsApp,
recordatorios, Próximamente). El checklist completo: `.claude/rules/modulos.md`.

## Prospección y videos automatizados (Superadmin → Marketing)

Dos herramientas que usan **el Claude que paga cada persona** (sin clave de API) por **un solo
conector MCP** (`apps/api/src/marketing/prospeccion/mcp/`, `https://api.orbita.site/api/v1/mcp`):
la **prospección** de tiendas de Instagram (API de Meta, puntaje, análisis y borradores de mensaje)
y la **cola de videos** (reels generados en la PC de quien los pide, aprobados en el panel y
pasados como borrador a TikTok o Instagram). **Nada se envía ni se publica solo.** Qué son, costos
y controles: [`docs/marketing/FLUJO-PROSPECCION-Y-VIDEOS.md`](docs/marketing/FLUJO-PROSPECCION-Y-VIDEOS.md).
Deploy: `DEPLOYMENT.md` § Prospección y § Cola de videos. Si tocás esa API, el conector o las
pantallas, mantené el documento al día.

## Textos y temática de orbita.site (Superadmin → Sitio web)

Los textos de la portada (hero, encabezado de cada sección, preguntas frecuentes, cierre y SEO)
ya no están escritos en los componentes: los de fábrica viven en `apps/web/src/lib/sitio/defaults.ts`
y el equipo los pisa desde **Superadmin → Sitio web**, junto con la temática de cada fecha
(colores, efecto, adorno, anuncio), sus plantillas y su calendario. Lo publicado gana sobre lo de
fábrica campo por campo: si cambiás un texto en el código y no se ve, fijate si alguien lo editó
desde el superadmin. Una sección nueva de la portada se suma a `SECCIONES` en
`lib/sitio/tipos.ts` y a `SECCION` en `pages/index.tsx`. Publicar es de superadmin; a otra persona
se le habilita con el permiso «sitio» desde Superadmin → Admins (permisos por persona, sin cambiar el
rol). Detalle: `apps/api/src/sitio/README.md`.

Las temáticas de fábrica son tres: la original, **Navidad** y **Año Nuevo**, y las dos fiestas **no cambian
los colores de la marca** (la fecha va en el ambiente: efecto de fondo, esferas y estrellas, saludo y anuncio).
La portada lleva la temática entera; las demás páginas de `PaginaV2`, el anuncio y el efecto; la entrada, el
alta y recuperar la contraseña, solo el efecto (`RUTAS_CON_EFECTO_DEL_SITIO` en `_app.tsx`), y el panel de los
negocios, solo una tirita quieta en el encabezado (`design-system/temporada/DetalleDeTemporada.tsx`). Las tiendas
de los negocios no llevan nada. La tabla completa está en ese README, § Temáticas de fábrica.

## UI/UX: skill ui-ux-pro-max y MCP de shadcn/React Bits

Para **cualquier** tarea de diseño o UI/UX en `apps/web/` (pantallas, componentes, paletas,
tipografías, animaciones o layouts del panel, el storefront, las plantillas de home o la landing),
invocá primero la skill **`ui-ux-pro-max`**. Aplica a todo el equipo, no es una preferencia de una
sesión.

`.mcp.json` trae el servidor MCP `shadcn`, con el registro de **shadcn** y **React Bits**
(react-bits.dev, 171+ componentes animados: fondos, efectos de texto). En Claude Code está
disponible solo (pide aprobación la primera vez). Desde Cursor o VS Code:
`npx shadcn@latest mcp init --client <cursor|vscode>`. Usarlo antes de escribir desde cero
componentes visuales, sobre todo en la landing y las plantillas de home.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- El grafo (`graphify-out/`, ignorado por git) es local de cada máquina y se actualiza solo en cada
  commit con el hook de git de graphify. Una vez por máquina nueva: `graphify hook install` en la
  raíz del repo. Si un `graphify query` devuelve cosas que ya no existen, correr `graphify update .`.
