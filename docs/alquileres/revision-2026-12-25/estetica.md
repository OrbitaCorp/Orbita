# Estética · director de arte

**Veredicto.** El sitio público ya parece hecho por un diseñador; el panel es prolijo, pero viste una herramienta de trabajo con el decorado de la landing. **Nota general: 7.** Sitio 7,5; panel 6.

| | Escritorio | Celular |
|---|---|---|
| Horizonte | 8 | 7,5 |
| Agencia | 7 | 7 |
| Casona | 8,5 | 7,5 |
| Agenda | 7,5 | 7 |
| Refugio | 8 | 7 |
| **Panel** | **6,5** | **5,5** |

## Tus preguntas
- **¿El fondo con planeta y cometas ayuda?** Molesta: se mueve detrás del trabajo y no informa nada.
- **¿Se lee la letra monoespaciada chica?** El color alcanza (4,8:1 en el menú, 8,8:1 en los rótulos de página). El problema es el tamaño: 9,5 a 10,5 px.
- **¿Las plantillas son distintas?** La portada y la lista de propiedades, sí. De la mitad para abajo comparten calendario, comodidades, preguntas y mapa: ahí cambian letra, color y orden.
- **¿El celular está diseñado?** El sitio, sí. El panel está bien adaptado, pero apilado.
- **¿Da vergüenza arrancar?** Sin portada ni textos, no: `real-sitio` toma la foto de una propiedad y queda digno. Sin ninguna propiedad, sí (punto 3; leído en el código, no hay captura).

## Lo que funciona
1. Casona: arco, serifa y filas alternadas.
2. Tipografías y paletas bien elegidas; botones con contraste de 5,2 a 7,6:1.
3. El calendario del panel: barras claras y color solo donde hay estado.
4. El detalle de la reserva: una acción principal clara.

## Problemas
1. **Los cometas cruzan los textos.** `panel-calendarios-cel`, `panel-reservas-cel`, `panel-temporadas-cel`. Parecen un error de pantalla. Arreglo: fondo liso `#F8FAFC` en el panel; el planeta queda para la landing y el alta. Lo eligió Ale (`LayoutPanel.tsx:61-65`): hay que hablarlo. *Chico · alta.*
2. **Los días no disponibles casi no se leen.** `#94A3B8` da 2,4 a 2,6:1 sobre el fondo y 1,9 a 2,2:1 sobre los ocupados, en las cuatro plantillas claras. Además, pasado y ocupado se confunden: los dos van tachados. Arreglo: un gris propio por plantilla cerca de 4,5:1; tachar solo lo ocupado (`Sitio.tsx:47`, `estilo.tsx:244-245`). *Chico · alta.*
3. **El panel sin propiedades no lleva a ningún lado.** Dice «Cargá la primera en Configuración», sección que no existe en el panel real, y no trae botón (`Reservas.tsx:519`, `Disponibilidad.tsx:235`). Arreglo: «Agregar mi primera propiedad», con botón. *Chico · alta en el código.*
4. **Precios de 9,5 px en Temporadas.** Es el dato de la pantalla y es lo más chico: 3,6:1 sobre el celeste y 1,8:1 los días de otro mes (`comun.tsx:57-60`). Arreglo: 12 px, color de texto normal. *Chico · alta.*
5. **Adornos repetidos en el panel.** Un rótulo sobre cada título («ALOJAMIENTO POR NOCHE O POR MES» en ocho secciones), un ícono en cada indicador, cuatro «sin datos previos». En el celular el título sale dos veces. Arreglo: sacar rótulos e íconos; no mostrar variación si no hay con qué comparar. *Chico · alta.*
6. **Estadísticas no tiene jerarquía.** Siete indicadores con el mismo peso; «Por cobrar» repite $643.000 en la tarjeta y en la lista; queda un hueco en la grilla. Arreglo: Ingresos y Ocupación grandes, el resto en una lista. *Mediano · alta.*
7. **El calendario arranca tarde en el celular.** La grilla empieza a 480 px del borde, después de título, texto y controles, y se ven cuatro días y medio. Arreglo: una sola fila de controles y la bajada en una línea. *Mediano · alta.*
8. **Botón principal con contraste bajo.** Blanco sobre `#3B82F6` da 3,7:1. Con `#2563EB`, que ya existe, da 5,2:1. Lo comparte Tienda. *Chico · alta.*
9. **El pie del sitio está desalineado.** Teléfono, WhatsApp y dirección quedan a distinta altura, con puntos pegados; igual en las cinco (`Sitio.tsx:292-301`). Arreglo: fila flexible sin puntos. *Chico · alta.*
10. **La gestión de fotos es tosca.** Botones «Primera» y «Quitar» apilados bajo miniaturas de 104 px (`panel-propiedades-pc-entera`). Arreglo: fotos más grandes, acciones encima y arrastrar para ordenar. *Mediano · alta.*

**Para verificar:** el mapa sale como un rectángulo vacío en todas las capturas del sitio, aunque en el panel carga. Puede ser la carga diferida de la captura.

## Lo primero
Sacar el planeta y los cometas del panel. Es chico y se nota en todas las pantallas.
