# Subrubros: Quincho o SUM (`quincho`) y Auditorio o sala de capacitación (`auditorio`)

27 de diciembre de 2026. Solo lectura de código y web; no se probó nada en pantalla ni se habló con dueños.
Marcas: **[CP]** = criterio propio. **[NC]** = no confirmado. Tamaños: chico (días), medio (1 a 2 semanas), grande (más); estimación gruesa.

**En una frase:** los dos comparten el bloque, pero el quincho gira alrededor de *entregar y recibir el lugar entero*
(depósito, inventario, normas) y el auditorio alrededor de *preparar la sala y facturarle a una empresa* (armado,
equipos, presupuesto). Hoy los dos ven un panel de cumpleaños.

## 1. Un día en este negocio [CP]

**Quincho o SUM**
- 9:00: revisa cómo quedó anoche: cuenta copas y sillas, mira la parrilla, saca fotos de lo roto.
- 10:00: le escribe al de anoche: devuelve el depósito entero o descuenta. Es la charla más incómoda del negocio.
- 11:00: contesta WhatsApp: «¿tenés el sábado a la noche?», «¿hasta qué hora se puede música?», «¿trae vajilla?».
- 12:00: entrega la llave del turno mediodía, cobra saldo y depósito, muestra la parrilla. 17:30: recibe y limpia.
- 20:00: entrega el turno noche, que suele terminar pasada la medianoche. 23:30: un vecino se queja del ruido.
- En un consorcio o club, además: quién es vecino, cuántas veces lo usó este mes y a quién le toca el feriado.

**Auditorio o sala de capacitación**
- 7:30: abre y arma: 40 sillas en U para la mañana, proyector probado. 8:30: llega el capacitador.
- 10:30: café. Entre 13:00 y 14:00 rearma la sala en auditorio para la tarde.
- A la tarde contesta pedidos de presupuesto: «somos 60, dos días, con café y micrófono; ¿hacen factura A?».
- La empresa tarda en aprobar, pide que le guarden la fecha y paga después por transferencia.
- 18:00: revisa que estén los dos micrófonos y el control del proyector. Prepara el armado de mañana.

## 2. Qué ya resuelve Órbita

Rutas: `W` = `apps/web/src/modules/alquileres/`, `A` = `apps/api/src/`.

**Negocio real: hoy, nada de punta a punta.** La API rechaza crear estos rubros (`A platform/negocios-alquileres.service.ts:63-64`)
y el panel no guarda ni salones ni sus reservas (`W datos/origen/api.ts:194`, `W datos/origen/escribir.ts:190`).

| Qué | Dónde | Estado |
|---|---|---|
| El rubro cambia las palabras (quincho/quinchos, sala/salas) y nada más | `W datos/index.ts:108-109` | Demo |
| Bloques fijos, todos de la misma duración (3 a 6 h), con limpieza en el medio | `W admin/configuracion/Salones.tsx:54-55`; `apps/web/src/lib/reservas/disponibilidad.ts:84` | Demo |
| Paquetes por invitados, extras, calendario, Qué hay libre, Eventos, Ingresos | `W admin/navegacion.ts` (modo `bloque`); `Paquetes.tsx`, `Extras.tsx`, `Eventos.tsx` | Demo |
| Depósito: un monto por salón y un botón «Registrar depósito». **No hay devolución ni descuento** | `W admin/configuracion/Pagos.tsx:102-104`, `W admin/Reservas.tsx:637,689` | Demo |
| El depósito se avisa antes de pagar (era P2 de la auditoría de noviembre: ya está) | `W storefront/Home.tsx:212`, `W storefront/Reserva.tsx:529,550` | Demo |
| Motor: `SALON` con margen, sin doble reserva, seña, 48 h para pagarla, historial | `A reservas/README.md`; `A reservas/dominio/ocupacion.ts:9` | Listo en la API, sin panel |
| Paquete como `ReservaServicio`, **con duración propia** | `A reservas/disponibilidad.service.ts` (`reglasDe`: `servicio?.duracionMinutos ?? recurso.duracionMinutos`) | Listo en la API, sin panel |
| Campo libre `datos` en la reserva (2.000 caracteres), el recurso y la config | `A reservas/README.md`, «Campo libre» | Listo en la API |
| Factura electrónica de una reserva: la tabla lo admite, pero el servicio solo busca Turnos | `schema.prisma` (`ArcaComprobante.reservaId`); `A arca/arca.service.ts:287` | Falta abrirlo a Alquileres |

**Cinco trabas concretas encontradas en el código:**
1. **Nada puede terminar después de las 24:00.** El horario llega a 1440 (`A reservas/dominio/horario.ts:29`), la franja tiene que
   entrar antes del cierre (`A reservas/dominio/disponibilidad.ts:45`) y el selector corta en 24:00 (`W configuracion/comun.tsx:40`).
   Un quincho «de 20 a 02» no se puede cargar. Afecta también a salones de fiestas.
2. **La demo no ofrece medio día y día entero a la vez**: un salón tiene una sola duración. El motor sí podría, con dos servicios (4 h y 9 h).
3. **La ficha pregunta «¿Quién cumple?» y edad** también en una sala de capacitación (`W admin/Reservas.tsx:667-668,865-866`; `W storefront/Reserva.tsx:513-514`).
4. **Al leer de la API, cada paquete toma como tope la capacidad del salón** y pierde su «hasta N» (`W datos/origen/mapear.ts:133`).
5. **El precio por día u horario solo vale para canchas** (`A reservas/reservas.service.ts:235`): un salón cobra igual martes que sábado.

## 3. Qué falta

Q = quincho, A = auditorio. «¿Con la API?»: **sí** = entra en lo que ya guarda; **datos** = entra en el JSON `datos` pero hay que
escribir las reglas; **no** = pide tabla o cambio de motor. Todo supone que antes el modo bloque guarde en un negocio real.

| Función | Sub | Por qué importa | Quién la tiene | Dato nuevo | ¿Con la API? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| Turno que cruza la medianoche | Q | Sin esto no se vende la noche | Uso habitual: [Roomix](https://roomix.ai/blog/alquilar-quincho-evento) da «10 h a 02 h» como ejemplo | Horario que pasa de 1440 | no (motor) | medio | imprescindible |
| Turnos con nombre, horario y precio propios (mediodía, noche, día entero / mañana, tarde, jornada) | Q, A | Es como se vende. El CC San Martín publica [canon de 5 horas y diario](https://buenosaires.gob.ar/tramites/solicitud-de-reserva-de-sala-o-salon-en-el-centro-cultural-general-san-martin) | [MIDAS](https://mid.as/features): tarifa por duración, día y hora | Servicio con duración; en qué turno se ofrece | sí la duración; el precio por día de semana, no | medio | imprescindible |
| Depósito completo: recibido, devuelto, descontado y por qué | Q (A opcional) | Es plata ajena. [Roomix](https://roomix.ai/blog/alquilar-quincho-evento): 30 a 50% del alquiler, se devuelve en 24 a 72 h, se retiene por roturas, limpieza o ruido | En software, no lo vi en las páginas leídas | Monto, medio, fecha, devuelto, descuentos con motivo | datos | medio | imprescindible |
| Inventario y revisión de entrada y salida, con fotos | Q | Sostiene el descuento. La [Mutual del Club Argentino](https://www.mutualargentino.com.ar/auditorio/ReglamentoUsoAuditorio.pdf) inspecciona al desocupar y cobra faltantes | No lo vi en software local [NC] | Lista por quincho (cosa, cantidad, valor); conteo por reserva; fotos | lista y conteo: datos; fotos: no | medio | imprescindible |
| Normas y horario de música, aceptadas al reservar | Q, A | Evita la discusión. [Un club chileno](https://clubmanquehue.cl/wp-content/uploads/2023/05/Reglamento-Arriendo-Quinchos-Club-Deportivo-Manquehue-1.pdf) prohíbe amplificadores y le pasa la multa por ruidos a quien alquiló | [AdminProp](https://apps.apple.com/ar/app/adminprop/id1266293131) muestra reglamentos (no dice que se acepten) | Texto y versión; fecha en que aceptó | datos | chico | imprescindible |
| Ficha según el uso: tipo de evento y responsable, o empresa, CUIT y contacto | Q, A | Hoy todo es cumpleaños | La Mutual pide responsable, actividad, asistentes y técnica (mismo PDF) | Tipo, organización, CUIT, contacto en el día | datos | chico | imprescindible |
| Presupuesto con link, vencimiento y «guardar la fecha» | A (Q útil) | La empresa compara y aprueba después | Brinden, según directorios ([estudio de noviembre](../estudio-sistemas-similares.md)) | Renglones, vence el, estado, aceptado por | no: hoy solo hay reservas; el plazo de 48 h es fijo y no corre en las que carga el negocio | grande | imprescindible (A) |
| Factura A o B desde la reserva | A | La empresa la pide | [MIDAS](https://mid.as/features): factura desde la reserva y sigue el cobro | CUIT y condición de IVA | casi: abrir `arca.service.ts` a Alquileres | medio | imprescindible (A) |
| Armado de sala con capacidad por formato (auditorio, aula, U, mesas) | A | Cambia cuántos entran y qué se prepara. [Guía](https://segundoenfoque.com/alquiler-de-salones-para-conferencias) | [Clearooms](https://clearooms.com/room-services): se elige al reservar | Por sala: formato y capacidad; por reserva: el elegido | datos | chico | imprescindible (A) |
| Varios días seguidos en una sola reserva | A | Un curso dura 2 o 3 días | [MIDAS](https://mid.as/features): recurrentes en varias fechas | Un grupo que una las reservas | no: `SALON` es de un día; crear N con un mismo grupo y todo o nada | medio | útil |
| Equipos con stock, compartidos entre salas | A | Dos salas no pueden usar el mismo proyector | [MIDAS](https://mid.as/features): disponibilidad y stock | Equipo, cantidad total; usados por reserva | no: los extras no tienen cantidad ni stock | medio | útil |
| Hoja de armado del día | A | Es lo que mira quien prepara | [Skedda](https://www.skedda.com/home/room-manager): deriva armado, técnica y catering al equipo (visto en el buscador; la página no abrió) | Ninguno, si ya están armado y equipos | datos | chico | útil |
| Servicios por persona (café, almuerzo) | A | Se cobra por asistente | [Clearooms](https://clearooms.com/room-services): catering con la sala | Extra con `porPersona` | no: el servidor suma precio fijo (`reservas.service.ts`, `precioTotal`) | chico | útil |
| Vecinos o socios: tarifa propia y cupo | Q (SUM de consorcio o club) | Reparto parejo | [Vivook](https://intercom.help/preguntas-mas-frecuentes/es/articles/15438717-que-restricciones-puedo-configurar-en-las-amenidades): tope por vivienda y período, y freno a morosos. [Skedda](https://support.skedda.com/en/articles/3184573-quotas): cupos por etiqueta | Padrón (unidad, titular), categoría, tarifa y cupo | no: hoy solo hay un tope de activas por cliente, sin categorías | grande | después |
| Lista de invitados para el portón | Q | Barrios y clubes la piden | [AdminProp](https://apps.apple.com/ar/app/adminprop/id1266293131): accesos a invitados | Nombres (dato personal: borrarlos después) | datos, con tope de 2.000 caracteres | chico | después |
| Hora extra que se cobra el mismo día | Q, A | «¿Nos quedamos una hora más?» | [Roomix](https://roomix.ai/blog/alquilar-quincho-evento) aconseja confirmarla antes | Precio por hora extra | no: hay que alargar `fin` y cambiar el total | medio | útil |

## 4. Módulos propios

**Solo Quincho o SUM**
1. **Entrega y devolución** (pantalla): entregas y devoluciones de hoy, control del inventario y cierre del depósito.
2. **Inventario** (dentro de la ficha del quincho): vajilla, sillas y parrilla, con cantidad y valor de reposición.
3. **Normas de uso** (función): texto, hora de corte de música y casilla de aceptación.
4. **Vecinos o socios** (función apagada de fábrica): solo para consorcios, barrios y clubes.

**Solo Auditorio o sala de capacitación**
1. **Presupuestos** (pantalla): enviado, aceptado o vencido; al aceptarse pasa a reserva.
2. **Armado y equipos** (pantalla): formatos con su capacidad y equipos con cantidad.
3. **Hoja del día** (función de «Hoy»): qué sala se arma, cómo, con qué y para qué hora.
4. **Empresas** (reemplaza a la ficha de cumpleaños): razón social, CUIT, contacto, historial y saldo.
5. **Factura** (función): requiere ARCA conectado.

**Qué sobra hoy**

| Actual | Quincho | Auditorio |
|---|---|---|
| «Cumpleañero/a» y «Edad» | Esconder; dejar «qué se festeja» optativo | **Esconder siempre** |
| Paquetes por invitados | Esconder de fábrica: se alquila el lugar por turno, no un servicio | Reemplazar por turnos (medio día, jornada) |
| Extras con ejemplos de DJ, animador, inflables, torta | Cambiar: vajilla, leña, limpieza, mesas | Cambiar: café, micrófono, técnico |
| «Eventos» como nombre de la sección | Vale | «Actividades» o «Reservas» |
| Textos de fiesta («el que va con tu fiesta», `W storefront/Home.tsx:203`) | Ajustar | **Cambiar** |
| Depósito de garantía | Central | Apagado de fábrica |

## 5. Diferencias entre los dos

**Necesitan conjuntos distintos.** Comparten la base: turnos con nombre y precio, normas, ficha según el uso, calendario y seña.
De ahí se separan:

| | Quincho o SUM | Auditorio |
|---|---|---|
| Quién alquila | Familia o grupo; a veces vecino o socio | Empresa, institución, capacitador |
| Cuándo | Sobre todo fin de semana y noche [CP] | Sobre todo lunes a viernes, de día [CP] |
| Qué da más trabajo | Recibir el lugar y devolver el depósito | Presupuestar, armar y facturar |
| Cómo paga | Seña, y saldo y depósito al entrar | Transferencia contra factura |
| Unidad | Un turno | Medio día, día o varios días |

**Dentro de `quincho` hay dos negocios.** El particular alquila a cualquiera. El SUM de consorcio reparte un bien común: necesita padrón y
cupo, y suele no buscar clientes. Ese segundo ya lo atienden sistemas de expensas como
[ConsorcioAbierto](https://apps.apple.com/ar/app/consorcioabierto/id1361121401), [AdminProp](https://apps.apple.com/ar/app/adminprop/id1266293131)
y [Octopus](https://www.iprofesional.com/tecnologia/372227-consorcios-octopus-proptech-apuesta-por-la-modernizacion).
**Recomiendo apuntar al particular y a los clubes, no a los consorcios.**

**Con otros grupos:** depósito y cruce de medianoche sirven a salones de fiestas; presupuesto también. La sala de reuniones por hora
puede reusar armado, equipos y factura. Conviene construirlos como funciones prendibles por rubro, no como código del quincho.

## 6. Las 3 que haría primero

**Antes de todo (no cuenta como función):** que el modo bloque guarde en un negocio real y que un turno pueda pasar la medianoche.

1. **Turnos con nombre y precio, más la ficha según el rubro** (los dos). Es lo mínimo para vender lo que venden, y la duración ya está en el motor.
   *En pantalla:* en «Quinchos» o «Salas», una lista: «Mediodía 11 a 17 · $180.000», «Noche 20 a 02 · $260.000», «Día entero».
   El auditorio ve «Mañana», «Tarde» y «Jornada». Al reservar se pide «Empresa y contacto», no «¿Quién cumple?».
2. **Entrega y devolución, con depósito e inventario** (quincho). Es la tarea diaria propia de este rubro y no la vi en las páginas de software leídas.
   *En pantalla:* tarjeta «Devolución · Familia Gómez · 17:30»: la lista «Copas 40», «Sillas 60» con más y menos. Si faltan 3 copas, propone
   «Descontar $9.000» y muestra «Devolvés $41.000», con botón para mandar el detalle por WhatsApp. Las normas aceptadas quedan ahí.
3. **Presupuesto con armado de sala** (auditorio). Es la puerta de entrada de una empresa; sin esto el dueño sigue en Word y WhatsApp.
   *En pantalla:* «Nuevo presupuesto»: empresa, fechas, 45 personas, armado «U (hasta 30)» en rojo porque no entran, café y micrófono.
   Sale un link con el total, «vence en 5 días» y botón «Aceptar». La lista muestra Enviado, Aceptado y Vencido.

Después: factura (la tabla ya está preparada), varios días seguidos, equipos con stock.

**Datos nuevos de las tres**

| Dato | Dónde lo pondría |
|---|---|
| Turnos: nombre, duración, precio | `ReservaServicio` (ya existe), más la hora de inicio permitida |
| Turno que pasa la medianoche | Cambio en `dominio/horario.ts` y `dominio/disponibilidad.ts` (compartido con Turnos y Gimnasio: avisar) |
| Empresa, CUIT, tipo de evento, armado, normas aceptadas | `Reserva.datos` |
| Inventario, normas, formatos con capacidad | `ReservaRecurso.datos` |
| Depósito (recibido, devuelto, descuentos) | Tabla propia: es plata y necesita quién y cuándo. No sumarlo a `pagado` ni a Ingresos |
| Presupuesto | Tabla propia, con renglones, vencimiento y token para el link |

`Reserva.datos` también se puede mandar desde el sitio: CUIT y armado pueden entrar por ahí, pero depósito, descuentos y conteo no.

## 7. Qué no haría

- **Expensas, morosos y cobro a la unidad funcional.** Es otro producto, ya cubierto. Además, suspender el SUM por deuda es
  [discutible en Argentina](https://www.derechoenzapatillas.com/2026/inquilinos-consorcio-amenities-expensas-asamblea/) y no conviene que Órbita lo decida.
- **Cobrar o retener el depósito desde Órbita.** Registrarlo alcanza; guardar plata ajena trae devoluciones y reclamos.
- **Medidor de ruido o cerradura con código.** Caro para un quincho; alcanza con la norma aceptada y la hora de corte.
- **Plano de sala con sillas para arrastrar.** Cuatro formatos con su capacidad resuelven el armado.
- **Venta de entradas o inscripción a cursos.** Es negocio del organizador, no del dueño de la sala.
- **Contrato con firma digital.** Primero normas aceptadas con fecha; su valor legal habría que consultarlo.

## Sin confirmar

- Cuántos dueños piden inventario escrito o descuentan roturas: preguntar a dos o tres quinchos antes de la 2.
- Cupos, tarifas y depósito en los sistemas argentinos de consorcios: sus fichas solo dicen que reservan amenities.
- Que Clearooms, Segundo Enfoque, los cupos de Skedda, Octopus y ConsorcioAbierto hagan lo citado: lo leí en el resumen del buscador, no en la página.
- Los precios de Roomix son de abril de 2026 y de un portal inmobiliario. Los importes de la sección 6 son inventados, de ejemplo.
