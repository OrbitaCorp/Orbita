# Diseño del «Día a día»

Pedido de Alan (27/12/2026): nada ordinario, un diseño propio, toda la información de un vistazo y el celular primero. Se va pantalla por pantalla. La idea de cada una sale del mundo de un alojamiento.

| Pantalla | Pregunta que contesta en 3 segundos | Idea | Estado |
|---|---|---|---|
| Hoy | ¿Qué hago ahora y en qué cabaña? | El tablero de llaves de la recepción | Hecha (`diseno-hoy.jpg`) |
| Qué hay libre | ¿Le digo que sí, y a cuánto? | El cartel de ruta: HAY LUGAR o COMPLETO, y lo libre como destinos con su precio | Hecha (`diseno-libres.jpg`) |
| Calendario | ¿Quién está y dónde hay huecos? | La soga de ropa: cada cabaña una soga, cada estadía una sábana; el hueco dice cuántas noches | Hecha (`diseno-calendario.jpg`) |
| Huéspedes / Clientes | ¿Quién es y cómo lo trato? | El libro de visitas: un sello por visita, con la forma de cada unidad; primero los que están ahora | Hecha (`diseno-resumenes.jpg`) |
| Estadísticas | ¿Vengo bien este mes? | La fachada: una ventana por noche, un vidrio por propiedad, y una frase con la conclusión | Hecha (`diseno-resumenes.jpg`) |
| Ingresos (canchas) | ¿Vengo bien y qué hora está floja? | La pizarra de cuándo se llena: día por horario, más claro cuanto más lleno | Hecha (`diseno-resumenes.jpg`) |
| Turnos fijos | ¿Quién no viene esta semana? | Hojas de almanaque: ocho fechas por persona | Hecha (`diseno-modulos-1.jpg`) |
| Jugadores | ¿Quién falta pagar? | La formación: camisetas en la cancha; llena, pagó | Hecha (`diseno-modulos-1.jpg`) |
| Suspender por lluvia | ¿A quién le aviso? | La lluvia sobre las canchas: se toca la que se moja | Hecha (`diseno-modulos-2.jpg`) |
| Consumos | ¿Cuánto me debe? | La barra (un botón por producto) y el ticket | Hecha (`diseno-modulos-2.jpg`) |
| Fidelidad | ¿Quién ganó su premio? | La tarjeta de sellos | Hecha (`diseno-modulos-3.jpg`) |
| Faltas | ¿Quién me deja plantado? | Las tarjetas del árbitro: amarilla avisa, roja no reserva | Hecha (`diseno-modulos-3.jpg`) |
| Limpieza | ¿Qué hay que limpiar y para qué hora? | El cartel del picaporte: rojo si entra gente ese día, verde cuando está lista | Hecha (`diseno-modulos-4.jpg`) |
| Guía del huésped | ¿Qué me falta contestar? | Una charla: quien reservó pregunta, el dueño contesta una vez | Hecha (`diseno-modulos-4.jpg`) |
| Gastos | ¿Cuánto me queda? | El frasco | Hecha (`diseno-modulos-5.jpg`) |
| Alquileres por mes | ¿Quién me debe? | Las puertas: cada unidad con quién vive adentro | Hecha (`diseno-modulos-5.jpg`) |
| Entrega y devolución | ¿Qué plata no es mía? | Los sobres: abierto con billetes, hay que devolver; punteado, falta pedirlo | Hecha (`diseno-modulos-6.jpg`) |
| Registro de huéspedes | ¿De quién me faltan los datos? | Los documentos en fila, con un hueco por cada uno que falta | Hecha (`diseno-modulos-6.jpg`) |
| Arreglos | ¿Qué está roto? | La pared: con grieta, con curita o sana | Hecha (`diseno-modulos-6.jpg`) |
| Aumentos | ¿A quién le toca? | La escalera: un escalón por precio, el que falta punteado. Cada inquilino con su número | Hecha (`diseno-modulos-6.jpg`) |
| Equipos | ¿Qué sale y qué falta que vuelva? | El tablero del taller | Hecha (`diseno-modulos-7.jpg`) |
| Packs | ¿Cuánto le queda a cada uno? | La pila que se gasta | Hecha (`diseno-modulos-7.jpg`) |
| Cuentas del mes | ¿Quién me debe lo que ya usó? | La libreta: tachado el que pagó | Hecha (`diseno-modulos-7.jpg`) |
| Hoja de preparación | ¿Qué falta preparar? | El portapapeles, con las alergias arriba | Hecha (`diseno-modulos-7.jpg`) |
| Presupuestos | ¿Quién no me contestó? | El avioncito que vuela hasta que vence | Hecha (`diseno-modulos-8.jpg`) |
| Plan de pagos | ¿Llega a pagar antes del día? | El camino de piedras; detrás de la bandera, lo que se cobra después de la fiesta | Hecha (`diseno-modulos-8.jpg`) |
| Entradas | ¿Quién está adentro y a quién se le pasa la hora? | Las pulseras, que se vacían con el tiempo | Hecha (`diseno-modulos-8.jpg`) |
| Módulos | ¿Qué uso? | Las perillas de luz | Hecha (`diseno-modulos-8.jpg`) |
| Configuración | ¿Cómo está hoy? | Frases con huecos: se lee la regla y se toca lo resaltado | Hecha (`diseno-configuracion-1.jpg` y `-2.jpg`) |

## Reglas comunes

1. La cabaña manda: cada unidad tiene un llavero con su forma, su color y su sigla (`LlaveDibujo.tsx`), igual en las cinco pantallas.
2. Lleno, está acá; contorno, no está. Siempre con palabras al lado: el dibujo solo no alcanza.
3. Primero la respuesta, en una frase grande. Sin párrafos que explican la pantalla ni tarjetas de indicadores.
4. El amarillo es plata por cobrar; el azul, la acción. Texto desde 13 px y botones de 44 px o más.

## Hoy

Cuántas unidades aguanta (pregunta de Alan, 27/12): hasta 4, llaves grandes; de 5 a 15, chicas, cinco por renglón en el celular, con los números arriba (se van, limpiar, llegan, se quedan, libres), que además filtran; con más de 15, «Ver las N». Las tarjetas van abiertas hasta tres; con más, solo la que sigue y las otras plegadas en un renglón. Cada tarjeta tiene un talón de color: azul noche y puerta de salida (se va), verde y puerta de entrada (llega), celeste y cepillo (limpiar, solo con el módulo Limpieza).

## Nueva reserva (por noche)

`NuevaEstadia.tsx`. En el orden de una llamada: cuándo, cuál está libre (con su total), para quién y cuánto. Un paso por vez; lo elegido queda arriba y se toca para cambiarlo. Por hora va `NuevaCancha.tsx`, con el mismo orden; por mes, `NuevoPorMes.tsx`. Solo por bloque sigue con el formulario de una página.

## Lo que se repite

Pedido de Alan (27/12): el turno que es «su hora» todos los sábados, y quien alquila todos los meses. Imagen: `diseno-repetidos.jpg`.

- **Turno fijo** (canchas, salas, boxes): al cargar la reserva se elige «Solo ese día» o «Todos los sábados», y hasta cuándo: sin fin, este mes o una fecha. Cada hora dice en cuántas de las próximas ocho semanas está libre. Crea la serie de «Turnos fijos»; las fechas ocupadas se saltean y se dicen antes. Desde la ficha se cobra un turno o todo el mes.
- **En Qué hay libre**: «Una vez» o «Todos los sábados». Si falla en una o dos fechas, el cartel dice CASI SIEMPRE y el mensaje las nombra.
- **Por mes** (alojamientos): «Es por mes, todos los meses» crea un contrato (módulo «Alquileres por mes», que se prende solo). Puede no tener fin. Ocupa el calendario, el sitio y lo que se exporta a Airbnb, y no se puede pisar con una reserva. En la soga es una sábana con costuras; en Hoy, la llave dice «por mes» y el alquiler vencido figura en lo que falta cobrar.

## Lo que se lee de un vistazo

Piezas en `admin/resumen.tsx`: `Titular` (la conclusión en una frase), `Opciones` (a la vista, no detrás de «Filtros») y `Parte` (una parte del total con su barra). Reemplazan al encabezado con párrafo gris y a las tarjetas de indicadores. Los módulos que faltan pasan a esto de a uno.

La regla de un módulo se cambia en una ventana (`VentanaRegla` y `Botones`, en `modulos/comunes.tsx`), con la frase de cómo queda arriba. Para elegir una reserva, `TiraDeReservas`; el desplegable queda para «Es otra reserva».

Los 22 módulos, Módulos y Configuración están hechos: no queda ninguna pantalla con el diseño viejo.

Los últimos once pasaron por tres rondas de crítica (una de diseño y una de errores). Quedó afuera a propósito: en Entrega, el WhatsApp con el detalle se ofrece recién al cerrar la devolución; en Equipos, lo que vale un equipo se avisa pero no queda como deuda.

## Configuración

`admin/configuracion/`. Las reglas son **frases con huecos** (`frase.tsx`): «Se cancela sin cargo hasta [1 día antes]». `Hueco` elige, `HuecoNumero` escribe, `HuecoDias` marca días; `Llaves` cambia de propiedad y `Plegable` muestra una cosa cerrada y la abre para cambiarla. Un valor guardado que no está entre las opciones se lee con `formato`. `PaginaForm` pide una `conclusion`: cómo está hoy, no el nombre de la pantalla.

Dibujos propios: persianas (horarios), credenciales (equipo), el billete partido (seña), el celular del cliente (mensajes), el día y el año en barras (precios y temporadas), la hoja con la cinta (bloqueos), la tarjeta personal (datos).

No prometer de más: Airbnb solo dice que lo de allá entra acá (el paso 2 no se puede comprobar), y el .ics descargado es una copia de hoy.

## Los modales

Piezas comunes en `admin/facil.tsx`: elegir persona, propiedad (por su llavero), medio de pago y motivo con botones grandes, nunca con desplegables. Reglas: un solo botón abajo, con lo que va a pasar escrito («Cobré $50.000»); lo que no se deshace pregunta en una ventana aparte y cada respuesta dice qué pasa; el amarillo es cobrar.

- **Ficha** (`Ficha.tsx`): el pasaje arriba en el color de su estado, la persona, la plata con su barra y el resto. Es la misma para canchas, salones y alojamientos.
- **Cobrar, cambiar** (`CambiosReserva.tsx`), **bloquear** (`Bloquear.tsx`, una o varias propiedades a la vez). El cobro de los módulos (`modulos/comunes.tsx`) usa el mismo selector.

## Calendario

`CalendarioEstadia.tsx` y sus cuentas en `soga.ts`. Se corre con el dedo: una semana en el celular, dos o tres en la computadora. La sábana va del medio del día de llegada al medio del de salida. Seña pendiente: rayada y con un solo broche, amarillo. Tocar un hueco carga la reserva desde ese día; tocar el nombre abre el mes de esa unidad.

## Qué hay libre

`Disponibilidad.tsx`, para los tres modos. Arriba lo que preguntaron, en el medio el cartel, abajo el mensaje y «Mandar por WhatsApp» siempre a la vista en el celular. Si está completo, el cartel ofrece lo más cercano que sí hay. Los mensajes: `respuesta.ts` (por noche) y `respuestaTurnos.ts` (por hora y por bloque).

## Cómo se guarda

«Ya llegó» y «Ya se fue» se guardan en un registro `llave` (uno por reserva, sin migración). Si nadie los toca, al otro día el tablero sale bien igual: se arma con las fechas. Una salida se marca tarde cuando pasó la hora; una llegada no, porque la hora es «desde».
