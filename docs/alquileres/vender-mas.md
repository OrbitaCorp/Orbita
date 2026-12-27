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

## Lo que sigue, en orden

| Idea | Qué hace | Por qué en ese lugar | Tamaño |
|---|---|---|---|
| 1. Avisame si se libera | En el sitio, si la hora está ocupada, la persona deja su WhatsApp. Al liberarse, aparece primera en Llenar huecos | Pidió esa hora: es quien más probable es que diga que sí. Y da permiso para escribirle | Medio |
| 2. Pasalo a fijo | Detecta a quien vino casi todos los sábados a la misma hora y propone ofrecerle el turno fijo | Un fijo son ocho turnos vendidos de una vez. Usa lo que ya hay | Chico |
| 3. Hace rato que no vienen | Quienes venían seguido y dejaron de venir, con un mensaje y un descuento | La misma pantalla que Llenar huecos, con otra lista | Chico |
| 4. Horas flojas | Qué horas quedan vacías todas las semanas y cuánta plata es; con un toque, precio rebajado en el sitio | Los precios por horario ya existen: falta decir dónde ponerlos | Chico |
| 5. Falta uno | Quien reservó comparte un enlace y se suman jugadores | Trae gente nueva, no solo la de siempre | Grande |
| 6. Envío automático | Llenar huecos manda solo, por correo o por el WhatsApp oficial | Tiene costo y pide permiso de la persona: conviene después de la 1, que lo consigue | Medio |

No se consultó a ningún dueño: el orden es una estimación.
