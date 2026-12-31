# Sitio web de Órbita (Superadmin → Sitio web)

Lo que el equipo edita de orbita.site **sin desplegar**: los textos de la portada, qué secciones se ven y en qué
orden, y la **temática** (colores, efecto, adorno, anuncio con cuenta regresiva y textos del hero de temporada).
Es lo mismo que las tiendas tienen en Configuración → Apariencia, pero para el sitio de Órbita.

## Partes

| Dónde | Qué |
|---|---|
| `apps/api/src/sitio/` | Guarda y sirve. `documento.ts` revisa los JSON (tamaño, profundidad, tipos, claves) sin conocer los campos. `vigencia.ts` decide qué programación manda. |
| `apps/web/src/lib/sitio/` | El esquema de verdad (`tipos.ts`, `normalizar.ts`), los textos de fábrica (`defaults.ts`), las temáticas de fábrica (`tematicas.ts`), las fechas que tienen temática (`fechas.ts`), los colores legibles (`color.ts`) y el puente de la vista previa (`previa.ts`). |
| `apps/web/src/modules/superadmin/sitio/` | El editor: Diseño (con vista previa en vivo), Plantillas, Calendario e Historial. |
| `apps/web/src/modules/landing/components/v2/tematica/` | Lo que la temática dibuja en la landing: barra de anuncio, efecto y adorno. `EfectoEnOtrasPantallas` lleva el efecto a las pantallas que no arma `PaginaV2`. |
| `apps/web/src/design-system/temporada/` | El detalle de la temática en el panel de los negocios. |

## Temáticas de fábrica, y dónde se ve cada cosa

Son **tres** (decisión de Ale, 22/12/2026): el sitio de siempre, **Navidad** y **Año Nuevo**. Las dos fiestas no
traen color propio: el título, el planeta y los botones quedan en el azul de Órbita y la fecha va en el ambiente
(el efecto de fondo, esferas y estrellas colgando, el saludo y el anuncio). Una temática nueva sigue ese criterio:
la marca no cambia de color por una fecha. Las 16 que había antes (Reyes, San Valentín, Hot Sale…) se sacaron del
código; quedaron en la rama local `respaldo/trabajo-local-21-12` por si alguna vuelve.

| Dónde | Qué lleva de la temática |
|---|---|
| La portada (`/`) | Todo: anuncio, adorno, efecto, saludo del hero y colores. |
| `/planes`, `/nosotros`, `/tiendas`, las legales (las arma `PaginaV2`) | Anuncio y efecto. Sin adorno: cuelga hasta 134 px y ahí pisaba el título (`PaginaV2` lo dibuja solo con `adorno`, que pasa la portada). |
| La entrada, el alta y sus pasos, recuperar la contraseña, aceptar una invitación y `/demo` | Solo el efecto de fondo; los dos pasos del alta (`/onboarding/rubro` y `/plan`) suman en el encabezado los adornos en miniatura y, en Año Nuevo, el brindis y los globos con el contador (`FiestaEnElAlta.tsx`). Lo monta `_app.tsx` (`RUTAS_CON_EFECTO_DEL_SITIO`) con un import dinámico. |
| El panel de los negocios (Tienda y los de reservas) | Solo una tirita de esferas y estrellas en el borde de arriba del encabezado, quieta, si la temática trae `panel: true` (el interruptor «Detalle en el panel de los negocios» del editor). Ni efecto ni anuncio: es donde la gente trabaja. |
| La portada de las tiendas de los negocios | Nada, salvo que la temática traiga `tiendas: true` (el interruptor «Efecto en las tiendas de los negocios», **apagado de fábrica**): el efecto con el color de la tienda, unos 14 segundos al entrar, una vez por visita, y se apaga si la persona baja (`EfectoEnTiendas.tsx`). Nunca en un producto, el carrito, el pago ni la cuenta. |
| El superadmin, `/app` | Nada. |

La portada suma además los **detalles** de cada fiesta, si la temática sale de ella y tiene un adorno puesto:
Navidad, el trineo, el gorro y los regalos (`DetallesNavidad.tsx`); Año Nuevo, el año en globos con el contador y el
brindis en el horizonte (`DetallesAnioNuevo.tsx`). El contador ocupa el lugar de la insignia hasta la medianoche de
Argentina; ahí el globo viejo se va, entra el nuevo y aparece la insignia. El año sale de la fecha
(`lib/sitio/anioNuevo.ts`): no hay que tocar nada el año que viene.

Para verlo en local sin publicar ni tocar la base (solo con `next dev`, `lib/sitio/local.ts`):
`localhost:3001/?tematica=anio-nuevo&hora=2026-12-31T23:59:45`, o `NEXT_PUBLIC_TEMATICA_LOCAL=anio-nuevo` en
`apps/web/.env.local` para todas las páginas.

Adentro de la app del celular el efecto no se dibuja nunca (ahí nada decorativo se anima sin parar) y el detalle
del panel no se mueve. Una pantalla pública nueva de Órbita que no use `PaginaV2` se suma a
`RUTAS_CON_EFECTO_DEL_SITIO`; un panel nuevo monta `DetalleDeTemporada` en su encabezado.

Tres de esas pantallas (restablecer la contraseña, aceptar una invitación y activar una prueba) también se sirven
bajo el subdominio de un negocio y bajo su dominio propio (`isPassthrough` en `middleware.ts`). Ahí el efecto no va:
se dibuja solo si el host es el de la plataforma (`esHostDePlataforma` en `lib/tenant.ts`). Un dominio propio no se
reconoce por el nombre, así que no alcanza con preguntar si el host es una tienda.

La vista previa del editor sigue siendo la previa aunque adentro se navegue a otra página y se vuelva (el marco
lleva un nombre, `MARCO_DE_PREVIA`): antes, al volver se veía lo publicado y parecía que la temática se había ido.

## Modelo

- `sitio_publicacion` (una fila, id `orbita`): lo **publicado** y el **borrador**. Cada escritura sube `version` y
  quien guarda manda la versión que tenía abierta: si otra persona guardó en el medio, **409** y no se pisa nada.
- `sitio_versiones`: cada publicación entera (las últimas 50), para volver atrás desde Historial.
- `sitio_plantillas`: temáticas guardadas con nombre. Las de fábrica viven en el código de la web.
- `sitio_programaciones`: "del día tal al día cual, esta temática". Mientras dura **reemplaza la temática**
  publicada (el contenido no). Si se pisan dos, gana la que empezó más tarde. La temática se copia al programar.

El contenido se guarda **podado**: solo lo que difiere de fábrica. Corregir un texto en `lib/sitio/defaults.ts`
se ve en el sitio salvo que desde el editor lo hayan pisado.

## Endpoints

- `GET /sitio` (público, throttle 120/min, memoria de 15 s que nunca pasa el próximo cambio programado): lo que
  se ve hoy. La landing lo lee en el servidor (`getStaticProps` + `revalidate: 60`) y en el navegador.
- `/platform/sitio/*`: guardar, publicar, plantillas y programaciones es de **SUPERADMIN** (decisión de Ale,
  29/11). El OPERATOR mira y MARKETING no entra. Todo queda en `platform_admin_logs` como `sitio_*`.

## Permiso «sitio» (por persona)

Un superadmin se lo puede habilitar a alguien del equipo que no lo es (por ejemplo, Mili, de marketing) desde
**Superadmin → Admins → Editar → Permisos extra**, sin cambiarle el rol. Con él mira, guarda, publica y programa;
se lo saca desde el mismo lugar. Vive en `platform_admins.permisos`, el AuthGuard lo lee de la base en cada pedido
(sacarlo corta en el próximo request, con la sesión abierta) y la actividad registra `permisosDados` /
`permisosSacados`. Lo abre `@ConPermiso('sitio')` en el controlador; la lista de permisos que existen es
`PERMISOS_DE_PLATAFORMA` (`common/decorators/platform-role.decorator.ts`) y, en la web,
`modules/superadmin/permisos.ts`. Tests: `test/unit/platform.permisos.unit-spec.ts` y
`platform.rol-marketing.unit-spec.ts`.

## Seguridad

La API no confía en la web ni la web en la API: la API rechaza documentos raros (claves `__proto__`/`constructor`,
tipos que no son JSON, textos de más de 2000 caracteres, más de 48 KB) y la web vuelve a sanear todo antes de
dibujar. Los colores llegan al `<style>` solo como `#rrggbb` validado y transformado por `color.ts`; los enlaces
del anuncio solo aceptan rutas del sitio, anclas o `https://`.

## Deploy

Dos migraciones: `20261129130000_sitio_web` (cuatro tablas nuevas con RLS, no toca nada existente) y
`20261129140000_permisos_de_plataforma` (una columna nueva en `platform_admins`, vacía por defecto: no cambia lo
que puede nadie). Orden: CI verde en `main` → `./deploy/prisma-prod.sh migrate deploy` → `./deploy/deploy.sh`. Si el frontend sale antes, la landing
cae a los textos de fábrica y el editor avisa que la API todavía no tiene la sección.
