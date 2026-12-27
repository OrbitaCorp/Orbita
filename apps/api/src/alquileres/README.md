# Alquileres en la API

Lo propio del módulo Alquileres que **no es una reserva**. Las propiedades, las reservas, los
bloqueos y el calendario de Airbnb son del motor compartido (`src/reservas/`, ver su README). Acá
vive lo que el motor no tiene y solo le sirve a Alquileres, en tablas propias y sin tocar las del
motor, igual que Gimnasio (`src/gimnasio/`).

Hoy: **lo que anotan los módulos de cada subrubro** (consumos, equipos, contratos, turnos fijos: ver
"Registros" más abajo) y **las ganancias de Airbnb**. El dueño de un alojamiento descarga de Airbnb su archivo de
ganancias (CSV) y lo importa desde el panel. Con eso las Estadísticas cuentan esa plata, esas
noches y esos huéspedes. Diseño: `docs/superpowers/specs/2026-11-26-alquileres-estadisticas-y-csv-airbnb-design.md`.

## Por qué hace falta

El calendario `.ics` de Airbnb trae solo fechas: ni el huésped ni el monto. Airbnb no tiene API
abierta. Lo único que el dueño puede sacar con la plata es ese archivo.

## Reglas

- **Una estadía de Airbnb nunca es una reserva del motor.** Sus noches llegan como bloqueo del
  `.ics`; su plata y su huésped, por acá. Así no se cuenta dos veces.
- **El archivo se lee por nombre de columna**, en inglés o en castellano, nunca por posición
  (`dominio/csv-airbnb.ts`, función pura con sus tests). Airbnb no documenta el formato y el
  anfitrión elige qué columnas baja. Si falta una columna necesaria no se lee nada y se dice cuál.
- **El archivo es un historial de movimientos.** Cada fila con código de confirmación es un
  movimiento de esa estadía (el pago, otra cuota, un ajuste, una devolución), con una clave que
  sale de lo que dice la fila: la fecha del pago, el tipo y los montos. La estadía es la suma de
  sus movimientos. Si el neto da cero o menos se guarda igual y las Estadísticas no la cuentan.
- **Importar es todo o nada.** Se valida todo antes de escribir y se escribe en una transacción.
- **Una fila por negocio, canal y código, que guarda sus movimientos.** Al importar, los
  movimientos del archivo se juntan con los que la estadía ya tenía, por su clave. El mismo
  archivo dos veces no duplica. El de otro período suma lo que trae de nuevo sin pisar lo
  anterior, en cualquier orden: Airbnb da el historial por período, y una estadía puede quedar
  repartida en dos archivos (una cuota en cada uno, o un ajuste al año siguiente).
- **Un ajuste suelto** (una fila con código cuya estadía no está en el archivo) se suma a la ya
  importada de ese código; si no hay ninguna, no se guarda.
- **Si cambia la unión de un aviso**, sus estadías de archivos anteriores se mudan a la propiedad
  nueva (cada fila guarda de qué aviso vino).
- **Lo que no resuelve:** una fila que Airbnb cambie de un archivo a otro (el mismo pago con otro
  monto) se cuenta como dos movimientos. Si pasa: borrar lo importado y volver a importar.
- **El servidor no recuerda nada entre la vista previa y la importación.** El panel manda el texto
  las dos veces. No se confía en filas armadas por el navegador.
- **El texto del archivo no se guarda** ni se escribe en ningún registro. En auditoría queda
  cuántas estadías entraron, sin nombres.
- **Las monedas no se mezclan.** Cada fila guarda la suya; quien suma (el panel) suma por moneda.
- Todo filtra por negocio (`businessId` del token). Las propiedades se miran por el catálogo del
  motor, que solo devuelve las del negocio.
- Topes: 2 MB de texto y 5.000 filas.

## Rutas del panel (`/api/v1/alquileres`, token de miembro)

| Ruta | Permiso | Qué hace |
|---|---|---|
| `GET ingresos?desde&hasta` | `reservas.view` | Las estadías importadas que tocan el rango (entran hasta `hasta` y salen después de `desde`) y el resumen de todo lo importado: cuántas, cuándo fue la última importación, hasta qué fecha llegan y de qué avisos son (`avisos`: `{ nombre, recursoId, estadias }`, por nombre) |
| `POST ingresos/airbnb/vista-previa` `{ texto }` | `reservas.config` | Lee el archivo y devuelve cuántas estadías trae, el rango, el total por moneda, las filas que quedan afuera con su motivo y cada aviso con la propiedad que ya tiene unida. No guarda nada |
| `POST ingresos/airbnb/importar` `{ texto, avisos }` | `reservas.config` | Guarda. `avisos` trae, por cada aviso del archivo, `{ nombre, recursoId }`; `recursoId: null` es "no importarlo". Tienen que venir todos. Devuelve `{ creadas, actualizadas, sinImportar }` |
| `DELETE ingresos/airbnb` | `reservas.config` | Borra todo lo importado de Airbnb. Las uniones de avisos se conservan |
| `POST ingresos/airbnb/borrar-aviso` `{ nombre }` | `reservas.config` | Borra lo importado de un solo aviso y **olvida su unión** con la propiedad (la salida de haberlo unido a la propiedad equivocada: "no importarlo" al importar de nuevo no borra lo que ya estaba). 404 si de ese aviso no hay nada. Es un POST porque el nombre del aviso va en el cuerpo, no en la URL; no se escribe en el registro |

Errores, en castellano y listos para mostrar: 400 si el archivo no se entiende (con el motivo), si
falta decidir un aviso o si la propiedad no es un alojamiento; 404 si la propiedad no es del negocio.

## Tablas

- `alquileres_ingresos_externos`: una fila por estadía cobrada afuera.
- `alquileres_avisos_externos`: a qué propiedad corresponde cada aviso de afuera, por su nombre.

Las dos con RLS. Migraciones `20261126120000_alquileres_ingresos_externos` y
`20261126120100_alquileres_ingresos_movimientos` (las columnas `aviso` y `movimientos`).

La tercera tabla, `alquileres_registros`, es la de la sección que sigue.

## Registros: lo que anotan los módulos

Un renglón de `alquileres_registros` por cosa anotada. `tipo` dice qué es y `datos` (JSON) tiene su forma. La forma, los
estados y cuáles hay uno solo por reserva o por unidad están en `dominio/registros.ts`, que dice lo mismo que
`apps/web/src/modules/alquileres/datos/registros.ts` (`dominio/registros.spec.ts` compara los estados y las fechas de los
turnos fijos contra ese archivo). Migración: `20261227120000_alquileres_registros`.

| Ruta | Permiso | Qué hace |
|---|---|---|
| `GET registros` | `reservas.view` | `{ data, desde }`. Todo lo que no tiene fecha, lo fechado de los últimos 190 días (`desde`) y, por vieja que sea su fecha, lo que sigue abierto o sin cobrar, los contratos, los packs y **todos los huéspedes** (son datos personales: el dueño tiene que poder verlos y borrarlos). Sin tope de cantidad |
| `GET visitas` | `reservas.view` | `{ data }`. Quién vino y quién faltó en los últimos dos años, para Fidelidad y Faltas (el panel carga solo seis meses de reservas) |
| `POST registros` | `reservas.manage` | Anota. 409 si es de los que hay uno solo y ya está |
| `PATCH registros/:id` `{ version, … }` | `reservas.manage` | Cambia; `datos` va entero. 409 si `version` no es la guardada |
| `DELETE registros/:id` | `reservas.manage` | Borra. 400 en un equipo sin devolver y en un turno fijo activo |
| `POST series` | `reservas.manage` (con `precio`, también `reservas.config`) | Crea un turno fijo y sus reservas |
| `POST series/:id/terminar` | `reservas.manage` | Lo termina y cancela lo que viene sin pagar |
| `GET /storefront/:slug/alquileres/guia/:token` | público, con el token del enlace personal | La guía del huésped, o `{ guia: null }` |

- **La plata de una reserva está en la reserva.** Acá va lo que no es el alquiler.
- **Lista blanca.** Un campo que no es del tipo no se guarda; uno mal cargado es 400 con el motivo. Montos en pesos
  enteros, y 30.000 caracteres como máximo por registro.
- **La reserva y la unidad** tienen que ser del negocio y de Alquileres.
- **Equipos:** no se presta más de lo que hay a esa hora. Se cuenta con un candado por negocio
  (`pg_advisory_xact_lock`): dos que piden el último a la vez entran de a uno. Uno roto falta siempre. Devolver, marcar
  roto o pedir menos no se frena nunca. Mover una reserva **no** vuelve a mirar sus equipos.
- **Contratos:** dos vigentes de la misma unidad no se pueden pisar (400), con el mismo tipo de candado. El día en que
  termina uno puede empezar el otro. Se mira al crear, al cambiar las fechas y al reactivar, no al anotar un pago.
- **Auditoría:** qué campos se tocaron, nunca qué decían (hay documentos y la clave del wifi).

### Turnos fijos (`alquileres-series.service.ts`)

Un registro `serie` y una reserva común por semana, con ocho por delante. Solo en una `CANCHA`. `dia` es 0 = lunes.

- Cada fecha la crea `ReservasService.crear` con la clave `serie:<id>:<fecha>`: repetir no duplica, y una que el dueño
  canceló no vuelve. La reserva lleva `datos.serieId`.
- Una fecha tomada, cerrada o bloqueada queda en `turnos` con su `motivo` y no se vuelve a probar. Si no se pudo ninguna,
  400 y no queda nada. Un error inesperado corta, cancela lo creado y borra la serie.
- Hasta 12 turnos seguidos aunque el recurso permita menos en el sitio (opción interna `seguidos` del motor).
- No sale ningún correo: la reserva lleva el teléfono y no un email.
- **Se extiende solo:** `extenderPendientes`, colgado del disparo de cada 5 minutos de `internal-cron`, revisa cada serie
  una vez por día (20 por corrida). Cuándo se revisó es su `updated_at`. La que llegó a `hasta` queda terminada.
- **Terminar** cancela lo que viene sin ningún pago. Lo pagado queda para que decida el dueño.
- Por el `PATCH` común solo se corrige de quién es y su teléfono.

### La guía del huésped

Solo con la reserva `CONFIRMADA`. `wifi`, `claveWifi` y `acceso` van desde 48 horas antes de la entrada hasta el día de
salida, y con el total pagado; si no, `null` y `faltaPara` dice `'pago'` o `'fecha'` (si faltan las dos cosas, `'pago'`).
Sin wifi ni acceso cargados, `faltaPara` es `null`: no se promete algo que no hay.

## Lo que falta confirmar

El formato con Airbnb en castellano. Los nombres de columna en castellano de `dominio/csv-airbnb.ts`
son los más probables, no los vistos en un archivo real: cuando llegue el primero, se ajusta esa
lista (y su test). Si un archivo real no se entiende, la importación lo dice y no guarda nada.

## Fidelidad y Faltas

Dos módulos opcionales. La regla de cada uno la escribe el panel en `ReservaConfig.datos.alquileres` (`fidelidad`, `faltas`) y solo vale con su interruptor en `modulos`.

- **Fidelidad**: el premio lo aplica el negocio en una reserva. Queda un registro `premio` (uno por reserva) con las visitas que gastó, y la rebaja va en el precio de la reserva. Si la reserva se cancela, esas visitas vuelven a contar. La cuenta la hace el panel (`apps/web/src/modules/alquileres/datos/fidelidad.ts`): el servidor no verifica que las visitas alcancen, porque bajar un precio ya pide `reservas.config`.
- **Faltas**: una falta es una reserva `AUSENTE`. Un registro `ficha` por persona guarda si el negocio la bloqueó y qué faltas perdonó. El freno sí es del servidor: `reservas/reservas-faltas.service.ts`, al reservar, al confirmar una retenida y al anotarse en la espera, solo desde el sitio. Reconoce a la persona por ficha, teléfono (últimos diez números) o email: quien usa otro teléfono y otro email pasa.

## Alquilar por mes un alojamiento

Un `contrato` sobre un recurso `ALOJAMIENTO` ocupa el calendario: el servicio deja en `reservas_bloqueos` una fila con **el mismo id que el contrato** (`ocupar`), en la misma transacción y con el candado del recurso. Por eso el motor, el sitio y lo que se exporta a Airbnb lo respetan sin saber qué es un contrato. Sin fecha de fin ocupa diez años; al terminarlo se corta en ese día. Crear o correr fechas da 400 si hay una reserva (de acá o de Airbnb) en el medio. Ese bloqueo no se puede quitar a mano (`borrarBloqueo`): se libera terminando el alquiler.

## Llenar huecos y «Avisame si se libera»

- **Llenar huecos**: el panel anota en un registro `oferta` a quién se le ofreció un lugar que se liberó. La lista de a quién la arma el panel (`apps/web/src/modules/alquileres/datos/huecos.ts`). La API no manda nada.
- **Avisame si se libera** (`alquileres-espera.service.ts`): `GET` y `POST /storefront/:slug/alquileres/espera`, sin sesión. Deja un registro `espera` con el lugar, el nombre y el teléfono. Solo si ese lugar está ocupado (409 si está libre) y si el negocio usa Llenar huecos (`conHuecos`). El mismo teléfono por el mismo lugar no se repite; hasta 5 en pie por teléfono y 5 pedidos por minuto por IP.
