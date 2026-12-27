# Boxes y consultorios, coworking y sala de reuniones

27 de diciembre de 2026. Estudio por lectura de código (rama `feat/alquileres-plantillas`) y páginas públicas. No se probó
la app ni los productos de otros. **CP** = criterio propio. Rutas abreviadas: `web/` = `apps/web/src/modules/alquileres/`,
`api/` = `apps/api/src/`.

**En una frase:** hoy los tres son «una cancha con otro nombre». A boxes le falta el profesional con horario fijo y cuenta
mensual; a coworking, el cupo de puestos y los planes; a sala de reuniones, la capacidad, el armado y la factura a la empresa.

## 1. Un día en este negocio (CP)

**Boxes.** A la mañana mira qué box usa cada profesional: la mayoría son los mismos, los mismos días. Durante el día entran
cambios («hoy no voy», «¿tenés dos horas más el jueves?») y algún profesional nuevo. A fin de mes suma a mano las horas de cada
uno, descuenta ausencias avisadas, manda el total por WhatsApp y persigue pagos. No cobra por reserva: cobra por persona y por mes.

**Coworking.** Abre, ve cuántos puestos quedan y quién tiene plan. Entra gente por el día, socios que descuentan horas y alguien
que quiere la sala. A fin de mes renueva planes y factura. Su pregunta es «¿cuántos lugares me quedan?», no «¿qué puesto?».

**Sala de reuniones.** Contesta pedidos de empresas: «somos 14, en U, con proyector y café, de 9 a 13, ¿factura A?». Pasa precio,
espera el OK, arma la sala, recibe al grupo, reacomoda para el siguiente y factura. Pocas reservas, más caras y con más detalle.

**Quien reserva:** el profesional quiere su hora fija sin volver a pedirla y saber cuánto debe; el del coworking, entrar hoy sin
hablar con nadie; la empresa, saber que entra, qué incluye y que le facturan bien.

## 2. Qué ya resuelve Órbita

**Anda en un negocio real.** Los tres se crean desde Superadmin (`api/platform/negocios-alquileres.service.ts:14`):
- Reservar por hora desde el sitio, con horarios del servidor y extras (`web/storefront/Reserva.tsx`, pasos en la línea 176), y sin
  doble reserva (`api/reservas/README.md`, «La integridad»).
- Agenda, «Qué hay libre», clientes, ingresos, precios por horario, días bloqueados y seña (`web/admin/navegacion.ts:91-97`).
- Turno de 30, 60, 90 o 120 minutos y hasta 4 seguidos (`web/admin/configuracion/Reglas.tsx:45-49`): alcanza para un módulo de 4 h.
- Pagos con monto y medio, reserva por reserva (`web/admin/Reservas.tsx:644`).
- Sin tope de reservas por persona y hasta un año adelante (`negocios-alquileres.service.ts:161-165`): un profesional puede cargar
  muchas, pero **de a una**.

**Solo en la demo:** mensajes automáticos, datos del negocio, equipo (`navegacion.ts:51`) y calendarios `.ics` fuera de la estadía
(`navegacion.ts:68`). La demo por hora tiene un solo ejemplo, un complejo de fútbol (`web/datos/index.ts:506-509`): no hay datos de
muestra de boxes, coworking ni salas.

**Lo que hoy estorba, comprobado en el código:**
- `cupo` está fijo en 1 (`web/datos/origen/escribir.ts:88`) y la API rechaza más de 1 si no es una clase
  (`api/reservas/reservas-catalogo.service.ts:136`). Diez puestos hoy son diez recursos cargados a mano. El cálculo de franjas ya
  acepta cupo (`api/reservas/disponibilidad.service.ts:127`).
- Una reserva por hora **no se puede mover** desde el panel: «Cambiar» es solo de estadía (`web/admin/Reservas.tsx:601`).
- El **precio acordado** al cargar a mano también es solo de estadía (`Reservas.tsx:773`), aunque la API lo acepta.
- «No vino» se muestra como cancelada (`web/datos/origen/mapear.ts:98-111`): no se distingue la ausencia que se cobra.
- El tiempo entre reservas existe en la API (`margenMinutos`), pero el panel por hora no lo ofrece ni lo manda.
- Todas las unidades comparten turno, extras y horario; el horario es un solo tramo por día, igual todos los días
  (`escribir.ts:105-111`). Un puesto y una sala no pueden tener reglas distintas.
- La unidad solo tiene nombre, detalle, precio y foto (`web/datos/index.ts`, `Unidad`): capacidad y equipamiento van en texto libre.

**Lo que ya existe en otros módulos y conviene reusar:**
- **Factura electrónica (ARCA):** facturas A, B y C con CUIT y condición de IVA, pero para una reserva solo de Turnos
  (`api/arca/arca.service.ts:287`) y **una reserva por comprobante** (`ArcaComprobante.reservaId`, `schema.prisma:5302`).
- **Packs y membresías:** Gimnasio vende un pack de N clases con vencimiento y cuenta lo usado mirando las reservas
  (`api/gimnasio/README.md`, `GimnasioPlan` y `GimnasioSuscripcion`). Sirve como modelo; está atado a clases y alumnos.

## 3. Qué falta

Fuentes: [Cobot, calendario](https://helpcenter.cobot.me/en/articles/6290800-cobot-s-booking-calendar) ·
[Cobot, visitantes](https://www.cobot.me/en/features/external-bookings) · [anny](https://anny.co/en/solutions/therapy-rooms-booking-system) ·
[Nexudus](https://nexudus.com/blog/meeting-room-management-best-practices/) · [Skedda](https://www.skedda.com/platform/consulting-room-booking-system).
Es lo que dicen sus propias páginas.

«API hoy»: **sí** = alcanza con pantalla; **en parte** = entra en un campo libre (`datos`), sin que el servidor lo controle; **no** = hay que sumar.

| Función | Subrubro | Por qué importa | Quién la tiene | Dato nuevo | API hoy | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| **Horario fijo semanal** (lunes 14 a 18, box 2) | Boxes; sala, a veces | Es la forma normal de alquilar; hoy son 52 cargas al año | Cobot, anny, Skedda | Serie: cliente, unidad, día, tramo, desde, hasta, precio acordado; `serieId` en cada reserva | No (hoy se crea de a una) | Medio | Imprescindible |
| **Saltear o liberar una fecha** de la serie | Boxes | Vacaciones y feriados, sin perder el lugar; la hora vuelve a venderse | Skedda (cambia una fecha suelta) | Motivo y si se cobra igual | En parte (cancelar una reserva suelta) | Chico, con la serie | Imprescindible |
| **Cuenta corriente y cierre mensual** | Boxes; empresas y coworking | Se cobra por mes y por persona | anny (resumen mensual por terapeuta, factura agrupada) | Movimientos (cargo, pago, ajuste) y liquidación: período, total, estado | No: el pago es de cada reserva | Grande | Imprescindible |
| **Cobrar la ausencia** según el aviso | Boxes | Es la discusión de cada mes | anny (reglas por tarifa) | Regla: horas de aviso y % que se cobra | En parte (`AUSENTE` existe, el panel lo oculta) | Chico | Útil |
| **Precio por profesional** | Boxes | Quien toma 20 h paga menos la hora | anny (precios escalonados) | Tarifa por cliente o por serie | En parte (precio a mano) | Chico, con la serie | Útil |
| **Ficha del profesional**: especialidad, matrícula y vencimiento del seguro | Boxes | Hay avisos que piden matrícula y mala praxis ([ZonaProp, caso puntual](https://www.zonaprop.com.ar/consultorios-alquiler-villa-urquiza.html)); no confirmado que sea obligatorio | anny (guarda contratos y comprobantes) | Especialidad, matrícula, vencimiento | No: la ficha no tiene campo libre | Medio | Útil |
| **Cupo de puestos** («quedan 6 de 20») | Coworking | Es lo que vende; sin esto no sirve para el día a día | Rubro en general; puestos como recurso: no confirmado al detalle | `cupo` mayor a 1 en lo que se alquila por hora | No: la API lo rechaza (la base y el cálculo ya lo soportan) | Medio | Imprescindible |
| **Día y medio día**, además de la hora | Coworking, sala | Nadie compra 9 horas sueltas | [Spaces: por hora o día](https://www.spacesworks.com/es/ar/coworking), [WeWork: por hora o día](https://www.wework.com/es-LA/l/meeting-rooms/buenos-aires) | Tarifas por unidad: hora, medio día, día | No: un solo precio por turno | Medio | Imprescindible |
| **Planes y packs de horas** con saldo y vencimiento | Coworking; boxes | Ingreso fijo y clientes que vuelven | Cobot, Nexudus (créditos) | Plan, compra, vencimiento; horas usadas (se cuentan de las reservas) | No (modelo en Gimnasio) | Grande | Imprescindible en coworking, útil en boxes |
| **Reglas y horario por unidad** | Coworking | El puesto abre todo el día; la sala va por hora | CP | Ninguno: el recurso ya tiene duración, paso, máximo y horario propios | Sí | Medio | Imprescindible si hay puestos y sala |
| **Quién está hoy** (entró, salió) | Coworking | Saber ocupación real y quién falta pagar | anny (check-in) | Hora de entrada y salida | En parte | Chico | Después |
| **Capacidad y equipamiento** con filtro «somos 14» | Sala; coworking | Es la primera pregunta | Nexudus (capacidad), WeWork (filtro por asientos) | Capacidad y lista de equipos en la unidad; asistentes en la reserva | En parte (`datos` del recurso y de la reserva) | Chico | Imprescindible |
| **Armado de sala** (U, aula, auditorio, directorio) | Sala | Cambia cuánta gente entra y el trabajo previo | Nexudus sugiere categorías; [Skedda: pedido de armado en el formulario](https://www.skedda.com/home/meeting-room-booking-system) (visto en el buscador) | Armados con capacidad de cada uno; el elegido en la reserva | En parte | Medio | Imprescindible |
| **Tiempo de preparación** entre reuniones | Sala, boxes | Ordenar, ventilar, rearmar | Nexudus, Skedda | Ninguno (`margenMinutos`) | Sí | Chico | Imprescindible en sala |
| **Catering por persona**, con hora y pedido previo | Sala | Suma por reserva; hoy un extra es un precio único | Cobot (extras de catering) | En el extra: por persona o por unidad, aviso mínimo; en la reserva: cantidad y hora | No: el extra no tiene cantidad | Medio | Útil |
| **Datos de factura de la empresa** | Sala; coworking y boxes | Sin CUIT y razón social hay que volver a pedirlos | Factura A con ARCA en otros: no confirmado | CUIT, razón social, condición de IVA, email de administración, orden de compra | En parte (`datos` de la reserva); la ficha solo tiene DNI | Chico (pedirlos) | Imprescindible |
| **Emitir la factura desde Órbita** | Los tres | Cierra el circuito; ventaja local | No se encontró en las páginas leídas de los de afuera | Comprobante de una liquidación (varias reservas) | En parte: motor hecho, solo Turnos | Medio | Útil |
| **Presupuesto con vencimiento** | Sala | La empresa pide aprobación antes de señar | Cobot (aprobar pedidos) | Estado «presupuesto» y vencimiento | En parte (pendiente con precio) | Medio | Útil |
| **Mover y poner precio a mano** | Los tres | Es el cambio de todos los días | Básico del rubro (CP) | Ninguno | Sí | Chico | Imprescindible |
| **Clave de wifi o puerta** en la confirmación | Coworking, boxes | Entrar sin esperar a nadie | anny (código con la confirmación) | Texto privado por unidad | En parte (hay que cuidar que no salga en el sitio) | Chico | Después |

**Precios vistos** (resúmenes de buscador, sin fecha; no se pudieron abrir los avisos): en
[Mercado Libre](https://inmuebles.mercadolibre.com.ar/consultorios/alquiler/alquiler-consultorio-hora-modulo) hay consultorios por hora,
módulos de 90 minutos y de 4 horas, día y mes. Confirma que «módulo» es una palabra del rubro.

**No se encontró** un sistema argentino específico para alquilar consultorios por hora ni para coworking. No prueba que no exista.
[Clubbi](https://www.capterra.es/software/1111808/Clubbi) (local: socios, canchas, ARCA, Mercado Pago) apunta a clubes.

## 4. Módulos propios

| Subrubro | Pantallas que solo él debería tener prendidas | Cambios en las comunes | Lo que sobra o se esconde |
|---|---|---|---|
| **Boxes** | **Horarios fijos** (grilla semanal por box con el nombre de cada profesional) · **Cuentas del mes** (horas, ausencias, total, pagado, debe) | «Clientes» pasa a «Profesionales», con especialidad, matrícula y su horario | Extras apagado de fábrica. Seña apagada para quien tiene cuenta. «Precios por horario» opcional |
| **Coworking** | **Planes y packs** · **Puestos de hoy** (ocupados, libres, quién está) | «Espacios» con tipo (puesto, sala, oficina), cupo y reglas propias. «Clientes» pasa a «Miembros», con su saldo | «Precios por horario» apagado. Seña apagada en puestos: se paga entero o con el plan |
| **Sala de reuniones** | **Armados** · **Servicios y catering** (reemplaza a Extras) · **Para preparar hoy** (hora, armado, personas, café) | Reserva con cantidad de personas, armado y datos de factura. «Clientes» pasa a «Empresas», con contacto y CUIT | Ninguna sección de más. Sacar los textos de cancha (pelotas, pecheras) |

- **Compartido y prendible:** «Cuentas del mes» también le sirve a una sala con empresas fijas y al coworking; «Packs», a boxes. Conviene
  que cada subrubro traiga su juego de fábrica y que el dueño pueda prender el resto.
- **Textos que sobran en los tres:** el ejemplo de Extras habla de «iluminación, pelotas, pecheras»
  (`web/admin/configuracion/Extras.tsx`) y solo el complejo de canchas tiene su propio ejemplo de detalle (`Canchas.tsx:37`).
- **Dónde se decide:** `seccionesDe()` recibe el modo y las palabras, no el rubro (`navegacion.ts:62`). Hay que pasarle el rubro
  (o sus módulos prendidos). Es el cambio base para todo este estudio.

## 5. ¿Un mismo conjunto o distintos?

**Distintos, sobre un motor común.** Lo que los separa es qué se cobra:

| | Boxes | Coworking | Sala de reuniones |
|---|---|---|---|
| Quién paga | Un profesional, todos los meses | Un miembro o alguien de paso | Una empresa, por evento |
| Cómo reserva | Fijo semanal y horas sueltas | Hoy, por día, o con su plan | Una vez, con pedido y presupuesto |
| Qué se agota | El box en ese horario | Los lugares | La sala, y la capacidad según el armado |
| Cuándo se cobra | A fin de mes | Por adelantado | Seña y saldo, con factura |
| Pantalla de inicio | Semana fija por box | Puestos libres hoy | Qué hay que preparar hoy |

- Un coworking con sala necesita lo suyo **más** capacidad y tiempo de preparación: por eso conviene prender por módulo, no por rubro cerrado.
- Se parecen a otros: el horario fijo también sirve para canchas y salas de ensayo; armado y catering, para auditorio.
- Quien alquila un consultorio por mes entero va en «Oficinas y consultorios por mes», no acá.

## 6. Las 3 que haría primero

**1. Horario fijo semanal (boxes).** Es la base de la cuenta mensual y sirve a otros subrubros.
Pantalla: grilla lunes a sábado con una columna por box y bloques con el nombre. «Nuevo horario fijo»: quién, box, días, de 14 a 18,
desde cuándo, precio la hora. Antes de guardar dice «Se crean 22 reservas; el 25 de mayo ya está ocupado: esa se saltea». En cada
fecha: «No viene este día», «Terminar desde acá».
Dato: tabla de series y `serieId` en la reserva. Incluye mover y precio a mano, que hoy faltan en lo que va por hora. Las reservas
de una serie no deben nacer con seña ni mandar un correo cada una.

**2. Cuentas del mes (boxes, y empresas fijas de los otros dos).** Reemplaza la planilla y la cobranza por WhatsApp.
Pantalla: «Diciembre: a cobrar $840.000 · cobrado $510.000» y una fila por persona: horas, ausencias, total, pagado, debe. Al abrirla,
el detalle por fecha, «Registrar pago» y «Mandar resumen por WhatsApp». «Cerrar el mes» congela los números.
Dato: movimientos y liquidaciones por cliente, y la regla de ausencia. La factura ARCA de la liquidación, en una segunda etapa.

**3. Ficha de espacio completa: cupo, capacidad, armado y preparación (coworking y sala).** Sin esto, los dos están mal
representados hoy, y es más chico que planes o catering.
Pantalla: al cargar el espacio se elige «Puestos compartidos» (cuántos hay) o «Sala» (personas, equipos, armados, minutos de
preparación). En el sitio: «¿Cuántos son?» y «Quedan 6 de 20 puestos» o «Entra hasta 14 en U». Al reservar una sala: armado y
«Necesito factura A» con CUIT y razón social.
Dato: permitir `cupo` mayor a 1 por hora; capacidad, equipos y armados en `datos` del recurso; personas, armado y facturación en `datos` de la reserva.

**Después de esas tres:** día y medio día, planes y packs para coworking (tomando el modelo de Gimnasio), y catering por persona.
**Mientras no estén cupo y tarifa por día, no ofrecería Coworking como listo** aunque hoy se pueda crear.

**A cuidar al construir:**
- Con cupo mayor a 1 la base deja de impedir la superposición por sí sola (`exclusivo` pasa a falso, `reservas.service.ts:309`): manda
  el conteo con el candado, como en Gimnasio. El tope de lugares guardados sin confirmar hoy es solo de Gimnasio
  (`retenciones-por-ip.ts:20`): hay que sumarlo.
- Lo que va en `datos` llega desde el sitio sin que el servidor lo interprete: capacidad y armado hay que validarlos en la API, no solo en pantalla.
- No cobrar dos veces: si una reserva va a la cuenta del mes, no puede además pedir seña o figurar en «Por cobrar» suelta.

## 7. Qué no haría

- **Agenda de pacientes, historia clínica u obras sociales:** es el negocio del profesional, no el de quien alquila; suma datos de salud. Para turnos está el módulo Turnos.
- **Validar matrículas o decir que un consultorio está habilitado:** Órbita guarda el dato que carga el dueño; no lo certifica.
- **Control de puertas, molinetes o wifi por usuario:** depende de equipos de cada lugar. Alcanza con mandar la clave.
- **Plano interactivo para elegir la silla:** con pocos puestos, el número que queda resuelve lo mismo.
- **Comunidad, red social de miembros o visitas con credencial:** es de coworkings grandes o cadenas.
- **Débito automático de planes en la primera versión:** primero que el saldo y el vencimiento estén bien; se renueva a mano o con link de pago.
- **Precios que cambian solos:** mismo motivo que en `ideas-novedosas-2026-12-23.md`.

## Sin confirmar
- Qué usa hoy un dueño argentino de boxes o de un coworking chico: conviene preguntarle a uno o dos de cada uno antes de «Cuentas del mes» y «Planes».
- Cuánta anticipación piden para no cobrar una ausencia: no se encontró una fuente local; que sea configurable.
- Therapeuta (alquiler de salas de terapia, con contratos y facturas según buscadores) y la página de facturación de Archie rechazaron la lectura: no se usaron como prueba.
