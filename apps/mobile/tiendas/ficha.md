# La ficha de la app en las tiendas

Lo que se carga en Google Play Console y en App Store Connect para publicar la app. Decisiones de
Ale del 23/12/2026: se publica **pública** (aparece al buscar), con el nombre **«Órbita»**, y a
quienes la revisan se les da una **cuenta de demostración** (rol `REVISOR`).

Este repositorio es público: **acá no va ninguna contraseña**. El usuario y la contraseña de la
cuenta de demostración se cargan a mano en cada consola y viven solo ahí.

Regla de la ficha: no se le promete nada a los negocios. Es la herramienta del equipo, y se dice
arriba de todo para que el dueño de un negocio que la encuentre no la baje por error.

## Textos

| Campo | Texto | Tope |
|---|---|---|
| Nombre | `Órbita` | 30 |
| Descripción breve (Play) | `La herramienta del equipo de Órbita para atender a los negocios desde el celular` | 80 |
| Subtítulo (App Store) | `La herramienta del equipo` | 30 |
| Palabras clave (App Store) | `órbita,equipo,soporte,panel,administración,negocios,tiendas,turnos` | 100 |
| Categoría | Empresa (Play) · Negocios (App Store) | |
| Correo de contacto | `soporte@orbita.site` | |
| Sitio web | `https://orbita.site` | |
| Política de privacidad | `https://orbita.site/privacidad` | |
| Eliminación de datos (Play) | `https://orbita.site/eliminacion-de-datos` | |
| URL de soporte (App Store) | `https://orbita.site/nosotros` (no hay una página de ayuda pública; si se arma, va esa) | |
| Derechos (App Store) | `2026 Órbita` | |

### Descripción completa

La misma en las dos tiendas, salvo el párrafo de las notificaciones: **en Google Play no va**
mientras la app de Android salga sin ellas (README, § Notificaciones).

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

Solo en App Store, después de «Consultar la ficha de cada negocio.»:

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

Nota para quien revisa (App Store Connect → Información para la revisión; en inglés):

```
Órbita (orbita.site) is a SaaS platform from Argentina for small businesses: online stores, appointments and bookings. This app is the tool our own platform staff uses to run the service: support inbox, list of businesses and a platform summary. Business owners do not use this app; they use the web panel.

Sign in with the demo account provided. It signs in with email and password only (no verification code) and shows sample data, so you can open every screen without seeing real customer information.

What is native in the app: a biometric or passcode lock (Face ID / Touch ID) every time the app is opened, push notifications for the staff, native photo and file upload, the share sheet and printing, its own loading, offline and error screens, and it follows the system appearance (light and dark).
```

### Anuncios

No tiene.

### Clasificación de contenido

- Tipo de app: utilidad / productividad.
- Sin violencia, contenido sexual, lenguaje ofensivo, drogas, apuestas ni compras.
- Los usuarios intercambian mensajes: sí, de forma limitada (el equipo responde las consultas de
  soporte de los negocios; no es un chat abierto entre usuarios).
- No comparte la ubicación.

### Público

Mayores de 18 años. No está dirigida a menores.

### Datos (seguridad de los datos en Play, privacidad de la app en App Store)

| Dato | ¿Se recopila? | Para qué | ¿Se comparte? |
|---|---|---|---|
| Correo electrónico | Sí, vinculado a la cuenta | Iniciar sesión | No |
| Mensajes dentro de la app | Sí | Las consultas de soporte que responde el equipo | No |
| Fotos y archivos | Solo si la persona sube uno | Adjuntarlos desde el panel | No |
| Identificador del dispositivo para notificaciones | Sí, cuando se activan | Mandar las notificaciones al teléfono | No (lo procesan Apple, Google y Expo como proveedores del envío) |
| Ubicación, contactos, datos de salud o financieros | No | | |

- Los datos viajan cifrados (HTTPS).
- Se puede pedir la eliminación de los datos: `https://orbita.site/eliminacion-de-datos`.
- No hay seguimiento con fines publicitarios (App Tracking Transparency no aplica).
- Cifrado (App Store): la app usa solo el cifrado estándar del sistema
  (`ITSAppUsesNonExemptEncryption: false` en `app.json`).

### Otras declaraciones de Play

App del gobierno: no. Funciones financieras: ninguna. Salud: ninguna. Noticias: no.

## Gráficos

| Qué | Medida | Dónde |
|---|---|---|
| Ícono de Play | 512 × 512, PNG | sale de `assets/icon.png` |
| Gráfico de funciones de Play | 1024 × 500 | falta |
| Capturas de teléfono (Play) | de 2 a 8, vertical | faltan |
| Capturas de iPhone de 6,9" (App Store) | 1320 × 2868 | App Store Connect |
| Capturas de iPad de 13" (App Store) | 2064 × 2752 (la app admite iPad: `supportsTablet`) | App Store Connect |

Las capturas se sacan de la cuenta de demostración: datos de ejemplo, nunca de clientes.

## Estado al 30/12/2026

- **App Store:** está publicada como «Órbita Equipo», en la 1.0.2 (compilación 6). La **1.0.3 (compilación 7)**,
  con el arranque animado, se envió a revisión el 30/12 a las 03:31 y se publica sola cuando Apple la apruebe
  (hasta 48 horas). Para la siguiente: subir el número en `app.json` y `package.json`, sumar su entrada en el
  cartel de novedades (README, § Compilar y publicar), mirarla en el iPhone simulado (README, § Cómo se prueba),
  correr `orbita-ios` en Codemagic sobre `main` (5 minutos) y, en App Store Connect, versión nueva, «Novedades»,
  elegir esa compilación, «Añadir a revisión» y «Enviar a revisión». Las capturas y los datos para la revisión
  pasan solos de una versión a la otra.
- **Google Play:** la 1.0.0 (2) está en la prueba cerrada «Alpha». Google exige 12 testers durante 14 días
  seguidos antes de dejar publicar; sin notificaciones en Android por decisión de Ale. La 1.0.3 (3) está
  compilada en EAS (perfil `production`) y falta subirla: el `.aab` lo sube Ale a mano.
