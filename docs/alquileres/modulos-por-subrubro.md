# Alquileres: qué módulos necesita cada subrubro

27 de diciembre de 2026. Junta los ocho informes de [subrubros/](subrubros/), hechos leyendo el código y páginas de
otros sistemas. **No se entrevistó a ningún dueño**: conviene mostrarlo a dos o tres antes de darlo por cerrado.

## Respuesta corta

Sí: cada subrubro necesita módulos distintos. Hasta hoy el panel cambiaba solo las palabras. Pero muchos módulos se
repiten con otro nombre (el turno fijo de una cancha es la banda fija de una sala), así que se construyen una vez y cada
subrubro prende los suyos.

| Módulo | Para qué | Subrubros que lo traen prendido |
|---|---|---|
| Turnos fijos | Mismo día y hora todas las semanas | Canchas, salas de ensayo, boxes |
| Llenar huecos | Alguien no viene: ofrecer ese lugar a quien más probable es que lo tome | Canchas; opcional en lo que va por hora y por noche |
| Lluvia | Avisar y reubicar a los afectados | Canchas |
| Jugadores | Quién juega y quién pagó su parte | Canchas |
| Consumos | Cobrar lo que no es el alquiler | Canchas, sala de reuniones, cabañas, hostel, camping, pelotero |
| Equipos | Cantidades limitadas, sin prometer dos veces lo mismo | Ensayo, estudio, sala de reuniones, auditorio |
| Cuentas del mes | Cuánto usó y cuánto debe cada uno | Boxes, coworking |
| Packs de horas | Horas pagadas por adelantado | Coworking, ensayo |
| Hoja de preparación | Qué hay que tener listo y cómo | Estudio, sala de reuniones, auditorio, cumpleaños, fiestas, pelotero |
| Presupuestos | Consulta → presupuesto → aceptado | Fiestas, auditorio |
| Plan de pagos | Cuotas de un evento | Fiestas |
| Entrega y devolución | Depósito, inventario y control de salida | Quincho, casa, quinta |
| Entradas | Gente que entra sin reserva, por tiempo o por día | Pelotero, camping |
| Limpieza | Qué hay que limpiar hoy y quién | Casa, depto, cabañas, quinta, hostel |
| Guía del huésped | Cómo llegar, wifi, normas y clave | Casa, depto, cabañas, quinta, hostel |
| Registro de huéspedes | Datos de quienes se alojan | Depto, hostel, camping |
| Gastos | Lo que sale, por unidad | Depto, cabañas, y los tres por mes |
| Contratos y cobros | Cuotas del mes, quién debe, recibo | Los tres por mes. En los que alquilan por noche es opcional («Alquileres por mes») y ocupa el calendario |
| Aumentos | Avisa y calcula; confirma el dueño | Los tres por mes |
| Arreglos | Reclamos y reparaciones | Depto y oficina por mes |

## Qué se esconde
- **Por mes:** Hoy, Calendario, Qué hay libre, Temporadas, Bloqueos y Airbnb: se administra un contrato, no una fecha.
- **Boxes y coworking:** Extras. **Quincho, auditorio:** nada de cumpleañero ni edad en su hoja.

## Límites conocidos
- Los subrubros por bloque y por mes todavía no se pueden crear como negocio real: ahí los módulos se ven en la demo.
- Quedan afuera de esta tanda: precio por persona y vehículo, camas en dormitorio, «pasar el día» en quintas, horarios que
  cruzan la medianoche, índices automáticos (ICL/IPC) y factura ARCA de alquileres.

## Fidelidad y Faltas (idea del 27/12/2026)

Dos módulos más, siempre opcionales: no vienen prendidos en ningún subrubro. Los ofrecen los de por hora y los de por noche.

- **Fidelidad**: cada tantas visitas (o noches), un turno o una noche gratis, o un descuento. Las visitas se cuentan solas; el premio lo aplica el dueño en la reserva que elija y ahí baja el precio. No se aplica solo a propósito: quien reserva por el sitio puede escribir el teléfono de otra persona y gastarle el premio. El cliente no ve su cuenta en el sitio; el dueño le avisa por WhatsApp con un botón.
- **Faltas**: el dueño marca «No vino» y a esa persona se le anota una falta. Con las del tope (de fábrica, 3 en 6 meses) no puede reservar más por el sitio. El dueño puede perdonar, bloquear a mano y siempre cargarle una reserva desde el panel. Se la reconoce por teléfono, email o cuenta: con otros datos, pasa.

Detalle técnico: `apps/api/src/alquileres/README.md` § Fidelidad y Faltas, y `apps/web/src/modules/alquileres/datos/fidelidad.ts`. No suma migración: usa la tabla `alquileres_registros`.
