# apps/mobile — la app de iOS y Android de Órbita

Es un armazón nativo (Expo / React Native) que muestra el **superadmin** de la web de Órbita
adentro de una vista web. **Es solo del equipo de Órbita** (quienes administran la plataforma): el
panel de un negocio no se abre acá. Antes de tocar algo, leé `README.md`: explica qué es, por qué
está armada así y cuál es el contrato con `apps/web`.

## Expo cambió: no confíes en lo que recordás

Expo saca cambios incompatibles en cada versión del SDK: las APIs que recordás pueden estar
renombradas, movidas o borradas. Antes de escribir código que toque una API de Expo, de EAS o de
React Native:

1. Mirá la versión mayor de `expo` en `package.json`.
2. Buscá la documentación de esa versión: `https://docs.expo.dev/versions/v<mayor>.0.0/`
3. Para lo demás, `https://docs.expo.dev/llms.txt` es el índice de toda la documentación, con
   correcciones a errores comunes. Y los tipos instalados en `node_modules` son la fuente más
   confiable de la firma de cada función.

Ejemplos de este proyecto (SDK 58): `expo-file-system` se usa con `File`, `Directory` y `Paths`
(lo de antes tira error al correr); en Android la app siempre va de borde a borde y la ventana no
se achica con el teclado; `newArchEnabled` se ignora y `edgeToEdgeEnabled` ya no figura en la
referencia de `app.json`.

## Comandos

```bash
npx expo install <paquete>   # SIEMPRE en vez de pnpm add: resuelve la versión compatible con el SDK
pnpm start                   # servidor de desarrollo (Expo Go)
pnpm typecheck
pnpm test                    # vitest: la lógica que no necesita un teléfono
pnpm doctor                  # revisa dependencias y configuración
```

Corré `pnpm typecheck` y `pnpm test` antes de dar algo por terminado.

## Reglas de este proyecto

- **La app es del equipo y no sabe de negocios.** Quién entra lo decide la web
  (`apps/web/src/lib/app/destino.ts`: solo un `platform_admin`), y adentro se ve el superadmin y
  nada más. Si te encontrás sumando algo para el dueño de un negocio (su panel, sus avisos), no va
  acá: fue una decisión de Ale (22/12/2026) sacar todo eso.
- **La sesión es de la web.** La app no guarda contraseñas ni tokens, no llama a la API y no toca
  las cookies. El token de refresh es de un solo uso y el servidor cierra todas las sesiones si
  ve uno repetido: una segunda copia en la app es eso.
- **El bloqueo (`src/bloqueo/`) tapa la vista web, no reemplaza a la sesión.** Con la sesión
  hecha, la app pide lo que desbloquea el teléfono (huella, cara, patrón o PIN) al
  abrirse y al volver tras más de un minuto. La regla es lógica pura (`regla.ts`, con sus casos en
  `__tests__/regla.test.ts`): "ya demostró quién es" solo lo dan el pedido del sistema o haber
  entrado recién con la contraseña, y eso último solo se le cree a la entrada (`/app`). No se
  guarda ningún secreto: el archivo de `guardado.ts` es un recordatorio para taparse antes, no una
  llave. Si agregás otra forma de destrabar, que no sea algo que una página pueda decir sola.
  README, § El bloqueo.
- **El arranque animado (`src/pantallas/Arranque.tsx`) tapa toda la app dos segundos**, así que no
  puede fallar ni trabarse: un solo reloj con `useNativeDriver`, solo posición, giro, tamaño y
  opacidad, y figuras rellenas, nunca `borderWidth` (en un iPhone cada círculo con borde es una
  imagen de su tamaño, y ahí hay círculos de dos pantallas de alto). Las medidas y los tiempos son
  lógica pura con pruebas (`src/arranque/`). README, § El arranque.
- **Toda navegación pasa por `src/navegacion/clasificar.ts`.** Es lógica pura con pruebas: una
  regla nueva va con su caso en `__tests__/clasificar.test.ts`. Adentro se abre el superadmin
  (`RUTA_DEL_EQUIPO`), la entrada y recuperar la contraseña; lo de un negocio va siempre al
  navegador de la app.
- **El guion (`src/puente/guion.ts`) corre adentro de la página**, no en la app: es texto,
  JavaScript de siempre, y no puede depender de cómo está hecha la web por dentro. Lo que mande
  tiene que estar en `mensajes.ts`, y se prueba contra un DOM simulado.
- **El guion corre antes que la página: en Android todavía no existe ni `<html>`.** Lo que
  necesite `document.documentElement` o `document.body` va en `prepararPagina()`, que espera a
  que aparezcan. Usarlos directo al arrancar falla callado (pasó: el cambio de tema no se
  vigilaba).
- **Las notificaciones** (`src/notificaciones/`) son las del equipo: la app no sabe de eventos.
  Muestra lo que llega, abre la pantalla del superadmin que trae (directo si hay una sesión hecha;
  si no, por `/app?ir=…`; y solo si empieza con `/superadmin`) y le cuenta a la página el permiso y
  el token; el teléfono lo registra la
  web, con la sesión del superadmin. Lo que se puede probar sin teléfono va en `aviso.ts`, con su
  caso en `__tests__/aviso.test.ts`. Los ids de los canales de Android (`soporte`, `negocios`,
  `avisos`) no se cambian nunca: los nombra la API (`avisos-del-equipo.ts`). Las de los negocios
  (un pedido, una reserva) no vuelven a la app sin una decisión de Ale. En Android, una app
  compilada sin Firebase no las ofrece (`puedeRecibir`, con `extra.conFirebase` de
  `app.config.js`): es lo que sale hoy, por decisión de Ale (23/12/2026). README, § Notificaciones.
- **Lo que se sube a Expo al compilar es solo esta carpeta**: lo dice `.easignore`, en la raíz
  del repositorio, que reemplaza a los `.gitignore` para EAS. Si sumás algo que no tiene que
  viajar (un archivo con claves, una carpeta generada), va ahí además de en `.gitignore`.
- **No hay Expo Router**: es una sola pantalla (`src/Armazon.tsx`). Si algún día hay pantallas
  nativas de verdad, ahí se suma.
- **Las carpetas `ios/` y `android/` no se versionan ni se editan a mano**: se generan. Lo
  nativo se configura en `app.json` y con plugins. El único código nativo propio es
  `modules/orbita-nativo` (Android): guarda las cookies de la vista web y manda la app al fondo
  con el botón atrás en vez de cerrarla.
- **`app.config.js` completa a `app.json`** con lo que un JSON no puede decir: que la cámara y la
  pantalla táctil son opcionales (si no, Google Play no ofrece la app a tablets y Chromebooks que
  no las tienen) y el permiso de http solo cuando se compila contra la web local. Todo lo demás
  va en `app.json`.
- **El permiso de cámara está bloqueado a propósito** (`blockedPermissions` en `app.json`). Con
  el permiso declarado y sin conceder, `react-native-webview` saca "Cámara" del selector de
  fotos; sin declararlo, la foto la saca la app de cámara del teléfono. No lo sumes salvo que la
  web pase a usar la cámara en vivo, y en ese caso hay que pedirlo antes de abrir el selector.
- **Una librería nativa puede traer permisos de arrastre.** `expo-notifications` suma una
  docena (el número sobre el ícono, para cada marca de teléfono): están en `blockedPermissions`.
  Después de sumar, sacar o actualizar una, mirar qué declara el APK
  (`aapt dump permissions app-release.apk`). El primer build de EAS salió el 23/12/2026 (ya sin el
  permiso de ubicación): falta mirar qué declara.
- **Cambiar `app.json` o `app.config.js` pide `expo prebuild` otra vez** antes de compilar en
  local: Gradle compila lo que hay en `android/`, que se genera de esos dos archivos.
- **Se puede compilar acá sin EAS** para probar la app de verdad en un emulador (README, § La app
  compilada, en un emulador). `expo prebuild` cambia los scripts `android`/`ios` de
  `package.json`: deshacelo antes de terminar.
- **Expo Go solo trae sus propios módulos nativos.** Si sumás una librería con código nativo, la
  app pasa a necesitar un build de desarrollo para probarse: hay que sumar `expo-dev-client` y un
  perfil `development` en `eas.json`, que hoy no están.
- Los textos que ve la persona van en español rioplatense, como en la web.
