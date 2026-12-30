# Salón de cumpleaños, salón de fiestas y pelotero

Fecha: 27/12/2026. Rubros `salon-cumples`, `salon-eventos` y `pelotero`. Solo lectura de código y búsqueda web; no se probó nada corriendo.
**Conclusión:** los tres comparten el motor (salón, bloque, paquete, seña), pero no el negocio. El cumpleaños se vende rápido y por paquete; la fiesta
se vende con visita, presupuesto y cuotas a lo largo de meses; el pelotero suma entrada por chico. Ninguno sirve hoy para un negocio real: el modo por
bloque no guarda nada en la API.

Rutas cortas: `web/` = `apps/web/src/modules/alquileres/`, `api/` = `apps/api/src/reservas/`.

## 1. Un día en este negocio (criterio propio)
- **Mañana.** Contesta WhatsApp: "¿tenés el sábado 14 para 25 chicos?, ¿cuánto sale?". Es la misma respuesta veinte veces, con el precio según día y cantidad.
- **Mediodía.** Revisa quién pagó la seña, reclama saldos del fin de semana, pide la cantidad final y las alergias.
- **Fiestas:** muestra el salón a una pareja o a una familia de 15, arma el presupuesto y lo persigue durante semanas.
- **Pelotero, a la tarde:** abre la puerta, cobra por chico y anota en un papel a qué hora entró cada uno.
- **Antes del evento.** Pasa a su gente la lista: hora, salón, chicos y adultos, menú, animador, torta. Llama al DJ o al catering.
- **Durante y al cierre.** Cobra el saldo, los invitados de más y la hora extra; revisa roturas, limpia y arma el turno siguiente.
- **Noche.** Pasa a la planilla lo cobrado y lo que pagó al personal. Casi nunca sabe cuánto le quedó por evento.

## 2. Qué ya resuelve Órbita

### En la demo (guardado solo en el navegador)
| Qué | Dónde |
|---|---|
| Varios salones con capacidad, duración del bloque, limpieza, depósito y fotos | `web/datos/index.ts:170`, `web/admin/configuracion/Salones.tsx:54` |
| Paquetes por tope de invitados y lo que incluyen; extras de precio fijo | `web/admin/configuracion/Paquetes.tsx:12`, `Extras.tsx:14` |
| Agenda del día por bloque, "Qué hay libre", carga a mano | `web/admin/Reservas.tsx:296` y `:854`, `Disponibilidad.tsx:140` |
| Lista de eventos y ficha (agasajado, edad, invitados, notas, saldo, depósito, WhatsApp) | `web/admin/Eventos.tsx`, `Reservas.tsx:581` en adelante |
| "Por cobrar" e ingresos por paquete | `web/admin/Ingresos.tsx:46` y `:185` |
| Reserva en el sitio: salón, fecha y bloque, paquete, extras, datos, seña | `web/storefront/Reserva.tsx:3` |

### En un negocio real
- **No se puede crear:** el alta desde Superadmin rechaza los rubros por bloque (`apps/api/src/platform/negocios-alquileres.service.ts:22` y `:64`).
- **El panel no escribe:** configurar, reservar y bloquear fallan con "Por ahora el panel no guarda salones" (`web/datos/origen/api.ts:194` y `:342`; `escribir.ts:190`).
- **El sitio no muestra nada:** cuenta cero publicados y pone el cartel de "todavía no hay nada" (`web/storefront/SitioReal.tsx:139`).
- **Lo que el motor ya trae y se aprovecha:** tipo `SALON`, choque imposible entre dos reservas, limpieza (`margenMinutos`), precio por servicio (el paquete)
  más extras calculado en el servidor (`api/reservas.service.ts:229` a `:242`), seña con Mercado Pago, liberación a las 48 h (`api/dominio/plazo-sena.ts`),
  avisos por email, recordatorio, enlace personal y campo libre `datos` de hasta 2.000 caracteres.

### Qué falta para que el modo por bloque sea real
| # | Falta | Detalle comprobado | Tamaño |
|---|---|---|---|
| B1 | Escribir salones | Traducir salón a recurso `SALON`, y guardar capacidad, depósito, fotos y extras en `datos` (los extras del negocio se copian a cada recurso, como en canchas) | medio |
| B2 | Escribir paquetes | Como `ReservaServicio` limitado al salón. **No tiene campo `datos`**: `hastaInvitados` no tiene dónde guardarse y hoy se lee la capacidad del salón (`web/datos/origen/mapear.ts:133`). Falta migración: `datos Json?` | medio |
| B3 | Bloques con limpieza en el medio | El panel arma los bloques cada "duración + limpieza". El motor arranca cada `paso`, y **no deja que el paso supere la duración** (`api/reservas-catalogo.service.ts:132`). Con 14 a 24, bloques de 4 h y 90 min de limpieza, el panel ofrece 14:00 y 19:30; el motor, 14:00 y 18:00, y con el de las 14 tomado el de las 18 queda tapado por la limpieza. Salida sin tocar el motor: un tramo de horario por bloque en el recurso | chico |
| B4 | **Fiestas que pasan la medianoche** | Un tramo termina como máximo a las 24:00 (`api/dominio/tiempo.ts:73`) y la reserva tiene que entrar entera (`api/reservas.service.ts`, `resolverPedido`). Una fiesta de 21 a 5 no se puede ofrecer. El panel puede forzarla con `fueraDeHorario`; el sitio, no. Sin esto `salon-eventos` no sale | medio |
| B5 | Guardar y leer el evento | `reservaDeApi` no devuelve `evento`, `bloqueId` ni `deposito` (`mapear.ts:220`), y Eventos y la agenda filtran por `bloqueId` (`Eventos.tsx:56`, `Reservas.tsx:337`): aun con reservas guardadas se verían vacías. Va en `datos.evento` | chico |
| B6 | Editar la ficha después | Solo existen `PATCH :id/nota` y reprogramar. No hay ruta para cambiar invitados, menú, paquete ni extras | medio |
| B7 | Validar en el servidor | Exigir paquete (sin él cobra el precio del recurso) e invitados dentro del tope y de la capacidad | chico |
| B8 | Sitio | Traer servicios (`negocioDelSitio` pasa `servicios: []`), pedir disponibilidad al servidor y enviar la reserva con paquete, extras y evento | medio |
| B9 | Alta, horarios y reglas | Habilitar los rubros en la API y en `web/../superadmin/negocioAlquileres.ts:12`. "Horarios" como sección propia: en real, Configuración está oculta y hoy solo canchas la recupera (`web/admin/navegacion.ts:71`) | chico |

Orden sugerido: B3, B2, B1, B5, B7, B9, B6, B8; B4 antes de abrir salones de fiestas. Es comparable a las etapas C1 y C2 de canchas.

## 3. Qué falta, por función
Rubros: **C** cumpleaños, **F** fiestas, **P** pelotero. "¿Alcanza?" = si se puede con lo que ya guarda la API, una vez hecho lo de arriba.

| Función | Rubro | Por qué importa | Quién la tiene | Dato nuevo | ¿Alcanza? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| Presupuesto con link, vencimiento y estados (consulta, enviado, señado, perdido) | F, C simple | El salón se vende por consulta, no con un clic | Brinden [1] | Presupuesto: ítems, total, vence, estado, cliente, fecha tentativa | No: tabla nueva | grande | imprescindible en F; útil en C |
| Chicos y adultos por separado, con precio por persona de más | C, P | Los paquetes se venden "20 chicos y 20 adultos", con recargo por persona | Precios de salones [2] | `chicos`, `adultos` en el evento; `incluye` y `precioExtra` en el paquete | No: cambia el cálculo del precio | medio | imprescindible |
| Precio distinto por día (lunes a jueves, fin de semana, feriado) | C, P, F | Es como cobra el rubro hoy | Los tres salones de [2] | Ajuste por día en el paquete | Se adapta lo de canchas (`dominio/precio-por-horario.ts`, hoy solo `CANCHA`) | medio | imprescindible |
| Plan de pagos: cuotas con fecha, cuánto falta, cobro con link | F | Eventos a meses de distancia | Tripleseat incluye el calendario de pagos en la propuesta [3] | Cuota: vence, monto, estado, pago | No: hoy hay un total `pagado` y el pago queda en el historial (`reservas.service.ts:666`) | grande | imprescindible en F |
| Ajuste del saldo por inflación | F | Lo pagado queda fijo y se actualiza lo que se debe | Práctica del sector (nota de 2023) [4] | Regla de ajuste y saldo ajustado, con quién y cuándo | No | medio | útil (a mano primero: "Actualizar saldo") |
| Hoja del evento, para imprimir o mandar al equipo | C, F, P | Reemplaza el papel de la cocina | ROLLER [5], Tripleseat [3] | Cronograma y responsables (opcionales) | Sí, la versión básica | chico | imprescindible |
| Menú y alergias | C, F | Un error con una alergia es grave | Festup registra alergias [6]; Tripleseat, el menú [3] | `menu`, `alergias` | Sí, en `datos` | chico | imprescindible en C; útil en F |
| Invitación con link y confirmación de asistencia | C, P | Da la cantidad real y las alergias; cada invitación muestra el salón a otras familias | Festup [6], ROLLER [5] | Invitado: nombre, va o no, chicos, adultos, alergia | No: tabla nueva | medio | útil |
| Visitas al salón (agenda, recordatorio, resultado) | F | Lo recomendado es ver el lugar antes de reservar [7] | No confirmado en los sistemas vistos | Visita: fecha, hora, cliente, presupuesto, resultado | No: como reserva ocuparía el salón | medio | útil |
| Contrato con los datos del evento, y aceptación | F, C simple | Deja escrito horario, hora extra, seña y ajuste | Brinden arma el contrato [1] | Plantilla, versión y texto congelado, aceptado cuándo | No | medio | imprescindible en F; en C, condiciones aceptadas al señar |
| Proveedores por evento (DJ, catering, foto): propio o del cliente, contacto, costo, pagado | F, C (animador) | Quién entra, a qué hora y cuánto se le paga | No confirmado; Brinden registra gastos por evento [1] | Proveedor y asignación al evento | No. `reservas_movimientos` guarda gastos, pero sin evento | medio | útil |
| Ganancia por evento | C, F | Facturar no es ganar | Festup Nube: rentabilidad [6] | `reservaId` en el gasto | Casi: una columna | chico | útil |
| Depósito de garantía: recibido, devuelto, retenido y motivo | F, C | Hoy solo hay "registrado" y nada en la API | OwnerRez (estudio previo) | `deposito: { monto, estado, motivo }` | Sí, en `datos` con escritura propia | chico | útil |
| Hora extra y consumos del día | C, F, P | Se cobran al cierre | Los precios están en [2] | Ajuste al total con concepto | A medias: extras fijos y sin cantidad | chico | útil |
| Mapa de mesas y lista en la puerta | F | Casamientos y 15 | No confirmado | Mesa por invitado | No | grande | después |
| **Entrada libre**: turnos con cupo, precio por chico, compra online | P | Llena la semana, cuando no hay cumpleaños | Booqi [8] | Turno con cupo; chicos y acompañantes | No: solo `CLASE` acepta cupo mayor a 1 y es de Gimnasio (`reservas-catalogo.service.ts:35` y `:136`) | grande | imprescindible |
| Chicos adentro: hora de entrada, cuánto le queda, tiempo de más | P | Hoy se lleva en papel | Parafait [9] | Ingreso: chico, adulto, celular, entró, vence, salió | No: tabla nueva | medio | imprescindible |
| Pases de varias visitas | P | Hace volver | Booqi [8] | Pase: visitas, usadas, vence | No (Gimnasio tiene packs como referencia) | medio | útil |
| Autorización y contacto del adulto | P, C | Datos de emergencia y reglas aceptadas | ROLLER, deslinde online [5] | Aceptación, adulto, contacto | A medias | chico | útil |
| Vencimientos del local (seguro, habilitación) | P, C | CABA informó en 2016 que piden seguro de responsabilidad civil y certificado de los juegos [10]; cambia por municipio | No confirmado | Documento y fecha | No | chico | después |

## 4. Módulos propios, y qué sobra

**Salón de cumpleaños**
- **Lista de invitados:** link de invitación, confirmados, alergias. Sin mesas.
- **Paquetes de cumpleaños:** chicos + adultos, persona de más, precio por día.
- **Hoja del cumple:** temática, menú, alergias, torta, animador. En "Hoy", el próximo cumple arriba de todo.
- Sobra: visitas, contrato largo, cuotas, proveedores completos.

**Salón de fiestas**
- **Consultas y presupuestos** (con las visitas adentro): la pantalla de inicio. Es lo que más lo separa de los otros dos.
- **Plan de pagos**, **Contrato**, **Proveedores** y **Hoja del evento** con cronograma.
- Sobra: "edad" y "cumpleañero" como datos fijos (la ficha los muestra siempre, `Reservas.tsx`, "Cumpleañero/a"). Hay que preguntar tipo de evento: casamiento,
  15, empresa, egresados. También sobra el botón "Reservar" como acción principal: "Pedir presupuesto". Opción de bloque de hasta 10 h: hoy llega a 6 (`Salones.tsx:54`).

**Pelotero**
- **Entrada libre:** turnos, cupo, precio por chico y por acompañante, pases.
- **Adentro ahora:** quién está, cuánto le queda, cobrar tiempo de más.
- **Cumpleaños:** lo mismo que el salón de cumpleaños. Un cumple privado tiene que cerrar o bajar el cupo de la entrada libre de esa hora.
- Sobra: contrato, visitas, cuotas, proveedores. Depósito apagado de fábrica.

**Actuales a esconder en los tres:** "Calendarios (.ics)" (en real ya no sale). "Extras" puede vivir dentro de "Paquetes". Si hay un salón, sacar el selector.
Los bloques de 3 a 6 h no alcanzan para C y P: se venden cumpleaños de 2 y de 2 horas y media [2]. Hay que sumar 120 y 150 minutos.

## 5. ¿Un mismo conjunto o distintos?
**Distintos, sobre una base común.** No alcanza con cambiar palabras.

| Módulo | Cumpleaños | Fiestas | Pelotero |
|---|---|---|---|
| Calendario, qué hay libre, eventos, paquetes, extras, seña, hoja del evento | sí | sí | sí |
| Chicos y adultos, alergias | sí | alergias | sí |
| Invitación y confirmados | sí | prendible | sí |
| Consultas y presupuestos | simple, prendible | sí, inicio | no |
| Visitas, contrato, cuotas, proveedores | no (prendible) | sí | no |
| Entrada libre, adentro ahora, pases | prendible | no | sí |

Recomendación (criterio propio): una lista de funciones por rubro con valor de fábrica, que el dueño pueda prender o apagar. Un salón de cumpleaños con
pelotero que abre los miércoles prende "Entrada libre" sin cambiar de rubro. Quincho y auditorio usan la misma lista.

## 6. Las tres que haría primero
Antes de todas: el modo por bloque real (B1 a B9). Sin eso, cualquier módulo nuevo es otra demo.

1. **Paquete por chicos y adultos, con precio por día (C, P).** Es la cuenta que el dueño hace en cada WhatsApp, y define la forma del dato para todo lo demás.
   *En pantalla:* "Incluye 20 chicos y 20 adultos · chico de más $X · adulto de más $X · viernes a domingo +15 %". En el sitio, dos contadores (Chicos, Adultos)
   y el total que se mueve con el detalle debajo.
2. **Hoja del evento con menú y alergias (los tres).** Chica, usa casi todo lo guardado y se nota desde el primer sábado.
   *En pantalla:* botón "Hoja del evento" en la ficha. Una carilla: hora, salón, cantidad, menú, alergias en rojo arriba, extras, notas, saldo a cobrar.
   "Imprimir" y "Mandar por WhatsApp"; se puede ocultar la plata para el personal.
3. **Consultas y presupuestos (F; versión corta en C).** Abre salones de fiestas y prepara contrato y cuotas, que nacen de un presupuesto aceptado.
   *En pantalla:* lista con "Nuevas · Enviado · Vence pronto · Señado · Perdido". Se arma con salón, fecha, invitados y paquete, y sale un link. La familia ve
   el detalle y "Aceptar y señar". Al señar se vuelve reserva. La fecha se guarda solo si el dueño lo elige, con vencimiento a la vista.

Después: plan de pagos y contrato (F) y, para el pelotero, "Entrada libre" con "Adentro ahora". Si el primer cliente real es un pelotero, esa última pasa al puesto 3.

## 7. Qué no haría
- **Firma digital con validez certificada.** Alcanza con aceptar el texto, con fecha y copia congelada. El modelo de contrato lo revisa un abogado; Órbita no lo redacta como asesoría.
- **Ajuste automático por IPC.** Un saldo que cambia solo genera peleas. Primero, "Actualizar saldo" con porcentaje, vista previa y aviso.
- **Molinetes, pulseras RFID o NFC.** Es equipo caro; un botón "Entró" y un reloj resuelven lo de un local chico.
- **Mapa de mesas arrastrable, cotillón con stock, mercado de proveedores.** Mucho trabajo para pocos eventos.
- **Juntar regalos con pagos.** Mueve plata de terceros y agrega riesgo.
- **Guardar fichas médicas de chicos.** Solo la alergia que la familia escribe para ese evento, visible para quien atiende y borrada un tiempo después. Son datos sensibles de menores.
- **Meter visitas y entrada libre como reservas del salón.** Lo taparían: el recurso `SALON` es exclusivo.

## Fuentes
1. Brinden, según directorio: https://www.comparasoftware.com/brinden (presupuesto PDF, etapas, contrato, gastos por evento; $30.000 por mes. No menciona cuotas, visitas ni proveedores).
2. Precios y paquetes de salones porteños y del conurbano, 8/2/2024: https://www.c5n.com/economia/fiestas-infantiles-registraron-una-suba-el-250-cuanto-cuesta-festejar-el-cumpleanos-los-mas-chicos-n145948
3. Tripleseat: https://tripleseat.com/features/proposals-contracts-beo/
4. Diario UNO, 14/5/2023: https://www.diariouno.com.ar/economia/por-la-inflacion-los-duenos-salones-solo-ponen-el-precio-un-mes-antes-la-fiesta-n1099527. Dice también que no hay planes de financiación: las **cuotas** como costumbre actual quedan **no confirmadas**; hay que preguntarle a un salón.
5. ROLLER: https://roller.software/features/party-booking-software/
6. Festup y Festup Nube (Córdoba), 4/5/2026: https://infonegocios.info/nota-principal/cumples-de-nino-sin-tanto-estres-una-solucion-cordobesa-que-ordena-y-monetiza-las-fricciones-de-estos-eventos ($29.000 por mes; dos salones en etapa inicial).
7. Qué revisar antes de reservar (visita, hora extra, catering externo, seguro, ajuste): https://www.infozona.com.ar/?p=393891
8. Booqi: https://booqi.me/industries/playgrounds
9. Parafait: https://parafait.com/the-only-soft-play-center-software-with-inbuilt-automated-time-tracking-and-overdue-billing/
10. Gobierno de la Ciudad, 2016 (leído solo por el buscador): https://buenosaires.gob.ar/gcaba_historico/noticias/los-peloteros-un-centro-de-atraccion

**No confirmado:** no encontré un sistema argentino para la entrada libre de peloteros, ni tarifas por hora. Tampoco cuántos peloteros chicos la ofrecen: conviene preguntarle a dos o tres antes de construirla.
