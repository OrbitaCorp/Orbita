# Captación de tiendas por WhatsApp

Cómo Órbita contacta comercios, les da seguimiento y los acompaña hasta que pagan.

**Estado (14/12/2026): construido y apagado. No sale ningún mensaje hasta que alguien lo prenda en
Superadmin → Marketing → WhatsApp → «Captación de tiendas».**

## A quién se le escribe

- Solo comercios del rubro **Tienda** de Misiones, con celular.
- Solo quienes **dieron permiso** para recibir mensajes de Órbita por WhatsApp. Queda anotado
  quién lo confirmó, cuándo y cómo se dio. Tener el número publicado en Google Maps, en
  Instagram o en el cartel del local **no** es permiso.
- Nunca a quien ya es cliente, ya nos escribió o pidió que no le escribamos.

## El flujo

```mermaid
flowchart TD
  A[Lista de tiendas con permiso] --> B[Dos tandas por día: 10 a las 9 y 10 a las 17]
  B --> C[Primer mensaje desde el WhatsApp de Órbita]
  C --> D{¿Qué pasa?}
  C -. el número no tiene WhatsApp .-> X[Visita o Instagram]
  D -- responde --> F[Orbi conversa: explica y pregunta qué vende]
  D -- no contesta --> E[Un solo segundo mensaje a los 5 días]
  D -- BAJA --> Z[No se le escribe nunca más]
  E -- responde --> F
  E -- sigue sin contestar --> Y[Queda cerrado]
  F -- pide una persona --> P[Aviso a un socio]
  F --> G[Tienda creada, 25 días gratis]
  G --> H[Carga productos, publica, primera venta]
  H --> I[Link de pago al vencer la prueba]
```

## Los mensajes

Siempre desde "el equipo de Órbita", sin nombres propios. El primero es uno solo (WhatsApp no deja mandar
más hasta que contesten).

**Desde el 17/12** se turnan tres variantes **explicativas** (`orbita_captacion_e`, `_f`, `_g`). Después de las primeras
tandas no convenció ninguna de las cortas (A–D, abajo): las nuevas dicen de entrada qué es Órbita (la tienda se arma sola y
se maneja desde el panel en orbita.site, con cupones, descuentos, juegos, plantillas y diseño; también por WhatsApp, sin
que sea lo principal), qué cuesta (25 días gratis y el precio de la campaña
«Primeros 30 comercios»: $10.000 por mes los primeros 3 meses) y dónde vernos (la web y el Instagram), y piden un
«Quiero probar». **Si la campaña cambia de precio o de meses, hay que hacer plantillas nuevas**: Meta aprueba el texto
tal cual. Los textos están en `apps/api/src/marketing/captacion/mensajes.ts` y se ven en el Superadmin.

**Cuando contestan a una explicativa:** «Quiero probar» (o un sí corto, «me interesa») arranca el alta por WhatsApp; con
el alta apagada, se los manda a la web. «Lo voy a pensar» se despide sin volver a pasar el Instagram; un «no», también.
Cualquier otra cosa (el precio, una duda) la contesta Orbi, que tiene el mensaje en la charla. No va la presentación de
abajo: ya la leyeron.

**Desde el 18/12, con botones** (`orbita_captacion_h`, `_i`, `_j`): el mismo texto que E, F y G, con el cierre «toquen
"Quiero probar"… o escríbannos lo que quieran saber» y tres botones de respuesta rápida: **Quiero probar** (arranca el
alta, aunque lo toquen después de haber escrito otra cosa), **Contame más** (lo contesta Orbi) y **No me interesa** (es
una baja). Si escriben en vez de tocar, contesta Orbi igual. Apenas Meta aprueba alguna de las de botones, salen solo
esas (o las del 19/12, abajo); mientras tanto siguen E, F y G, así la tanda no se frena. Si Meta no deja crear una, esa se saltea y salen las demás.

**Desde el 19/12, de Misiones y con otros botones** (`orbita_captacion_k`, `_l`, `_m`, `_n`): K, L y M son E, F y G con «de
Misiones» en la presentación y el precio como «25 días gratis con todo incluido y después desde $10.000» (la prueba trae el
Avanzado; el manejo por WhatsApp y los juegos siguen solo con ese plan). N es corta: ofrece ver cómo queda la tienda con las
fotos de 5 productos. Los botones:

- **Quiero mi tienda**: arranca el alta.
- **Ver demo**: Orbi manda la tienda y el panel de ejemplo.
- **Ver tienda real**: Orbi manda una tienda del directorio público (cualquiera, primero las que tienen dominio propio).

Después de la demo o de la tienda real pregunta «¿Les armo la de ustedes?»; un sí arranca el alta. No son links: al tocar el
botón la tienda nos escribe, así se cuenta como respuesta y se le puede seguir la charla 24 h. El «no» va por escrito o con
BAJA. Son las únicas que se mandan: mientras Meta las revisa, la captación espera (E a J ya no salen).

Las cortas de las primeras tandas (14/12 al 17/12), que ya no se mandan pero siguen en el código para las tiendas que
las recibieron y todavía contestan:

- **A:** Hola! Cómo andan? Les escribimos del equipo de Órbita. Una consulta, en {negocio} tienen página para ver los productos o venden todo por WhatsApp e Insta?
- **B:** Buen día! Somos del equipo de Órbita. Pregunta rápida para {negocio}: les pasa que les preguntan precios todo el día por mensaje?
- **C:** Hola, qué tal? Somos del equipo de Órbita. Con Órbita cualquier negocio se arma su tienda online solo, subiendo las fotos y los precios. Les paso una de ejemplo para que la vean?
- **D:** Hola, qué tal? Somos del equipo de Órbita. Una pregunta: a {negocio} le serviría tener su tienda online, con las fotos y los precios, y que se arme sola en un rato?

La C y la D ofrecen algo: un "no" a esas es un "no" y se despide. Una versión anterior de la C ("estamos armando tiendas
online para comercios de…") sonaba a tienda hecha a medida y se reemplazó antes de salir; no volver a ese tono: Órbita
es una herramienta que cada negocio usa solo.

Al pie, en gris: *Respondé BAJA si no querés recibir más mensajes.* Sin botón de baja.

**Cuando contestan a una de las cortas**, de a un mensaje:

> Genial, gracias por responder 🙌

> Es simple: suben las fotos con el precio y les queda un link para pasar a los clientes

> Miren esta de ejemplo: (link a la demo)

> Si les gusta, la armamos acá mismo. Escriban "quiero crear mi tienda" y les voy preguntando de a poco. Soy Orbi, el asistente del equipo

> O si prefieren hacerla por su cuenta, entran a orbita.site. En los dos casos tienen 25 días gratis

Si preguntan el precio, Orbi contesta eso directo. Si dicen que lo van a pensar, se despide y les deja el
Instagram. Ese Instagram también se le pasa a todo el que crea su tienda por WhatsApp.

**Si no contestan**, un segundo mensaje a los 5 días, una sola vez (ver «A quién primero», abajo).

**Si ya tienen página web** (22/12), no se les ofrece «tener su tienda»: les va `orbita_captacion_ya_tienen_web`, con lo que
nos diferencia (el asistente por WhatsApp, publicar en Instagram desde el panel, juegos, cupones y descuentos programados).

- Se sabe por la ficha del lead (la web que figura en Google) o porque pasaron el link al contestar, aunque lo haya mandado
  su contestador automático: queda anotado en el lead.
- Va **una sola vez**: en lugar del segundo mensaje o, si ya se sabía, como primero y sin otro después. Mientras Meta la
  revisa, esas tiendas esperan y siguen las demás.
- Si es una persona la que cuenta que ya tiene tienda, no sale ninguna plantilla: Orbi le contesta eso mismo en la charla. Si
  dice que está conforme o que no le interesa, se despide y no se le insiste.

**«No contactar» o «Descartado»** en Superadmin → Leads frena todo: las plantillas y también que Orbi retome la charla.

Meta tiene que aprobar las variantes antes del primer envío. Mientras ninguna de las que se mandan esté
aprobada, la captación no manda nada (figura «plantilla sin aprobar»).

## Instagram: no se automatiza

Instagram no deja mandar un primer mensaje por API (solo contestar dentro de las 24 h a quien escribió), así que la captación
**es solo por WhatsApp** (decidido el 15/12/2026). Se armó una cola «para escribir a mano» y se sacó el mismo día. Las tiendas
que solo tienen Instagram quedan fuera hasta que se consiga su celular (por ejemplo, cuando escriben al Instagram de la
empresa, donde el bot de ventas ya contesta). Las columnas `instagram_envio_at` y `instagram_recordatorio_at` de
`marketing_leads` quedaron sin uso: borrarlas en una migración aparte, ya sin código que las lea. Esas tiendas tienen
permiso cargado (`20261215130000_captacion_permiso_instagram`), por si más adelante se les consigue el celular.

## A quién primero, qué mensaje y cuántos (desde el 21/12/2026)

Está en `apps/api/src/marketing/captacion/algoritmo.ts`. Las ideas salen de
[Prospex](https://github.com/asiifdev/business-leads-ai-automation) (solo las ideas, el código es AGPL).

**Puntaje de 0 a 100** con lo que ya tiene el lead de Google Maps. Sirve para ordenar, no predice si compra.

| Dato | Puntos |
|---|---|
| Cantidad de reseñas (100 o más, todos) | hasta 40 |
| Calificación, que pesa más con más reseñas | hasta 25 |
| Todavía no tiene web propia | 25 |
| Tiene Instagram | 10 |

A igual puntaje, primero Iguazú y alrededores. Sin reseñas no se descarta: va después.
Las que alguien carga a mano en Marketing → Leads van antes que todas (24/12/2026); igual necesitan el permiso.

**Mensaje según el tipo de tienda:** `orbita_captacion_p` es una sola plantilla con tres variables: el negocio, qué les
preguntan todo el día y qué ve el cliente. Las dos últimas salen de la categoría de Google del lead (`TIPOS` en
`algoritmo.ts`: ropa, ropa infantil, talles grandes, calzado, regalos, mascotas, bazar, cosmética y una general). Sumar un tipo
es agregar una fila; Meta no la revisa de nuevo. Se turna con las generales (K a N) para comparar, y el correo del lote muestra
las respuestas por mensaje y por tipo de tienda. «Ver demo» abre la tienda de ejemplo más parecida. Turnos, gimnasios y
alquileres necesitan su propia plantilla, porque ofrecen otra cosa.

**Lotes de 40:** después de 40 mensajes espera 24 h las respuestas y **sigue sola** con el lote siguiente (desde el 23/12/2026; antes
había que prenderla). Con el primer mensaje del lote nuevo manda por correo cuántos se leyeron y cuántos contestaron de cada texto. Los
frenos no cambian y cuentan las bajas de un lote al otro. Los domingos, y las fechas de `SIN_ENVIOS`, no sale nada.

**Segundo mensaje:** uno solo, a los 5 días, a quien no contestó, y con algo nuevo (reemplaza al recordatorio «Capaz se
perdió el mensaje»). Se intercala con las tiendas nuevas: de cada 7 mensajes, 3 son segundos (`tocaSegundo`). Es `orbita_captacion_s` (`SEGUNDOS` en `mensajes.ts`) y también se adapta; sin ninguno aprobado
no se le vuelve a escribir a nadie.

**No sale nada** antes del lunes 21/12/2026 (`INICIO`; el 20/12 se había pasado al 7/1 y el 21/12 Mateo pidió arrancar ya), ni el 24, 25 y 31 de diciembre ni el 1 de enero.

**Plan de gastos (`PRESUPUESTO` en `algoritmo.ts`).** Del 21/12/2026 al 31/1/2027, 280 mensajes en total (primeros y segundos, unos $25.000): diciembre se descuenta de enero (Mateo, 21/12). Al llegar al tope, o en una fecha sin período cargado, se frena sola y avisa por correo. Febrero ($43.000, 480 mensajes) se carga solo si en enero se crearon al menos 4 tiendas; si no, $25.000 o menos. El plan está en `Desktop/Orbita/plan-captacion-whatsapp-2027.pdf`.

**Navidad (ya no se manda desde el 26/12/2026).** `orbita_captacion_navidad` (`NAVIDAD` en `mensajes.ts`) presenta el precio de la campaña «Primeros 30 comercios» ($10.000 por mes los primeros 3 meses, después de los 25 días gratis) como el descuento de Navidad, con los botones de K a P. Mientras Meta la revisa salen las de siempre; aprobada, sale pareja con las otras hasta Reyes (`NAVIDAD_HASTA`).

**Primer mensaje, parejo (21/12/2026).** Las plantillas del primer mensaje (K, L, M, N, P y la de Navidad mientras dure) salen uno y uno: cada vez va la que menos salió desde el arranque, según `whatsapp_plantillas_enviadas` (`laQueMenosSalio`). Si una salió de más, las otras la alcanzan. Después no se vuelve a pedir.

**Cierre después de «Ver demo» o «Ver tienda real» (21/12/2026).** Si tocó uno de esos botones y no escribe más, a la hora (no a las 4 h del seguimiento común) Orbi le manda un solo mensaje: qué le pareció, cómo quedaría la suya (con el nombre del comercio de la captación), lo que trae Órbita y los 25 días gratis, con «Sí, armala» (arranca el alta) y «Tengo una duda» (le pide que la escriba y la contesta Orbi). Va dentro de las 24 h desde que escribió: texto común, sin plantilla ni costo. Texto en `CIERRE_DEMO` y `CIERRE_REAL` (`captacion/mensajes.ts`). Esas dos plantillas (`orbita_cierre_demo`, `orbita_cierre_tienda_real`) se piden a Meta junto con las demás y solo se usan si ya pasaron las 24 h (hasta 3 días desde que escribió): son pagas y no cuentan para el lote ni para el tope del plan de gastos. Sus botones llegan como texto y hacen lo mismo.

## La muestra con sus fotos (23/12/2026)

De 72 comercios contactados, los que contestaron pidieron la demo y ninguno creó su tienda. En vez de mostrarles una ajena, se
les arma la suya: «pásennos 5 fotos y se la armamos, sin compromiso». Los mensajes cuentan también qué es Órbita, cómo funciona y
cuánto sale, como los de antes: quien los recibe no nos conoce.

**Plantillas** (`MUESTRAS`, `MUESTRA_SEGUNDO` y `MUESTRA_VENCE` en `mensajes.ts`): `orbita_muestra_k`, `_l` y `_m` de primer mensaje,
`orbita_muestra_s` a los 5 días y `orbita_muestra_vence` el día antes de que venza. Desde el 30/12/2026 son los textos de K, L, M y S
con un párrafo nuevo que pide las fotos, y dicen que la tienda se maneja desde el panel o desde WhatsApp. Reemplazan a
`orbita_muestra_a`, `_b` y `_segundo`, que no se mandan más. **Mientras Meta las revisa, o si las rechaza, la tanda espera: no sale
ninguna de las anteriores** (pedido de Mateo, 30/12/2026). Apenas aprueba una, arranca sola; el segundo mensaje espera al suyo.
Quien ya había recibido una de antes conserva su recorrido. A quien
ya tiene página web le sigue yendo la suya (W).

**El recorrido, sin que intervenga nadie:**

1. «Les mando fotos» → las espera (5, una por producto). «Ver un ejemplo» → manda la demo de su rubro y pide las fotos. «Tengo una duda» → le pide que
   la escriba, la contesta Orbi y le recuerda las fotos. Si manda las fotos sin tocar nada, vale igual.
2. Con 3 fotos la arma; las que lleguen después se suman, hasta 12. La IA pone los nombres mirando las fotos, y el precio solo si lo escribieron.
3. Manda el link, la lista de productos y dos botones: «Dejarla funcionando» y «Tengo una duda». Se corrige por número: «1: 25000».
4. «Dejarla funcionando» → un alta corta (dirección, email y términos). La tienda queda publicada con sus días gratis y los productos de la muestra.

**El seguimiento** (cada uno una sola vez, de 9 a 21, y no si dijo que no, pidió la baja o lo sigue el equipo): a las 3 h si no
mandó las fotos; a la hora de tener la muestra, qué les pareció; y el día antes de vencer. Los dos primeros son gratis (dentro de
las 24 h); el último usa la plantilla paga si ya pasaron. No cuenta para el lote ni para el tope.

**La tienda de muestra** es un `Business` aparte, sin dueño ni suscripción, marcado como de prueba, oculto en los buscadores y en el
directorio, en modo vidriera, con una dirección que no se puede adivinar. Vence a los 7 días: se apaga sola, y si la persona vuelve,
se prende de nuevo. Topes: 40 muestras y 300 fotos por día. En la tienda, un producto sin precio dice «Consultar precio».

Código: `apps/api/src/marketing/whatsapp-ventas/muestra/`; tabla `muestras_whatsapp`; el seguimiento lo corre el mismo cron que
retoma las charlas. Tests: `test/unit/muestra-whatsapp.unit-spec.ts` y `test/muestra-whatsapp.e2e-spec.ts` (contra dev).

## El diagrama de plantillas (23/12/2026)

Superadmin → **Plantillas** (solo superadmin): todas las plantillas de WhatsApp, con sus botones y un hilo a lo que dispara cada
uno, si salen o no, qué dice Meta y cuántas se mandaron. Se ve entero de entrada, con acercar, alejar y pantalla completa. Los textos y los botones salen de las constantes que se envían; los hilos
están escritos en `apps/api/src/marketing/captacion/flujo.ts`. **Si cambia lo que hace un botón o se suma una plantilla, hay que
tocarlo ahí**: `test/unit/flujo-plantillas.unit-spec.ts` falla si un botón queda sin hilo.

## Seguimiento a clientes (30/12/2026)

Superadmin → **Seguimiento**: en qué etapa está cada negocio y el mensaje de esa etapa. Desde el 30/12/2026 sale **por WhatsApp, del
número de Órbita al celular del dueño** (antes eran correos). Se manda **a mano, uno por uno**: no hay envío automático.

- **Los mensajes** son once plantillas (`orbita_seguimiento_*`), una por etapa, con sus botones y lo que contesta cada uno en
  `apps/api/src/whatsapp/plantillas-seguimiento.ts`. El texto no se edita en el panel: lo aprueba Meta. Para cambiarlo, va con otro nombre.
- **Se piden solas a Meta** en el cron de 5 minutos. Hasta que las aprueba, el panel muestra el mensaje pero no deja mandarlo.
- **Botones:** «Pagar ahora» abre el link de pago sin iniciar sesión; «Quiero empezar», «¿Cómo la publico?», «Quiero las ideas»,
  «Quiero volver a abrir» y «Va bien, voy a seguir» los contesta Orbi con un texto fijo. En Turnos, Alquileres y Gimnasio, los que hablan del
  panel de una tienda mandan el link de su panel.
- **Ninguno le pasa la charla a una persona** (31/12/2026). «Necesito ayuda», «Sugerir una mejora», «Todavía no sé si seguir», «Ya no lo uso» y
  los parecidos: Orbi pregunta, lo que el dueño escriba queda en **Soporte** y llega por correo a `contacto@orbita-corp.com`, y Orbi sigue
  en la charla. Es igual cuando un dueño escribe «necesito ayuda» o «quiero hablar con una persona»: ustedes lo contactan cuando
  pueden (`apps/api/src/whatsapp/lo-que-nos-cuenta.ts`). A quien todavía no es cliente se lo sigue pasando al equipo, como antes.
- **«Probando»** (31/12/2026) es para saber qué le parece y si va a seguir: página publicada, una semana o más de uso y ningún pago hecho,
  esté en los 25 días o en un primer período sin cobro. Los que tienen débito automático o una cortesía larga no entran.
- **«Analizá mi página»** (31/12/2026) lo contesta Orbi solo, sin avisarle al equipo, con un mensaje corto y un link
  (`orbita.site/analisis/<token>`). Ahí ve qué está bien, qué le mejoraría (portada, fotos, descripciones, categorías, pagos), con el
  link del panel para cambiar cada cosa, y cómo llegar a más gente. Se arma cada vez que lo abre: lo que ya cambió no aparece más. Son
  reglas fijas, sin IA (`apps/api/src/weekly-reports/analisis-de-la-pagina.ts`), y también sale si el dueño lo escribe, con cualquier plan.
- **Qué contestó:** el botón que tocó el dueño aparece en «Último seguimiento». Lo que escriba después está en la charla de WhatsApp.
- **No deja mandar:** a quien no tiene un WhatsApp cargado, dos veces el mismo mensaje en 24 horas, ni uno de pago a quien está al día,
  tiene débito automático o fue suspendido desde el superadmin con el plan pago.
- **Queda registrado** en Actividad (`enviar_seguimiento`) y la columna «Último seguimiento» dice si le llegó y si lo leyó. Los correos
  de antes siguen contando.
- Solo un **SUPERADMIN** los manda; un OPERATOR los puede mirar.

## Frenos

El número es el mismo que atiende el alta, a los dueños de tiendas y los reportes semanales. Si
Meta lo limita, se cae todo eso. Por eso:

- Los envíos **arrancan apagados** y se prenden desde el Superadmin.
- Se **pausan solos** si 2 de cada 20 piden la baja, o si Meta baja la calidad del número.
- Un solo segundo mensaje. Después no se insiste.

## Permiso y encendido

El permiso de las tiendas que estaban en la lista al 14/12 se cargó una sola vez
(migración `20261215010000_captacion_permiso_inicial`), y ahí quedó prendida.
**Las tiendas que se sumen después no tienen permiso y no se les escribe.**

Se apaga, se prende y se cambia cuántas salen por tanda en Superadmin → Marketing → WhatsApp →
«Captación de tiendas» (solo superadmin). Los mensajes se piden a Meta la primera vez y empiezan a salir
cuando figuran «aprobado».

Sale de lunes a sábado en dos tandas (9 y 17), un mensaje cada 5 minutos. A las 20 llega el resumen por correo.

## Quién hace qué

| Paso | Quién |
|---|---|
| Elegir la tanda, enviar, recordar y anotar | Automático |
| Contestar, explicar y crear la tienda | Orbi |
| Atender a quien pide una persona | Un socio, avisado por correo |
| Visitar a quien no tiene WhatsApp | Un socio |

Lo que sale por la API **no aparece en el celular**: se ve en Superadmin → Marketing → WhatsApp.

## Antes de prender

1. Plantillas aprobadas por Meta.
2. Alta por WhatsApp probada de punta a punta con un número real.
3. Correo de aviso bien cargado, para enterarse cuando alguien pide una persona.
4. Permiso anotado para las tiendas que se van a contactar.
