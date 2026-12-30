# Alquileres: herramientas para vender más

27 de diciembre de 2026. Sale de un pedido de Alan: que cuando alguien avisa que no viene, el dueño pueda ofrecer esa hora a muchos y llenarla rápido.

## Hecho: Llenar huecos

`datos/huecos.ts`, `admin/modulos/Huecos.tsx`, registro `oferta`. Imagen: `diseno-huecos.jpg`.

1. Al cancelar una reserva, el panel pregunta si se la ofrecés a otros. También avisa la campanita y queda en «Llenar huecos». En un turno fijo, el botón dice «Este día no viene» y cancela solo esa fecha.
2. Elegís el precio: igual, con descuento u otro.
3. La lista viene ordenada: primero quien suele venir ese día a esa hora, con el motivo escrito. No aparecen quien ya tiene reserva ese día, el frenado por faltas ni quien pidió que no le escriban. A quien se le escribió por otro hueco en los últimos 7 días va último.
4. Un botón abre WhatsApp con el mensaje de cada uno y pasa al siguiente. Otro lo manda a un grupo o estado.
5. «Dijo que sí» crea la reserva con ese precio. La pantalla suma lo recuperado en el mes.

En alojamientos muestra además las noches sueltas (hasta tres) entre dos reservas.

### Qué no hace

- **No manda solo.** WhatsApp no deja mandar en masa desde un enlace: hace falta su servicio oficial, que se paga por mensaje, pide plantillas aprobadas y que la persona haya aceptado recibirlos. Hacerlo por fuera arriesga que bloqueen el número del negocio.
- Tampoco manda correos: antes hay que decidir el permiso, la baja con un enlace y un tope por día, porque todos los negocios comparten la reputación del correo de Órbita.
- La lista sale de las reservas que carga el panel: quien no viene desde antes de ese período no aparece.

## Hecho: Avisame si se libera

`storefront/Avisame.tsx`, `datos/origen/esperaApi.ts`, `alquileres-espera.service.ts`, registro `espera`. Imagen: `diseno-avisame.jpg`.

En el sitio, debajo de los horarios (o del calendario), quien quería un lugar ocupado deja nombre y WhatsApp, sin cuenta. El dueño ve quiénes esperan y, cuando ese lugar se libera, van primeros en Llenar huecos, con un mensaje que dice «me pediste que te avise». Si nadie pidió esa cancha pero sí otra a la misma hora, va después.

- Solo aparece si el negocio usa Llenar huecos. En un alojamiento es opcional: hay que prenderlo en Módulos.
- **No avisa solo:** escribe el dueño, con un toque.
- El servidor rechaza lo que está libre («ya lo podés reservar»), lo repetido y más de 5 pedidos en pie por teléfono. No comprueba que el teléfono sea de quien lo escribe.

## Lo que sigue, en orden

| Idea | Qué hace | Por qué en ese lugar | Tamaño |
|---|---|---|---|
| 1. Pasalo a fijo | Detecta a quien vino casi todos los sábados a la misma hora y propone ofrecerle el turno fijo | Un fijo son ocho turnos vendidos de una vez. Usa lo que ya hay | Chico |
| 2. Hace rato que no vienen | Quienes venían seguido y dejaron de venir, con un mensaje y un descuento | La misma pantalla que Llenar huecos, con otra lista | Chico |
| 3. Horas flojas | Qué horas quedan vacías todas las semanas y cuánta plata es; con un toque, precio rebajado en el sitio | Los precios por horario ya existen: falta decir dónde ponerlos | Chico |
| 4. Falta uno | Quien reservó comparte un enlace y se suman jugadores | Trae gente nueva, no solo la de siempre | Grande |
| 5. Envío automático | Llenar huecos manda solo, por correo o por el WhatsApp oficial | Tiene costo y pide permiso de la persona: quien usa «Avisame si se libera» ya pidió que le escriban, pero solo por ese lugar | Medio |

No se consultó a ningún dueño: el orden es una estimación.
