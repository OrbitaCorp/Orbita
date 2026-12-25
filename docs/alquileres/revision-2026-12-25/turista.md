# Turista: pareja o familia, desde el celular

**Veredicto.** Me gusta y me dan ganas de mirar, y veo el total sin registrarme. Pero no me da pruebas de que el lugar y el dueño existan: hoy usaría el sitio para mirar y escribiría por WhatsApp antes de pagar. **Nota: 6/10.**

**¿Pagaría la seña?** $123.960 a un desconocido, no a ciegas. Con Mercado Pago, quizás, después de hablar por WhatsApp. Por alias, no.

**Dónde dudaría**
1. Al elegir fechas: el precio sube mucho.
2. Al pedir la reserva: no leo qué pasa si cancelo.
3. **Al pagar: acá me iría a buscarlo en Airbnb o Google.**

## Lo que funciona
- Desglose honesto: noches, limpieza, total y seña.
- Reservo con nombre y celular. Después tengo código, plazo para pagar y WhatsApp.
- El sitio sin portada ni textos no se ve roto: toma la foto de la cabaña.

## Plantillas
| Plantilla | Nota | En una frase |
|---|---|---|
| Agencia | 8 | La más clara: fotos limpias, precio legible; le falta la descripción en las tarjetas |
| Horizonte | 7,5 | La portada más linda; el texto sobre la foto tapa la cabaña |
| Refugio | 7 | Única con varias fotos por cabaña en la portada; oscura y larga |
| Agenda | 6,5 | Práctica, pero en el celular el calendario llega antes que las cabañas |
| Casona | 6 | Elegante en PC; en el celular la primera pantalla es casi todo texto y es la más larga |

**Elegiría Agencia**, con la tira de fotos de Refugio. **Sacaría Casona**.

## Problemas
1. **Nada prueba que sea real.** No hay reseñas, ni quién es el dueño, ni link a Instagram, Google o Airbnb. · Las 5 plantillas · Es lo primero que comparo. · Bloque "Quién te recibe" (foto, nombre, desde cuándo) y enlaces a sus perfiles; después, reseñas de huéspedes con estadía hecha. · Mediano · Alta.
2. **La cancelación no aparece al reservar ni antes de pagar.** Está plegada en la portada y después en "Mi reserva". En el flujo real falta: solo se dibuja en el paso de pago de la demo (`Reserva.tsx:529`). · Capturas 5 y 6 · Es plata mía. · Mostrarla junto a "Pedir la reserva" y al botón de pago. · Chico · Alta.
3. **Si busco fechas, me salteo la ficha.** Al tocar una cabaña libre voy directo a reservar (`piezas.tsx`, `useHrefDe`), sin ver todas sus fotos, comodidades ni camas. · Reservo sin conocerla. · Ir siempre a la ficha con las fechas puestas. · Chico · Alta.
4. **El precio sorprende.** El paso 1 dice "$90.000 la noche", sin "desde"; en enero son $126.000 y $151.200 más limpieza. · `flujo-huesped-1` y `3-pc` · Parece un engaño. · Poner "desde" y pedir fechas antes, para mostrar el total. · Chico/mediano · Alta.
5. **En el celular el total queda abajo.** La barra fija muestra "Cabaña del Monte · 16 al 19 d…", cortada y sin plata. · `flujo-huesped-3` y `4-cel`, `Reserva.tsx:289` · Sigo sin saber cuánto es. · "$413.200 · 3 noches". · Chico · Alta.
6. **El mapa puede señalar otro lugar.** El panel avisa que el punto no se mueve al cambiar la dirección (`Propiedades.tsx`, Ubicación), y "Cómo llegar" usa ese punto, no la dirección. En las capturas sale vacío; no sé si es del entorno. · Llego a otro lado. · Dejar mover el pin; mientras, enlazar por dirección. · Mediano · Alta (el vacío: media).
7. **Puedo perder mi reserva.** El email es opcional y la confirmación dice "guardá el enlace de abajo", pero solo hay un botón "Ver mi reserva". · `flujo-huesped-6`, `Reserva.tsx` · Pagué y no la encuentro. · Botones "Copiar enlace" y "Mandármelo por WhatsApp"; recomendar el email. · Chico · Alta.
8. **"Pileta en 1 de 3" no me dice en cuál.** · Portadas · Me hace adivinar. · Comodidades principales en cada tarjeta. · Chico · Alta.
9. **WhatsApp está al fondo.** · Todas, celular · Es mi forma de confirmar que hay alguien. · Botón visible en la ficha y la reserva. · Chico · Alta.
10. **Solo vi español y pesos.** · Todas · Iguazú recibe brasileños y otros extranjeros. · Portugués e inglés. · Grande · Media.

**Límite:** no hay capturas de la ficha de una cabaña ni de los resultados con fechas; eso lo leí en el código.

## Lo primero que cambiaría
Una caja de confianza al lado del botón de pagar: quién te recibe, la cancelación en una frase, WhatsApp y enlace a sus reseñas de afuera.
