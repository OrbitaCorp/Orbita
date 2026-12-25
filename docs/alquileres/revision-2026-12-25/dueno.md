# Informe: dueño (55 años, 2 cabañas y 1 depto, celular)

**Veredicto.** Cobrar, cancelar y mirar el calendario lo hago solo. Pero no puedo crear mi negocio, dar un precio total rápido, hacer un descuento ni correr una fecha, y eso me devuelve al cuaderno. **Nota: 6/10.**

*Toques estimados sobre capturas y código, no en vivo. Rutas sin prefijo: `alquileres/admin/`.*

## Lo que funciona
- Registrar la seña: abrir la reserva y un botón con el monto escrito.
- Cancelar pregunta antes. Si ya cobré, ofrece devolver o no, y aclara que la plata la devuelvo yo.
- Airbnb está explicado paso a paso, y avisa que puede haber doble reserva.
- «Qué hay libre» dice quién ocupa y hasta cuándo.

## Problemas
1. **No puedo crear mi negocio.** El alta de Alquileres solo se recorre en la demo; el real lo crea el superadmin (`api/src/onboarding/modulos-alta.ts:8-11,20`). Además pide una sola propiedad y ofrece fotos de ejemplo. → Terminar el alta, con «agregar otra» y foto propia. Grande · alta.
2. **«Qué hay libre» puede hacerme pasar mal el precio.** Muestra siempre el precio base por noche, sin temporada, finde ni limpieza (`Disponibilidad.tsx:213`): en enero diría $90.000 cuando la noche vale $126.000. El total aparece recién al tocar «Agendar». Tampoco pregunta cuántos son. → Total de la estadía, filtro por personas y «Copiar respuesta para WhatsApp». Mediano · alta.
3. **No puedo cambiar fechas ni precio de una reserva.** La ficha solo registra pagos, cierra o cancela (`Reservas.tsx`, `Detalle`). La API ya acepta reprogramar y precio a mano (`reservas-panel.controller.ts:474`, `reservas.dto.ts:91-93`); falta la pantalla. → «Cambiar fechas» y «Precio acordado». Mediano · alta.
4. **Toco «Agendar» y no pasa nada.** El error sale al final del formulario, fuera de la vista (`flujo-panel-4-nueva-errores-cel` y `-pc`). → Mostrarlo junto al botón y llevar al campo. Chico · alta.
5. **Si falla al guardar, pierdo lo cargado.** La ventana se cierra antes de que conteste el servidor (`Reservas.tsx:143`). → Cerrarla solo si salió bien. Chico · alta.
6. **Anotar a alguien nuevo está escondido.** Está dentro de la lista «Elegí a quién», debajo de un buscador aparte. Si busco y no está, no me ofrece crearlo. Tampoco pide email para mandarle la confirmación. → Un solo campo: escribo el nombre y «Agregar a Juan». Chico · alta.
7. **Los pagos dan miedo.** Se registran con un toque, sin confirmar ni deshacer, y solo por el monto exacto: si me transfieren otra cifra, no puedo anotarla. Y «Marcar realizada» aparece en azul aunque el huésped no haya llegado: si digo que cobré el saldo, lo anota y después rechaza el cierre (`escribir.ts:225-227`, `reservas.service.ts:632`). → Monto editable, «Deshacer», y ese botón recién desde el día de entrada. Mediano · alta.
8. **Enero se carga tres veces.** Las temporadas van por propiedad, sin copiar ni subir un porcentaje. «+ Alta» propone fechas dentro de 30 a 90 días, que hay que corregir (`Temporadas.tsx:40`). → «Aplicar a todas» y «Subir X %». Mediano · alta.
9. **Llegadas y salidas de hoy está enterrado.** La lista está al final de Estadísticas; en la campanita, después de las señas. → Tarjeta «Hoy: llega / sale» arriba del Calendario. Chico · alta.
10. **Bloquear para la familia es una propiedad por vez**, y el motivo viene en «Mantenimiento» (`Bloquear.tsx:60-63`). → Opción «Todas» y motivos para tocar. Chico · alta.

**Palabras difíciles:** «módulo», «plantilla», «.ics», «se libera sola», «Qué rige cada día», «mostrador».

## Tareas
| Tarea | ¿Se puede? | Toques | Traba principal |
|---|---|---|---|
| 1 Crear negocio | No solo | 8 pasos (demo) | Alta real cerrada |
| 2 Lugar y precio | A medias | ~8 por propiedad | Falta el total |
| 3 Anotar reserva | Sí | ~13 | «Alguien nuevo» escondido |
| 4 Seña y saldo | Sí | 2 + 2 | Monto fijo, sin deshacer |
| 5 Quién llega o sale | Sí | 1 (campanita) | No está a la vista |
| 6 Precios de enero | Sí | ~30 (las 3) | Uno por uno |
| 7 Bloquear finde | Sí | ~7 (~20 las 3) | No hay «Todas» |
| 8 Airbnb | Sí | ~8 por propiedad, más Airbnb | Pegar enlaces en el celular |
| 9 Cancelar con seña | Sí | 3 | Devolver la plata va aparte |
| 10 Foto y plantilla | Sí | ~6 | La foto se ve recién al guardar |

## Lo primero que cambiaría
«Qué hay libre»: fechas y personas, total real y botón para copiar la respuesta a WhatsApp.
