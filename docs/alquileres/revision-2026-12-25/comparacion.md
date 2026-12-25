# Comparación con los grandes

**Veredicto: 6/10.** El calendario, la ficha de reserva y la reserva con seña siguen los patrones de los grandes, y en español simple. Lo que falta es lo diario: que el sistema te avise, te muestre el día y te deje cambiar un precio desde el calendario.

Fuentes: **(L)** = leí la página; **(B)** = la vi solo en el resumen del buscador (varias ayudas dan 403). No entré a ningún panel ajeno. Las rutas de código parten de `apps/web/src/modules/alquileres/` salvo que digan `api/`.

| Patrón | Ellos | Acá | Resultado |
|---|---|---|---|
| **Aviso de reserva nueva** | Push en [Pulse de Booking](https://www.booking.com/Pulse) (B), [Smoobu](https://support.smoobu.com/hc/en-us/articles/360010033260) (B) y [Lodgify](https://help.lodgify.com/hc/en-us/articles/360012109633) (B) | Ni email ni panel por defecto (`api/src/notifications/notifications.service.ts:92`). Quedaba el celular, pero la app ya «no es para los negocios» (`apps/mobile/README.md:9`). Turnos sí manda email al dueño | **Falta. Lo más grave** |
| **Pantalla «Hoy»** | [Airbnb](https://www.airbnb.com/resources/hosting-homes/a/new-hosting-tools-to-help-grow-your-business-738) (L): reservas en curso y próximas. [Hospitable](https://help.hospitable.com/en/articles/15505182-hospitable-home-dashboard) (L): primero lo que requiere atención; después ocupadas, entradas, salidas y recambios | Abre en Calendario (`panel-reservas-cel`). «Llega/Sale hoy» está escondido en la campanita (`admin/Panel.tsx:153`) y «Esta semana» sale de a una propiedad | **Peor** |
| **Calendario de varias propiedades** | [Hostaway](https://support.hostaway.com/hc/en-us/articles/360002573193-Calendar-Views-Colors-and-Indicators) (B): todas las propiedades, con filtros. [Cloudbeds](https://myfrontdesk.cloudbeds.com/hc/en-us/articles/219025318-Calendar-Troubleshooting-Drag-and-Drop-Reservations) (B): se arrastran reservas | Grilla de 7, 14 o 30 días con colores y canal; tocar una noche libre abre la reserva (`admin/Reservas.tsx:535`). En celular entran unos 4 días y medio | **Igual** para 1 a 10; no hace falta arrastrar |
| **Precio tocando el día** | [Airbnb](https://www.airbnb.com/help/article/474) (L, pasos de escritorio): elegís noches, precio, guardar. Similar en [Guesty](https://help.guesty.com/hc/en-gb/articles/9383327125405-Manually-changing-a-listing-s-price-for-specific-nights) (B) | Hay que ir a «Temporadas y precios» y crear una «temporada» con nombre y fechas. Ahí hay un calendario con precios, pero no se toca (`admin/configuracion/Temporadas.tsx:96`). La grilla no muestra precios | **Peor** |
| **Mínimo de noches por fecha** | [Hospitable](https://help.hospitable.com/en/articles/6009184-change-your-property-s-minimum-stay-length) (B): elegís fechas y cargás el mínimo | Un valor por propiedad, en Reglas (`admin/configuracion/Reglas.tsx:70`) | **Falta** |
| **Mensajes** | Airbnb (L, misma página): respuestas rápidas y programadas. [Alojando](https://alojando.app/) (L): asistente de WhatsApp | Botón de WhatsApp con saludo escrito. «Recordatorios y mensajes» solo existe en la demo (`admin/navegacion.ts:49`). El recordatorio viene apagado y no encontré dónde prenderlo | **Peor** |
| **Ficha de reserva** | [Cloudbeds](https://myfrontdesk.cloudbeds.com/hc/en-us/articles/48384262863771-Managing-Reservations-and-Quick-Actions-on-the-New-Calendar) (L): pagos, notas, mover y editar. [Guesty](https://help.guesty.com/hc/en-gb/articles/9360040636701-Changing-the-dates-of-a-reservation) (B): cambia fechas | Clara: contacto, seña, saldo, cuándo se libera y un botón principal (`flujo-panel-1`). No deja cambiar fechas ni agregar una nota después | **Mejor** en claridad, **peor** en edición |
| **«Qué hay libre»** | No lo vi como pantalla propia en lo que leí | Responde «¿tenés lugar?» y agenda desde ahí (`panel-disponibilidad-cel`) | **Mejor**, con esa reserva |
| **Alta guiada** | Alojando (L): pegás el enlace de Airbnb o Booking e importa fotos, textos, precios y reglas; promete unos 15 minutos | 8 pasos (`alta-cel`), carga a mano. Después no encontré una guía de lo que falta (fotos, Mercado Pago, Airbnb) | **Peor** |
| **Otros portales** | Alojando (L): 8 canales en un calendario | Airbnb por iCal, con pasos claros, lectura cada 30 minutos y aviso de choque. Booking no aparece en el panel real | **Peor**, bien explicado |
| **Motor de reservas** | [Lodgify](https://www.lodgify.com/vacation-rental-booking-widget/) (B): disponibilidad, fechas y reserva en el sitio | Busca por fechas, muestra total y limpieza, sin cuenta. Seña por Mercado Pago o transferencia, con vencimiento visible (`flujo-huesped-6`) | **Igual**; **mejor** para cobrar en Argentina |
| **Confianza** | Airbnb: [Superhost](https://www.airbnb.com/help/article/829) (B). Lodgify suma reseñas de Airbnb y Booking con [Revyoos](https://www.lodgify.com/integrations/revyoos/) (B) | Hay cancelación, dirección y WhatsApp. No hay reseñas ni quién te recibe (`real-sitio-cel-entera`) | **Falta** |
| **Celular** | Apps de Booking, Smoobu y Lodgify (B) | Web adaptada, con menú de hamburguesa y sin barra inferior. No encontré manifiesto para instalarla | **Peor** |

## Lo que está bien
1. La seña que se libera sola, con día y hora, para el dueño y el huésped.
2. El choque entre Airbnb y Órbita se avisa arriba del calendario.
3. El lenguaje se entiende sin saber de hotelería.

## Imprescindible para un dueño chico, en orden
1. **Avisar cada reserva, cancelación y seña pagada por email** (chico; seguridad alta). Sin eso puede no enterarse de una seña que vence. Después, WhatsApp.
2. **Inicio «Hoy»** (medio; alta): llegan, salen, recambios, señas por vencer y saldo por cobrar, cada uno con WhatsApp. El calendario, abajo o al lado.
3. **Tocar noches y elegir: reservar, bloquear, precio o mínimo** (medio; alta). Mostrar el precio en las noches libres.
4. **Cambiar fechas y notas de una reserva** (medio; alta).
5. **Mensajes listos por WhatsApp**: confirmación, cómo llegar, saldo y pedido de reseña (chico si los manda el dueño; automáticos, medio).
6. **Confianza en el sitio** (chico; alta): foto y nombre del anfitrión, más un enlace a sus reseñas de Google o Airbnb. Nada inventado.
7. **Booking por iCal** (chico o medio; media).
8. **«Te falta esto para recibir reservas»** después del alta (chico; media).

## Para administradores grandes: no copiar ahora
Arrastrar reservas, precios dinámicos, bandeja de todos los canales, tareas de equipo, portal de propietarios y cerraduras. La app nativa puede esperar si hay email, WhatsApp y una web instalable.

## No pude confirmar
- Los pasos de Airbnb para cambiar precios desde el celular.
- Cómo es la pantalla de inicio de Smoobu, Lodgify, Guesty y Hostaway.
- Si Alojando tiene app: su página no la menciona. De [Pxsol](https://www.pxsol.com/en/vacation-rentals/pms) no sumé nada nuevo sobre uso.
- La falta de avisos sale del código, no de una reserva real. Conviene probarla en staging.

## Lo primero que cambiaría
Que el dueño reciba un aviso cuando entra una reserva. Todo lo demás depende de que se entere.
