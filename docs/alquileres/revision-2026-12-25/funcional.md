# Informe funcional (QA)

**Veredicto.** El camino feliz anda bien: reservar, señar, cobrar, cancelar y bloquear terminan bien y el sitio valida correctamente. Falla cuando algo sale mal: botones que parecen muertos, datos que se borran sin aviso y precios o fechas absurdos que se guardan con "Cambios guardados". **Nota: 5,5/10.**

Lo de abajo lo hice con clics reales. Salvo donde digo "1 vez", lo vi dos veces. Capturas en `caps/qa-*.jpg`; rutas relativas a `modules/alquileres/`.

## Lo que funciona
- Las noches ocupadas no se pueden elegir y tocar un día vacío abre "Nueva reserva" con propiedad y fechas puestas.
- Doble clic en "Registrar seña" no la cobra dos veces. Cancelar pregunta si se devuelve la seña. Bloquear y desbloquear, bien.
- Sitio: fechas al revés, pasadas u ocupadas, 99 huéspedes, email malo: todo frenado con mensaje claro y foco en el campo con error.
- Foco visible en todo lo recorrido con Tab en la portada. El modo oscuro se lee bien en las 3 pantallas que miré.

## Fallas, por gravedad
1. **El mapa del sitio marca Puerto Iguazú para cualquier negocio.** Toda propiedad nueva se guarda con ese punto (visto en el pedido) y no hay forma de moverlo. El link de la dirección también abre Google Maps con ese punto, no con la dirección escrita: un huésped de Salta termina mal ubicado. `datos/origen/mapear.ts:36,157`, `storefront/plantillas/piezas.tsx:283`. *Arreglo:* ya, que el link busque la dirección escrita y el mapa se oculte sin punto propio (chico); después, un pin que se mueva (mediano). Seguridad alta (efecto fuera de Iguazú: por código).
2. **"Agendar" parece no hacer nada.** Si falta el huésped, el error sale al final del formulario, fuera de la vista: en celular a y=1142 con el área visible hasta 751; en PC a 844 contra 678. `error-escondido-cel/pc`, `admin/Reservas.tsx:868`. *Arreglo:* mostrarlo junto al botón y llevar al campo. Chico. Alta.
3. **Si la reserva choca con otra recién entrada, se pierde todo lo cargado.** La ventana se cierra antes de saber si se guardó; queda un cartel de 6 segundos y hay que tipear de nuevo. `choque-409-pc`, `admin/Reservas.tsx:143`. (El rechazo lo forcé; la API real también rechaza.) *Arreglo:* cerrar solo si salió bien. Chico. Alta.
4. **Se publica una propiedad a $0 y el sitio deja avanzar con la reserva.** El sitio dice "Desde $0 la noche", Total $0 y "Continuar" activo (1 vez; no la envié). La API también acepta 0 (`catalogo.dto.ts`, `@Min(0)`). Además, una propiedad nueva sale publicada con $50.000 y Wi-Fi que nadie cargó. `sitio-precio-cero-cel`. *Arreglo:* no publicar sin precio confirmado. Chico. Alta.
5. **Salir sin guardar no avisa.** Cambiar de sección borra lo editado sin preguntar. `sin-guardar-cel`. *Arreglo:* "Tenés cambios sin guardar". Chico. Alta.
6. **El botón atrás te saca del panel.** Todas las secciones reemplazan la URL (`admin/Panel.tsx:117,127,132`); con una reserva abierta tampoco la cierra: se va de la página. En Android es el gesto más usado. *Arreglo:* `push` en vez de `replace`. Chico. Alta.
7. **Los números se deforman solos.** En "Huéspedes", borrar el 4 y escribir 6 da **16**. "2.5" da 25, "-5" da 5 y un precio "45.000,50" da **$4.500.050** (los tres últimos, 1 vez). `huespedes-16-pc`, `configuracion/comun.tsx:25`, `Propiedades.tsx`. *Arreglo:* dejar el campo vacío al editar y tratar la coma. Chico. Alta.
8. **"Marcar realizada" se ofrece en estadías futuras, como botón principal.** La API la rechaza (`reservas.service.ts:632`), pero si respondés "Sí, se cobró" **el cobro ya quedó anotado**: aparece "Se guardó una parte". El panel no tiene cómo deshacer un pago. `realizada-falla-pc` (1 vez, simulando el rechazo de la API). *Arreglo:* mostrarlo desde el día de entrada y poder anular un pago. Mediano. Alta.
9. **Una reserva cancelada desaparece.** No está en el calendario ni en Huéspedes. El buscador muestra a la persona, pero al tocarla no abre nada: sin camino al teléfono para devolverle la seña. `buscar-cancelado-pc`, `admin/Clientes.tsx:45`. *Arreglo:* mostrar canceladas con un filtro. Mediano. Alta.
10. **Temporadas con fechas al revés se guardan "bien".** Del 10/06 al 01/06: "Cambios guardados" y nunca se aplica; cobrás temporada baja sin enterarte. `temporada-al-reves-pc`. Dos temporadas con las mismas fechas y distinto precio tampoco avisan (1 vez). *Arreglo:* validar. Chico. Alta.

**Del lado del huésped (importante):**
- Atrás en medio de la reserva la abandona y borra fechas y datos (PC y celular).
- Volver a la portada borra la búsqueda (1 vez).
- Con fechas puestas, la tarjeta libre va directo a reservar y saltea la ficha con las fotos (`piezas.tsx:152`): se ven mejor las que NO están libres.

## Controles que no hacen nada o engañan
- **Buscador de arriba:** promete "reservas", pero no encuentra códigos (el que cita el huésped) y solo trae las de quienes están alojados hoy.
- **Ficha del huésped:** el historial no se puede tocar para abrir la reserva (código).
- **Campanita:** no avisa reservas nuevas ya confirmadas, eso existe solo en la demo (`Panel.tsx`, código); lo leído vuelve como no leído al recargar (código: vive solo en memoria).
- **Borrar propiedad con reservas:** la API dice "Movelas o cancelalas", pero el panel no permite mover ni editar una reserva (la API sí sabe hacerlo).
- **Quitar propiedad:** no pide confirmación; "Guardar" la borra (1 vez).
- **"Gastado":** suma el total de lo confirmado, aunque falte cobrarlo (código).
- **"Tu sitio":** título y foto no se ven en la vista previa hasta guardar, y no lo dice.
- **Galería:** las flechas del teclado no pasan fotos (1 vez).
- **Guardar en Temporadas** te devuelve a la primera propiedad: fácil cambiarle el precio a la equivocada (1 vez).

## Sin comprobar
- Vista previa de "Tu sitio": en local muestra la portada de Órbita; es del entorno.
- Subir fotos, calendario de Airbnb y Mercado Pago: no los probé.

## Lo primero que cambiaría
El formulario "Nueva reserva" (2 y 3): es lo que el dueño usa con un huésped al teléfono, y hoy parece roto o le borra lo escrito. Son dos arreglos chicos. En la misma tanda, el mapa.

*El simulador quedó con cambios: Paula cancelada, Carla realizada, saldo de Jorge cobrado y reservas nuevas de "Zoe Prueba" y "QA cel Prueba". Plantilla en Horizonte, sin título.*
