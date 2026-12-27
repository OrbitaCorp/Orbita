# Diseño del «Día a día»

Pedido de Alan (27/12/2026): nada ordinario, un diseño propio, toda la información de un vistazo y el celular primero. Se va pantalla por pantalla. La idea de cada una sale del mundo de un alojamiento.

| Pantalla | Pregunta que contesta en 3 segundos | Idea | Estado |
|---|---|---|---|
| Hoy | ¿Qué hago ahora y en qué cabaña? | El tablero de llaves de la recepción | Hecha (`diseno-hoy.jpg`) |
| Qué hay libre | ¿Le digo que sí, y a cuánto? | El cartel de ruta «HAY LUGAR / COMPLETO»: la respuesta y el total arriba, fechas en una línea, «Mandar por WhatsApp» siempre a mano | Propuesta |
| Calendario | ¿Quién está y dónde hay huecos? | La soga de ropa: cada cabaña una soga, cada estadía una sábana; el hueco dice cuántas noches | Propuesta |
| Huéspedes | ¿Quién es y cómo lo trato? | El libro de visitas: un sello por estadía; primero los que están ahora | Propuesta |
| Estadísticas | ¿Vengo bien este mes? | El mes de ventanas encendidas: una por noche, y una frase con la conclusión | Propuesta |

## Reglas comunes

1. La cabaña manda: cada unidad tiene un llavero con su forma, su color y su sigla (`LlaveDibujo.tsx`), igual en las cinco pantallas.
2. Lleno, está acá; contorno, no está. Siempre con palabras al lado: el dibujo solo no alcanza.
3. Primero la respuesta, en una frase grande. Sin párrafos que explican la pantalla ni tarjetas de indicadores.
4. El amarillo es plata por cobrar; el azul, la acción. Texto desde 13 px y botones de 44 px o más.

## Hoy

«Ya llegó» y «Ya se fue» se guardan en un registro `llave` (uno por reserva, sin migración). Si nadie los toca, al otro día el tablero sale bien igual: se arma con las fechas. Una salida se marca tarde cuando pasó la hora; una llegada no, porque la hora es «desde».
