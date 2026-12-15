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
  D -- no contesta --> E[Un solo recordatorio a los 3 días]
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
más hasta que contesten) y hay cuatro variantes que se turnan:

- **A:** Hola! Cómo andan? Les escribimos del equipo de Órbita. Una consulta, en {negocio} tienen página para ver los productos o venden todo por WhatsApp e Insta?
- **B:** Buen día! Somos del equipo de Órbita. Pregunta rápida para {negocio}: les pasa que les preguntan precios todo el día por mensaje?
- **C:** Hola, qué tal? Somos del equipo de Órbita. Con Órbita cualquier negocio se arma su tienda online solo, subiendo las fotos y los precios. Les paso una de ejemplo para que la vean?
- **D:** Hola, qué tal? Somos del equipo de Órbita. Una pregunta: a {negocio} le serviría tener su tienda online, con las fotos y los precios, y que se arme sola en un rato?

La C y la D ofrecen algo: un "no" a esas es un "no" y se despide. Una versión anterior de la C ("estamos armando tiendas
online para comercios de…") sonaba a tienda hecha a medida y se reemplazó antes de salir; no volver a ese tono: Órbita
es una herramienta que cada negocio usa solo.

Al pie, en gris: *Respondé BAJA si no querés recibir más mensajes.* Sin botón de baja.

**Cuando contestan**, de a un mensaje:

> Genial, gracias por responder 🙌

> Es simple: suben las fotos con el precio y les queda un link para pasar a los clientes

> Miren esta de ejemplo: (link a la demo)

> Si les gusta, la armamos acá mismo. Escriban "quiero crear mi tienda" y les voy preguntando de a poco. Soy Orbi, el asistente del equipo

> O si prefieren hacerla por su cuenta, entran a orbita.site. En los dos casos tienen 25 días gratis

Si preguntan el precio, Orbi contesta eso directo. Si dicen que lo van a pensar, se despide y les deja el
Instagram. Ese Instagram también se le pasa a todo el que crea su tienda por WhatsApp.

**Si no contestan**, a los 3 días y una sola vez: *Hola! Capaz se perdió el mensaje que le mandamos a
{negocio}. Si no les sirve, todo bien.*

Meta tiene que aprobar las tres variantes y el recordatorio antes del primer envío.

## Por Instagram (15/12/2026)

Instagram **no deja mandar un primer mensaje por API** (solo contestar dentro de las 24 h). Por eso ahí el sistema
decide a quién y cuándo, y **lo manda una persona desde la app**: en Superadmin → Marketing → WhatsApp → «Captación de
tiendas» aparece la cola «Instagram: para escribir hoy», con el mensaje listo para copiar, el enlace que abre el chat
(`ig.me/m/usuario`) y los botones *Ya lo mandé*, *Respondió* y *Pidió la baja*. Hasta 10 por día, de lunes a sábado.
Las mismas reglas de permiso que WhatsApp. Las que tenían solo Instagram quedaron con permiso el 15/12 por la migración
`20261215130000_captacion_permiso_instagram` (misma declaración que la de las que tienen celular).

```mermaid
flowchart TD
  L[Tienda con permiso] --> Q{¿Qué canales tiene?}
  Q -- solo WhatsApp --> W1[Día 0: WhatsApp] --> W3[Día 3: recordatorio de WhatsApp]
  Q -- WhatsApp e Instagram --> B0[Día 0: WhatsApp] --> B1[Día 1: Instagram, lo manda una persona] --> B3[Día 3: recordatorio de WhatsApp]
  Q -- solo Instagram --> I0[Día 0: Instagram] --> I3[Día 3: recordatorio de Instagram]
  Q -- el WhatsApp no le llegó --> I0
  W1 & B0 & I0 -. contesta por cualquier canal .-> R[Orbi o una persona conversa; no hay más recordatorios]
  W1 & B0 & I0 -. BAJA .-> Z[No se le escribe nunca más, por ningún canal]
```

- **Con WhatsApp e Instagram:** WhatsApp el día 0, Instagram al día siguiente (si no contestó) y el recordatorio de
  WhatsApp a los 3 días. Instagram no repite el recordatorio: ese canal ya tuvo el suyo.
- **Solo Instagram, o el WhatsApp no les llegó:** Instagram el día 0 y un recordatorio a los 3 días, una sola vez.
- Los textos son los mismos de arriba (las variantes se turnan; la «B» solo a la mañana) y, después de un WhatsApp, uno
  que dice que se les escribió por ahí y ofrece un ejemplo. Sin plantillas ni aprobación de Meta.
- Si alguien escribe a la cuenta de Instagram de la empresa y se lo reconoce (por el @usuario o por el nombre del
  perfil), queda como respondido y cortan los recordatorios en los dos canales. Si lo reconocen mal, el botón
  *Respondió* lo corrige a mano.
- Quien está en `numerosYaConocidos` (clientes, dueños, quien ya nos escribió) tampoco entra en la cola de Instagram.

## Orden de la primera vuelta

| Orden | Zona |
|---|---|
| 1 | Puerto Iguazú, Puerto Esperanza, Puerto Libertad y Wanda |
| 2 | Eldorado y Montecarlo |
| 3 | Posadas y Oberá |
| 4 | El resto de la provincia |

Con 20 por día, las tiendas cargadas hoy se cubren en unos cinco días de envío. Los demás rubros
(Turnos, Gimnasios, Alquileres, POS) entran cuando sus módulos estén listos.

## Frenos

El número es el mismo que atiende el alta, a los dueños de tiendas y los reportes semanales. Si
Meta lo limita, se cae todo eso. Por eso:

- Los envíos **arrancan apagados** y se prenden desde el Superadmin.
- Se **pausan solos** si 2 de cada 20 piden la baja, o si Meta baja la calidad del número.
- Un solo recordatorio. Después no se insiste.

## Permiso y encendido

El permiso de las tiendas que estaban en la lista al 14/12 se cargó una sola vez
(migración `20261215010000_captacion_permiso_inicial`), y ahí quedó prendida.
**Las tiendas que se sumen después no tienen permiso y no se les escribe.**

Se apaga, se prende y se cambia cuántas salen por tanda en Superadmin → Marketing → WhatsApp →
«Captación de tiendas» (solo superadmin). Los mensajes se piden a Meta la primera vez y empiezan a salir
cuando figuran «aprobado».

Sale de lunes a sábado en dos tandas (9 y 17), un mensaje cada 5 minutos. La variante B («Buen día»)
sale solo a la mañana. A las 20 llega el resumen por correo.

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
