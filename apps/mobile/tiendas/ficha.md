# La ficha de la app en las tiendas

Lo que se carga en Google Play Console y en App Store Connect para publicar la app. Decisiones de
Ale del 23/12/2026: se publica **pública** (aparece al buscar) y a quienes la revisan se les da una
**cuenta de demostración** (rol `REVISOR`). En Google Play se llama **«Órbita»**; en App Store,
**«Órbita Equipo»**, porque Apple no dejó usar «Órbita» (ya lo tiene otra app).

Este repositorio es público: **acá no va ninguna contraseña**. El usuario y la contraseña de la
cuenta de demostración se cargan a mano en cada consola y viven solo ahí.

Regla de la ficha: no se le promete nada a los negocios. Es la herramienta del equipo, y se dice
arriba de todo para que el dueño de un negocio que la encuentre no la baje por error.

## Textos

| Campo | Texto | Tope |
|---|---|---|
| Nombre | `Órbita` (Play) · `Órbita Equipo` (App Store) | 30 |
| Descripción breve (Play) | `La herramienta del equipo de Órbita para atender a los negocios desde el celular` | 80 |
| Subtítulo (App Store) | `La herramienta del equipo` | 30 |
| Texto promocional (App Store) | `La herramienta del equipo de Órbita: las consultas de soporte, los negocios y el resumen de la plataforma, desde el celular.` | 170 |
| Palabras clave (App Store) | `órbita,equipo,soporte,panel,administración,negocios,tiendas,turnos` | 100 |
| Categoría | «Economía» (Play: así llama la consola en español a la de empresa) · «Economía y empresa», con «Productividad» de secundaria (App Store) | |
| Correo de contacto | `soporte@orbita.site` | |
| Sitio web | `https://orbita.site` | |
| Política de privacidad | `https://orbita.site/privacidad` | |
| Eliminación de datos | `https://orbita.site/eliminacion-de-datos` (Play, y «opciones de privacidad del usuario» en App Store) | |
| URL de soporte (App Store) | `https://orbita.site/nosotros` (no hay una página de ayuda pública; si se arma, va esa) | |
| Derechos (App Store) | `2026 Órbita` | |

### Descripción completa

La misma en las dos tiendas, con las palabras de cada sistema. Ninguna de las dos nombra las
notificaciones mientras no lleguen a ningún teléfono (README, § Notificaciones): cuando lleguen, se
suma el renglón del final.

Google Play:

```
Órbita es la app del equipo que administra la plataforma Órbita (orbita.site), el sistema con el que los negocios venden por internet, dan turnos y toman reservas.

Es una herramienta interna: solo entra quien forma parte del equipo de Órbita.

¿Tenés un negocio en Órbita? Tu panel no está en esta app. Entrá desde el navegador a orbita.site con tu cuenta de siempre.

QUÉ HACE EL EQUIPO DESDE LA APP
• Atender las consultas de soporte de los negocios y responderlas en el momento.
• Ver el resumen de la plataforma: negocios activos, altas y actividad.
• Consultar la ficha de cada negocio.

HECHA PARA EL CELULAR
• Bloqueo con huella, rostro, patrón o PIN: el panel queda protegido aunque el teléfono esté desbloqueado.
• Funciona en teléfonos y tablets, en modo claro y oscuro.
• Subida de imágenes y descarga de archivos desde el panel.

PRIVACIDAD
La app no muestra publicidad ni comparte datos con terceros. Política de privacidad: https://orbita.site/privacidad
```

App Store: igual, salvo que empieza con «Órbita Equipo es la app del equipo…» y que el bloque del
celular dice:

```
• Bloqueo con Face ID, Touch ID o el código del teléfono: el panel queda protegido aunque el teléfono esté desbloqueado.
• Funciona en iPhone y iPad, en modo claro y oscuro.
```

El renglón que se suma después de «Consultar la ficha de cada negocio.» cuando las notificaciones
lleguen de verdad:

```
• Recibir un aviso en el teléfono cuando entra una consulta, se suma un negocio o hay algo para revisar.
```

## Lo que se declara

Tiene que ser lo que la app hace de verdad. Si la app cambia, esto se revisa.

### Acceso a la app (las dos tiendas)

- Toda la app está detrás de un inicio de sesión.
- Se entrega la cuenta de demostración: correo y contraseña, **sin código de verificación** (el
  resto del equipo sí recibe un código por mail; esa cuenta no, a propósito).
- La cuenta de demostración ve negocios y consultas de ejemplo. No puede leer ni cambiar nada
  real: el servidor le niega todo salvo su propia sesión.

Nota para quien revisa (App Store Connect → Información para la revisión; en inglés), tal como
quedó cargada:

```
Órbita (orbita.site) is a SaaS platform from Argentina for small businesses: online stores, appointments and bookings. This app is the tool our own platform staff uses to run the service: support inbox, list of businesses and a platform summary. Business owners do not use this app; they use the web panel.

Sign in with the demo account provided. It signs in with email and password only (no verification code) and shows sample data, so you can open every screen without seeing real customer information. The demo account is read-only, except for replying to and closing support requests, which is simulated.

What is native in the app: a Face ID / Touch ID / passcode lock every time the app is opened, native photo and file upload, the share sheet and printing, its own loading, offline and error screens, and it follows the system appearance (light and dark).
```

### Anuncios

No tiene. Tampoco usa el ID de publicidad: el `.aab` no trae el permiso `AD_ID` (mirado en el
manifiesto del build de producción del 23/12/2026).

### Clasificación de contenido

- Tipo de app: utilidad / productividad (en el cuestionario de Play, «Todos los demás tipos de
  aplicaciones»).
- Sin violencia, contenido sexual, lenguaje ofensivo, drogas, apuestas ni compras.
- Los usuarios intercambian mensajes: sí, de forma limitada (el equipo responde las consultas de
  soporte de los negocios; no es un chat abierto entre usuarios).
- No comparte la ubicación (el `.aab` no pide el permiso).
- En App Store dio **4+**: todo «no» o «ninguna», salvo «Mensajería y chat».
- En Google Play (cuestionario de la IARC, con el correo `soporte@orbita.site`) dio **apta para
  todo público** (PEGI 3, ESRB «Everyone», «L» en Brasil) con el aviso «Interacción de usuarios», y
  **16 en Alemania** (la USK sube la edad cuando hay mensajes sin moderación). Lo respondido: no
  trae contenido sujeto a clasificación; los usuarios intercambian mensajes, sin bloqueo, denuncia
  ni moderación; muestra contenido en línea (el panel se carga de la web) sin violencia,
  sexualidad, lenguaje ofensivo ni drogas; no vende nada, no comparte la ubicación, no es un
  navegador ni una app de noticias.

### Público

Mayores de 18 años. No está dirigida a menores.

### Derechos sobre el contenido (App Store)

No contiene, muestra ni accede a contenido de terceros: lo que se ve es de la propia plataforma.

### Datos (seguridad de los datos en Play, privacidad de la app en App Store)

Lo mismo en las dos tiendas. Todo se usa para que la app funcione, queda vinculado a la cuenta y
**nada se comparte ni se usa para seguimiento** (el píxel de Meta de orbita.site no corre en `/app`,
`/login` ni `/superadmin`, y la app no trae analítica ni reporte de errores de terceros).

| Dato | En App Store | En Google Play | ¿Obligatorio? | Para qué |
|---|---|---|---|---|
| Nombre | Nombre | Nombre | Sí | La cuenta de cada persona del equipo |
| Correo electrónico | Dirección de correo electrónico | Dirección de correo electrónico | Sí | Iniciar sesión |
| Identificador de la cuenta | ID de usuario | IDs de usuario | Sí | La sesión |
| Mensajes | Correos electrónicos o mensajes de texto · Atención al cliente | Correos electrónicos · Otros mensajes en la aplicación | Solo si escribe uno | Las consultas de soporte que responde el equipo y los correos que manda desde el panel |
| Fotos y videos | Fotos o vídeos | Fotos · Vídeos | Solo si sube uno | Adjuntarlos desde el panel |
| Identificador del dispositivo | ID del dispositivo | IDs de dispositivo o de otro tipo | Solo si activa las notificaciones | Mandar las notificaciones al teléfono (lo procesan Apple, Google y Expo como proveedores del envío) |
| Ubicación, contactos, datos de salud o financieros | No | No | | |

- Los datos viajan cifrados (HTTPS).
- Las cuentas no se crean desde la app: las da de alta el equipo (en Play, «cuentas de empresa»).
- Se puede pedir la eliminación de los datos: `https://orbita.site/eliminacion-de-datos`.
- No hay seguimiento con fines publicitarios (App Tracking Transparency no aplica).
- Cifrado (App Store): la app usa solo el cifrado estándar del sistema
  (`ITSAppUsesNonExemptEncryption: false` en `app.json`).
- En Android el identificador del dispositivo se declara desde ya, aunque el build de hoy sale sin
  notificaciones: así no hay que acordarse de sumarlo el día que se prendan.

### Otras declaraciones de Play

App del gobierno: no. Funciones financieras: ninguna. Salud: ninguna. Noticias: no. Recursos de la
ficha hechos con IA: «No etiquetar» (decisión de Ale del 24/12/2026: son el logo, texto y capturas
reales).

En «Datos de inicio de sesión» hay una casilla que dice que la cuenta entregada da **acceso
completo a todas las funciones**. La cuenta de demostración muestra Resumen, Negocios y Soporte,
que es lo que promete la ficha, pero no el resto del superadmin: tildarla o no es una decisión de
Ale.

### Dónde se ofrece

- **App Store:** todos los países menos **China continental** (174). Para ofrecerla ahí Apple pide
  una licencia ICP y dos evaluaciones que Órbita no tiene; se puede sumar después.
- **Unión Europea (las dos tiendas):** hace falta que el titular de la cuenta declare si es
  «comerciante» (Reglamento de Servicios Digitales). Es una declaración de Ale; sin ella la app no
  se ofrece en esos países.
- **Google Play:** los 178 países cargados en la prueba cerrada.

## Gráficos

| Qué | Medida | Estado |
|---|---|---|
| Ícono de Play | 512 × 512, PNG | cargado (sale de `assets/icon.png`) |
| Gráfico de funciones de Play | 1024 × 500 | cargado |
| Capturas de teléfono (Play) | 1080 × 1920, 6 | cargadas |
| Capturas de iPhone (App Store) | 1206 × 2622, 6 (la consola pide hoy la pantalla mediana, de 6,1" o 6,3") | cargadas |
| Capturas de iPad de 13" (App Store) | 2064 × 2752, 6 (la app admite iPad: `supportsTablet`) | cargadas |

Las capturas se sacan de la cuenta de demostración: datos de ejemplo, nunca de clientes. Son seis,
en este orden: la entrada, el resumen, los negocios, la ficha de un negocio, soporte y una consulta.
Los archivos quedan en las consolas (en Play, en la biblioteca de recursos de la app).

## Estado al 24/12/2026, a la tarde

- **App Store:** la versión 1.0.0 quedó **«Pendiente de revisión»** (la envió Ale).
- **Google Play:** el `.aab` 1.0.0 (2) está publicado en la prueba cerrada «Alpha»; audiencia
  objetivo (18+), seguridad de los datos (los 8 tipos) y estado de comerciante («sí, se aplica»)
  guardados y sin problemas pendientes. Desde acá corren los 14 días con 12 testers.
- **Para verificar:** en las consolas quedó cargada como cuenta de demostración la de prueba de
  **dev**. Los revisores entran a producción: esa cuenta tiene que existir ahí con el rol
  «Revisor de las tiendas» (Superadmin → Admins) y la misma contraseña, o Apple rechaza por no
  poder entrar.

Lo de abajo es el estado de la mañana, antes de enviar.

- **App Store («Órbita Equipo», versión 1.0.0, compilación 3 de Codemagic):** ficha, capturas,
  clasificación por edades, precio (gratis), países y privacidad (ya publicada) cargados. Para
  mandarla a revisión faltan dos cosas que carga Ale: el usuario y la contraseña de la cuenta de
  demostración y, al enviar, la declaración de comerciante de la Unión Europea. El contacto para
  la revisión ya está. Sale sola a la tienda cuando Apple la aprueba.
- **Google Play («Órbita»):** ficha guardada (textos, ícono, gráfico, capturas y la declaración de
  IA), categoría, contacto, política de privacidad, anuncios, ID de publicidad, clasificación de
  contenido, apps del gobierno, funciones financieras y salud cargados; seguridad de los datos
  respondida y guardada como borrador. Faltan, y son de Ale: subir el `.aab`, los datos de inicio
  de sesión (usuario y contraseña de la cuenta de demostración, y la casilla de acceso completo) y
  la declaración de comerciante. Con la cuenta de demostración cargada se destraban la audiencia
  objetivo y el cierre de seguridad de los datos. Por ser una cuenta personal, Google exige la
  prueba cerrada «Alpha» con 12 testers durante 14 días seguidos antes de dejar publicar; la lista
  «pase» y los países ya están.
