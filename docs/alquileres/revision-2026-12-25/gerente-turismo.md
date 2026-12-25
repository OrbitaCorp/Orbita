# Gerente de turismo

## 1. Veredicto
El sitio lo pondría mañana: se ve serio y toma reservas con seña. El panel no reemplaza a la recepción: ordena reservas, pero no el día (limpieza, turnos, caja, facturas). **Sitio 7,5 · Panel 5 · Total 6/10.** Para 1 a 6 cabañas con el dueño al frente, sí; para mi complejo con empleados, todavía no.

**Plantillas:** complejo, **Horizonte** (paisaje y fechas en la primera pantalla); posada con historia, Casona. Varias propiedades, **Agencia**, la única con filtro por tipo. Sirve para administrar alquileres, no para una receptiva: no vende excursiones ni traslados.

## 2. Lo que funciona
- Calendario de todas las unidades con nombre, estado y canal; tocar una noche libre abre la reserva.
- "Qué hay libre" contesta un WhatsApp en segundos y dice desde cuándo se libera cada una.
- Seña con vencimiento visible, saldo claro y opción de devolver o no al cancelar.
- Estadísticas de hotel: ocupación, precio por noche, canal.

## 3. Problemas
1. **Una reserva no se puede modificar.** La ficha solo registra pagos, marca realizada o cancela (`Reservas.tsx:612-622`). Correr fechas o cambiar de cabaña obliga a cancelar y recargar. La API ya acepta fechas y cabaña nuevas (`reprogramar`), sin usar acá. → Botón "Cambiar fechas o cabaña" con la diferencia de precio. **Medio · alta**
2. **Solo entra Airbnb.** El servidor rechaza otros enlaces (`calendarios/descarga.ts:29-53`); Booking se bloquea a mano. Riesgo de doble venta. → Aceptar el calendario de Booking. **Medio · alta**
3. **No hay equipo en el panel real.** Configuración y Equipo están ocultos (`navegacion.ts:49`), aunque la API tiene permisos de reservas. No veo cómo darle acceso a recepción. → Invitar con dos roles: encargado y recepción. **Medio · alta** (que no se invite desde otra pantalla: media)
4. **El día está escondido.** Llegadas y salidas están al fondo de Estadísticas; las de hoy, también en la campanita. La lista corta en 10 sin avisar (`Ingresos.tsx:100`): con 8 cabañas en enero quedan llegadas sin mostrar. → Pantalla "Hoy": llegan, salen, en casa, deben saldo. **Medio · alta**
5. **Limpieza es solo un precio.** No hay estado sucia/lista, responsable ni aviso; tampoco check-in: "Marcar realizada" es todo. → Marca "lista" por cabaña y lista del día para WhatsApp. **Medio · alta**
6. **La caja no cierra.** Lo cobrado a mano se guarda como "OTRO" (`datos/origen/api.ts:197`) y solo por el total de la seña o del saldo: no distingue efectivo de transferencia ni acepta pagos parciales. La API ya recibe método y monto. → Preguntar ambos. **Chico · alta**
7. **Precio rígido.** La reserva manual no deja poner descuento, tarifa de agencia, comisión ni extras (`Reservas.tsx`, NuevaReserva). Las noches mínimas son por propiedad, no por temporada: no puedo pedir 5 en Año Nuevo y 1 en mayo. → Precio editable con motivo y mínimo por temporada. **Medio · alta**
8. **Temporadas de a una cabaña.** No hay "copiar a otras": 10 cabañas por 4 temporadas son 40 cargas. → "Aplicar a todas". **Chico · alta**
9. **El mapa puede mandar al huésped a otro lado.** El punto no se corrige desde el panel (`panel-propiedades-pc-entera`); sin coordenadas cae en el centro de Iguazú (`mapear.ts:157`), y el enlace de la dirección usa ese punto (`piezas.tsx:283`). → Pin arrastrable y enlace por dirección. **Chico · alta**
10. **Sin factura ni exportación.** La emisión con ARCA existe solo para Turnos (`arca.service.ts:287`). Tampoco encontré exportar reservas para el contador ni guardar documento del huésped. → Primero planilla mensual, después factura. **Medio · alta**

**También le falta al sitio:** reseñas y otro idioma; en Iguazú, portugués e inglés son ventas.

**Me sobra:** "Por noche disponible" en la primera fila, para un dueño de dos cabañas.

**Hasta dónde aguanta (criterio mío, no medido):** cómodo de 1 a 6 unidades; de 7 a 10, con planilla al lado; desde 10 a 12, o desde el primer empleado o segundo canal, queda chico.

**Qué me haría decir que sí:** modificar reservas, Booking, acceso para recepción, pantalla "Hoy" con limpieza y caja por medio de pago. Factura, dentro de los tres meses.

## 4. Lo primero que cambiaría
Poder **cambiar fechas y cabaña de una reserva**. Pasa todas las semanas y el servidor ya lo permite.
