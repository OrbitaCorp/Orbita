# Órbita — app de iOS y Android

La app de Órbita para quien administra un negocio: se abre, se pone el email y la contraseña, y
cada uno cae en su panel. Hoy ese panel es el de Tienda; cuando Turnos, Alquileres y Gimnasio
tengan el suyo en producción, la misma app los abre sin tocar nada acá.

> **Estado (07/12/2026): probada en emuladores de Android 15, teléfono y tablet, con las
> notificaciones incluidas. Falta un teléfono de verdad, todo lo de iPhone y las cuentas para
> que las notificaciones salgan de verdad.** Compila, pasa sus pruebas automáticas y se recorrió
> entera en un emulador de teléfono (1080×2400) y uno de tablet (2560×1600), contra la web y la
> API locales, con una cuenta de prueba de cada rubro. Lo que apareció en esas pruebas está
> arreglado. Las notificaciones se probaron de punta a punta con un servidor que hace de Expo
> en la computadora: para que lleguen a un teléfono real faltan el proyecto de Expo, Firebase y
> la cuenta de Apple ([Notificaciones](#notificaciones)). Falta abrirla en un Android físico, en
> Android 16, en un iPhone y en un iPad (no hay Mac). El detalle está en
> [Qué se probó y qué falta](#qué-se-probó-y-qué-falta).

## Qué es y qué no es

Es **un armazón nativo que muestra el panel web adentro**, con lo que un navegador no da
alrededor: pantalla de carga propia, aviso de sin conexión, botón atrás de Android, descargas,
impresión, barra de estado del color de la pantalla, y reglas sobre qué se abre adentro y qué no.

No es el panel reescrito en nativo. El panel ya existe, ya está pensado para celular
(`apps/web/src/styles/globals.css`, estándar de celular) y cambia todas las semanas: reescribirlo
serían meses, y después habría que hacer cada pantalla dos veces. Con este armado, lo que se
publica en la web aparece en la app sin sacar una versión nueva, y sirve para todos los rubros
desde el primer día.

## Decisiones tomadas (y por qué)

| Decisión | Por qué |
|---|---|
| **Expo (React Native)**, no Capacitor ni Flutter | El equipo escribe React y TypeScript. Expo compila la app de iOS en la nube (EAS), así que no hace falta una Mac; y con Expo Go se prueba en un teléfono escaneando un QR, sin Android Studio ni Xcode. Deja abierta la puerta a sumar pantallas nativas de a una. |
| **El panel va en una vista web**, no se reescribe | Lo de arriba: una sola base de código para la web y la app, y todos los rubros de entrada. |
| **La sesión es la de la web** (cookie httpOnly de refresh). La app no guarda contraseñas ni tokens | El token de refresh es de un solo uso y el servidor castiga el reuso cerrando todas las sesiones (`auth.service.ts`, `refresh()`). Dos copias del mismo token (una en la app, otra en la vista web) terminan en eso. Con un solo dueño de la sesión, no puede pasar. |
| **El login es una pantalla de la web hecha para la app** (`orbita.site/app`), no un formulario nativo | Mismo motivo: el login lo hace quien es dueño de la sesión. Además no duplica la lógica (cuenta bloqueada, demasiados intentos, segundo paso del equipo de Órbita). |
| **A dónde va cada uno lo decide la web** (`lib/app/destino.ts` + `lib/reservas/destinoPanel.ts`) | La regla de rubros vive en un solo lugar. Un rubro nuevo se suma ahí y la app lo sigue sola. |
| **La web sabe que está en la app por el User-Agent** (`OrbitaApp/<versión> (<plataforma>)`) | Viaja desde el primer pedido, sirve en el servidor y en el cliente. |
| **Dentro de la app no se vende nada** (plan, Avanzado, dominios) ni se crea la cuenta | Las tiendas de apps no permiten cobrar un servicio digital adentro de una app por fuera de su sistema de pagos (que se queda con el 15–30%), ni invitar a pagarlo afuera. La app es de quien ya tiene cuenta. |
| **Todo lo que no es el panel se abre afuera** (navegador de la app o la app que corresponda) | Lo que se ve adentro tiene que ser Órbita y nada más. Mercado Pago, además, recomienda abrir sus pantallas en el navegador del teléfono y no dentro de una vista web. |
| **La sesión del panel dura 60 días adentro de la app** (7 en el navegador) | Decisión de Ale (07/12). Quien abre la app cada dos semanas no tiene que volver a poner la contraseña. Vale para dueños y equipo y, desde el 21/12, para el equipo de Órbita (`APP_MEMBER_REFRESH_DAYS` y `APP_PLATFORM_ADMIN_REFRESH_DAYS` en `auth.service.ts`); el cliente de una tienda sigue como estaba. |
| **El equipo de Órbita entra con lo que desbloquea su teléfono** (huella, cara, patrón o PIN), no con el código que llega por mail | Pedido de Ale (21/12). El email, la contraseña y el código se piden una vez por teléfono; después, cada vez que se abre la app (y al volver tras más de un minuto afuera) se pide el bloqueo del teléfono, y hasta pasarlo la app tapa todo. La app sigue sin guardar contraseñas ni tokens: tapa la vista web, no reemplaza a la sesión. Detalle en [El bloqueo](#el-bloqueo-el-equipo-de-órbita). |
| **Las notificaciones las manda la API por el servicio de Expo**, y el teléfono queda atado a la sesión del panel | Un solo pedido HTTP llega a Apple y a Google, sin escribir nada nativo y gratis. Atado a la sesión: al cerrarla, revocarla o vencer, ese teléfono deja de recibir. Detalle en [Notificaciones](#notificaciones). |
| **Adentro de la app, lo decorativo no se mueve sin parar** (el satélite del logo, Orbi, el cielo de estrellas) | Una animación que no termina hace que el teléfono redibuje la pantalla todo el tiempo: es batería. En la web del navegador siguen como siempre. Lo apaga la web con `useEnApp()`. |
| **Identificador `site.orbita.app`**, nombre "Órbita", esquema `orbita://` | Es el nombre único de la app en las dos tiendas (el "paquete" en Android, el "bundle" en iOS): dominio al revés, como es costumbre. Se ve en el link de Google Play. **No se puede cambiar después de publicar**: confirmarlo antes. |
| **pnpm con `node_modules` plano** (`pnpm-workspace.yaml`) | El repo usa pnpm con un lockfile por app. Metro necesita el árbol plano. |

## Cómo se prueba

Hace falta Node y pnpm (los mismos del resto del repo). La primera vez: `cd apps/mobile && pnpm install`.

### 1. En tu teléfono, contra producción (lo más rápido)

1. Instalá **Expo Go** en el teléfono (App Store o Google Play).
2. `cd apps/mobile && pnpm start`
3. Escaneá el QR que aparece: con la cámara en iPhone, desde Expo Go en Android. La computadora
   y el teléfono tienen que estar en el mismo wifi.

Sin ningún archivo `.env.local`, la app apunta a `https://www.orbita.site`. Mientras la web
publicada no tenga `/app` (o sea, hasta que se suba lo de `apps/web` de este mismo cambio), la
app se da cuenta sola y entra por el login común (`/login`): anda, pero se ve el login de la web
tal cual, con su botón de Google, que dentro de la app no sirve.

### 2. En Android, contra la web y la API de tu computadora

Para ver la entrada nueva (`/app`) y los cambios de la web sin subir nada:

1. Levantá la API (`apps/api`, puerto 3000) y la web (`apps/web`, puerto 3001) como siempre.
2. Conectá un Android por cable (con depuración USB) o abrí un emulador, y corré:
   `adb reverse tcp:3001 tcp:3001 && adb reverse tcp:3000 tcp:3000`
   Con eso el `localhost` del teléfono es el de la computadora.
3. Copiá `.env.example` a `.env.local` y dejá el bloque "Local".
4. `pnpm start` y abrí el proyecto en Expo Go (tecla `a` si es un emulador).

En iPhone esto no anda (no hay `adb reverse`): para iPhone, staging o producción.

### 3. Contra staging

`.env.local` con el bloque "Staging" de `.env.example`. Antes hay que subir la web a staging
(`apps/api/DEPLOYMENT.md` § Staging).

### 4. La app compilada, en un emulador, con subdominios (lo más parecido a la app real)

Expo Go no trae el módulo de cookies, ni el ícono, ni la imagen de arranque, ni los permisos de
la app. Para probar la app de verdad sin pasar por EAS se compila acá. Es lo que se usó para la
revisión del 06/12/2026 (Windows 11, sin Mac).

**Qué hace falta instalado:** el SDK de Android con un emulador, JDK 17, y el NDK
`27.1.12297006` (lo pide React Native 0.88; Gradle lo baja solo si no está, son unos 2,5 GB).

**Compilar** (desde `apps/mobile`, en Git Bash):

```bash
export ANDROID_HOME="C:/Users/<vos>/AppData/Local/Android/Sdk"
export EXPO_PUBLIC_ORBITA_WEB="http://www.orbita.local:3001"   # la web local, con subdominios
export EXPO_PUBLIC_ORBITA_API="http://localhost:3000"
export EXPO_PUBLIC_ORBITA_DEPURAR=1                            # deja inspeccionar la página (chrome://inspect)
CI=1 npx expo prebuild --platform android --no-install          # genera android/ (no se versiona)
cd android && NODE_ENV=production ./gradlew.bat :app:assembleRelease -PreactNativeArchitectures=x86_64
# → android/app/build/outputs/apk/release/app-release.apk
```

`expo prebuild` cambia los scripts `android` e `ios` de `package.json`: deshacer ese cambio.
Como la web va por http, `app.config.js` habilita el tráfico sin cifrar solo en ese build.

**En Windows, dos cosas que si no rompen el build:**

- Windows suele tener las rutas largas deshabilitadas y el Ninja que trae el SDK no las maneja.
  En `gradle.properties` del usuario (`%USERPROFILE%\.gradle\`, o el `GRADLE_USER_HOME` que uses)
  va `expo.android.cmakeObjectPathMax=0`: Expo sube ese tope a 1024 y con eso CMake deja de
  acortar los nombres de los objetos.
- Ninja lanza un compilador de C++ por núcleo. En una máquina con muchos núcleos y poca memoria
  libre conviene limitarlo con un script en `init.d` de Gradle que agregue
  `-DCMAKE_JOB_POOLS=compilar=4;enlazar=1 -DCMAKE_JOB_POOL_COMPILE=compilar -DCMAKE_JOB_POOL_LINK=enlazar`
  a los argumentos de CMake.

**Correrla con subdominios** (`<negocio>.orbita.local:3001`, que es como anda en producción):

1. La API como siempre, y la web con `NEXT_PUBLIC_ROOT_DOMAIN=orbita.local pnpm dev` (con
   `next dev`, no con el build de producción: ese pone la cookie como `Secure` y por http no se guarda).
2. Un emulador con una imagen **Google APIs** (no Google Play): son las que dejan pasarle
   opciones a la vista web. La que anduvo es `system-images;android-35-ext15;google_apis;x86_64`
   (Android 15), con `-gpu swiftshader_indirect` y 3 GB de memoria; ver las notas de abajo antes
   de elegir otra. Así el emulador resuelve `*.orbita.local` contra la computadora sin
   tocar ningún archivo `hosts`:
   ```bash
   adb shell "echo 'webview --host-resolver-rules=\"MAP *.orbita.local 127.0.0.1, MAP orbita.local 127.0.0.1\"' > /data/local/tmp/webview-command-line"
   adb reverse tcp:3001 tcp:3001 && adb reverse tcp:3000 tcp:3000
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```
3. Negocios de prueba, uno por rubro: los scripts de `apps/api` (`pnpm seed:turnos-prueba`,
   `pnpm seed:alquileres-prueba`, `scripts/gimnasio-de-prueba.ts`). Solo corren contra la base de desarrollo.

**Notas del emulador** (de las pruebas del 07/12/2026, en Windows 11 con 16 GB):

- **La imagen de páginas de 16 KB (`google_apis_ps16k`) no sirve para probar:** su vista web
  (Chrome 124) se cae sola cada 2 a 10 minutos (`SIGTRAP` en el hilo `MemoryInfra`), también sin
  nadie inspeccionando la página. Con la imagen de 4 KB y la misma vista web, la misma app no se
  cayó ni una vez en 19 minutos de toques al azar (`adb shell monkey`). No es de la app.
- **Con la GPU simulada aparece algún "no responde"** cuando se la exige (2 en 8 minutos de toques
  al azar): el hilo principal espera que la vista web termine de dibujar con una GPU que es
  software. En la pila no hay código de la app. Un teléfono con GPU no lo tiene.
- **Las imágenes Google APIs son de depuración (`userdebug`):** ahí la vista web de cualquier app
  se puede inspeccionar, compilada con `EXPO_PUBLIC_ORBITA_DEPURAR` o sin ella. En un teléfono de
  verdad, solo con esa variable.
- **Con `next dev`, la primera visita a cada pantalla compila la página:** en el emulador un panel
  tarda hasta 20 segundos la primera vez. No es la velocidad que va a tener la app.
- **Memoria:** el emulador ocupa unos 4,5 GB. Compilar con él prendido no entró en 16 GB (con la
  web, la API y Gradle): se compila con el emulador apagado. Con `--rerun` en la tarea del
  JavaScript (`:app:createBundleReleaseJsAndAssets --rerun :app:assembleRelease`), recompilar
  solo el JavaScript tarda menos de un minuto.
- **El emulador 37.3.10 se cae con la GPU simulada** (`-gpu swiftshader_indirect`, salida 139) si
  no se le apaga Vulkan: arrancarlo con `-feature -Vulkan`. Aun así se cerró solo dos veces en una
  tarde, sin dejar error; se lo vuelve a levantar y la app sigue con su sesión.
- **Abrir la app con el intent del ícono** (`am start -a android.intent.action.MAIN -c
  android.intent.category.LAUNCHER -n site.orbita.app/.MainActivity`). Si se la abre solo por el
  nombre de la pantalla, atrás la cierra en vez de mandarla al fondo y parece una falla de la app.
- **Para saber si la app redibuja sin necesidad:** `adb shell dumpsys gfxinfo site.orbita.app`
  dos veces con unos segundos en el medio, mirando "Total frames rendered". Con el panel quieto
  no tiene que subir. Así se encontró lo de las animaciones que no terminan
  ([Qué se probó](#qué-se-probó-y-qué-falta)).

### 5. Probar las notificaciones sin cuenta de Expo ni Firebase

Las notificaciones de verdad necesitan cuentas que todavía no existen
([Notificaciones](#notificaciones)). Todo lo demás se prueba en un emulador con un servidor
que hace de Expo en la computadora:

1. `node scripts/expo-de-prueba.cjs` (desde `apps/mobile`, puerto 3999). Responde como Expo y
   guarda lo que recibe; `GET /prueba/registro` muestra todo lo que mandó la API.
2. La API local con `EXPO_PUSH_API=http://localhost:3999`.
3. La app compilada como en el punto 4, sumando
   `EXPO_PUBLIC_ORBITA_PUSH_PRUEBA="http://localhost:3999"` y
   `adb reverse tcp:3999 tcp:3999`. Esa app usa un token de mentira, busca cada 2 segundos lo
   que le llegó y lo muestra como una notificación del sistema, con el mismo título, texto,
   datos y canal. La variable solo vale contra una web por http: contra la web de verdad no
   hace nada.

Con eso se prueba el recorrido entero: la invitación, el permiso, el registro del teléfono, que
cada evento llegue por su canal, que al tocarlo abra su pantalla y que al cerrar sesión deje de
llegar.

Lo que ese servidor no cubre es el camino de la app en el fondo o cerrada, donde en producción
la notificación la muestra Firebase y no la app. Para eso,
`bash scripts/tocar-aviso-de-firebase.sh <ruta> <negocio> [canal]` abre la app con el mismo
intent que arma Firebase al tocar su notificación.

### Pruebas automáticas

```
pnpm test        # 179 pruebas: navegación, mensajes, archivos, notificaciones, y el guion contra un DOM simulado
pnpm typecheck
pnpm doctor      # revisa versiones y configuración de Expo
```

Del lado de la web: `cd apps/web && pnpm exec vitest run src/lib/app` (55 pruebas, incluida la
pantalla de entrada dibujada en el servidor y la que cuida que no aparezcan invitaciones a pagar).
Del lado de la API: `test/unit/notificaciones-app*.unit-spec.ts` y `test/unit/sesion-app.unit-spec.ts`.

## Cómo está armada

```
App.tsx                      Arranque: imagen de inicio, límite de errores
src/Armazon.tsx              LA pantalla: la vista web y todo lo que la rodea
src/config/entorno.ts        Contra qué web corre (variables EXPO_PUBLIC_*)
src/navegacion/clasificar.ts Qué se abre adentro, qué afuera y qué vuelve a la entrada
src/navegacion/enlaces.ts    Links que abren la app en una pantalla (orbita://abrir?url=…)
src/puente/guion.ts          El script que la app corre adentro de cada página
src/puente/mensajes.ts       Lo que la página le dice a la app, validado
src/puente/acciones.ts       Descargar, imprimir y compartir con el teléfono
src/notificaciones/aviso.ts  Notificaciones: la lógica que se prueba sin teléfono (canales, a dónde lleva cada una, cuándo invitar)
src/notificaciones/telefono.ts     Lo que habla con el teléfono: permiso, canales, token de Expo, qué se tocó
src/notificaciones/useTelefono.ts  El uso: contarle a la página, abrir lo tocado, invitar a activarlas
src/bloqueo/regla.ts         El bloqueo: cuándo la app queda tapada (lógica que se prueba sin teléfono)
src/bloqueo/metodo.ts        Con qué se desbloquea cada teléfono y cómo se nombra (Face ID, tu huella, el patrón…)
src/bloqueo/useBloqueo.ts    El uso: el pedido del sistema, ir y volver del fondo, lo que se recuerda
src/bloqueo/guardado.ts      Lo único que la app recuerda entre aperturas: si la sesión era del equipo
src/pantallas/               Carga, sin conexión, error, la invitación a las notificaciones y el bloqueo (lo único nativo que se ve)
modules/orbita-nativo/       Módulo nativo de Android: guarda las cookies y manda la app al fondo con atrás
scripts/generar-iconos.cjs   Íconos e imagen de inicio a partir del logo oficial
scripts/expo-de-prueba.cjs   Hace de Expo en la computadora, para probar las notificaciones en un emulador
scripts/tocar-aviso-de-firebase.sh  Simula tocar una notificación con la app en el fondo o cerrada
```

### El recorrido

1. La app abre `orbita.site/app`. Si hay sesión, esa página va derecho al panel del negocio
   (`<negocio>.orbita.site/admin/…`, `/panel/turnos`, `/panel/alquileres`, `/panel/gimnasio`, o
   `/superadmin` para el equipo). Si no, muestra el formulario.
2. La pantalla de carga de la app se queda hasta que el panel se ve de verdad (el guion mira
   cuándo la web saca su propia carga). Se ve una sola carga, no tres seguidas.
3. Cada navegación pasa por `clasificar()`:
   - el panel, el superadmin, la entrada y las pantallas de cuenta → adentro;
   - `/login` (a donde manda la web cuando la sesión vence o se cierra), la portada, los planes,
     el alta → de vuelta a la entrada;
   - la tienda pública, los legales, Mercado Pago, cualquier otro sitio → el navegador de la app;
   - teléfono, mail, WhatsApp, Instagram, mapas → la app que corresponda;
   - el pago del plan de Órbita → no se abre.
4. Si algo falla, se ve una pantalla de la app y no la del navegador: "Sin conexión" o "No
   pudimos abrir Órbita", con Reintentar. Pasa cuando no hay internet, cuando la web no contesta
   o da error, cuando la página llega a medias (el documento sí, pero no sus scripts o sus
   estilos) y cuando la carga se traba (la página no se ve, le faltan archivos y pasan 15
   segundos sin que llegue ninguno; con una conexión lenta siguen llegando y no cuenta). Sin
   esto quedaba una pantalla en blanco para siempre. La app vuelve a intentar sola cuando vuelve
   internet y cuando la persona vuelve a la app; si la misma pantalla falla dos veces seguidas,
   Reintentar lleva al inicio del panel.
5. Si a los 15 segundos de abrir la página todavía no llegó nada de ella (la web no contesta pero
   tampoco corta), la carga sigue y encima aparece "Está tardando más de lo normal", con
   Reintentar. Si la página llega, el aviso se va solo. Antes, a los 15 segundos se mostraba la
   vista web vacía: una pantalla negra sin nada para tocar.

### El bloqueo (el equipo de Órbita)

El superadmin es el panel de todo Órbita, así que en el teléfono no queda abierto: con una sesión
del equipo, la app pide lo que ya desbloquea ese teléfono antes de mostrar nada.

- **Qué se pide.** Lo que la persona tenga configurado: Face ID o Touch ID en un iPhone; huella o
  cara en un Android; y si no cargó ninguna, el patrón, el PIN o la contraseña del teléfono. El
  cuadro es el del sistema (`expo-local-authentication`), con la clave del teléfono como respaldo
  si la huella no anda. La app no elige el método ni guarda nada de eso.
- **Cuándo.** Al abrir la app y al volver después de más de un minuto en segundo plano
  (`GRACIA_SEGUNDOS`). No se pide a quien acaba de entrar con su email, su contraseña y el código:
  ya demostró quién es. Tampoco al panel de un negocio.
- **La primera vez en cada teléfono** se entra como siempre (email, contraseña y el código que
  llega por mail) y la app avisa con qué se va a entrar la próxima. La sesión dura 60 días sin
  uso; mientras se use, no se vuelve a pedir el código.
- **Un teléfono sin bloqueo de pantalla** no tiene con qué cuidar la sesión: la pantalla de
  bloqueo lo explica, ofrece abrir los ajustes (Android) y la única forma de pasar es cerrar la
  sesión y entrar de nuevo con email, contraseña y código. Con eso alcanza para que nadie deje el
  superadmin abierto en un teléfono sin clave.
- **La salida.** "Entrar con email y contraseña", en la pantalla de bloqueo: la app le pide a la
  página que cierre la sesión y queda el formulario. Es también lo que usa quien no puede pasar
  la prueba (un lector roto) y no recuerda la clave del teléfono.
- **Cómo sabe la app de quién es la sesión.** Se lo dice la web (`lib/app/cuenta.ts`: "equipo" o
  "negocio") antes de que el panel se vea, y además cualquier dirección bajo `/superadmin` cuenta
  como del equipo. La app recuerda en un archivo si la última sesión era del equipo, para taparse
  desde el primer instante de la próxima apertura; si ese archivo falta, se tapa igual cuando
  avisa la web. Con la web de respaldo (`/login`, sin `/app`) el bloqueo no se usa: esa web no
  avisa ni sabe cerrar la sesión cuando se le pide.
- **Si se pierde el teléfono:** cambiar la contraseña desde la web cierra todas las demás
  sesiones de esa cuenta, también la del teléfono.

Lo que NO es: no es una contraseña nueva ni reemplaza a la sesión de la web. Quien copia la cookie
de la vista web de un teléfono desbloqueado y con depuración no pasa por acá; contra eso están el
vencimiento y la rotación del token, como siempre.

### El contrato con la web

La web no necesita a la app para nada; la app necesita esto de la web. **Si alguien cambia algo
de esta lista en `apps/web`, hay que mirar acá.**

| Qué | Dónde está en la web | Para qué lo usa la app |
|---|---|---|
| La página `/app` en el dominio raíz | `pages/app/index.tsx` | Es lo primero que abre. Si contesta 404, entra por `/login`. |
| Sesión vencida o cerrada → navegación a `/login` | `lib/auth/RequireAuth.tsx`, `layouts/components/Header.tsx`, `design-system/reservas/LayoutPanel.tsx` | La app la intercepta, vuelve a la entrada y borra de la cortina los avisos de esa cuenta. |
| Todo panel tiene **Cerrar sesión** en el menú de la cuenta | `layouts/components/Header.tsx` (Tienda), `design-system/reservas/LayoutPanel.tsx` (Turnos, Alquileres y Gimnasio; también cuando el panel no pudo cargar), `modules/superadmin/Shell.tsx` (al pie del menú) | En la app no hay barra de direcciones: sin ese botón no se puede salir ni cambiar de cuenta. |
| `/app?ir=<pantalla>&negocio=<subdominio>` lleva a esa pantalla del panel | `pages/app/index.tsx`, `lib/app/destino.ts` | Es lo que abre la app al tocar una notificación. Con sesión va a la pantalla; sin sesión pide la contraseña y después va. Si el aviso es de otro negocio, o la ruta no es del panel, va al inicio del panel de la sesión. |
| El teléfono se registra y se da de baja por la web | `pages/api/app/dispositivo.ts`, `pages/api/app/prueba.ts`, `pages/api/auth/logout.ts`, `lib/app/telefono.ts` | La app le cuenta a la página el permiso y el token (`window.__orbitaApp.notificaciones`); la página lo ata a su sesión. La app no llama a la API. |
| La página dice **de quién es la sesión**: del equipo de Órbita o de un negocio, y si la persona recién entró con su contraseña | `lib/app/cuenta.ts` (en `_app.tsx`, para todas las pantallas) y `pages/app/index.tsx` (la entrada, que es la única que puede decir "recién entró") | Con una del equipo, la app pide el bloqueo del teléfono antes de mostrar nada ([El bloqueo](#el-bloqueo-el-equipo-de-órbita)). Si la web dejara de avisar, la app igual se traba al ver `/superadmin`, pero un instante más tarde. |
| La página **cierra la sesión cuando la app se lo pide** (evento `orbitaapp:salir`) y vuelve a `/app` | `lib/app/cuenta.ts` | Es "Entrar con email y contraseña" de la pantalla de bloqueo. Sin esto, quien no puede pasar el bloqueo queda encerrado. |
| El superadmin vive bajo `/superadmin`, en el dominio raíz | `pages/superadmin` | Es la segunda señal de que la sesión es del equipo (`esDelEquipo` en `clasificar.ts`). Si se muda de ruta, hay que cambiarlo ahí. |
| Rutas del panel: `/admin`, `/panel`, `/superadmin` | `pages/admin`, `pages/panel`, `pages/superadmin` | Es lo que se abre adentro. **Una ruta de panel nueva con otro prefijo hay que sumarla a `RUTAS_DE_PANEL` en `clasificar.ts`**, o la app la manda al navegador. |
| La pantalla de carga de la web es una capa fija a pantalla completa con `z-index` ≥ 9999 | `components/PageLoader.tsx` | El guion la busca para saber cuándo la página ya se ve. Si cambia, la app igual muestra la página a los 10 segundos de que terminaron de llegar sus archivos. |
| Lo que se abre encima del panel tiene `role="dialog"` y se cierra con Escape: los cuadros de diálogo y el menú lateral del celular mientras está abierto | `design-system/components/Modal.tsx`, `ayuda/piezas.tsx`, `layouts/components/Sidebar.tsx`, `design-system/reservas/LayoutPanel.tsx`, `modules/superadmin/Shell.tsx` | El botón atrás de Android los cierra mandándole un Escape a la página. Si el cuadro no lo atiende, la app toca su X (un botón sin texto cuyo `aria-label` empieza con "Cerrar"). Sin `role="dialog"`, atrás no lo ve y sale de la pantalla. |
| Un desplegable (el menú de la cuenta, la campana de avisos) se anuncia en su botón con `aria-haspopup` y `aria-expanded="true"` mientras está abierto, y se cierra con Escape o tocando afuera | `layouts/components/Header.tsx`, `design-system/reservas/LayoutPanel.tsx` | Atrás lo cierra antes de dejar la pantalla: Escape y, si sigue abierto, un toque afuera. Un `aria-expanded` sin `aria-haspopup` (un acordeón) no se toca. |
| Lo que se abre encima del panel cambia el color de lo que se ve arriba y abajo de la página | (la página entera) | El guion vuelve a medir cuando aparece o se va un `role="dialog"` (o `aria-modal`, o un `<dialog>`), y la barra de estado se oscurece con el velo del cuadro. Un cuadro sin esas marcas deja la barra del color de antes. |
| Las descargas son un `<a download>` con una URL `blob:` | `PedidoLista.tsx`, reportes, `lib/reservas/ics.ts` | El guion las intercepta y abre el menú de compartir. |
| Los scripts y estilos de la página se sirven desde el mismo sitio (`/_next/static`, sin `assetPrefix`) | `next.config.ts` | Si alguno no llega mientras la página carga, el guion avisa (`falla`) y la app muestra su aviso en vez de una pantalla en blanco. Con los archivos en otro dominio ese aviso no saldría (el de la carga trabada sí: mira todos los archivos). |
| La foto de un producto se elige con un `<input type="file" accept="image/…">` común | `ProductoNuevo.tsx`, `SoporteAdjuntos.tsx`, `ImgUploader.tsx` y demás | Android ofrece "Cámara" o la galería; iOS, sacar una foto, la fototeca o un archivo. Sin `capture` en el input, porque con eso el teléfono abre solo la cámara. |
| La cookie de refresh es httpOnly y del dominio `.orbita.site` | `lib/auth/bff.ts` | La guarda la vista web. La app no la toca. |
| Avisos opcionales por `window.ReactNativeWebView.postMessage` | `lib/app/puente.ts` | Tres: la entrada avisa si muestra el formulario o se va al panel, cada pantalla dice de quién es la sesión, y Configuración → Notificaciones le pide a la app el estado del teléfono, el permiso o que abra los ajustes. |
| La web cambia de tema con una clase o un atributo de `<html>` o `<body>` (`dark`, `data-theme`) | El botón de tema de cada panel (`Header.tsx`, `LayoutPanel.tsx`) | El guion lo vigila y la barra de estado y la franja de abajo toman el color nuevo. En Android el guion corre antes de que exista `<html>`: espera a que aparezca. |

Del otro lado, lo que la web hace distinto cuando está en la app (`lib/app/enApp.ts`):

- `Suscripcion.tsx`: solo consulta (plan, estado, período, cancelar y reactivar). Sin selector
  de plan, sin Avanzado, sin pago.
- `Dominios.tsx`: se puede vincular un dominio propio; no se ofrece comprar uno.
- `SubscriptionStatusBanner.tsx` y el botón de cortesía del encabezado (`Header.tsx`): informan
  el estado, no invitan a pagar.
- **Avanzado** (`avanzado/Avanzado.tsx`, `queIncluye.tsx`): quien no tiene el paquete ve qué hace
  cada función, sin "Activar el paquete" ni la mención de que se paga aparte.
- **Descuentos → Oferta relámpago** (`TipoDescuentoSelector.tsx`, `ConfigOfertaRelampago.tsx`),
  **Producto nuevo** (`ProductoNuevo.tsx`, el cartel de "Conocer el paquete") y **Apariencia →
  plantillas premium** (`DemoPlantillaPremium.tsx`, "Ver planes"): sin el botón que lleva a pagar.
- **Manejar la tienda por WhatsApp** (`reportes/components/ManejaPorWhatsapp.tsx` en el Inicio y
  `whatsapp/SabiasQueAvanzado.tsx` desde la barra y Más): a quien no tiene el plan Avanzado, la
  tarjeta del Inicio no se le muestra y el cartel «¿Sabías que…?» cuenta qué es, sin "Ver plan
  Avanzado".
- **Turnos** (`turnos/admin/PanelTurnos.tsx`, `AvisoPlan.tsx`): los avisos de plan de Equipo,
  Espacios y Avanzado traen el precio y "Ver planes", así que no van; el de fin de la prueba
  avisa la fecha, sin precio ni botón.
- **El menú de la cuenta** (`components/cuenta/useEspacios.ts`): se puede pasar de un negocio a
  otro de la misma cuenta; "Crear otro espacio" no se ofrece (es el alta, que termina en un plan).
- **Configuración → Notificaciones** (`Notificaciones.tsx`): suma la tarjeta "Este teléfono", con
  el permiso de ese teléfono y "Probar en este teléfono". La columna Celular de la grilla se ve
  también en el navegador: lo que se elige ahí vale para todos los teléfonos del negocio.
- **Lo decorativo que se mueve sin parar queda quieto:** el satélite del logo
  (`design-system/components/OrbitaLogo.tsx`), Orbi en el menú (`components/orbi/pet/OrbiPet.tsx`,
  que igual hace su gesto al cambiar de sección y al tocarlo) y el cielo de estrellas de los
  paneles y de la entrada (`design-system/EscenaEspacial.tsx`, que se dibuja una vez). Con ellos
  andando, la app redibujaba la pantalla unas 57 veces por segundo con el panel quieto; sin
  ellos, ninguna. Una animación nueva que no termine nunca tiene que apagarse igual.

Una prueba cuida que no se sume otro sin darse cuenta: `lib/app/__tests__/invitacionesAPagar.test.ts`
falla si un archivo nuevo lleva a Configuración → Suscripción y no usa `useEnApp()` (o no está
anotado ahí como "solo informa", con su motivo).

## Notificaciones

"Entró un pedido", "te reservaron un turno", "un chat necesita respuesta": llegan al teléfono
aunque la app esté cerrada, y al tocarlas se abre esa pantalla del panel.

### Cómo funcionan

1. **La invitación.** Con el panel de un negocio a la vista y sin ningún cuadro de la página
   abierto, a los 6 segundos la app ofrece activarlas ("Enterate al instante"). Una sola vez por
   apertura. "Ahora no" la posterga una semana, y a la tercera no se ofrece más. Recién con
   "Activar notificaciones" aparece el pedido de permiso del sistema; decir que no ahí cuenta
   como un "Ahora no". Si el teléfono ya no deja preguntar (en Android, después de dos "no"),
   queda **Configuración → Notificaciones → Abrir los ajustes**.
2. **El registro.** Con el permiso, la app consigue su token de Expo y se lo cuenta a la página.
   La página lo ata a su sesión del panel (`/api/app/dispositivo` en la web, `POST
   /app/dispositivos` en la API, tabla `dispositivos_app`). Un teléfono recibe los avisos de un
   solo negocio a la vez: el de la sesión con la que está abierto.
3. **El envío.** El celular es un canal más del motor de avisos de la API
   (`NotificationsService.dispatch`), junto a la campana y el email. Qué evento va al celular lo
   elige el dueño en Configuración → Notificaciones (columna Celular); los que piden atender
   algo vienen prendidos. Lo recibe quien tenga la app con la sesión abierta, con la misma regla
   por rol que el email. Los avisos de Turnos, Alquileres y Gimnasio (reserva nueva, cancelada,
   reprogramada) salen por el mismo camino.
4. **Los canales de Android:** `pedidos`, `reservas` y `avisos`. Cada persona puede silenciar uno
   desde los ajustes del teléfono sin perder los otros. Los nombres no cambian nunca: Android no
   muestra un aviso que llega con un canal que la app no creó.
5. **Al tocarla** se abre `/app?ir=<pantalla>&negocio=<subdominio>` y la web decide: con sesión
   va a esa pantalla (y atrás vuelve a donde estaba); sin sesión pide la contraseña y después va.
6. **Al cerrar sesión** el teléfono se da de baja en el momento y sus avisos se borran de la
   cortina. Si la sesión se revoca (Sesiones activas, contraseña nueva) o vence, deja de recibir
   y se borra en el envío siguiente. Si la app se desinstala, Expo lo avisa y se borra.

La app no sabe de eventos ni de rubros: muestra lo que llega y abre la ruta que trae. Todo lo
que decide qué se manda y a dónde lleva está en `apps/api/src/notificaciones-app/avisos.ts`.

### Con la app en el fondo o cerrada (Android)

Ahí la notificación no la dibuja la app: la muestra el sistema, con lo que mandó Firebase. Dos
consecuencias:

- El ícono, el color y el canal salen de `app.json` (plugin `expo-notifications`) y del canal
  que nombra la API. Por eso el canal por defecto es `avisos`.
- **Varias juntas se agrupan solas.** Cuando se acumulan sin leer, Android las junta bajo una
  sola línea de Órbita. Tocar esa línea abre la app donde estaba y limpia el grupo; tocar una,
  después de desplegarlo, abre su pantalla. Es el comportamiento de Android para cualquier app. No se
  usa el agrupado propio de Expo (`threadId`) porque solo vale para las que dibuja la app, y
  separaría en dos pilas las que llegan con la app abierta de las que llegan con la app cerrada.

### Lo que falta para que salgan de verdad

No es código: son cuentas. Sin esto la app no ofrece activarlas (no tendría a dónde mandarlas).

1. **El proyecto de Expo.** `npx eas-cli@latest init`, una vez: escribe el `projectId` en
   `app.json`. Es lo que identifica a la app para el servicio de notificaciones.
2. **Android: Firebase.** Un proyecto de Firebase con una app Android de paquete
   `site.orbita.app`. Su `google-services.json` va en esta carpeta y se nombra en `app.json`
   (`android.googleServicesFile`); la clave de la cuenta de servicio (FCM V1) se carga en Expo
   con `eas credentials`. Firebase es gratis para esto.
3. **iPhone: la cuenta paga de Apple.** La clave de notificaciones la genera EAS en el primer
   build (`eas credentials`).
4. **La API en producción:** aplicar la migración `20261207120000_dispositivos_app` y
   desplegar. No hace falta ningún secreto nuevo; `EXPO_ACCESS_TOKEN` solo si se prende la
   seguridad reforzada en expo.dev (`apps/api/DEPLOYMENT.md` § Notificaciones de la app).
5. **Probarlo en un teléfono de verdad**, con la app en primer plano, en el fondo y cerrada.

Los pasos al día de cada uno: `https://docs.expo.dev/push-notifications/push-notifications-setup/`.

### Permisos

Las notificaciones suman el permiso de mostrarlas y nada más. `expo-notifications` trae de
arrastre una docena de permisos para poner un número sobre el ícono en teléfonos de cada marca:
están bloqueados en `app.json` (`android.blockedPermissions`), junto con el de cámara.
`expo-local-authentication` suma dos para pedir la huella o la cara (`USE_BIOMETRIC` y
`USE_FINGERPRINT`, el de los Android viejos); no se le pregunta nada a la persona por ellos. La
app compilada declara 12 permisos.

## Qué se probó y qué falta

**Cómo se probó (07/12/2026).** La app compilada en modo release (el APK de las tiendas, con el
módulo nativo; ver [§ 4 de Cómo se prueba](#cómo-se-prueba)), en un
emulador de teléfono (1080×2400) y uno de tablet (2560×1600) con Android 15, contra la web y la API
locales y la base de desarrollo. Una cuenta de prueba por rubro y una de empleado. Cada escena se
miró en capturas, y lo que se podía medir se midió (colores de los bordes, a qué app pasa el
teléfono, la dirección de la página, las sesiones en el servidor).

Funciona:

- [x] **Abrir:** una sola carga (la de la app) hasta que el panel se ve; con sesión va derecho al
      panel, sin ella al formulario.
- [x] **Entrar con cada rubro:** Tienda; Turnos; Canchas, Salones y Cabañas (`/panel/alquileres`);
      Gimnasio (`/panel/gimnasio`) y el empleado (al panel de Tienda). Contraseña incorrecta:
      avisa en el formulario.
- [x] **Teclado:** el campo enfocado queda a la vista en el teléfono y en la tablet; en la tablet
      acostada, también el botón "Ingresar".
- [x] **Barra de estado y franja de abajo** del color de la página, en tema claro y oscuro, al
      cambiar de tema desde el panel (Tienda y Turnos, ida y vuelta) y oscurecidas con un cuadro
      encima (tutorial, Novedades, menú lateral, cualquier cuadro que se agregue).
- [x] **Atrás:** cierra un cuadro, el menú lateral, el menú de la cuenta y la campana; vuelve una
      pantalla; en el inicio del panel manda la app al fondo y al volver sigue ahí, al instante.
      Con la página ocupada (Novedades animándose) espera su respuesta en vez de salir.
- [x] **Sesión:** cerrar sesión vuelve a la entrada y atrás no vuelve al panel, desde el panel de
      Tienda y desde los de Turnos y Gimnasio (también con el panel sin poder cargar); con la
      sesión vencida (sin cookies) vuelve a la entrada y se entra de nuevo; cerrada a la fuerza
      enseguida de entrar, al abrirla sigue adentro y el servidor no cierra las otras sesiones.
      La sesión de la app vence a los 60 días.
- [x] **Notificaciones** (con el servidor que hace de Expo, ver Cómo se prueba § 5):
      - la invitación espera a que se cierre Novedades y sale a los 6 segundos, nunca encima de
        un cuadro; en la tablet, centrada;
      - el permiso: concederlo registra el teléfono; negarlo dos veces deja "Abrir los ajustes",
        que abre los del teléfono, y al volver con el permiso dado se registra solo;
      - un pedido nuevo llega por el canal `pedidos`, un turno por `reservas` y el stock crítico
        por `avisos`; apagar "Celular" para un evento lo corta y prenderlo lo vuelve;
      - tocarla abre su pantalla (el pedido, la agenda, el catálogo) con la app abierta, en el
        fondo y cerrada, y atrás vuelve a donde estaba; la de otro negocio abre el panel propio
        y una ruta que no es del panel no se abre;
      - cerrar sesión da de baja el teléfono, vacía la cortina en un segundo y un pedido nuevo
        ya no le llega.
- [x] **Sin gastar batería con el panel quieto:** la app no redibuja nada mientras nadie toca
      (medido con `dumpsys gfxinfo`, en Tienda y en Turnos, claro y oscuro). Antes redibujaba
      unas 57 veces por segundo, por animaciones que no terminan nunca.
- [x] **Fotos:** "Elegir imágenes" ofrece Cámara o la galería de Android; las dos llegan al
      formulario con su vista previa.
- [x] **Archivos:** una descarga que arma la página abre el menú de compartir; imprimir abre la
      impresión del teléfono; compartir, el menú del sistema.
- [x] **Links:** la tienda pública se abre en el navegador de la app y al cerrarlo el panel sigue
      donde estaba; WhatsApp sale de la app; el pago del plan no se abre; `/planes` vuelve a la
      entrada; `orbita://abrir?url=…` abre la app en esa pantalla, y con un sitio ajeno no hace nada.
- [x] **Sin internet:** con la app abierta y al abrirla, "Sin conexión"; al volver internet sigue
      sola. **Web caída:** "No pudimos abrir Órbita" y Reintentar. **Web colgada:** "Está tardando
      más de lo normal". **Carga trabada a medias:** el aviso, a los 15 segundos.
- [x] **Pantalla:** girar en las dos posiciones, letra grande del sistema (1,3) y modo oscuro del
      teléfono.
- [x] **Tablet:** la entrada en las dos posiciones, el panel de Tienda y el de Alquileres con su
      menú fijo, atrás, links, sesión vencida y sin conexión.
- [x] **Estabilidad:** 19 minutos de toques al azar (`adb shell monkey`) sin un cierre.
- [x] **Nada para pagar:** Suscripción, Dominios, el aviso superior y los carteles del Avanzado
      (con una prueba que lo cuida, ver arriba).
- [x] **El APK:** apunta a Android 16, bibliotecas alineadas a 16 KB, sin permiso de cámara,
      12 permisos declarados (los 10 de antes más los dos de la huella), respaldo apagado.
- [x] **El bloqueo del equipo de Órbita** (21/12/2026, mismo emulador de teléfono con Android 15,
      con una cuenta de superadmin de prueba en la base de desarrollo):
      - recién entrado con email y contraseña no se pide nada más, y la app avisa con qué se va
        a entrar la próxima vez (o que el teléfono no tiene bloqueo);
      - al cerrar la app y abrirla, queda tapada desde el primer instante (medido en una captura
        a los 2 segundos: ni un píxel del panel) y el pedido del sistema sale solo;
      - **sin bloqueo de pantalla:** lo explica, "Abrir los ajustes" y "Entrar con email y
        contraseña";
      - **con PIN:** el cuadro del sistema pide el PIN, y con el correcto se ve el superadmin;
      - **con huella:** el cuadro pide la huella con "Usar PIN" de respaldo; con un dedo que no
        es no pasa, con el registrado sí;
      - cancelar el pedido deja la pantalla de bloqueo, sin volver a pedirlo sola;
      - 12 segundos en segundo plano no piden nada; 68 segundos, sí;
      - atrás, estando bloqueada, manda la app al fondo;
      - "Entrar con email y contraseña" cierra la sesión en menos de un segundo y queda el
        formulario;
      - un lector de pantalla no ve lo que hay debajo del bloqueo;
      - la sesión del equipo abierta desde la app queda con 60 días en el servidor;
      - el dueño de una tienda de prueba abre la app y cae en su panel, sin bloqueo.
- [x] **El superadmin dentro de la app:** atrás cierra su menú lateral y sus cuadros, y después
      vuelve una pantalla. A 390 px, las 19 secciones y la ficha de un negocio sin desbordes.

Falta:

- [ ] **Que una notificación salga de verdad** por Expo, Firebase y Apple: faltan las cuentas
      ([Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)). Lo que se probó es todo lo
      demás, con un servidor que hace de Expo.
- [ ] **Un teléfono Android de verdad:** velocidad con una GPU real, la cámara de verdad, y
      WhatsApp y el correo instalados (en el emulador no están).
- [ ] **Android 16:** la imagen del emulador se cae sola en esta computadora; todo se probó en 15.
- [ ] **iPhone y iPad: nada.** No hay Mac. Se revisó la configuración (permisos, orientaciones,
      iPad), no el funcionamiento. Lo propio de iOS: deslizar desde el borde para volver, la hoja
      del navegador de la app, el teclado y la elección de fotos. **Face ID y Touch ID tampoco:**
      el bloqueo usa la misma llamada que en Android, pero en iOS no corrió nunca.
- [ ] **El desbloqueo con la cara en Android** y un teléfono que solo tenga patrón (se probó PIN
      y huella; el cuadro es el mismo del sistema).
- [ ] **Contra staging o producción.** Todo fue contra la web local con `next dev`, que tarda
      mucho más en cada pantalla nueva: los tiempos no son los que va a tener la app.
- [ ] **Conectar Mercado Pago** desde la app (ver Limitaciones). En local no se puede.

## Limitaciones conocidas

- **En Expo Go no está el módulo de cookies** (es código nativo propio). En Android, si se
  cierra Expo Go a los pocos segundos de usar la app, al volver puede pedir el login otra vez, y
  en ese caso el servidor cierra también las otras sesiones de esa persona. En un build
  compilado no pasa.
- **Conectar Mercado Pago, Instagram o TikTok** se abre en el navegador de la app (es lo que
  recomienda Mercado Pago). La conexión se completa, pero al final ese navegador muestra el login de la web,
  porque no comparte la sesión con la app. Hay que cerrarlo y volver a entrar a la sección para
  ver el estado. Se arregla del lado de la web (que la vuelta termine en una página que diga
  "listo, volvé a la app") o con links universales.
- **Las notificaciones todavía no salen a un teléfono real:** faltan el proyecto de Expo,
  Firebase y la cuenta de Apple ([Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)).
  Mientras tanto la app no ofrece activarlas.
- **Atrás mientras la app muestra su pantalla de carga saca de la app**, como en el arranque.
  Pasa también mientras carga la pantalla de una notificación recién tocada. No se probó a
  fondo qué se ve al volver en ese caso.
- **Mientras la web publicada no tenga `/app`**, la app usa el login común: se ve el botón de
  Google (que termina con la sesión en el navegador, no en la app) y el link para crear una
  cuenta. No publicar la app en las tiendas en ese estado.
- **Un mismo email en dos negocios con la misma contraseña** entra al primero que encuentra el
  servidor. Es el comportamiento del login sin subdominio de la web; en la app no hay otro.
- **Imprimir** manda la página entera al sistema de impresión del teléfono, que aplica los
  estilos de impresión de la web. Los gráficos dibujados en `<canvas>` no salen.
- **Un link de correo o de teléfono sin una app que lo abra** no hace nada y no avisa. En un
  teléfono siempre hay una; en el emulador, no.
- **La cámara se usa sin pedir permiso, y tiene que seguir así.** El permiso está bloqueado en
  `app.json`: con el permiso declarado y sin conceder, la vista web saca la opción "Cámara" del
  selector (pasó en las pruebas). La foto la saca la app de cámara del teléfono. Detalle en
  `app.config.js`.
- **Restaurar un respaldo del teléfono.** En Android el respaldo de la app está apagado
  (`allowBackup: false` en `app.json`), porque lo único que la app guarda es la cookie de sesión
  y una cookie vieja restaurada es peor que ninguna: el servidor la ve repetida y cierra todas
  las sesiones de esa persona. En iOS no se puede apagar: quien pasa su iPhone a uno nuevo
  desde un respaldo puede encontrarse con que la app le pide entrar otra vez y que se le
  cerraron las otras sesiones. Entra de nuevo y sigue.

## Compilar y publicar

Los builds se hacen en la nube con EAS, desde esta carpeta. No hace falta Mac.

```
npx eas-cli@latest login          # la cuenta de Expo del equipo
npx eas-cli@latest init           # una sola vez: crea el proyecto y escribe su id en app.json
npx eas-cli@latest build --profile preview --platform android     # un .apk para instalar a mano
npx eas-cli@latest build --profile preview --platform ios         # para iPhones registrados
npx eas-cli@latest build --profile production --platform all      # lo que va a las tiendas
npx eas-cli@latest submit --profile production --platform all     # lo sube a App Store Connect y Google Play
```

Los perfiles están en `eas.json`: `staging` (contra caudaliguazu.com.ar), `preview` (contra
producción, para repartir a mano) y `production`.

### Antes de mandar a las tiendas

**Cuentas y plata**

- [ ] **Cuenta de Apple Developer** (USD 99 por año) y **de Google Play Console** (USD 25, una
      vez). Se puede publicar con una cuenta personal; cambia esto:
      - **Apple, personal:** en la tienda figura como vendedor el nombre legal de la persona, no
        "Órbita". A nombre de la empresa pide un número D-U-N-S, que tarda días. Una cuenta
        personal se puede pasar a empresa después.
      - **Google, personal:** a las cuentas personales creadas después del 13/11/2023 les exige,
        antes de publicar, una prueba cerrada con al menos 12 personas anotadas durante 14 días
        seguidos. A las de empresa no.
      - En las dos tiendas la app se puede transferir a otra cuenta más adelante.
      (Requisitos al 07/12/2026, de `support.google.com/googleplay/android-developer/answer/14151465`
      y `developer.apple.com/support/enrollment/`: confirmarlos ahí antes de pagar.)
- [ ] **Cuenta de Expo** (gratis): es la que compila la app en la nube, la manda a las tiendas y
      entrega las notificaciones. El plan gratis tiene un tope de builds por mes (los números de
      hoy están en expo.dev/pricing).
- [ ] **Proyecto de Firebase** (gratis), para las notificaciones de Android
      ([Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)).

**Decidir**

- [ ] El identificador `site.orbita.app` (no se cambia nunca más) y el nombre "Órbita". El
      identificador casi nadie lo ve: es el nombre interno de la app en las tiendas y aparece en
      el link de Google Play. Lo que ve la gente es el nombre, que sí se puede cambiar.
- [ ] Si la app sale también para iPad (`supportsTablet` en `app.json`; hoy sí). Con iPad, Apple
      pide capturas de iPad y la revisa ahí también.

**De la web y la API**

- [ ] Subir a producción lo de `apps/web` de este cambio (`/app`, lo que se esconde en la app y
      la columna Celular de Notificaciones) y lo de `apps/api` (la migración
      `20261207120000_dispositivos_app`, el envío al celular y la sesión de 60 días).
- [ ] La pantalla de precios del panel de Turnos (`modules/turnos/admin/configuracion/Cuenta.tsx`) sigue a la
      vista dentro de la app: es de Mateo. El resto de las invitaciones a pagar está escondido y
      una prueba lo cuida; falta revisar las respuestas de Orbi.
- [ ] Una cuenta de prueba para los revisores de Apple y Google, en un negocio con datos, que no
      sea de un cliente real. Va en las notas de revisión con una línea que explique que la
      cuenta se crea en la web.

**De las tiendas**

- [ ] Capturas de pantalla, descripción, categoría (Negocios), clasificación por edad.
- [ ] Política de privacidad: `https://orbita.site/privacidad`. Eliminación de datos:
      `https://orbita.site/eliminacion-de-datos` (Google la pide).
- [ ] Formularios de datos (privacidad de Apple, seguridad de los datos de Google): la app usa
      cámara, fotos y ubicación solo cuando la persona lo pide, y no comparte datos con terceros.
      En Android no pide el permiso de cámara (la foto la saca la app de cámara del teléfono) y
      las fotos se eligen con el selector del sistema, sin permiso de almacenamiento.
- [ ] El riesgo con Apple: puede rechazar una app que "es un sitio web empaquetado" (regla 4.2).
      Lo que juega a favor: es una herramienta para quien ya es cliente, tiene carga, errores y
      navegación propias, no muestra nada de la web pública y avisa con notificaciones.

## Pendientes, en el orden que conviene

1. **Las cuentas** (Expo, Firebase, Apple, Google Play): sin ellas no hay notificaciones de
   verdad ni builds para repartir. Ver [Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)
   y Antes de mandar a las tiendas.
2. **Probarla en un Android de verdad y en un iPhone** (lo que falta de la lista de arriba),
   con las notificaciones llegando de verdad, y corregir lo que salga. En Android ya se recorrió
   todo en emuladores.
3. **Bloqueo con huella o rostro** al abrir la app (`expo-local-authentication`). Con la sesión
   de 60 días vale más la pena. Opcional, del lado de la app solamente.
4. **Links universales** (que un link a `<negocio>.orbita.site/admin/…` abra la app): hace falta
   publicar dos archivos en `orbita.site/.well-known/` con datos que recién existen después del
   primer build (el Team ID de Apple y la huella de la firma de Android).
5. **Actualizaciones sin pasar por las tiendas** (`expo-updates`): para corregir el armazón en
   horas y no en días.
6. **Que "Sesiones activas" muestre "App de Órbita"** en vez del nombre del navegador interno.
   La API ya marca esas sesiones (`app: true` en los datos del dispositivo); falta mostrarlo.
7. **El número sobre el ícono** (cuántos avisos sin leer): hoy no se usa.

## Si cambia el logo

`node scripts/generar-iconos.cjs` regenera los íconos y la imagen de inicio desde
`apps/web/public/icon-512.png`. Usa el `sharp` instalado en `apps/web`.
