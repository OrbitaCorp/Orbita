# Salas de ensayo y Estudio de foto o grabación

Subrubros `salas-ensayo` y `estudio`, los dos en modo por hora (`cancha`). 27 de diciembre de 2026.

**Límites.** Solo se leyó código, no se abrió el panel. No encontré un sistema argentino propio de estos rubros: hay sistemas de afuera
(Jammed, Reservety, Anolla) y pocas páginas locales. Lo atribuido a cada empresa es lo que dice su página, sin probarlo. Falta hablar con
dueños: roturas, técnico, pintura del infinito y horas de más son **criterio propio** salvo que haya enlace.

Rutas abreviadas: `web/` = `apps/web/src/modules/alquileres/`, `api/` = `apps/api/src/reservas/`, `schema` = `apps/api/prisma/schema.prisma`.

## 1. Un día en este negocio (criterio propio)

**Sala de ensayo.** Al mediodía contesta «¿tenés el jueves a las 20?». A la tarde entran profes y músicos solos; de 19 a 24 llegan las bandas
de siempre, cada una con su día y su sala. Al recibirlas anota qué sacan (platos, otro ampli, micrófonos), revisa que vuelva todo sano y cobra.
Entre banda y banda tiene minutos para ordenar. Lo que duele: la banda fija que avisa tarde que no viene, dos bandas que piden el único
ampli bueno, y el parche roto que nadie admite.

**Estudio.** Pocas reservas por día, más largas y más caras. Se arma antes (fondo, luces o micrófonos) y se desarma después. El cliente pide
«media jornada con flashes y asistente», así que hay que coordinar el lugar, los equipos y una persona. En foto se cuida o repinta el
infinito; en grabación, el técnico manda la agenda. Lo que duele: la sesión que se pasa de hora, el armado que nadie contó y el asistente sin avisar.

## 2. Qué ya resuelve Órbita

| Qué | Dónde | ¿Real o demo? |
|---|---|---|
| Reservar una sala por turno, con varios seguidos (hasta 4) y sin superposición | `web/storefront/Reserva.tsx:134`, `web/admin/configuracion/Reglas.tsx:49`, `api/README.md` (la integridad) | Real |
| Palabras del rubro («salas», «estudios», «Reservar sala») | `web/datos/index.ts:99` y `:101` | Real y demo |
| Cada sala con nombre, detalle, precio por hora y una foto | `web/admin/configuracion/Canchas.tsx:36-38` y la foto debajo | Real (la foto se sube solo en real) |
| Precio más barato o más caro según el horario | `api/dominio/precio-por-horario.ts` | Real |
| Extras que se suman una vez al total | `web/admin/configuracion/Extras.tsx`, `api/dominio/precio.ts:17` | Real |
| Seña, pago parcial, reserva que se libera sola a las 48 h | `api/README.md`, `web/admin/CambiosReserva.tsx` | Real |
| Correo al dueño por cada reserva nueva, cancelada o señada | `api/README.md` (`correoDeAlquileres`) | Real |
| Clientes con su historial | `web/admin/Clientes.tsx` | Real |
| Días bloqueados (el día entero) | `web/admin/Bloquear.tsx:18` | Real |
| Recordatorios y mensajes, equipo, datos del negocio, calendarios | `web/admin/navegacion.ts:51` (`SIN_API`) | **Solo demo** |

**Tres límites que se notan apenas lo use una sala:**

1. **Los extras no tienen cantidad ni existencias.** Se guarda `{ id, nombre, precio }` (`api/dominio/precio.ts:7`) y se marca sí o no
   (`web/storefront/Reserva.tsx:499`). Dos bandas a la misma hora pueden pedir el mismo ampli, y nadie puede pedir tres micrófonos.
   Además se cobran por reserva: no hay «por hora».
2. **El tiempo entre reservas existe en el motor, pero el panel no lo ofrece.** La API tiene `margenMinutos` (`schema:4605` y `:4644`)
   y lo respeta (`api/dominio/disponibilidad.ts:49`), pero `recursoDeCancha` no lo manda (`web/datos/origen/escribir.ts:82`).
3. **No hay repetición de ningún tipo.** Ya lo decía `auditoria-canchas.md` (turnos fijos, C1). En una sala de ensayo pesa igual o más.

**Textos que todavía hablan de canchas:** «Iluminación, pelotas, pecheras» en Extras (`web/admin/configuracion/Extras.tsx:26`), el selector
«Cancha» en Precios por horario (`Precios.tsx:66`) y «Canchas o espacios por hora» arriba de cada formulario (`web/datos/index.ts:77`).
La única demo por hora es un complejo de canchas (`web/datos/index.ts:507`): no hay ejemplo de sala ni de estudio.

## 3. Qué falta

«SE» = salas de ensayo, «ES» = estudio.

| Función | Subrubro | Por qué importa | Quién la tiene | Dato nuevo | ¿Con lo que ya guarda la API? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| **Equipos con cantidad** (4 micrófonos, 1 ampli): se piden al reservar y no se prometen dos veces | SE, ES | Es lo que distingue estos rubros de una cancha | [Jammed](https://jammed.pages.dev/use-cases/rehearsal-rooms) ofrece solo lo disponible en ese horario; [Reservety](https://reservety.com/solutions/studio-booking-software.html) lleva la cuenta de existencias | Por equipo: cantidad, si se cobra por hora o por reserva. Por reserva: cuántos | **No.** Entra en `datos` y `extras`, pero contar entre salas pide código nuevo en el motor, con candado por negocio | Medio | Imprescindible |
| **Bandas con horario fijo**: mismo día, hora y sala cada semana; saltear una fecha, terminar | SE (algo en ES) | Es la base del ingreso de una sala (criterio propio) | [Jammed](https://jammed.pages.dev/blog/best-music-studio-management-software/) y [Reservety](https://reservety.com/solutions/studio-booking-software.html), que avisa qué semanas chocan | La serie: quién, sala, día, hora, desde y hasta, precio; y en cada reserva, su serie | **A medias.** Crear N reservas ya se puede; la serie necesita tabla propia | Medio | Imprescindible en SE |
| **Tiempo de armado y orden** entre reservas | ES, SE | Sin eso, una sesión pisa a la otra | [Reservety](https://reservety.com/solutions/studio-booking-software.html) (antes y después) y [Anolla](https://anolla.com/es/software-de-gestion-de-estudios-de-musica) (preparar el equipo) | Ninguno: `margenMinutos` | **Sí.** Falta la pantalla y mandarlo. Con turnos cada 60 min, 15 de margen comen un turno entero: hay que avisarlo y ofrecer saltos de 15 o 30 | Chico | Imprescindible en ES |
| **Técnico o asistente**: elegir «con técnico», ver quién está libre, asignarlo | ES (opcional SE) | Sin la persona, la reserva no se puede cumplir | [Jammed](https://jammed.pages.dev/use-cases/rehearsal-rooms) muestra solo a quien está libre; [Camaleon](https://www.camaleonrental.com/es/inicio/estudio-fotografia) (Madrid) alquila «con o sin técnico» | Personas: nombre, contacto, qué hace, precio, horario. En la reserva: a quién le toca | **No** como persona. Primer paso: contarlo como un equipo de cantidad 1 o 2 | Medio | Útil (el primer paso sale con Equipos) |
| **Media jornada y jornada** con precio propio | ES | Un estudio no vende 8 horas al precio de 8 sueltas | [Camaleon](https://www.camaleonrental.com/es/inicio/estudio-fotografia): medias jornadas y jornadas completas; [Reservety](https://reservety.com/solutions/studio-booking-software.html): 4 horas o día completo | Por estudio: duración y precio de cada tarifa | **No.** Hoy el precio es turno por cantidad de turnos; la cuenta la tiene que hacer el servidor | Medio | Imprescindible en ES |
| **Pack de horas** prepago: compra 10, se descuentan | SE, ES | Cobra por adelantado y fideliza | [Anolla](https://anolla.com/es/software-de-gestion-de-estudios-de-musica): paquetes de horas prepagados | Pack (horas, precio, vencimiento), a quién se le vendió y en qué reserva se usó | **No.** Gimnasio ya tiene packs de clases con vencimiento (`schema:5081`): sirve de modelo, no de tabla | Medio a grande | Útil |
| **Precio para fijos y para eventuales** | SE, ES | Es lo que hace Pei Mei, una sala de Palermo: regular (mínimo 2 meses) $43.000 la hora y eventual $100.000 | [Pei Mei](https://cal.com/peimeiestudio) (sin fecha de vigencia) | Precio por hora de la serie | **A medias**: el precio a mano existe en la API | Chico dentro de Fijos | Útil |
| **Roturas y faltantes**: qué se rompió, en qué reserva, cuánto se cobra y si volvió de arreglo | SE, ES | Hoy queda en la memoria del dueño; el equipo roto se sigue ofreciendo | [Reservety](https://reservety.com/solutions/studio-booking-software.html) retiene un monto en la tarjeta por daños; el registro de roturas es criterio propio | Rotura: equipo, reserva, fecha, nota, monto, estado | **No.** El monto no puede sumarse a la reserva: el pago no pasa del total | Chico a medio | Útil |
| **Hora de más**: la sesión se pasó 40 minutos | ES (algo en SE) | Se pierde plata todas las semanas | No la vi en las páginas leídas; Reservety no la menciona | Cargo agregado a la reserva | **No**, por el mismo límite. Un «cargo agregado» resuelve esto y las roturas | Chico a medio | Útil |
| **Ficha de la banda**: nombre, integrantes, qué usan siempre | SE | El que escribe cambia; la banda es la misma | No confirmado | Nombre de la banda en la reserva y en el cliente | **Sí** para la reserva (`datos`); la ficha del cliente, no | Chico | Útil |
| **Qué incluye cada sala** (batería, amplis, consola, metros, para cuántos) y varias fotos | SE, ES | Es lo que se mira antes de elegir. Hoy hay una línea y una foto | [Camaleon](https://www.camaleonrental.com/es/inicio/estudio-fotografia) lista lo incluido | Lista «incluye», capacidad, fotos | **Sí**: `ReservaRecurso.datos` | Chico | Imprescindible |
| **Para qué es la sesión** (producto, retrato, voz; cuánta gente; si usa el infinito) | ES | Define el armado y evita sorpresas | Criterio propio | Respuestas en la reserva | **Sí**: `Reserva.datos` (tope de 2.000 caracteres) | Chico | Útil |
| **Repintado del infinito** como cargo o aviso | ES de foto | Cuesta plata y tiempo (criterio propio) | No confirmado | Ninguno propio | **Sí**, como extra; el tiempo de secado, con el margen | Nulo | Después |
| **Bloquear por horas** (clase propia, arreglo, prueba de sonido) | SE, ES | Hoy se pierde el día entero | Auditoría de canchas | Ninguno | **Sí**: `CrearBloqueoDto` acepta minutos (`api/dto/catalogo.dto.ts:159`); falta la pantalla | Chico | Imprescindible (común a todo por hora) |
| **Recordatorio** un día antes | SE, ES | Menos bandas que no aparecen | [Jammed](https://jammed.pages.dev/use-cases/rehearsal-rooms) | Ninguno | **Sí** por email (`recordatorioCanal`, `schema:4514`); el panel real no lo muestra | Chico | Útil (común) |
| **Abrir la puerta con código** | SE | Ensayos sin personal | [Jammed](https://jammed.pages.dev/blog/best-music-studio-management-software/) con cerraduras inteligentes | Integración | No | Grande | Después |

## 4. Módulos propios

**Salas de ensayo**
1. **Bandas fijas.** Una semana tipo: qué banda tiene qué sala y día, qué huecos fijos quedan, y «este jueves no vienen» en un toque.
2. **Equipos.** Lista con cantidad y precio; por día, qué sale y para quién; marcar roto o en arreglo.
3. **Packs de horas** (segunda etapa), con el saldo en la ficha del cliente.

**Estudio**
1. **Equipos**, el mismo módulo, con nombres y ejemplos de foto o de grabación.
2. **Técnicos y asistentes.** Quién trabaja, cuándo y qué sesiones tiene.
3. **Tarifas**: hora, media jornada y jornada, más el armado.

**Lo que sobra**
- En los dos: los textos de canchas de la sección 2 y cualquier función futura de jugadores («Falta 1», partidos, pago entre todos, lluvia).
- **Extras** debería desaparecer del menú cuando esté **Equipos**: dos listas para lo mismo confunde. Lo que no es un equipo (repintado,
  café) entra ahí como ítem sin límite.
- En **Estudio**, «Precios por horario» pasa adentro de Tarifas: el horario pico pesa menos que la duración (criterio propio).
- En **Salas**, Tarifas y Técnicos arrancan apagados. En **Estudio**, Bandas fijas arranca apagado y, si se prende, se llama «Clientes fijos».
- «Calendarios (.ics)» no se ve en el panel real por hora y puede seguir así.

## 5. Diferencias entre los dos

**Comparten el motor y Equipos, pero necesitan conjuntos distintos.** La sala vive de la repetición: pocas reglas, mucha gente fija, tarde y
noche. El estudio vive de la sesión suelta y armada a medida: duración, persona, preparación.

| | Salas de ensayo | Estudio |
|---|---|---|
| Quién reserva | La misma banda cada semana | Un cliente distinto, por proyecto |
| Duración | 2 o 3 horas | De 2 horas a la jornada |
| Módulo que manda | Bandas fijas | Tarifas y técnico |
| Equipos | Opcional para muchas bandas | Casi siempre |
| Entre reservas | 0 a 15 minutos | 30 a 60 minutos |
| Plata extra | Roturas | Horas de más y repintado |

Las duraciones y los minutos son criterio propio. Dentro de `estudio` hay dos negocios: **foto** (fondos, flashes, asistente) y
**grabación** (técnico casi obligatorio, micrófonos). No los separaría en dos subrubros: una pregunta en el alta («¿foto, sonido o los dos?»)
alcanza para elegir los ejemplos. «Fijos» y «Bloquear por horas» sirven también a canchas y boxes: conviene hacerlos una vez, con otro nombre.

## 6. Las 3 que haría primero

**1. Equipos con cantidad (los dos).** Es la que nadie más de «por hora» necesita tanto y hoy puede prometer algo que no hay.
- *Panel:* sección «Equipos», una fila por ítem: «Micrófono SM58 · 4 · $2.000 por hora · 1 en arreglo». Arriba, «Hoy salen» por sala.
- *Sitio:* en el paso Extras, cada equipo con menos y más: «Quedan 2 a esa hora». Si no hay, se ve gris con «Sin lugar a las 20».
- *Cuidado:* el control va en el servidor. Hoy el candado es por sala; dos salas que piden el mismo ampli a la vez necesitan un candado
  del negocio. Al cambiar el horario hay que volver a controlar.

**2. Bandas fijas (salas; sirve a canchas).** Es lo que hace que el dueño deje el cuaderno.
- *Panel:* «Bandas fijas» muestra la semana de lunes a domingo por sala, con el nombre de cada banda y los huecos en blanco.
- Desde una reserva, «Repetir todas las semanas»: antes de guardar muestra las próximas fechas y marca las que chocan.
- Al tocar una: «Esta semana no vienen», «Cambiar horario», «Terminar». Cada fecha es una reserva normal, así la agenda e Ingresos siguen igual.
- *Cuidado:* la seña que se libera a las 48 h es para lo que entra por el sitio; lo que carga el negocio no vence (`api/README.md`).

**3. Tarifas y armado (estudio).** Con esto un estudio puede cobrar como cobra.
- *Panel:* en cada estudio, «Hora $X · Media jornada (4 h) $Y · Jornada (8 h) $Z» y «Tiempo entre sesiones: 30 minutos».
- *Sitio:* primero «¿Cuánto tiempo?» con tres tarjetas y su precio; después el día y la hora de inicio.
- *Se puede partir:* el tiempo entre sesiones sale solo y rápido, porque la API ya lo respeta. Las tarifas piden cambiar el precio del servidor.

**Datos nuevos de las tres:** existencias y forma de cobro por equipo más la cantidad en cada reserva; una tabla de series con su enlace desde
la reserva; y las tarifas por duración en `datos` del recurso. Solo la serie necesita migración segura; el resto entra en campos libres que ya existen.

**Antes que las tres, los arreglos chicos:** los textos de canchas, «qué incluye» y capacidad de cada sala, bloquear por horas
y un negocio de demo propio para cada subrubro (sin eso no se puede mostrar la diferencia).

## 7. Qué no haría

- **Cerraduras inteligentes.** Dependen de un aparato y de un tercero; el dueño chico suele estar en el lugar.
- **Alquilar equipos para llevar** (sin sala). Es otro negocio: retiro, devolución, garantía y días en vez de horas.
- **Retener plata de la tarjeta por roturas.** Alcanza con anotarla y cobrarla. Que Mercado Pago lo permita acá: no confirmado.
- **Entregar fotos o pistas, gestionar proyectos o sesiones de grabación.** Ya hay herramientas y no ayuda a reservar.
- **Buscador de músicos o de bandas.** Es una comunidad, no el panel de un negocio.
- **Códigos o números de serie por equipo.** Con la cantidad y «en arreglo» alcanza para un negocio chico.
- **Packs antes que fijos.** Primero hay que ordenar la semana; el pack agrega plata prepaga, vencimientos y devoluciones.
