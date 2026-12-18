# Instrucciones permanentes para trabajar en apps/api/

## Deploy: Google Cloud Run — NO Railway

El backend de producción **ya no corre en Railway**, aunque el proyecto de Railway
("Orbita api") siga existiendo y todavía muestre deployments viejos — es un
resabio, no lo real. Desde el 2026-08-31 corre en **Google Cloud Run**
(proyecto GCP `orbita-api-corp`, región `southamerica-east1`, detrás de un
proxy de Firebase Hosting en `api.orbita.site`). No asumas Railway por default
ni propongas volver a él — si algo lo menciona (documentación vieja, un
`railway.json`, lo que sea), es una referencia desactualizada.

**Pushear a `main` despliega el frontend (Vercel) y, desde el 18/12/2026, también la API**
si está activado el deploy automático (`.github/workflows/deploy-api.yml`, variable del repo
`DEPLOY_API_AUTOMATICO=si`): cuando el CI de ese push da verde y cambió algo de `apps/api`,
GitHub corre `deploy.sh` con su preflight. No usa ningún servicio nuevo con costo: GitHub
Actions ya corría el CI y el build sigue siendo el mismo Cloud Build. **Con el automático
apagado, o si su run falló, la API se despliega a mano** como siempre:

```bash
cd apps/api
./deploy/deploy.sh
```

**Se despliega SOLO lo que ya está en `main` con CI verde** (hallazgo
`deploy-manual` de la auditoría interna, 10/09): el orden es commit → push de
`main` → CI verde (`.github/workflows/ci.yml`) → `deploy.sh`, nunca al revés.
El script lo hace cumplir con un preflight antes del build: árbol de git
limpio, HEAD contenido en `origin/main`, los check runs de CI del sha en `success`
(espera hasta 15 min si siguen corriendo), `prisma migrate status` sin pendientes
**contra la base de producción** y `pnpm typecheck` + `pnpm test` (~10 minutos,
avisá que está corriendo) — estos dos se omiten si CI ya está en verde, y solo
corren acá si no hay `gh` logueado o con `DEPLOY_TESTS_LOCALES=1`. Si algo falla corta con exit 1 sin
buildear nada. `DEPLOY_SOLO_PREFLIGHT=1` corre solo el preflight;
`DEPLOY_SIN_PREFLIGHT=1` es el escape para emergencias y pide confirmación por
teclado, así que lo corre una persona, no un agente. Detalle en
`DEPLOYMENT.md` § Deploy y en el `CLAUDE.md` de la raíz, § Commit y push.

### Dos bases: el `.env` local es DEV, no producción

Desde el 2026-09-20 el `.env` local de `apps/api` apunta a la base de **desarrollo**
(Supabase `hhaqlzrcskmwnvhgydon`). Producción es otro proyecto ("Orbita Produccion",
`dgergykdihtvsglfumsb`) al que solo llega Cloud Run, con `DATABASE_URL` / `DIRECT_URL` de
Secret Manager. Consecuencias para el trabajo diario:

- `pnpm exec prisma migrate deploy` y `pnpm seed` sin más tocan **dev**. Sirven para probar.
- Para producción se usa `./deploy/prisma-prod.sh migrate deploy` (y `migrate status` para
  confirmar). El script lee las URLs de Secret Manager, se niega si no son las de producción
  y no las escribe ni las imprime. `deploy.sh` usa el mismo script en su preflight (d).
- Una migración nueva se aplica en dev al escribirla, y en producción recién con el cambio ya
  en `main` con CI verde, justo antes de `deploy.sh`. Secuencia completa en el `CLAUDE.md` de
  la raíz, § Commit y push, pasos 2 y 5.
- Nunca leer ni pegar en el chat el valor de esas URLs: alcanza con que el script las use.

Necesita `gcloud` CLI autenticado (`gcloud auth login`, cuenta `@orbita-corp.com`)
con permisos sobre `orbita-api-corp` — ver **`apps/api/DEPLOYMENT.md`** para el
runbook completo (arquitectura, accesos, secrets, logs, rollback, troubleshooting
de problemas ya resueltos). Leerlo ANTES de tocar algo de infra/deploy — ya
tiene documentados varios errores encontrados y cómo se resolvieron, no hace
falta repetir esa pelea.

Al terminar cualquier tarea que haya tocado `apps/api/src/` o `apps/api/prisma/`:
no des la tarea por "lista en prod" solo porque el push a GitHub salió bien. Con el
automático activado, confirmá que el run "Deploy API" de ese commit terminó en verde
(`gh api "repos/OrbitaCorp/Orbita/actions/workflows/deploy-api.yml/runs?per_page=3"`); si está
apagado o falló, avisá que **todavía no está en producción** hasta que alguien corra `deploy.sh`.

### Desplegar solo, sin que te lo pidan (default) — salvo que el desarrollador diga lo contrario

**Con el deploy automático activado, esta sección no aplica:** no corras `deploy.sh`
además del automático (se pisarían). Con el automático apagado:

**Por defecto, desplegá el backend vos mismo al terminar cada tarea o cambio que
haya tocado `apps/api/src/` o `apps/api/prisma/`** (corré `deploy/deploy.sh`),
sin esperar a que el desarrollador lo pida explícitamente — mismo criterio que
"commit y push al finalizar" para el frontend. "Al terminar" quiere decir
**después** de que el commit quedó en `main` y CI dio verde: si lo corrés
antes, el preflight lo rechaza. Con ese orden el frontend sale en Vercel unos
minutos antes que la API; si el cambio del frontend necesita un endpoint
nuevo, corré `deploy.sh` apenas CI termine (ver el trade-off y la excepción
`DEPLOY_SIN_PREFLIGHT=1` en el `CLAUDE.md` de la raíz).

Esto es el default porque así trabaja Mateo (el uso más común de este repo con
Claude Code): termina una tareita, la quiere ver desplegada de una, y sigue con
la siguiente. Pero **no todo el equipo labura igual** — hay quien prefiere
encadenar varias tareas y desplegar recién al final de todas, para no generar
un deploy por cada cambio chico. Ese es el "salvo que el desarrollador diga lo
contrario" de la regla:

- Si quien te está pidiendo las tareas **no dijo nada sobre el timing del
  deploy**, asumí el default: desplegá al terminar cada una.
- Si en algún momento de la conversación te pidió explícitamente **no
  desplegar todavía** ("seguí con la próxima, después despliego yo",
  "encadená estas 3 y recién ahí desplegás", etc.), respetá eso para el resto
  de esa sesión: hacé el trabajo, avisá que quedó pusheado a `main` pero
  pendiente de deploy, y no corras `deploy.sh` hasta que te lo pida o hasta
  que la tanda de tareas que mencionó esté completa.
- Ante la duda genuina (primera tarea de la sesión, no quedó claro qué
  prefiere esa persona), preguntá una vez con AskUserQuestion en vez de
  asumir — la preferencia suele mantenerse para el resto de la sesión, así
  que no hace falta repreguntar en cada tarea siguiente.

## Documentar pendientes en Jira (ya NO en PENDIENTES.md)

**Cambio de flujo (2026-08-04):** este proyecto dejó de usar `apps/api/PENDIENTES.md` como
registro vivo. El archivo se conserva como **archivo histórico** (todo lo escrito antes de esta
fecha sigue ahí, no se borra ni se migra) pero no se agregan entradas nuevas. De acá en adelante,
todo lo que antes iba a PENDIENTES.md se postea como **comentario en el ticket de Jira**
relacionado con la tarea que se está haciendo — así lo ve todo el equipo, no solo quien lee el
repo.

Es responsabilidad de Claude Code hacer esto al final de CADA tarea que realice en este backend,
sin que el usuario tenga que pedirlo explícitamente.

### Qué se comenta en Jira

Mismos criterios que antes tenía PENDIENTES.md — solo cambia el destino:

- **Decisiones tomadas sin especificación clara** — cualquier vez que el contrato de API, el
  modelo de datos, o el usuario no especificaron algo con precisión y hubo que decidir un
  criterio propio para poder avanzar.
- **Conflictos detectados** — casos donde dos documentos (contrato, modelo de datos, código
  existente) se contradicen entre sí.
- **Funcionalidad a medio construir** — endpoints que quedaron como stub porque dependen de
  un módulo que todavía no existe, o que se pospusieron deliberadamente.
- **Deuda técnica identificada** — atajos tomados conscientemente por velocidad, que deberían
  revisarse antes de producción (ej: falta de rate limiting, validaciones laxas, seguridad
  floja en algún flujo).
- **Bugs de infraestructura encontrados y corregidos** — para que quede registro de qué se
  rompió y cómo se arregló, en caso de que reaparezca en otro contexto.
- **Preguntas abiertas para el equipo** — cosas que technically funcionan pero donde el
  criterio de negocio no está claro y alguien (CTO/CEO/CPO) debería confirmar.

### Qué NO se comenta

- Confirmaciones de que algo quedó bien implementado y verificado (eso va en el resumen de
  la tarea al usuario, no en Jira).
- Detalles de implementación que no requieren decisión de nadie.

### Dónde postear

1. **Si la tarea tiene un ticket relacionado** (el más común — venís trabajando sobre un
   RBT-XXX, o el usuario lo mencionó): postealo como comentario en ESE ticket
   (`addCommentToJiraIssue`), con `addWorklogToJiraIssue` si además aplica registrar el trabajo.
2. **Si no hay ticket relacionado** (encontraste algo suelto, sin tarea asociada): creá un
   ticket chico en el proyecto RBT (`createJiraIssue`, tipo Tarea, sin asignar salvo que sea
   obvio a quién corresponde) y comentá el detalle ahí. No lo dejes flotando sin ticket.
3. Buscá el ticket exacto con `searchJiraIssuesUsingJql` (por key si la sabés, o por texto) antes
   de comentar — no asumas el id.

### Formato del comentario

Mismo criterio que las entradas viejas de PENDIENTES.md: fecha, descripción del problema o
decisión, y estado (`ABIERTO` | `RESUELTO — [cómo]` | `DIFERIDO — [hasta cuándo/qué condición]`).

```
[2026-08-04] Rol mínimo para operaciones de sucursal
Estado: RESUELTO (2026-08-04)
El contrato decía owner/admin para POST/PUT/DELETE /branches. Se decidió owner únicamente
por ser operación estructural (afecta stock/caja/reportes de todo el negocio). CONTRATO_API.md
corregido en consecuencia.
```

## Tests: cómo están configurados para no comerse la RAM (14/12/2026)

Hasta el 14/12, los tests unitarios de la API usaban **19 GB de RAM y 88 s**: jest abría un proceso por
núcleo (31 en una notebook de 32) y cada uno chequeaba los tipos de todo el proyecto por su cuenta.
Ahora usan **3,4 GB y 31 s** con los mismos tests (317 suites, 4545 tests). Los de la web bajaron de
2,7 GB a 1 GB (11 s). Commit `cc4816aa`. Cómo quedó, y qué no hay que deshacer:

- **`pnpm test` = `tsc --noEmit` + `jest-unit` + `jest-src`.** El typecheck va primero y una sola vez,
  completo (src y test). Si hay un error de tipos, `pnpm test` falla igual que antes (exit 2). CI y
  `deploy.sh` corren además su propio typecheck.
- **jest usa `test/tsconfig.jest.json`**, que es el tsconfig de la API con `isolatedModules`: ts-jest
  pasa cada archivo a JS sin rearmar el programa de TypeScript en cada proceso. Por eso **correr jest a
  mano (`pnpm test:unit`, `pnpm exec jest --config …`) NO chequea tipos**: para eso está `pnpm typecheck`.
- **Tope de 4 procesos**, en `test/jest-unit.json`, `test/jest-src.json` y `apps/web/vitest.config.mts`
  (`maxWorkers: 4`). Con más procesos no termina mucho antes y la RAM se multiplica. En CI (4 núcleos)
  no cambia nada. En una máquina con poca RAM se puede bajar a mano con `--maxWorkers=2`, como piden
  los planes de `docs/superpowers/plans/`.
- **No sacar ni el tope ni el `tsc` previo, ni volver a quitar `isolatedModules`.** Si un test necesita
  chequear tipos de verdad, eso lo cubre el `tsc --noEmit` de `pnpm test`.
- **Los e2e (`test:e2e`) no cambiaron:** siguen con `--runInBand` contra la base de dev.

## Regla de trabajo

Al terminar CUALQUIER tarea en apps/api/ (implementar un módulo, corregir un bug, tomar una
decisión no especificada), antes de dar la tarea por finalizada:

1. Revisá si generaste algo que corresponda comentar en Jira según los criterios de arriba.
2. Si sí, encontrá (o creá) el ticket correspondiente y posteá el comentario con el formato de
   arriba.
3. Mencioná en tu resumen final qué ticket comentaste (o creaste) y qué anotaste ahí.

Si una tarea no genera ningún pendiente ni decisión no especificada, no hace falta comentar nada
en Jira — no generes comentarios artificiales solo para tener actividad.

# Órbita — contexto del proyecto

## Arquitectura / decisiones técnicas

### Auth: NO usa Supabase Auth

El proyecto **ya no usa Supabase Auth**, a pesar de que documentación vieja (incluyendo
descripciones de tareas en Jira) todavía lo mencione. La autenticación es propia:

- Contraseñas hasheadas con **argon2id**.
- **JWT firmado con clave propia (HS256)** — no tokens de Supabase.
- Tablas propias en Prisma: `refresh_tokens` y `password_reset_tokens`.
- Cada negocio (`businessId`) tiene sus propias credenciales **completamente aisladas**: el
  mismo email puede existir como `member` en un negocio y `customer` en otro, con
  contraseñas independientes entre sí.

Ver [`apps/api/src/auth/auth.service.ts`](apps/api/src/auth/auth.service.ts) y
[`apps/api/src/common/guards/auth.guard.ts`](apps/api/src/common/guards/auth.guard.ts) como
fuente de verdad del flujo actual. No asumas Supabase Auth por default ni propongas volver a
él — si una tarea o documento lo menciona, es una referencia desactualizada.

**Migración 100% completa (2026-07-20):** no quedan resabios de la coexistencia con Supabase
Auth. La columna `authUserId` (que se había conservado temporalmente en `Member`, `Customer` y
`PlatformAdmin` tras la migración inicial del 2026-07-18) fue eliminada del schema, del tipo
`AuthContext` y de `AuthGuard` — ver `PENDIENTES.md` § Fase 1 — Auth para el detalle.

### Google OAuth (RBT-287)

Login/registro con Google, además del propio (email+password). Mismo esquema de auth que el
resto — sin Passport, sin tokens de Google en el JWT propio. `google-auth-library` (oficial de
Google) hace el intercambio de `code` y la verificación del `id_token`; todo lo demás (state
firmado, resolución de negocio, vinculación de cuentas, emisión de sesión) es código propio.

- **Campo de vínculo:** `googleId` en `Member`/`Customer`, `@@unique([businessId, googleId])`
  — mismo criterio de aislamiento que `email`. Storefront resuelve siempre contra `customer` de
  ESE `businessId`; apex resuelve siempre contra `member` global y **nunca** crea negocio.
- **Vincula, nunca duplica**, en ambas direcciones (ver
  [`auth.service.ts`](apps/api/src/auth/auth.service.ts) `googleLoginStorefront()`/
  `googleLoginApex()` y `register()` — el segundo caso no necesitó código nuevo, ver
  `PENDIENTES.md` § RBT-287).
- **El JWT nunca viaja en una URL:** `/auth/google/callback` intercambia un código de un solo
  uso (60s, en Postgres — ver `google-oauth-exchange.store.ts`) que el BFF de Next.js
  (`pages/api/auth/google/exchange.ts`) canjea servidor-a-servidor por la sesión real.
- Ver [`apps/api/src/auth/google-auth.service.ts`](apps/api/src/auth/google-auth.service.ts),
  [`google-auth.controller.ts`](apps/api/src/auth/google-auth.controller.ts) y
  `test/google-auth.e2e-spec.ts` como fuente de verdad del flujo y su cobertura.
