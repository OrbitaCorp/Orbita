# Órbita — app de iOS y Android (del equipo)

La app de Órbita para **quienes administran la plataforma**: Alan, Mateo, Mili y Ale. Se abre, se
pone el email, la contraseña y el código que llega por mail (una vez por teléfono), y se ve el
superadmin. Desde ahí, cada vez que se abre pide la huella, la cara o el patrón del teléfono, y
avisa con una notificación cuando hay algo para mirar: una consulta de soporte, un negocio nuevo,
un cobro para revisar.

**No es para los negocios.** El panel de Tienda, Turnos, Alquileres y Gimnasio se usa en el
navegador; la cuenta de un negocio no entra a la app (decisión de Ale, 22/12/2026: «es una app
móvil para ver los administradores nomás»). Hasta ese día la app también era para los negocios, con
notificaciones de pedidos y reservas: eso se sacó, y las notificaciones pasaron a ser las del
equipo. Ale quiere publicarla igual en App Store y Play Store.

> **Estado (22/12/2026): el código está hecho y pasa sus pruebas automáticas, pero la versión solo
> del equipo todavía no se corrió en un teléfono ni en un emulador.** Lo que se recorrió en
> emuladores de Android 15 (el 07/12 y el 21/12) fue la versión anterior, de la que esta conserva
> el armazón, la entrada, el bloqueo, las notificaciones y el superadmin en el celular. Los avisos
> del equipo se probaron de punta a punta en un navegador que hace de app, con un servidor que
> hace de Expo. Falta compilarla así, probarla en un Android de verdad, todo lo de iPhone (no hay
> Mac) y las cuentas para publicarla. El detalle está en
> [Qué se probó y qué falta](#qué-se-probó-y-qué-falta).

## Qué es y qué no es

Es **un armazón nativo que muestra el superadmin de la web adentro**, con lo que un navegador no
da alrededor: bloqueo con la huella, pantalla de carga propia, aviso de sin conexión, botón atrás
de Android, descargas, impresión, barra de estado del color de la pantalla, y reglas sobre qué se
abre adentro y qué no.

No es el superadmin reescrito en nativo. El superadmin ya existe, ya está adaptado al celular
(`apps/web/src/styles/globals.css`, § El superadmin en el celular) y cambia todas las semanas. Con
este armado, lo que se publica en la web aparece en la app sin sacar una versión nueva.

## Decisiones tomadas (y por qué)

| Decisión | Por qué |
|---|---|
| **Solo para el equipo de Órbita** (cualquier `platform_admin`: superadmin, operador, marketing) | Pedido de Ale (22/12). El panel de un negocio se usa en el navegador. Con eso la app no tiene que esconder nada que se cobre: adentro no hay nada de los clientes. |
| **Se publica en App Store y Play Store** aunque sea para cuatro personas | Decisión de Ale (22/12): «la idea es la app publicada y punto». Lo que eso pide de más está en [Compilar y publicar](#compilar-y-publicar). |
| **Expo (React Native)**, no Capacitor ni Flutter | El equipo escribe React y TypeScript. Expo compila la app de iOS en la nube (EAS), así que no hace falta una Mac; y con Expo Go se prueba en un teléfono escaneando un QR. |
| **El superadmin va en una vista web**, no se reescribe | Una sola base de código para la web y la app. |
| **La sesión es la de la web** (cookie httpOnly de refresh). La app no guarda contraseñas ni tokens | El token de refresh es de un solo uso y el servidor castiga el reuso cerrando todas las sesiones (`auth.service.ts`, `refresh()`). Dos copias del mismo token (una en la app, otra en la vista web) terminan en eso. |
| **El login es una pantalla de la web hecha para la app** (`orbita.site/app`), no un formulario nativo | El login lo hace quien es dueño de la sesión, y no se duplica la lógica (cuenta bloqueada, demasiados intentos, el código por mail). Esa misma pantalla es la que rechaza a la cuenta de un negocio (`lib/app/destino.ts`). |
| **La web sabe que está en la app por el User-Agent** (`OrbitaApp/<versión> (<plataforma>)`) | Viaja desde el primer pedido, sirve en el servidor y en el cliente. |
| **Todo lo que no es el superadmin se abre afuera** (navegador de la app o la app que corresponda) | Lo que se ve adentro tiene que ser el superadmin y nada más. La tienda o el panel de un negocio (el link de su ficha) se abren en el navegador de la app. |
| **La sesión del equipo dura 60 días adentro de la app** (7 en el navegador) | Quien abre la app cada dos semanas no vuelve a poner la contraseña y el código (`APP_PLATFORM_ADMIN_REFRESH_DAYS` en `auth.service.ts`). **Falta que Ale lo confirme**: es más largo que en el navegador a cambio del bloqueo del teléfono. |
| **Se entra con lo que desbloquea el teléfono** (huella, cara, patrón o PIN), no con el código por mail cada vez | Pedido de Ale (21/12). El email, la contraseña y el código se piden una vez por teléfono; después, cada vez que se abre la app (y al volver tras más de un minuto afuera) se pide el bloqueo del teléfono, y hasta pasarlo la app tapa todo. El pedido sale solo, sin tocar nada, y en un iPhone, si Face ID no reconoce a la persona, se pasa al email (pedido de Ale, 28/12). Detalle en [El bloqueo](#el-bloqueo). |
| **Las notificaciones son las del equipo**, las manda la API por el servicio de Expo, y el teléfono queda atado a la sesión del superadmin | Pedido de Ale (22/12). Llegan los avisos que eligieron los socios (27/12): quién escribe, las altas, los pagos, soporte y lo que se cae. Cada uno le llega a quien puede abrir su pantalla, según su rol, y cada persona apaga los que no quiere. Atado a la sesión: al cerrarla, revocarla o vencer, ese teléfono deja de recibir. Detalle en [Notificaciones](#notificaciones). |
| **Adentro de la app, lo decorativo no se mueve sin parar** (el satélite del logo, Orbi, el cielo de estrellas) | Una animación que no termina hace que el teléfono redibuje la pantalla todo el tiempo: es batería. Lo apaga la web con `useEnApp()`. |
| **El arranque es una animación nativa**, no una página de la web | Pedido de Ale (30/12/2026): «el splash screen re copado», y eligió esta entre tres. La web recién aparece cuando la página cargó; esto se ve desde el primer instante, cada vez que se abre la app, y mientras tanto el panel ya se está cargando atrás. A cambio, cambiarlo pide una versión nueva en las tiendas. |
| **Identificador `site.orbita.app`**, nombre "Órbita", esquema `orbita://` | Es el nombre único de la app (el "paquete" en Android, el "bundle" en iOS). **No se puede cambiar después de repartirla** sin que sea otra app. |
| **pnpm con `node_modules` plano** (`pnpm-workspace.yaml`) | El repo usa pnpm con un lockfile por app. Metro necesita el árbol plano. |

## Cómo se prueba

Hace falta Node y pnpm (los mismos del resto del repo). La primera vez: `cd apps/mobile && pnpm install`.

### 1. En tu teléfono, contra producción (lo más rápido)

1. Instalá **Expo Go** en el teléfono (App Store o Google Play).
2. `cd apps/mobile && pnpm start`
3. Escaneá el QR que aparece: con la cámara en iPhone, desde Expo Go en Android. La computadora
   y el teléfono tienen que estar en el mismo wifi.

Sin ningún archivo `.env.local`, la app apunta a `https://www.orbita.site`. En Expo Go no está el
módulo nativo propio (ver [Limitaciones](#limitaciones-conocidas)), ni el ícono ni la imagen de
arranque: sirve para mirar, no reemplaza a la app compilada.

### 2. En Android, contra la web y la API de tu computadora

Para ver cambios de la web sin subir nada:

1. Levantá la API (`apps/api`, puerto 3000) y la web (`apps/web`, puerto 3001) como siempre. Con
   `PLATFORM_ADMIN_SIN_CODIGO=true` en la API local, el superadmin no pide el código por mail.
2. Conectá un Android por cable (con depuración USB) o abrí un emulador, y corré:
   `adb reverse tcp:3001 tcp:3001 && adb reverse tcp:3000 tcp:3000`
   Con eso el `localhost` del teléfono es el de la computadora.
3. Copiá `.env.example` a `.env.local` y dejá el bloque "Local".
4. `pnpm start` y abrí el proyecto en Expo Go (tecla `a` si es un emulador).

En iPhone esto no anda (no hay `adb reverse`): para iPhone, staging o producción.

### 3. Contra staging

`.env.local` con el bloque "Staging" de `.env.example`. Antes hay que subir la web a staging
(`apps/api/DEPLOYMENT.md` § Staging): si esa web no tiene `/app`, la app muestra su pantalla de error.

### 4. La app compilada, en un emulador (lo más parecido a la app real)

Para probar la app de verdad sin pasar por EAS se compila acá. Es lo que se usó en las revisiones
del 06, 07 y 21/12/2026 (Windows 11, sin Mac).

**Qué hace falta instalado:** el SDK de Android con un emulador, JDK 17, y el NDK
`27.1.12297006` (lo pide React Native 0.88; Gradle lo baja solo si no está, son unos 2,5 GB).

**Compilar** (desde `apps/mobile`, en Git Bash):

```bash
export ANDROID_HOME="C:/Users/<vos>/AppData/Local/Android/Sdk"
export EXPO_PUBLIC_ORBITA_WEB="http://localhost:3001"            # la web local
export EXPO_PUBLIC_ORBITA_API="http://localhost:3000"
export EXPO_PUBLIC_ORBITA_DEPURAR=1                              # deja inspeccionar la página (chrome://inspect)
CI=1 npx expo prebuild --platform android --no-install          # genera android/ (no se versiona)
cd android && NODE_ENV=production ./gradlew.bat :app:assembleRelease -PreactNativeArchitectures=x86_64
# → android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:3001 tcp:3001 && adb reverse tcp:3000 tcp:3000
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

`expo prebuild` cambia los scripts `android` e `ios` de `package.json`: deshacer ese cambio. Como
la web va por http, `app.config.js` habilita el tráfico sin cifrar solo en ese build. La web, con
`next dev` y no con el build de producción: ese pone la cookie como `Secure` y por http no se guarda.

**En Windows, dos cosas que si no rompen el build:**

- Windows suele tener las rutas largas deshabilitadas y el Ninja que trae el SDK no las maneja.
  En `gradle.properties` del usuario (`%USERPROFILE%\.gradle\`, o el `GRADLE_USER_HOME` que uses)
  va `expo.android.cmakeObjectPathMax=0`.
- Ninja lanza un compilador de C++ por núcleo. Con poca memoria libre conviene limitarlo con un
  script en `init.d` de Gradle que agregue
  `-DCMAKE_JOB_POOLS=compilar=4;enlazar=1 -DCMAKE_JOB_POOL_COMPILE=compilar -DCMAKE_JOB_POOL_LINK=enlazar`.

**Notas del emulador** (de las pruebas del 07 y del 21/12/2026, en Windows 11 con 16 GB):

- **Imagen:** `system-images;android-35-ext15;google_apis;x86_64` (Android 15), con
  `-gpu swiftshader_indirect -feature -Vulkan` y 2,5 a 3 GB de memoria. Sin `-feature -Vulkan`, el
  emulador 37.3.10 se cae (salida 139). La de páginas de 16 KB (`google_apis_ps16k`) no sirve: su
  vista web se cae sola cada pocos minutos, y no es de la app.
- **Memoria:** el emulador ocupa unos 4,5 GB y Gradle deja un proceso de 2,4 GB vivo
  (`gradlew.bat --stop`). Compilar con el emulador prendido no entró en 16 GB.
- **Con `next dev`, la primera visita a cada pantalla compila la página:** tarda hasta 20
  segundos la primera vez. No es la velocidad que va a tener la app.
- **Abrir la app con el intent del ícono** (`am start -a android.intent.action.MAIN -c
  android.intent.category.LAUNCHER -n site.orbita.app/.MainActivity`). Si se la abre solo por el
  nombre de la pantalla, atrás la cierra en vez de mandarla al fondo y parece una falla de la app.
- **Para probar el bloqueo:** `adb shell locksettings set-pin 1234` pone un PIN; la huella se
  registra desde `adb shell am start -a android.settings.BIOMETRIC_ENROLL` y se simula con
  `adb -e emu finger touch 1`. Las pantallas del sistema (PIN, huella) salen negras en una captura:
  se confirman con `uiautomator dump`.
- **Para saber si la app redibuja sin necesidad:** `adb shell dumpsys gfxinfo site.orbita.app`
  dos veces con unos segundos en el medio, mirando "Total frames rendered". Con la pantalla quieta
  no tiene que subir.

### 5. Probar las notificaciones sin cuenta de Expo ni Firebase

Las notificaciones de verdad necesitan cuentas que todavía no existen
([Notificaciones](#notificaciones)). Todo lo demás se prueba con un servidor que hace de Expo en
la computadora:

1. `node scripts/expo-de-prueba.cjs` (desde `apps/mobile`, puerto 3999). Responde como Expo y
   guarda lo que recibe; `GET /prueba/registro` muestra todo lo que mandó la API.
2. La API local con `EXPO_PUSH_API=http://localhost:3999` (y `PLATFORM_ADMIN_SIN_CODIGO=true`).
3. La app compilada como en el punto 4, sumando
   `EXPO_PUBLIC_ORBITA_PUSH_PRUEBA="http://localhost:3999"` y
   `adb reverse tcp:3999 tcp:3999`. Esa app usa un token de mentira, busca cada 2 segundos lo
   que le llegó y lo muestra como una notificación del sistema, con el mismo título, texto,
   datos y canal. La variable solo vale contra una web por http.

Con eso se prueba el recorrido entero: la invitación, el permiso, el registro del teléfono, que
cada aviso llegue por su canal, que al tocarlo abra su pantalla y que al cerrar sesión deje de
llegar. Para dispararlos: una consulta desde la web pública (`POST /support/public`, tres cada
diez minutos por IP) o «Probar en este teléfono», al pie del menú del superadmin.

Lo que ese servidor no cubre es el camino de la app en el fondo o cerrada, donde en producción
la notificación la muestra Firebase y no la app. Para eso,
`bash scripts/tocar-aviso-de-firebase.sh "/superadmin?seccion=soporte" soporte` abre la app con
el mismo intent que arma Firebase al tocar su notificación.

### 6. En un iPhone simulado, sin tener una Mac

El workflow «App en un iPhone simulado» (`.github/workflows/app-en-un-iphone.yml`) compila la app en una Mac de
GitHub, la abre contra producción en claro, en oscuro y con el bloqueo puesto, y deja un video de cada apertura:

```
gh workflow run app-en-un-iphone.yml                  # corre sobre main; tarda unos 15 minutos
gh run list --workflow app-en-un-iphone.yml           # el id
gh run download <id> --name iphone-simulado
```

Sirve para ver que la app abre y cómo se ve en iOS **antes** de gastar minutos de Codemagic y de mandarla a
revisión. No gasta nada (el repositorio es público) y no usa ninguna cuenta. No dice nada de la velocidad (es una
Mac virtual) ni de lo que necesita una sesión: no entra con ninguna.

### Pruebas automáticas

```
pnpm test        # 257 pruebas: navegación, enlaces, mensajes, archivos, notificaciones, el bloqueo, el arranque animado, y el guion contra un DOM simulado
pnpm typecheck
pnpm doctor      # revisa versiones y configuración de Expo
```

Del lado de la web: `cd apps/web && pnpm exec vitest run src/lib/app` (la entrada dibujada en el
servidor, a dónde va cada cuenta, el registro del teléfono y el acuerdo entre las tres puntas).
Del lado de la API: `test/unit/notificaciones-equipo.unit-spec.ts` y `test/unit/sesion-app.unit-spec.ts`.

## Cómo está armada

```
App.tsx                      Lo primero: la imagen de arranque del teléfono, límite de errores
src/Armazon.tsx              LA pantalla: la vista web y todo lo que la rodea
src/config/entorno.ts        Contra qué web corre (variables EXPO_PUBLIC_*)
src/navegacion/clasificar.ts Qué se abre adentro (el superadmin), qué afuera y qué vuelve a la entrada
src/navegacion/enlaces.ts    Links que abren la app en una pantalla del superadmin (orbita://abrir?url=…), y cómo ir a ella sin pasar por la entrada
src/puente/guion.ts          El script que la app corre adentro de cada página
src/puente/mensajes.ts       Lo que la página le dice a la app, validado
src/puente/acciones.ts       Descargar, imprimir y compartir con el teléfono
src/notificaciones/aviso.ts  Notificaciones: la lógica que se prueba sin teléfono (canales, a dónde lleva cada una, cuándo invitar)
src/notificaciones/telefono.ts     Lo que habla con el teléfono: permiso, canales, token de Expo, qué se tocó
src/notificaciones/useTelefono.ts  El uso: contarle a la página, abrir lo tocado, invitar a activarlas
src/bloqueo/regla.ts         El bloqueo: cuándo la app queda tapada (lógica que se prueba sin teléfono)
src/bloqueo/metodo.ts        Con qué se desbloquea cada teléfono y cómo se nombra (Face ID, tu huella, el patrón…)
src/bloqueo/useBloqueo.ts    El uso: el pedido del sistema, ir y volver del fondo, lo que se recuerda
src/bloqueo/guardado.ts      Lo único que la app recuerda entre aperturas: si había una sesión
src/arranque/medidas.ts      El arranque animado: las medidas según la pantalla (lógica que se prueba sin teléfono)
src/arranque/tiempos.ts      El arranque animado: qué pasa en cada instante (ídem)
src/pantallas/               El arranque animado, carga, sin conexión, error, la invitación a las notificaciones y el bloqueo (lo único nativo que se ve)
modules/orbita-nativo/       Módulo nativo de Android: guarda las cookies y manda la app al fondo con atrás
scripts/generar-iconos.cjs   Íconos e imagen de arranque a partir del logo oficial
scripts/grabar-en-simulador.sh  Abre la app en un iPhone simulado y la graba (lo usa el workflow «App en un iPhone simulado»)
scripts/expo-de-prueba.cjs   Hace de Expo en la computadora, para probar las notificaciones sin cuentas
scripts/tocar-aviso-de-firebase.sh  Simula tocar una notificación con la app en el fondo o cerrada
```

### El recorrido

0. Se ve el arranque animado, de dos segundos (más abajo). Todo lo demás empieza al mismo tiempo, atrás.
1. Si la última vez había una sesión del equipo, la app abre `/superadmin` directo (o la pantalla
   de la notificación que se tocó). Si no, abre la entrada, `orbita.site/app`, que muestra el
   formulario; con la cuenta de un negocio avisa que la app es del equipo y no deja la sesión
   abierta. Si la sesión ya no estaba, la web manda a `/login` y la app va a la entrada, con la
   pantalla que se había pedido. Hasta la 1.0.1 se pasaba siempre por la entrada: eran dos páginas
   y dos preguntas por la sesión en cada apertura.
2. La pantalla de carga de la app se queda hasta que el superadmin se ve de verdad (el guion mira
   cuándo la web saca su propia carga). Se ve una sola carga, no tres seguidas.
3. Cada navegación pasa por `clasificar()`:
   - el superadmin, la entrada y recuperar la contraseña → adentro;
   - `/login` (a donde manda la web cuando la sesión vence o se cierra), la portada, los planes,
     el alta, el panel de un negocio en el dominio de Órbita → de vuelta a la entrada;
   - todo lo del subdominio de un negocio (su tienda, su panel, su login), los legales y
     cualquier otro sitio → el navegador de la app;
   - teléfono, mail, WhatsApp, Instagram, mapas → la app que corresponda.
4. Si algo falla, se ve una pantalla de la app y no la del navegador: "Sin conexión" o "No
   pudimos abrir Órbita", con Reintentar. Pasa cuando no hay internet, cuando la web no contesta
   o da error (también si no tiene `/app`), cuando la página llega a medias y cuando la carga se
   traba. La app vuelve a intentar sola cuando vuelve internet y cuando la persona vuelve a la
   app; si la misma pantalla falla dos veces seguidas, Reintentar lleva al inicio.
5. Si a los 15 segundos de abrir la página todavía no llegó nada de ella, la carga sigue y encima
   aparece "Está tardando más de lo normal", con Reintentar. Si la página llega, el aviso se va solo.

### El arranque

Al abrir la app, el satélite sale del planeta del logo y da una vuelta dejando la órbita dibujada; después
nos acercamos, y el planeta crece hasta volverse el suelo de la pantalla (`src/pantallas/Arranque.tsx`).

- **Va una vez por apertura**, encima de todo. No sale al volver del segundo plano.
- **No hace esperar al panel**, que se carga atrás. Lo único que espera es el pedido de Face ID, huella o PIN,
  para no taparla: sale solo cuando el planeta llega, a los 1,7 segundos. Un toque la saltea.
- **Empieza donde termina la imagen de arranque del teléfono** (`app.json` → `expo-splash-screen`), que es el
  planeta del logo solo, en el medio; y **termina en lo que viene**: con la sesión hecha, la escena del bloqueo; sin
  sesión, el horizonte del formulario de la entrada, que está más arriba. Las medidas están en
  `src/arranque/medidas.ts`, y las pruebas cuidan que coincidan con las de la web y las de `app.json`.
- **Con «reducir movimiento» en el teléfono no se muestra.** En Android es también lo que pasa si alguien apagó
  las animaciones en las opciones de desarrollador.
- **Si la tocás, dos cosas que no se ven en el código:** nada de `borderWidth` en los círculos (un iPhone los
  dibujaría como imágenes de cientos de megas) y todo lo que se mueve va por `useNativeDriver`, solo posición,
  giro, tamaño y opacidad. El porqué está arriba de `Arranque.tsx`.
- **Cuándo empieza lo dice el teléfono**, no React: `onLayout` puede avisar antes de que un iPhone ponga la pantalla,
  y entre la imagen de arranque y la animación se veía el cielo vacío (se vio en el iPhone simulado, no en Android).
- **Dos redes por las dudas:** si el teléfono no avisa que la puso en la pantalla, empieza igual al segundo; y si no
  avisa que terminó, se saca sola. Tapa toda la app: no puede quedar puesta.

### El bloqueo

El superadmin es el panel de todo Órbita, así que en el teléfono no queda abierto: con la sesión
hecha, la app pide lo que ya desbloquea ese teléfono antes de mostrar nada.

- **Qué se pide.** Lo que la persona tenga configurado: Face ID o Touch ID en un iPhone; huella o
  cara en un Android; y si no cargó ninguna, el patrón, el PIN o la contraseña del teléfono. El
  cuadro es el del sistema (`expo-local-authentication`). La app no guarda nada de eso.
- **Cuándo.** Al abrir la app y al volver después de más de un minuto en segundo plano
  (`GRACIA_SEGUNDOS`). No se pide a quien acaba de entrar con su email, su contraseña y el código:
  ya demostró quién es.
- **Sale solo, sin tocar un botón.** Al abrir la app, apenas llega el arranque animado; al volver del
  segundo plano, enseguida. Mientras tanto se ve lo mismo que en la carga. Los botones
  aparecen si la persona lo cancela, si falla o, por las dudas, a los 6 segundos. Un iPhone arranca
  la app en `inactive` y recién después la pasa a `active`, que es cuando se puede mostrar el pedido:
  por eso cuenta toda llegada a `active` (`alMoverse`, en `regla.ts`), no solo la vuelta del segundo
  plano. En la 1.0.0 y la 1.0.1 contaba solo esa vuelta, y al abrir había que tocar «Entrar con Face ID».
- **Si no lo reconoce.** En un iPhone con Face ID o Touch ID se pide solo eso, sin ofrecer el código
  del teléfono. El iPhone deja reintentar y después ofrece «Usar email y contraseña»: ahí la app cierra
  la sesión y queda el formulario. Los intentos los cuenta iOS, no la app: con Face ID son dos, aunque
  Apple no publica el número. Si iOS frena Face ID por demasiadas fallas, se pide el código del
  teléfono, que es lo que lo vuelve a habilitar. En Android el respaldo de la huella es el PIN o el
  patrón, y una falla nunca cierra la sesión. Cancelar tampoco la cierra, en ninguno.
- **La primera vez en cada teléfono** se entra como siempre (email, contraseña y el código que
  llega por mail) y la app avisa con qué se va a entrar la próxima. La sesión dura 60 días sin
  uso; mientras se use, no se vuelve a pedir el código.
- **Un teléfono sin bloqueo de pantalla** no tiene con qué cuidar la sesión: la pantalla de
  bloqueo lo explica, ofrece abrir los ajustes (Android) y la única forma de pasar es cerrar la
  sesión y entrar de nuevo con email, contraseña y código.
- **La salida.** "Entrar con email y contraseña", en la pantalla de bloqueo: la app le pide a la
  página que cierre la sesión y queda el formulario. Es también lo que usa quien no puede pasar
  la prueba (un lector roto) y no recuerda la clave del teléfono. Si la página todavía estaba
  cargando, se le vuelve a pedir apenas avisa que hay una sesión; sin conexión, se avisa. Cerrar la
  sesión da de baja las notificaciones de ese teléfono, y vuelven solas al entrar.
- **Cómo sabe la app que hay una sesión.** Se lo dice la web (`lib/app/cuenta.ts`) antes de que el
  superadmin se vea, y además cualquier dirección bajo `/superadmin` cuenta. La app recuerda en un
  archivo si la última vez había una sesión, para taparse desde el primer instante de la próxima
  apertura y abrir el superadmin directo; si ese archivo falta, pasa por la entrada y se tapa igual
  cuando avisa la web.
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
| La página `/app` en el dominio raíz | `pages/app/index.tsx` | Es la única puerta: lo que abre cuando no hay una sesión hecha (con sesión abre `/superadmin` directo). Si contesta 404, la app muestra su pantalla de error. |
| `/app` solo deja pasar a una cuenta del equipo | `pages/app/index.tsx`, `lib/app/destino.ts` | Es lo que hace que la app sea del equipo: a la cuenta de un negocio le avisa y le cierra la sesión que se abrió con ese formulario. |
| Sesión vencida o cerrada → navegación a `/login` | `lib/auth/RequireAuth.tsx`, `modules/superadmin/Shell.tsx` | La app la intercepta y vuelve a la entrada, que borra de la cortina los avisos de esa cuenta. El login común nunca se muestra adentro. |
| `/app?ir=<pantalla>` lleva a esa pantalla del superadmin | `pages/app/index.tsx`, `lib/app/destino.ts` (`rutaDeAviso`) | Es lo que abre la app al tocar una notificación si no hay una sesión hecha: pide la contraseña y después va. Con sesión, la app abre esa pantalla directo (y las versiones hasta la 1.0.1 pasan siempre por acá). Si la ruta no es del superadmin, va a su inicio. |
| Marketing se abre en una charla (`&canal=whatsapp\|instagram&charla=<id>`) y Soporte, en una consulta (`&consulta=<número>`) | `modules/superadmin/Marketing.tsx`, `BandejaWhatsapp.tsx`, `InstagramBandeja.tsx`, `Soporte.tsx` | Es adonde llevan los avisos. Si la charla o la consulta ya no está, queda la lista. |
| El teléfono se registra y se da de baja por la web | `pages/api/app/dispositivo.ts`, `pages/api/app/prueba.ts`, `pages/api/auth/logout.ts`, `lib/app/telefono.ts` | La app le cuenta a la página el permiso y el token (`window.__orbitaApp.notificaciones`); la página lo ata a la sesión del superadmin. La app no llama a la API. |
| «Notificaciones», al pie del menú del superadmin (solo dentro de la app) | `modules/superadmin/EsteTelefono.tsx`, `modules/superadmin/avisos/`, `modules/superadmin/Shell.tsx` | Muestra los avisos que ya llegaron, dice si ese teléfono los recibe (deja activarlos, abrir los ajustes si se apagaron ahí y mandar una prueba) y deja elegir cuáles. |
| La invitación a activar las notificaciones, al abrir la app | `modules/superadmin/avisos/Invitacion.tsx` y `cuandoInvitar.ts` (en el `Shell`) | Mientras a ese teléfono le falten, la página deja una marca invisible con `aria-modal="true"` (`.sa-invita-la-web`): el guion la lee como un cuadro abierto y así la app no pone encima la invitación suya. Si se saca, salen las dos. |
| El cartel de novedades («La app se actualizó»), al abrir la app | `modules/superadmin/novedades/` (en el `Shell`) | Cuenta una sola vez por teléfono lo que cambió: la versión instalada la saca del User-Agent. Va antes que la invitación a las notificaciones y espera si hay otro cuadro abierto. Cada versión de `app.json` lleva su entrada en `lista.ts`: sin ella falla `novedades.test.ts`. |
| El superadmin tiene **Cerrar sesión** (al pie del menú) | `modules/superadmin/Shell.tsx` | En la app no hay barra de direcciones: sin ese botón no se puede salir ni cambiar de cuenta (queda "Entrar con email y contraseña" del bloqueo). |
| La página dice que **hay una sesión del equipo**, y si la persona recién entró con su contraseña | `lib/app/cuenta.ts` (en `_app.tsx`, para todas las pantallas) y `pages/app/index.tsx` (la entrada, que es la única que puede decir "recién entró") | La app pide el bloqueo del teléfono antes de mostrar nada ([El bloqueo](#el-bloqueo)). Si la web dejara de avisar, la app igual se traba al ver `/superadmin`, pero un instante más tarde. |
| La página **cierra la sesión cuando la app se lo pide** (evento `orbitaapp:salir`) y vuelve a `/app` | `lib/app/cuenta.ts` | Es "Entrar con email y contraseña" de la pantalla de bloqueo. Sin esto, quien no puede pasar el bloqueo queda encerrado. |
| El superadmin vive bajo `/superadmin`, en el dominio raíz | `pages/superadmin` | Es lo único que se abre adentro (`RUTA_DEL_EQUIPO` y `esDelEquipo` en `clasificar.ts`). Si se muda de ruta, hay que cambiarlo ahí. |
| La pantalla de carga de la web es una capa fija a pantalla completa con `z-index` ≥ 9999 | `components/PageLoader.tsx` | El guion la busca para saber cuándo la página ya se ve. Si cambia, la app igual muestra la página a los 10 segundos de que terminaron de llegar sus archivos. |
| Lo que se abre encima del superadmin tiene `role="dialog"` y se cierra con Escape: los cuadros y el cajón del menú mientras está abierto | `modules/superadmin/ui.tsx` (`ModalShell`), `modules/superadmin/Shell.tsx` | El botón atrás de Android los cierra mandándole un Escape a la página. Si el cuadro no lo atiende, la app toca su X (un botón sin texto cuyo `aria-label` empieza con "Cerrar"). Sin `role="dialog"`, atrás no lo ve y sale de la pantalla. |
| Un desplegable se anuncia en su botón con `aria-haspopup` y `aria-expanded="true"` mientras está abierto, y se cierra con Escape o tocando afuera | (cualquiera que se sume) | Atrás lo cierra antes de dejar la pantalla. Un `aria-expanded` sin `aria-haspopup` (un acordeón) no se toca. |
| Lo que se abre encima cambia el color de lo que se ve arriba y abajo de la página | (la página entera) | El guion vuelve a medir cuando aparece o se va un `role="dialog"` (o `aria-modal`, o un `<dialog>`), y la barra de estado se oscurece con el velo del cuadro. |
| Las descargas son un `<a download>` con una URL `blob:` | `Leads.tsx`, `Correo.tsx`, `DocumentoAuditoria.tsx` | El guion las intercepta y abre el menú de compartir. |
| Los scripts y estilos de la página se sirven desde el mismo sitio (`/_next/static`, sin `assetPrefix`) | `next.config.ts` | Si alguno no llega mientras la página carga, el guion avisa (`falla`) y la app muestra su aviso en vez de una pantalla en blanco. |
| Una imagen o un video se elige con un `<input type="file">` común | `Correo.tsx`, `Marketing.tsx`, `NuevaPublicacion.tsx` | Android ofrece "Cámara" o la galería; iOS, sacar una foto, la fototeca o un archivo. Sin `capture` en el input, porque con eso el teléfono abre solo la cámara. |
| La cookie de refresh es httpOnly y del dominio `.orbita.site` | `lib/auth/bff.ts` | La guarda la vista web. La app no la toca. |
| Avisos opcionales por `window.ReactNativeWebView.postMessage` | `lib/app/puente.ts` | Tres: la entrada avisa si muestra el formulario o se va al superadmin, cada pantalla dice que hay una sesión del equipo, y «Notificaciones» le pide a la app el estado del teléfono, el permiso o que abra los ajustes. |
| La web cambia de tema con una clase o un atributo de `<html>` o `<body>` (`dark`, `data-theme`) | El botón de tema del superadmin | El guion lo vigila y la barra de estado y la franja de abajo toman el color nuevo. En Android el guion corre antes de que exista `<html>`: espera a que aparezca. |

Del otro lado, lo que la web hace distinto cuando está en la app (`lib/app/enApp.ts`): **lo
decorativo que se mueve sin parar queda quieto**. El satélite del logo
(`design-system/components/OrbitaLogo.tsx`), Orbi (`components/orbi/pet/OrbiPet.tsx`), el cielo de
estrellas de la entrada (`design-system/EscenaEspacial.tsx`, que se dibuja una vez) y el efecto de
la temática del sitio (`EfectoEnOtrasPantallas.tsx`). Con ellos andando, la app redibujaba la
pantalla unas 57 veces por segundo con la pantalla quieta; sin ellos, ninguna. Una animación nueva
que no termine nunca, en el superadmin o en `/app`, tiene que apagarse igual.

**Lo que quedó de la versión anterior y ya no hace nada:** las pantallas de Tienda y de Turnos
tienen `useEnApp()` para esconder invitaciones a pagar (Suscripción, Dominios, Avanzado y otras).
Como esas pantallas ya no se abren en la app, esas ramas no se ejecutan nunca. Se pueden sacar al
tocar cada pantalla; no hace falta sumar ninguna nueva. En la API pasa lo mismo con el envío al
celular de los negocios (`NotificacionesAppService`, los `celular:` de `notifications.service.ts`,
la tabla `dispositivos_app` y la sesión de 60 días de un negocio adentro de la app): ya no se le
puede registrar un teléfono, y se limpia aparte (primero el código, después la tabla).

## Notificaciones

La app le avisa al equipo cuando hay algo para mirar. No son las de los negocios (un pedido, una
reserva): esas siguen en la campana del panel y en el mail de cada negocio.

### Qué llega y a quién

La lista es la de «Notificaciones para la app de Órbita», los 37 avisos que pidieron los socios
(27/12/2026). Está en la API, en `EVENTOS_DEL_EQUIPO`
(`apps/api/src/notificaciones-app/avisos-del-equipo.ts`), con el número de cada uno. Son nueve
tipos, y cada persona apaga los que no quiere. Un aviso le llega a quien puede abrir la pantalla a
la que lleva, según su rol:

| Tipo | Cuándo | Quién lo recibe | Abre |
|---|---|---|---|
| Conversaciones por responder | Alguien pide hablar con una persona, Orbi no supo contestarle o vuelve a escribir en una charla que ya es nuestra, por WhatsApp o Instagram. Después, si nadie contesta: a los 30 minutos, a las 2 horas y cuando están por cumplirse las 24 horas de WhatsApp | Todo el equipo (marketing, solo las de Instagram) | La charla, en Marketing |
| Mensajes de WhatsApp | Alguien empieza una charla con el WhatsApp de Órbita, o vuelve después de seis horas, aunque le conteste Orbi | Superadmin | La charla, en Marketing |
| Consultas de soporte | Una nueva, la respuesta de un negocio, o una que lleva más de 4 horas sin contestar | Superadmin y operador | La consulta, en Soporte |
| Negocios nuevos | Se registró alguien y creó su negocio: qué rubro y de dónde vino | Todo el equipo | La ficha (marketing no la ve: va a Clientes) |
| Ventas y captación | Un interesado, un lote de captación que terminó o se frenó, una plantilla rechazada, la calidad de nuestro número | Superadmin | Marketing |
| Pagos y suscripciones | Entra un pago (el plan, el monto y si es el primero), se rechaza, vence una suscripción sin pagar (a las 9, con los días que le quedan; más de tres juntas son un solo aviso, con los nombres), un negocio queda suspendido o se da de baja (con el motivo, si lo dejó) | Superadmin | La ficha |
| Requieren una acción | Un cobro que no se resolvió solo, un dominio pagado que no quedó andando, un CUIT que hay que habilitar | Superadmin | La ficha, Negocios o Dominios |
| Fallas y seguridad | Órbita no responde (y cuando vuelve), Orbi no responde o se quedó sin cupo, falló una tarea automática, se cortó una conexión nuestra. Solo a los superadmin: el gasto del mes y un ingreso desde un dispositivo nuevo | Superadmin y operador | La sección que corresponda |
| Resúmenes | Lo pendiente (todos los días a las 9), cómo cerró el día (a las 21), la semana y Orbi (los lunes) y el mes (el 1) | Superadmin; el de Orbi, también operador | Resumen u Orbi |

El mail que ya salía (a soporte o a `ALERTAS_PLATAFORMA_EMAIL`) sigue saliendo igual. «Órbita no
responde» y el gasto del mes dependen de dos funciones que corren afuera de la API y todavía no
están prendidas (`apps/api/DEPLOYMENT.md`, § El vigía y § Freno de gasto automático).

Del documento quedan afuera del 33 al 37: contestar desde el aviso y los botones necesitan cambios
en la app y compilarla de nuevo; quién tomó cada charla es un dato que hoy no se guarda; el resumen
que escribe Orbi es una llamada de IA por aviso; y «algo fuera de lo normal» pide un historial con
qué comparar.

### Cómo están escritos

El título dice qué pasó y con quién, y con eso alcanza para decidir si hay que abrirla: «Ana pide
hablar con una persona», «Pago rechazado: Lapacho Deco». El texto suma el dato que falta o lo que
hay que hacer, en frases cortas y con punto: «Mercado Pago no pudo hacer el débito automático.».
Sin signos de admiración, sin apodos para las cosas («la plata», «la charla») y sin repetir en el
texto lo que ya dice el título. La guía está junto a `AvisoAlEquipo`, en `avisos-del-equipo.ts`.

### Cuánto molestan

- **Tres niveles.** Lo urgente suena siempre (Órbita o una conexión caída, Orbi sin responder, el
  gasto al 100 %, un ingreso nuevo). Lo normal suena de día y de 22 a 8 llega callado. El lote de
  captación y los resúmenes, menos el de pendientes, solo aparecen. En Android no hay niveles: el
  sonido lo decide el canal, en los ajustes del teléfono (`CANALES` en
  `src/notificaciones/aviso.ts`).
- **Nada repetido.** Varios mensajes de la misma persona son un solo aviso, que en el iPhone se
  actualiza sin sonar («5 mensajes nuevos»). Mientras alguien del equipo la está atendiendo no
  sale ninguno. A quien hizo algo desde el superadmin no le llega su propio aviso.
- **Nada en catarata.** Pasados 12 avisos de un tipo en una hora, llega uno que lo dice y los demás
  quedan en «Recibidas».
- **Un aviso que falla no corta nada.** `avisar()` nunca tira y espera 5 segundos como mucho: el
  alta, el cobro o el mensaje que lo disparó sigue igual.

### Qué se lee con el teléfono bloqueado

Quién y qué, corto. Los correos, los teléfonos y las contraseñas que alguien haya escrito se tapan
siempre. Con «Ocultar montos y mensajes», tampoco se lee la plata ni lo que escribió la gente.

### «Notificaciones», al pie del menú del superadmin

Se ve solo adentro de la app (`apps/web/src/modules/superadmin/EsteTelefono.tsx` y `avisos/`). Lo
que se elige es de la persona y vale para todos sus teléfonos.

- **Recibidas:** las de los últimos 30 días, aunque se hayan borrado del teléfono. Tocar una abre
  lo mismo que la notificación.
- **Ajustes:** si ese teléfono las recibe (activarlas, abrir sus ajustes o mandar una prueba), qué
  tipos quiere y si oculta los montos y los mensajes.

### Cómo funcionan

1. La app consigue el permiso del teléfono y su token de Expo, y se lo cuenta a la página. A quien
   abre la app sin las notificaciones activadas, la página le muestra un cuadro para activarlas,
   que explica para qué son antes de gastar el pedido del sistema (pedido de Ale, 28/12/2026). Al
   aceptar llega una de prueba, y recién ahí dice que quedaron activadas. Si la persona dice «Ahora
   no», ese día queda una franja arriba de la pantalla y al siguiente el cuadro vuelve. Si el
   iPhone ya no lo pregunta (una vez le dijeron que no), el cuadro lleva a los ajustes. También se
   activan desde «Notificaciones», al pie del menú.

   La app trae además una invitación propia (`src/pantallas/InvitacionANotificaciones.tsx`), de
   antes de la de la web: a los 6 segundos, una vez por semana y hasta tres veces. Hoy la ve solo
   la cuenta de demostración, porque es la que Apple ya aprobó; en los teléfonos del equipo la
   tapa la de la web ([El contrato con la web](#el-contrato-con-la-web)).
2. La web ata ese token a la sesión del superadmin (`/api/app/dispositivo` → `POST
   /app/dispositivos` en la API, tabla `dispositivos_equipo`). La API exige que la sesión sea de
   alguien del equipo: con la de un negocio contesta 401.
3. Cuando pasa algo de la tabla de arriba, la API le manda el aviso a Expo, que lo entrega a
   Apple o a Google. Nunca tira: un aviso que no sale no puede voltear la consulta que lo disparó.
4. Al tocarlo, la app abre esa pantalla (pasando por el bloqueo del teléfono): directo si hay una
   sesión hecha; si no, por `/app?ir=<pantalla>`, que pide la contraseña y después va. La pantalla
   trae el lugar justo: la charla (`&canal=whatsapp&charla=<id>`), la consulta (`&consulta=<número>`) o la ficha
   del negocio.
5. El teléfono vale mientras viva la sesión: la sigue cuando el token de refresh rota, y se da de
   baja al cerrar sesión, al revocarla, al vencer, o si a la persona se la desactiva en Admins.

Las preferencias, el historial y lo que ya salió están en cuatro tablas que agrega la migración
`20261227180000_avisos_del_equipo`.

En Android los avisos de `soporte` no muestran su texto en la pantalla bloqueada (traen lo que
escribió alguien); se ve que hay un aviso, no qué dice.

### Lo que falta para que salgan de verdad

Al 28/12/2026 el iPhone tiene todo: falta confirmar que una llegue a uno de verdad. Android
espera a Firebase.

1. **El proyecto de Expo. Hecho (22/12/2026):** es `@orbita2026s-team/orbita-site`, y su
   `projectId` está en `app.json` (lo escribió `eas init`, junto con `owner` y el `slug`). Es lo
   que identifica a la app para el servicio de notificaciones.
2. **Android: Firebase. En espera por decisión de Ale (23/12/2026): «sin Android por ahora».**
   Mientras tanto la app de Android sale sin notificaciones y no las ofrece: «Notificaciones», al
   pie del menú del superadmin, dice «Sin notificaciones en esta versión» (`puedeRecibir` en
   `src/notificaciones/aviso.ts`; `app.config.js` le avisa a la app con `extra.conFirebase`).

   Por qué quedó en espera: Expo necesita la clave de una cuenta de servicio de Google (FCM V1),
   y la organización de Google de Órbita no deja crear claves (la política
   `iam.disableServiceAccountKeyCreation`, que Google le pone de fábrica a toda organización
   nueva: una clave es una contraseña que no vence). Hay que permitirlo en algún proyecto, y eso
   lo decide Ale. Lo recomendado cuando se retome: un proyecto de Google aparte, solo para la
   app y sin facturación; sacarle la política a ese proyecto, crear la clave y volver a ponerla
   (una clave ya creada sigue andando). Los pasos:

   - Un proyecto de Firebase con una app Android de paquete `site.orbita.app`. Su
     `google-services.json` va en esta carpeta (se puede commitear: son identificadores
     públicos) y `app.config.js` lo toma solo.
   - Una cuenta de servicio con el rol «Firebase Cloud Messaging API Admin» y su clave en JSON,
     que se carga en expo.dev (Credentials → Android → FCM V1 service account key) o con
     `eas credentials`. Esa clave no se commitea nunca.
   - Compilar de nuevo: el archivo de Firebase entra al compilar, no después.

   Firebase es gratis para esto.
3. **iPhone: la clave de notificaciones de Apple (APNs), cargada en Expo. Hecho (28/12/2026):** la
   cargó Ale. La app publicada (desde la 1.0.0) ya las trae, así que no hubo que compilar de nuevo.
   La clave no se creó sola porque el iPhone se compila en Codemagic y no en EAS. Es una vez; si
   hay que hacerlo de nuevo:

   - **Crearla en Apple:** developer.apple.com → Certificates, Identifiers & Profiles → Keys → «+»,
     con «Apple Push Notifications service (APNs)» marcado. El archivo `.p8` se baja una sola vez:
     se guarda como una contraseña y no se commitea nunca. Apple deja tener dos por cuenta, no
     vencen y una sirve para todas las apps: si ya hay una de otra app y está el archivo, se usa esa.
     **No revocar una que ya existe:** deja sin notificaciones a la app que la use.
   - **Cargarla en Expo:** en una terminal de verdad, desde esta carpeta,
     `npx eas-cli@latest credentials` → iOS → `production` → «Push Notifications: Manage your Apple
     Push Notifications Key». Pide el `.p8`, su Key ID y el Team ID de la cuenta, o iniciar sesión en
     Apple para crearla ahí mismo. También se puede desde
     `https://expo.dev/accounts/orbita2026s-team/projects/orbita-site/credentials/ios`. No cambia
     ningún archivo del repositorio.

   Sin la clave el teléfono se registra igual y el aviso no llega. La API lo anota en su registro
   (`InvalidCredentials`) cuando sale el aviso siguiente.
4. **La API y la web en producción. Hecho (28/12/2026):** las migraciones
   `20261222150000_dispositivos_equipo` y `20261227180000_avisos_del_equipo`, la API con la lista
   completa y la pantalla «Notificaciones». No hizo falta ningún secreto nuevo; `EXPO_ACCESS_TOKEN`
   solo si se prende la seguridad reforzada en expo.dev (`apps/api/DEPLOYMENT.md` § Notificaciones
   de la app). Dos avisos siguen apagados porque dependen de algo que corre afuera de la API: Órbita
   caída y el gasto del mes (mismo archivo, § El vigía y § Freno de gasto automático).
5. **Probarlo en un teléfono de verdad**, con la app en primer plano, en el fondo y cerrada.

Los pasos al día de cada uno: `https://docs.expo.dev/push-notifications/push-notifications-setup/`.

### Permisos

Las notificaciones suman el permiso de mostrarlas y nada más. `expo-notifications` trae de
arrastre una docena de permisos para poner un número sobre el ícono en teléfonos de cada marca:
están bloqueados en `app.json` (`android.blockedPermissions`), junto con el de cámara (ver
`app.config.js`). `expo-local-authentication` suma dos para pedir la huella o la cara
(`USE_BIOMETRIC` y `USE_FINGERPRINT`, el de los Android viejos); no se le pregunta nada a la
persona por ellos. La app ya no pide ubicación. **Desde ese cambio no se volvió a compilar: hay
que mirar qué declara el APK** (`aapt dump permissions app-release.apk`) y anotarlo acá.

## Qué se probó y qué falta

**Lo que se probó fue la versión anterior** (07/12 y 21/12/2026): la app compilada en modo
release, en un emulador de teléfono (1080×2400) y uno de tablet (2560×1600) con Android 15, contra
la web y la API locales y la base de desarrollo. De eso, lo que esta versión conserva sin cambios:

- **Abrir:** una sola carga (la de la app) hasta que la pantalla se ve; con sesión va derecho, sin
  ella al formulario. Contraseña incorrecta: avisa en el formulario.
- **Teclado:** el campo enfocado queda a la vista en el teléfono y en la tablet.
- **Barra de estado y franja de abajo** del color de la página, en tema claro y oscuro, y
  oscurecidas con un cuadro encima.
- **Atrás:** cierra un cuadro y el cajón del menú; vuelve una pantalla; en el inicio manda la app
  al fondo y al volver sigue ahí, al instante.
- **Sesión:** cerrar sesión vuelve a la entrada y atrás no vuelve; con la sesión vencida vuelve a
  la entrada y se entra de nuevo.
- **Archivos:** una descarga que arma la página abre el menú de compartir; imprimir abre la
  impresión del teléfono.
- **Sin internet / web caída / web colgada / carga trabada:** cada una con su aviso, y sigue sola
  cuando vuelve internet.
- **Sin gastar batería con la pantalla quieta** (medido con `dumpsys gfxinfo`).
- **El bloqueo** (21/12, con una cuenta de superadmin de prueba): recién entrado no se pide nada
  más; al cerrar y abrir queda tapada desde el primer instante y el pedido del sistema sale solo;
  sin bloqueo de pantalla lo explica; con PIN y con huella (un dedo que no es no pasa); cancelar
  deja la pantalla de bloqueo sin insistir; 12 segundos afuera no piden nada y 68, sí; "Entrar con
  email y contraseña" cierra la sesión; un lector de pantalla no ve lo que hay debajo. Eso fue en
  Android. Lo de la 1.0.2 (sale solo en un iPhone, y el paso al email) se recorrió el 28/12 con el
  código de la app en un iPhone simulado, que imita el orden de los estados y las respuestas de iOS.
- **Abrir directo en el superadmin** (28/12, con el código de la app en un teléfono simulado y una web
  de mentira): con la sesión hecha, la primera vez en el teléfono, con la sesión vencida, desde una
  notificación (cerrada, abierta, con el formulario a la vista y con la sesión recién vencida), sin
  internet al abrir, y cancelando o sin pasar Face ID. En todos llega a donde tiene que llegar y el
  panel no se ve antes del desbloqueo. Falta en un teléfono de verdad.
- **El superadmin dentro de la app:** atrás cierra su cajón y sus cuadros. A 390 px, las 19
  secciones y la ficha de un negocio sin desbordes.

**El arranque animado (1.0.3, 30/12/2026):** en el emulador de teléfono con Android 15, con la app compilada en EAS
(perfil `preview`, contra producción), grabado y mirado cuadro por cuadro. Pasa de la imagen de arranque a la animación
sin salto; en claro y en oscuro; sin sesión termina justo donde está el formulario; con la sesión anotada, el pedido del
PIN sale solo a los 2,2 segundos de tocar el ícono, cuando el planeta ya llegó; un toque la saltea; sin internet deja la
pantalla «Sin conexión», que sigue sola cuando vuelve. En tablet, acostado y en un teléfono chico se miró el mismo
dibujo en un navegador.

En un **iPhone simulado** (iPhone 17, iOS 26; § 6 de Cómo se prueba): en claro, en oscuro y con la sesión anotada. La
animación sigue a la imagen de arranque sin salto, y **Face ID sale solo**, cuando el planeta ya llegó. Dos cosas que ahí
no se pueden juzgar y hay que mirar en un iPhone de verdad: un negro corto antes de la imagen de arranque, y alguna
pausa mientras se carga la página (en la Mac virtual se congela hasta la ruedita del propio iOS).

**De la versión solo del equipo (22/12/2026):** pasan las pruebas automáticas (207 de la app al
23/12, las de `lib/app` de la web y las de la API) y se recorrió esto en un navegador que se hace pasar por
la app (con su marca en el User-Agent y la app simulada adentro de la página), contra la web y la
API locales, con una cuenta del equipo de prueba y un servidor que hace de Expo:

- [x] **La entrada:** dice «Equipo de Órbita», no ofrece nada de clientes y nada se anima sin
      parar. Con la cuenta de un negocio avisa, cierra la sesión que se abrió y se queda ahí.
- [x] **Entrar con una cuenta del equipo:** cae en el superadmin, y la página le avisa a la app
      que hay una sesión del equipo.
- [x] **«Notificaciones», al pie del menú:** dice «Sin activar»; el cuadro ocupa la pantalla (no
      queda encerrado en el cajón del menú); al activarlas la web registra el teléfono y el cuadro
      pasa a decir que llegan.
- [x] **«Probar en este teléfono»:** la prueba llega al servicio de Expo por el canal `avisos`.
- [x] **Una consulta desde la web pública:** llega por el canal `soporte`, lleva a Soporte y no
      trae nada de ningún negocio.
- [x] **Tocar el aviso** (`/app?ir=…`): abre Soporte. Con una pantalla que no es del superadmin,
      va a su inicio.
- [x] **Cerrar sesión:** la web manda el token del teléfono y queda dado de baja (la tabla queda
      sin ese teléfono).
- [x] **Sin sesión del equipo, la API no registra un teléfono** (401).

Falta:

- [ ] **Recorrer la app compilada.** El 23/12/2026 salió el primer instalable de EAS (perfil
      `preview`, versión 1.0.0, compilación 1, contra producción) y compiló al primer intento.
      Falta instalarlo y recorrer lo de arriba con la app de verdad: entrar, el bloqueo, abrir el
      link de la ficha de un negocio (tiene que ir al navegador de la app), subir una imagen desde
      Correo, bajar un archivo de Leads, que «Notificaciones» diga «Sin notificaciones en esta
      versión», y mirar los permisos del APK. La invitación nativa, el permiso del sistema y el
      aviso con la app en el fondo o cerrada se prueban recién con Firebase.
- [ ] **Que una notificación llegue a un iPhone de verdad.** La clave de Apple está cargada en Expo
      desde el 28/12/2026. En Android falta Firebase
      ([Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)).
- [ ] **Un teléfono Android de verdad:** velocidad con una GPU real, la cámara de verdad, y la
      huella de verdad.
- [ ] **Android 16:** la imagen del emulador se cae sola en esta computadora; todo se probó en 15.
- [ ] **Un iPhone de verdad.** En el simulado se ve que abre, cómo se ve y que Face ID sale solo. En el de
      Ale falta mirar: que el arranque corra fluido y sin negro antes del planeta, y que después de dos
      intentos de Face ID el iPhone ofrezca «Usar email y contraseña».
- [ ] **Un iPad: nada.** Se revisó la configuración (orientaciones, iPad), no el funcionamiento.
- [ ] **El desbloqueo con la cara en Android** y un teléfono que solo tenga patrón.
- [ ] **Contra producción con la app compilada.** Todo fue contra la web local con `next dev`.

## Limitaciones conocidas

- **En Expo Go no está el módulo de cookies** (es código nativo propio). En Android, si se
  cierra Expo Go a los pocos segundos de usar la app, al volver puede pedir el login otra vez, y
  en ese caso el servidor cierra también las otras sesiones de esa persona. En un build
  compilado no pasa.
- **Lo que se abre en el navegador de la app no comparte la sesión con la app.** El panel de un
  negocio abierto desde su ficha muestra su login, como en cualquier navegador.
- **Atrás mientras la app muestra su pantalla de carga saca de la app**, como en el arranque.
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
  desde un respaldo puede encontrarse con que la app le pide entrar otra vez. Entra de nuevo y sigue.

## Compilar y publicar

Ale quiere la app publicada en App Store y Play Store (22/12/2026), aunque la usen cuatro
personas. Los builds se hacen en la nube con EAS, desde esta carpeta. No hace falta Mac.

La cuenta de Expo es la del equipo (`orbita2026`, con el mail de contacto) y el proyecto es
`@orbita2026s-team/orbita-site` (`https://expo.dev/accounts/orbita2026s-team/projects/orbita-site`).
La app ya está enlazada: `app.json` trae `owner`, `slug` y `extra.eas.projectId`, y esos tres no
se cambian a mano (identifican a la app para los builds y para las notificaciones).

```
npx eas-cli@latest whoami         # ¿hay sesión en esta máquina? Si no, `login`
npx eas-cli@latest login          # la cuenta de Expo del equipo
npx eas-cli@latest build --profile preview --platform android     # un .apk para instalar a mano
npx eas-cli@latest build --profile preview --platform ios         # para iPhones registrados
npx eas-cli@latest build --profile production --platform all      # lo que va a las tiendas
npx eas-cli@latest submit --profile production --platform all     # lo sube a App Store Connect y Google Play
```

`eas login` y el login de Apple piden datos por teclado: hay que correrlos en una terminal de
verdad (desde Claude Code, abriendo una ventana de PowerShell; con el prefijo `!` no andan).
Sin teclado (un agente), la sesión de Expo se abre con
`eas login --device --non-interactive`: imprime una dirección de expo.dev para aprobar desde un
navegador que ya tenga la sesión, la página muestra un número, y se termina con
`eas login --device --non-interactive --resume <id> --match <número>`.

Los perfiles están en `eas.json`: `staging` (contra caudaliguazu.com.ar), `preview` (contra
producción, para repartir a mano) y `production`. **Mientras llegan las tiendas, el `.apk` de
`preview` ya sirve para instalarla a mano en un Android** y probarla de verdad.

Lo que viaja a Expo en cada build lo decide `.easignore`, en la raíz del repositorio: solo esta
carpeta (unos 2 MB), sin la web ni la API. Cuando ese archivo existe, EAS deja de mirar los
`.gitignore`: lo que no tiene que viajar de `apps/mobile` está repetido ahí. Si cambia
`apps/mobile/.gitignore`, cambia también `.easignore`.

Un build de Android sin `google-services.json` sale igual, sin notificaciones, y lo deja dicho en
el registro del build (`[Órbita] Sin google-services.json…`). Es lo que pasa hoy
([Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)).

**Cada versión lleva su entrada en el cartel de novedades** (`apps/web/src/modules/superadmin/novedades/lista.ts`):
al subir el número en `app.json`, arriba de todo van dos o tres cambios que el equipo note, con esa
`version`. El cartel sale cuando el teléfono ya la tiene instalada. Sin la entrada falla
`pnpm test` de `apps/web`.

Los builds quedan en `https://expo.dev/accounts/orbita2026s-team/projects/orbita-site/builds`:
de ahí se baja el instalable (o se abre el link desde el teléfono). En el plan gratis el archivo
se guarda 14 días; pasado ese tiempo se compila de nuevo. La firma de Android (el keystore) la
creó y la guarda Expo: es la misma para todos los builds, y con ella una versión nueva se instala
encima de la anterior.

### iPhone: se compila en Codemagic

Decisión de Ale (23/12/2026): la app de iPhone se compila y se sube con Codemagic, como sus otras
apps, y no con EAS (que para firmar pide iniciar sesión en la cuenta de Apple desde una terminal).
La configuración es `codemagic.yaml`, en la raíz del repositorio:

- **`orbita-ios`** compila, firma y sube el `.ipa` a App Store Connect. Disparo manual desde el
  panel de Codemagic: la cuenta gratis tiene 250 minutos de Mac por mes para todas las apps de
  Ale, y cada build gasta una parte.
- **`orbita-ios-alta`** se corre una sola vez: registra `site.orbita.app` en la cuenta de Apple
  con la capacidad de notificaciones y crea su perfil de App Store. Después hay que traer el
  perfil a Codemagic (Teams → Code signing identities → iOS provisioning profiles → Fetch
  profiles).

En Codemagic la app está sumada por la dirección pública del repositorio, no por la integración
de GitHub (la cuenta de Codemagic de Ale no ve la organización): no hay disparo por push. El
número de compilación lo pone Codemagic (`ORBITA_BUILD_NUMBER`, que lee `app.config.js`).

El alta ya se corrió (23/12/2026): el identificador está registrado con notificaciones y su
perfil quedó en Codemagic como `orbita_appstore_push`. En App Store Connect la app se llama
**«Órbita Equipo»**, porque «Órbita» ya lo usaba otra app; debajo del ícono sigue diciendo
«Órbita» (sale de `app.json`). En Google Play sí se llama «Órbita».

Para las notificaciones, Expo tiene además la clave de Apple desde el 28/12/2026
([cómo se carga](#lo-que-falta-para-que-salgan-de-verdad)).

### Android: la consola de Google Play

La app está creada en la consola de Google Play de Ale (cuenta personal), con el paquete
`site.orbita.app` y el nombre «Órbita» (23/12/2026). El `.aab` lo compila EAS
(`eas build --profile production --platform android`) y se sube a mano a la consola: `eas submit`
pide la clave de una cuenta de servicio de Google, que hoy no hay. Por ser una cuenta personal,
antes de publicar Google exige una prueba cerrada con 12 testers durante 14 días seguidos.

### Antes de mandar a las tiendas

**Cuentas y plata**

- [x] **Cuenta de Expo** (gratis): compila la app en la nube, la manda a las tiendas y entrega
      las notificaciones. El plan gratis tiene un tope de builds por mes (expo.dev/pricing).
      Hecha el 22/12/2026, con la app enlazada.
- [ ] **Proyecto de Firebase** (gratis), para las notificaciones de Android. En espera por
      decisión de Ale (23/12/2026): antes hay que permitir crear una clave en la organización de
      Google ([Notificaciones](#lo-que-falta-para-que-salgan-de-verdad)).
- [ ] **Cuenta de Google Play Console** (USD 25, una vez) y **de Apple Developer** (USD 99 por
      año). Se puede publicar con una cuenta personal; cambia esto:
      - **Apple, personal:** en la tienda figura como vendedor el nombre legal de la persona, no
        "Órbita". A nombre de la empresa pide un número D-U-N-S, que tarda días.
      - **Google, personal:** a las cuentas personales nuevas les exige, antes de publicar, una
        prueba cerrada con al menos 12 personas anotadas durante 14 días seguidos. El equipo son
        cuatro: hay que sumar ocho personas más o abrir la cuenta a nombre de la empresa.
      - En las dos tiendas la app se puede transferir a otra cuenta más adelante.
      (Requisitos al 07/12/2026, de `support.google.com/googleplay/android-developer/answer/14151465`
      y `developer.apple.com/support/enrollment/`: confirmarlos ahí antes de pagar.)

**Lo que cambia por ser una app solo del equipo**

- [x] **Una cuenta para los revisores que no vea datos de clientes.** Apple y Google piden un
      usuario y una contraseña para revisar la app, y el superadmin muestra los datos de todos los
      negocios. Resuelto el 23/12/2026 con la **cuenta de demostración** (rol `REVISOR`): entra
      sin el código por mail, la API le niega todo salvo su propia sesión, y lo que ve (Resumen,
      Negocios y Soporte) son negocios y consultas inventados que arma la web
      (`apps/web/src/lib/platform/demo`). Se crea desde Superadmin → Admins, y su usuario y su
      contraseña viven solo en las consolas de las tiendas. Detalle: `apps/api/DEPLOYMENT.md`,
      § La cuenta de demostración para las tiendas.
- [ ] **El riesgo de que la rechacen por ser de uso interno.** Las tiendas son para apps que usa
      el público; una herramienta de cuatro personas de la empresa puede ser rechazada (en Apple,
      además, por «sitio web empaquetado», regla 4.2). Lo que juega a favor: tiene carga, errores,
      navegación y bloqueo propios, y avisa con notificaciones. La alternativa si la rechazan es
      repartirla en privado: TestFlight en iPhone y la pista de prueba interna en Google Play.
- [ ] **En la ficha no se promete nada a los negocios:** es la herramienta del equipo.

**Decidir**

- [ ] El identificador `site.orbita.app` (no se cambia nunca más) y el nombre "Órbita".
- [ ] Si la app sale también para iPad (`supportsTablet` en `app.json`; hoy sí). Con iPad, Apple
      pide capturas de iPad y la revisa ahí también.
- [ ] Confirmar los 60 días de la sesión del equipo adentro de la app.

**De la web y la API**

- [x] Subir a producción este cambio: `apps/web` (la entrada solo del equipo, «Notificaciones» en
      el superadmin) y `apps/api` (la migración `20261222150000_dispositivos_equipo` y los avisos
      del equipo). Hecho el 23/12/2026.

**De las tiendas**

- [ ] Capturas de pantalla (con datos de ejemplo, no de clientes), descripción, categoría
      (Negocios), clasificación por edad.
- [ ] Política de privacidad: `https://orbita.site/privacidad`. Eliminación de datos:
      `https://orbita.site/eliminacion-de-datos` (Google la pide).
- [ ] Formularios de datos (privacidad de Apple, seguridad de los datos de Google): la app usa
      la cámara y las fotos solo cuando la persona sube algo, manda notificaciones, y no comparte
      datos con terceros. En Android no pide el permiso de cámara (la foto la saca la app de
      cámara del teléfono) y las fotos se eligen con el selector del sistema.

## Pendientes, en el orden que conviene

1. **Instalar el `.apk` de `preview` en un Android de verdad** (el primero salió el 23/12/2026)
   y recorrer la lista de [Qué se probó y qué falta](#qué-se-probó-y-qué-falta).
2. **Firebase**, para que las notificaciones lleguen a ese Android. En espera: lo decide Ale
   ([por qué](#lo-que-falta-para-que-salgan-de-verdad)).
3. **Las cuentas de Google Play y de Apple**, y decidir a nombre de quién. La de Google conviene
   abrirla ya: la verificación tarda y, si es personal, corre la prueba de 14 días.
4. **Crear la cuenta de demostración** desde Superadmin → Admins (rol «Revisor de las tiendas»),
   elegirle la contraseña y cargarla en las dos consolas. La ficha y lo que se declara está en
   [`tiendas/ficha.md`](tiendas/ficha.md).
5. **Que Ale confirme los 60 días** de la sesión del equipo adentro de la app.
6. **Limpiar lo que quedó de la versión anterior:** los `useEnApp()` de las pantallas de Tienda y
   Turnos, y en la API `NotificacionesAppService`, `APP_MEMBER_REFRESH_DAYS` y la tabla
   `dispositivos_app` (en dos pasos: primero el código, después la tabla).
7. **Las notificaciones del iPhone:** confirmar en un teléfono que llegan, con la app en primer
   plano, en el fondo y cerrada ([lo que falta](#lo-que-falta-para-que-salgan-de-verdad)).
8. **Tapar la app en la lista de recientes** (`FLAG_SECURE`) y **actualizaciones sin pasar por las
   tiendas** (`expo-updates`): ideas.

## Si cambia el logo

`node scripts/generar-iconos.cjs` regenera los íconos y la imagen de arranque desde
`apps/web/public/icon-512.png`. Usa el `sharp` instalado en `apps/web`.

El arranque animado dibuja el logo por piezas, con las medidas de `logo.svg` escritas en
`src/pantallas/Arranque.tsx` y `src/arranque/tiempos.ts`: si el logo cambia, cambia ahí también.

Las demás pantallas de la app (carga, bloqueo, avisos) llevan además el logo con el nombre y el horizonte.
El mismo guion los dibuja: la marca está en `MARCA`, el nombre en `NOMBRE` (Geist 800, en curvas) y los colores
son los de `apps/web/src/modules/superadmin/cielo.ts`. Si alguno cambia, cambia en los dos lados: la entrada
(`apps/web/src/pages/app/index.tsx`) dibuja lo mismo con código.
