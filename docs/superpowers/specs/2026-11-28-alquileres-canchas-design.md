# Alquileres · canchas por hora sobre el backend: diseño

**Fecha:** 28/11/2026 · **Responsable:** Alan · **Estado:** a aprobar por Alan

Alan pidió el 28/11 arrancar con canchas, y viene pidiendo que las decisiones se tomen con la
recomendación y se le pregunte solo lo muy crítico. Por eso este documento separa **lo que ya estaba
decidido** (con su fecha) de **lo que decide este diseño** (§ 6): eso último es propuesta, y se
puede cambiar antes de armar el plan.

## 1. Para qué

Poder probar **en producción** un negocio real que alquila por hora (un complejo de canchas, una sala
de ensayo, un box), igual que hoy se puede con la estadía: crearlo desde Superadmin, usar su panel
guardando en la base, y que su sitio público reserve de verdad. Sin que esté a la vista del público.

Es el segundo modo de Alquileres. La estadía ya recorrió ese camino (plan
`2026-11-23-alquileres-en-produccion.md`, etapas 0 a 5); canchas lo repite con el mismo armazón.

## 2. De dónde se parte (28/11)

- **La demo** (`/alquileres-demo?tipo=cancha`) tiene el modo completo: Reservas (la agenda del día),
  Qué hay libre, Clientes, Ingresos, Canchas, Extras, Precios por horario, Reglas, Días bloqueados,
  Mensajes, Pagos, Calendarios, Configuración; y el sitio (portada, reserva, mis reservas).
- **El panel real ya LEE un negocio de canchas** (`datos/origen/api.ts`, `mapear.ts`): en dev existe
  `canchas-prueba`. Y ya escribe lo que no depende del modo: los cambios de una reserva (registrar un
  pago, confirmar, marcar realizada, cancelar) y quitar un bloqueo. **Lo demás no:** cargar canchas,
  guardar la configuración, reservar a mano y bloquear fallan con "Por ahora el panel guarda solo
  alojamientos por noche" (`api.ts`, el freno `estadia()`).
- **El sitio real** (`storefront/SitioReal.tsx`, `datos/origen/sitio.ts`) es solo de estadía.
- **El alta de Superadmin** solo acepta los rubros de estadía, en la API
  (`apps/api/src/platform/negocios-alquileres.service.ts`) y en el formulario
  (`apps/web/src/modules/superadmin/negocioAlquileres.ts`, con un test que hoy exige que sean de
  estadía), y crea la config con el horario vacío.
- **El sitio de la estadía reserva en un paso** (`POST /reservar`, con clave de idempotencia): no usa
  la retención.
- **El motor de reservas ya sabe de canchas** (`apps/api/src/reservas`, tipo `CANCHA`): franjas de
  `duracionMinutos` cada `pasoMinutos`, hasta `maximoSeguidos` seguidas, horario por día de la
  semana (del negocio y propio del recurso), extras en `datos.extras`, bloqueos por instante, y la
  ruta pública de disponibilidad con `seguidas`. El precio es **fijo**: `precio` del recurso por
  cada franja, más los extras (`dominio/precio.ts`).
- **El modelo de la demo es más pobre que el del motor:** el largo del turno, el paso y el máximo de
  turnos seguidos son **del negocio**, no de cada cancha; y el horario es **un solo tramo, igual
  todos los días abiertos, hasta las 24:00** (`apertura: { dias, desde, hasta }`).
- **La auditoría de canchas** (`docs/alquileres/auditoria-canchas.md`, 20/11) marca justo eso entre lo
  más grave (pádel a 90 minutos, horario por día, cerrar después de medianoche) y pide además
  buscar por horario en vez de por cancha, turnos fijos, la ficha de mostrador y bloquear por horas.

## 3. Objetivos, no objetivos y anti-objetivos

**Objetivos**

1. Crear un negocio real por hora desde Superadmin, oculto de buscadores y con suscripción de
   cortesía, como los de estadía.
2. Que su panel guarde en la API todo lo que la demo de canchas ya tiene y el motor ya soporta.
3. Que su sitio muestre la disponibilidad de verdad y reserve con retención, confirmación y enlace
   personal.
4. Que el precio que ve quien reserva sea **el mismo** que calcula el servidor, siempre.

**No objetivos** (no entran en este diseño)

- La seña online con Mercado Pago, WhatsApp y los recordatorios: son transversales y los decide Ale.
- Sacar Alquileres de "Próximamente" en el alta pública.
- Salones. Y el manual y los tutoriales del módulo (están en el plan para el 21 y 22/12).
- Lo que la auditoría pide y obliga a cambiar el modelo: va después, etapa por etapa (§ 7, C4).

**Anti-objetivos** (si pasa, esto salió mal aunque ande)

- Romper la estadía, que ya tiene un negocio de prueba en producción, o la demo.
- Que el sitio muestre un precio o un horario libre y el servidor cobre otro o lo rechace sin que se
  entienda por qué.
- Tocar el motor compartido sin avisarles antes a Mateo y a Ale, o dejar sus tests en rojo.
- Prometer en el panel real algo que no se guarda.

## 4. Restricciones

- El orden de siempre para subir (`CLAUDE.md` § Commit y push): rama, merge de `origin/main`,
  typecheck y tests, push solo de `main` con el OK de Alan, CI y Vercel `Production`, y `deploy.sh`
  si se tocó la API. Migraciones: primero en dev, en producción con `prisma-prod.sh`.
- Ningún módulo importa a otro. Lo compartido vive en `lib/reservas`, `lib/reservasApi`,
  `design-system/reservas` y `apps/api/src/reservas`; tocarlo es avisar antes y correr sus tests.
- El panel real solo muestra lo que guarda: lo que no, se saca del menú (`navegacion.ts`).
- Cada etapa deja su entrada en la Auditoría de Módulos con capturas a 1280 y 390, y marca su tarea
  del plan (`superadmin/modulos/plan.ts`, "Semana 2 · canchas" y "Semana 5 · el sitio").
- Las palabras son las del rubro (canchas, salas, boxes, estudios, espacios): ya vienen de
  `RUBROS_ALQUILERES`.
- La máquina de Alan: un comando pesado por vez, tests con `--maxWorkers=2`.

## 5. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A · Conectar lo que hay, y el modelo después (elegido)** | Es el camino que ya funcionó con la estadía: un negocio real probándose en producción en una o dos semanas. No toca el motor hasta la etapa del precio. Cada etapa se puede subir sola | El primer negocio real tiene un solo largo de turno y un solo horario para todo el complejo: un complejo con fútbol (60') y pádel (90') no se configura bien hasta C4 |
| B · Primero arreglar el modelo en la demo (turno y deporte por cancha, horario por día) y recién después conectar | Lo que se conecta ya es lo correcto: no se migran pantallas dos veces | Cambia la agenda, Qué hay libre, Canchas, Horarios y el sitio antes de tener nada real. Varias semanas sin poder probar en producción, y sin un negocio real que diga qué importa más |
| C · Empezar por el sitio (que reserve) y dejar el panel en solo lectura | Lo que ve el cliente final llega antes | Sin panel que escriba no se pueden cargar canchas ni horarios: no hay con qué probar |

**Elegido: A.** Lo decide este diseño (no Alan todavía). Por qué: el pedido que ordenó la estadía fue
"probar en producción ya, por etapas" (23/11), y nada indica que cambió. Lo que se pierde con A es
acotado y está a la vista: se dice en el panel real y se resuelve en C4.

## 6. Qué decide este diseño (para que Alan lo revise)

1. **Enfoque A** (§ 5).
2. **Un largo de turno, un paso y un máximo de turnos seguidos por negocio**, como la demo. El
   motor los quiere por cancha, y un negocio recién creado no tiene ninguna, así que **la verdad
   vive en la config** (`ReservaConfig.datos.alquileres.turno`, el campo libre que ya usan el
   teléfono y las formas de pago en `datos.publico`) y se copia a cada cancha al guardarlos y al
   crear una cancha. Al leer: la config; si no lo tiene (el negocio de prueba de dev), la primera
   cancha; si no hay, los de fábrica.
3. **Un solo horario para todos los días abiertos, hasta las 24:00**, como la demo. Se guarda en
   `config.horario` con el mismo tramo en cada día abierto.
4. **Extras del negocio:** igual que el turno. La lista vive en `datos.alquileres.extras` de la
   config y se copia a `datos.extras` de todas las canchas (que es de donde el motor saca el precio
   de un extra), al guardarla y al crear una cancha.
5. **Lo que se guarda es el precio de un turno, redondeado a cien.** El dueño sigue cargando el
   precio por hora, como en la pantalla de hoy; al guardar, el `precio` del recurso (lo que el
   motor cobra por turno) es tarifa por hora × largo del turno ÷ 60, redondeado a cien. Al leer, la
   tarifa por hora se deriva de ese precio, como ya hace `mapear.ts`. Con un precio de turno
   múltiplo de cien, la cuenta del front (que redondea a cien por tramo de turnos seguidos) y la del
   servidor (precio × turnos) dan siempre el mismo número, sin tocar el cálculo de nadie. Guardar
   aparte la tarifa por hora tipeada no sirve: con 37.500 la hora y turnos de 90 minutos, dos
   turnos seguidos darían 112.500 en el sitio y 112.600 en el servidor. El costo: en ese caso, al
   volver a abrir la pantalla la hora figura como 37.533 (lo que de verdad se cobra); por eso
   Canchas muestra al lado cuánto sale el turno. Si cambia el largo del turno, el precio del turno
   se recalcula con la tarifa por hora en la misma escritura.
   **Hasta C3 el precio es fijo:** "Precios por horario" no aparece en el panel real hasta que el
   servidor sepa calcularlo (fue lo mismo con las temporadas de la estadía).
6. **Rubros que se habilitan en el alta:** los seis por hora de `RUBROS_ALQUILERES` (`canchas`,
   `salas-ensayo`, `boxes`, `estudio`, `cowork`, `sala-reuniones`). El motor es el mismo; cambian las
   palabras.
7. **La seña, como en la estadía** (decisión del 18/11): por transferencia, la reserva queda
   pendiente y la libera el dueño. No vence sola.
8. **"No vino" no entra todavía.** El motor lo tiene (`ausente`), pero el panel no: hoy lo lee como
   cancelada, y sumarlo es un estado nuevo en la ficha (que comparten los tres modos) y decidir cómo
   cuenta en Ingresos. Va con la ficha de mostrador, en C4.
9. **El sitio reserva en un paso, como la estadía** (`POST /reservar`, con extras y clave de
   idempotencia), sin retención. Lo que se pierde: el horario no queda guardado mientras la persona
   escribe sus datos; si alguien lo toma antes, vuelve a elegir. Lo que se evita: retenciones a
   medio hacer apareciendo en la agenda como reservas pendientes sin nombre.
10. **La dirección del complejo** se guarda en `datos.publico.direccion` de la config, al lado del
    teléfono, y se edita en la misma sección que el horario. Sin dirección, el sitio no muestra el
    mapa (hoy caería en Puerto Iguazú).
11. **Horarios pasa a ser una sección propia del panel real de canchas.** Hoy vive adentro de
    Configuración, que el panel real oculta entera; sin horario no hay turnos.
12. **Lo que no se puede cambiar desde el panel en esta versión:** con cuánta anticipación se
    reserva. Queda como lo deja el alta (hasta 365 días antes, sin mínimo); la pantalla Reglas no lo
    tiene hoy.
13. **El orden:** C1 → C2 → C3, cada una a producción cuando está. C4 se planifica después, con lo
    que se aprenda del primer negocio real.

Ya estaba decidido y no se reabre: evolucionar la demo en vez de un módulo aparte (Alan, 18/11); el
alta desde Superadmin y no desde el alta pública (Alan, 23/11); un origen de datos por sección, demo
o API (18/11).

## 7. Las etapas

### C1 · Negocio real por hora: crearlo y usar su panel (≈ 1 semana)

**Qué se va a poder probar:** en Superadmin, "Crear negocio de Alquileres" ofrece también los rubros
por hora. Entrás como el dueño a `<slug>.orbita.site/panel` y cargás canchas, horario, reglas,
extras, reservas a mano y días bloqueados, guardando en la base.

**API** (solo `apps/api/src/platform`, nada del motor)

- El alta acepta los seis rubros por hora. Para ellos la config nace con un horario de fábrica
  (todos los días, 09:00 a 24:00) en vez de vacío. Tests: rubro por hora crea la config con horario;
  los de estadía siguen igual; un rubro de salones se sigue rechazando.
- El formulario de Superadmin ofrece esos rubros (su lista y su test están aparte de la API:
  `superadmin/negocioAlquileres.ts`).
- Sin migraciones.

**Web: el panel escribe (modo cancha)** — `datos/origen/api.ts` y `escribir.ts` dejan de frenar todo
lo que no es estadía:

| Sección | Escribe en |
|---|---|
| Canchas (crear, editar, quitar) | `POST/PUT/DELETE /reservas/recursos` (`CANCHA`): el `precio` del turno; la duración, el paso, el máximo de seguidos y los extras del negocio |
| Extras | `PUT /reservas/config` (`datos.alquileres.extras`) y `datos.extras` de cada cancha |
| Horarios (y la dirección) | `PUT /reservas/config` (`horario`, `datos.publico.direccion`) |
| Reglas de reserva (hasta cuándo se cancela, largo del turno, saltos, turnos seguidos) | `PUT /reservas/config` (lo del turno, en `datos.alquileres.turno`) y cada cancha |
| Nueva reserva a mano | `POST /reservas` (fecha, hora de inicio, duración = turnos × largo, extras) |
| Ficha: registrar seña y saldo, marcar realizada, cancelar | Ya anda (no depende del modo). Se revisa que la nota también |
| Días bloqueados (una cancha o todas) | `POST` y `DELETE /reservas/bloqueos`, el día entero |
| Pagos y señas (porcentaje y si se devuelve) | `PUT /reservas/config` |

- Un 409 ("ese horario se acaba de ocupar") se muestra con el mensaje de la API.
- El "hoy" es el real (ya lo es en el panel real).
- **Menú del panel real de canchas:** Reservas, Qué hay libre, Clientes, Ingresos · Canchas, Extras,
  **Horarios** · Reglas de reserva, Días bloqueados, Pagos y señas. No aparecen: Precios por horario
  (hasta C3), Recordatorios y mensajes, Calendarios, Datos del negocio, Equipo.
- **El precio que se muestra** (panel y, en C2, sitio) tiene que dar lo mismo que el servidor
  (`precio` del recurso × turnos + extras). Con la decisión 5 da igual por construcción; se prueba
  con una tarifa que no es redonda (37.500 la hora, turnos de 90 minutos, dos seguidos).
- **La seña estimada antes de reservar** puede diferir en menos de $50 de la del servidor (el front
  la redondea a cien; el servidor, al peso). Pasa igual en la estadía desde su etapa 2. Lo que se
  anota como pagado es siempre la seña que devuelve el servidor. No se resuelve en C1: queda
  anotado para C3, que es cuando se toca el precio en el motor.
- Guardar el turno o los extras escribe la config y después cada cancha. Si una de esas escrituras
  falla a mitad, se dice cuál, y volver a guardar lo termina (son escrituras que se pueden repetir).

### C2 · El sitio reserva una cancha de verdad (≈ 1 semana)

**Qué se va a poder probar:** abrís `<slug>.orbita.site`, elegís cancha, día y horario (uno o varios
turnos seguidos) entre los que el servidor dice que están libres, reservás como cliente, la reserva
aparece en la agenda del panel, y con el enlace personal la ves y la cancelás.

- `SitioReal.tsx` y `datos/origen/sitio.ts` aprenden el modo cancha: la portada lista las canchas con
  su precio y el horario del complejo.
- Los horarios libres salen de la API pública (`GET /storefront/:slug/reservas/disponibilidad`, con
  `seguidas`), un pedido por cancha y día cuando la persona elige el día. No se calculan en el
  navegador: el sitio no conoce las reservas ajenas.
- Reservar: en un paso (`POST /reservar`, con los extras y clave de idempotencia), como la estadía.
  Si el horario se ocupó mientras tanto (409), se vuelve al paso del horario con la disponibilidad
  al día.
- La dirección y el mapa salen de `datos.publico.direccion`; sin dirección, no se muestran. Hoy
  `negocioDelSitio` (`mapear.ts`) pisa la dirección con la de la primera propiedad, que en un negocio
  por hora queda vacía: hay que corregirlo acá (lo marcó la revisión de C1).
- Anotado en la revisión de C1, para resolver en esta etapa: después de guardar la config o un bloqueo
  el panel ya no vuelve a pedir las reservas, así que una reserva que entra por el sitio no aparece en
  la agenda hasta que se toca una reserva o se recarga. Con el sitio reservando, las reservas se
  vuelven a pedir si pasaron unos minutos desde la última vez.
- `/mi-reserva/<token>`: ver y cancelar según la política. Reprogramar desde ahí sigue pendiente,
  igual que en la estadía.
- El flujo es el de la demo: cancha → día y horario → extras → datos. Buscar por horario es de C4.
- Sitio oculto de buscadores (`noindex`), como ya resuelve la API con `hiddenFromSearch`.
- **No toca el motor.** La config pública ya trae el horario y los recursos públicos traen su
  `datos` (verificado el 28/11). Si faltara algo más (que `datos.publico.direccion` llegue al
  sitio, por ejemplo), eso sí es compartido: se frena y se habla antes.

### C3 · Precios por horario, calculados en el servidor (≈ 3 a 4 días) — **compartido**

- Las reglas (`ReglaFranja`: `dias`, `desde`, `hasta`, `ajuste` en porcentaje) son del negocio:
  viven en `datos.alquileres.reglasPrecio` de la config y se copian a `datos.reglasPrecio` de cada
  cancha, como los extras.
- El cálculo de `lib/reservas/precio.ts` (`precioTurnosSeguidos`: el ajuste de cada turno sobre su
  precio, **redondeado a cien por turno**) se porta tal cual a `apps/api/src/reservas/dominio/`, con
  los mismos casos de test, y el motor lo usa para un recurso `CANCHA` que tenga reglas. La tarifa
  por hora sale del `precio` del turno, con la misma cuenta que `mapear.ts`. Sin reglas, todo sigue
  como hoy.
- Dos trampas conocidas, a cubrir con tests: el día de la semana (**en el front 0 es lunes; en el
  motor, 0 es domingo**) y el redondeo (queda el del front, a cien por turno, también en el
  servidor: si cada lado redondeara distinto, el sitio mostraría un total y el servidor cobraría
  otro).
- Vuelve la sección **Precios por horario** al panel real, y el sitio muestra el precio de cada
  horario.
- Es cambio del motor: Mateo y Ale se enteran antes, y los tests de Turnos y Gimnasio quedan en
  verde. Sin migración (es un campo del JSON del recurso).

### C4 · Lo que pide la auditoría y cambia el modelo (después, un plan por tema)

No se construye con este diseño. Queda el orden propuesto, a revisar con lo que diga el primer
negocio real:

1. Largo del turno y deporte **por cancha**, y horario **por día de la semana**, incluso pasada la
   medianoche. Es lo que destraba un complejo con pádel.
2. Buscar **por horario** (deporte y día arriba, todas las canchas libres con su precio), en el
   sitio y en Qué hay libre. Probablemente pida una ruta pública nueva (compartido).
3. **Turnos fijos** ("los martes a las 21").
4. La ficha de mostrador: mover a otra hora o cancha, cómo pagó, y **"no vino"** (con cómo cuenta
   en Ingresos).
5. Bloquear por horas, por rango y con repetición.

## 8. Qué queda al constructor

- Cómo partir `escriturasDe` para que cancha y estadía no se pisen (hoy hay un `estadia()` que frena
  todo lo demás).
- La forma exacta de guardar el detalle y la foto de una cancha en `datos` del recurso (hoy se leen
  en `mapear.ts`: seguir esa forma).
- Si "Horarios" reutiliza la pestaña de Configuración tal cual o se separa en su archivo.
- El texto de los avisos, siguiendo los de la estadía.
- El script de verificación local (Playwright sobre `canchas-prueba`, como los de la estadía).

## 9. Cómo se verifica

- **Tests primero** en cada pieza: los del alta (API y formulario), los del origen y de
  `escribir.ts`/`mapear.ts` (ida y vuelta: lo que se guarda se lee igual, también con cero canchas y
  con una tarifa que no es redonda), los del menú (`navegacion.test.ts`) y, en C3, los
  del precio con los mismos casos en el front y en el servidor.
- **Que la estadía no cambió:** sus tests siguen en verde y su menú real es el mismo.
- **En local contra dev**, con `canchas-prueba`, a 1280 y a 390: cargar una cancha, cambiar el
  horario, reservar a mano, registrar la seña, bloquear un día; y en C2, reservar
  desde el sitio y ver la reserva en la agenda.
- **En producción**, después de cada etapa: Alan crea un negocio de prueba por hora desde Superadmin
  (lo crea él, con su sesión) y se recorre la lista de "qué se va a poder probar".
- **Precio:** para una misma reserva, el total del panel, el del sitio y el que devuelve la API son
  el mismo número.

## 10. Riesgos

| Riesgo | Cuidado |
|---|---|
| Romper la estadía al abrir las escrituras a otro modo | Cada escritura sigue eligiendo por modo, con tests de los dos; el negocio de prueba de producción se revisa después de cada subida |
| Que el panel calcule horarios libres distinto que el servidor | El servidor manda al escribir (409 con su mensaje); en el sitio, los horarios salen de la API |
| El límite de 60 pedidos por minuto de la API pública | Un pedido de disponibilidad por cancha y día, recién cuando se elige el día |
| Un complejo con pádel no se puede configurar bien | Se dice en este documento y es lo primero de C4; no se le vende a nadie antes |
| Reservas de prueba en la base de producción | Los negocios de prueba se crean y se cancelan desde Superadmin, y quedan en su registro |
