# Complejo de canchas (`canchas`: fútbol 5, pádel, tenis)

27 de diciembre de 2026. Leído en el código y en las páginas de los proveedores; no se probó nada corriendo.
Rutas: `web/` = `apps/web/src/modules/alquileres/`, `api/` = `apps/api/src/reservas/`. Lo que dice cada proveedor es su
publicidad, no algo probado. **[CP]** = criterio propio.

**En una frase:** Órbita ya vende bien el turno suelto; al complejo le falta lo que pasa todas las semanas (el fijo), lo
que pasa cuando algo sale mal (lluvia, no vino, no pagó) y lo que se vende alrededor de la cancha (cantina, clases, torneo).

## 1. Un día en este negocio [CP]
- **Mañana:** mira qué fijos juegan hoy, contesta los WhatsApp de la noche («¿tenés 21 h?») y ofrece los huecos.
- **Mediodía:** riega o arregla una cancha un par de horas. Pocos turnos y baratos: clases de pádel o tenis.
- **Tarde:** escuelita de 17 a 19 en una o dos canchas, con el profe. Llama a los fijos que no confirmaron.
- **18 a 24, lo que paga el mes:** entra un grupo por hora y por cancha. Cobra la cancha en partes (uno transfiere, tres
  dan efectivo), alquila paletas, presta pecheras y vende bebidas y hamburguesas.
- **Si llueve:** en una hora tiene que avisar a todos los de las descubiertas, moverlos y decidir qué pasa con cada seña.
- **Si no vienen:** pierde el turno caro de la noche; anota mentalmente quién fue.
- **Cierre:** cuenta la caja (canchas y cantina, efectivo y transferencias) y arma el sábado: torneo o cumpleaños.
- **Quien reserva** quiere ver «pádel, hoy, 21 h» sin elegir cancha primero, juntar la plata del grupo y no perder la seña si llueve.

## 2. Qué ya resuelve Órbita

**Anda en un negocio real** (según el código; las canchas se conectaron en las etapas C1 a C3):

| Qué | Dónde |
|---|---|
| Agenda del día cancha por hora; tocar un hueco agenda a mano | `web/admin/Reservas.tsx:195-282` |
| Reservar uno o varios turnos seguidos desde el sitio, sin doble reserva | `web/datos/origen/escribir.ts:316`, `api/README.md` (integridad) |
| Precio por franja y día, calculado en el servidor | `web/admin/configuracion/Precios.tsx`, `api/dominio/precio-por-horario.ts` |
| Canchas con foto, extras (luz, pelotas, pecheras), horario | `web/admin/configuracion/Canchas.tsx`, `Extras.tsx`, `Horarios.tsx` |
| Registrar seña o pagos parciales con su medio, cobrar la seña con Mercado Pago | `web/admin/Reservas.tsx:634-635`, `api/reservas-sena.service.ts` |
| Bloquear un día entero, una cancha o todas | `web/admin/Bloquear.tsx:36`, `escribir.ts:268` |
| Qué hay libre, clientes con historial, ingresos con franjas más usadas | `Disponibilidad.tsx`, `Clientes.tsx`, `Ingresos.tsx:141-182` |
| Mi reserva: ver, cancelar según la política, agregar al calendario | `web/storefront/MiReserva.tsx:58-135` |

**Solo demo:** recordatorios y mensajes, datos del negocio y equipo (`navegacion.ts:51`), calendarios `.ics` en canchas (`:68`).

**La API ya lo tiene y el panel de canchas no lo usa** (lo más barato de ganar):

| Qué | Evidencia |
|---|---|
| **No vino:** existe el estado `AUSENTE` y su ruta, pero el panel lo muestra como «Cancelada» y no hay botón | `reservas-panel.controller.ts:459`; `mapear.ts:98-111` |
| **Mover un turno:** la API reprograma; el botón «Cambiar» es solo de estadía y el sitio dice «escribile al negocio» | `Reservas.tsx:601`; `MiReserva.tsx:237` |
| **Bloquear unas horas:** la API acepta minutos; el panel manda siempre el día entero | `reservas-catalogo.service.ts:383-384`; `escribir.ts:268` |
| **Regla para quien falta:** hecha, pero solo se aplica a Turnos | `reservas.service.ts` (`modulo === 'TURNOS'` en `crear`), `reservas-avanzado.service.ts:109-126` |

**Tres problemas que encontré:**
1. **La liberación por falta de seña casi no sirve en canchas.** El plazo es fijo, de 48 horas, y no corre si el turno empieza
   antes (`api/dominio/plazo-sena.ts:8,22-23`). Un turno pedido hoy para mañana a las 21 queda tomado sin seña hasta que
   el dueño lo cancele a mano, y el alta no pone tope de reservas por persona (`negocios-alquileres.service.ts:165`). En canchas, reservar con menos de dos días es lo normal [CP].
2. **Un bloqueo de unas horas no se vería en la agenda.** Al leerlo se queda solo con los días (`mapear.ts:261-269`): de 14 a 16
   da un rango vacío. El servidor lo respeta igual. Hay que arreglarlo **antes** de ofrecer bloqueos por hora.
3. **Todas las canchas comparten duración y extras** (`escribir.ts:64-97`). El pádel suele ir a 90 minutos y el fútbol a 60 [CP],
   y hoy se ofrecen pecheras en la de tenis. El motor ya guarda la duración en cada cancha; lo limita el panel.

## 3. Qué falta

Todo es de `canchas`; la columna «Sub» dice en qué deporte pesa más. Fuentes: [CY] [canchaya.ar](https://canchaya.ar/),
[SP] [Sportia](https://sportia.jle.com.ar/), [IN] [Ingresar](https://www.ingresar.app/blog/sistema-de-reservas-de-canchas-lo-que-tiene-que-hacer-solo),
[CA] [Canchero](https://www.canchero.com.ar/sistema-padel), [VO] [Voleazo](https://voleazo.com/), [UB] [Ubitec](https://ubitec.co/software-para-canchas-argentina),
[PT] [Playtomic](https://playtomic.com/pricing), [ATC] [folleto de ATC](https://www.cancilleria.gob.ar/userfiles/ut/2025-05_-_one_pager_atc.pdf).

| Función | Sub | Por qué importa | Quién la tiene | Dato nuevo | ¿Con la API de hoy? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| **Turnos fijos semanales**, con pausa de una fecha y baja | Todos | Es el piso de ingresos y lo que todos los locales ofrecen | CY, SP, IN, CA, VO, UB | La serie: cancha, día, hora, titular, desde/hasta, precio, fechas salteadas | No: solo reservas sueltas, y repetir a mano | Medio | **Imprescindible** |
| **Plazo de seña corto** (15 min, 1 h, 3 h) | Todos | Libera el turno de esta noche si no pagan | IN (15 min) | Minutos de plazo por negocio | No: 48 h fijas en código | Chico | **Imprescindible** |
| **No vino**, con contador y seña obligatoria al reincidente | Todos | El turno de las 21 vacío no se recupera | CY, SP, IN | Regla: cuántas faltas y qué pasa | Marcarlo sí; la regla, extendiendo la de Turnos | Chico | **Imprescindible** |
| **Mover un turno** desde el panel y desde el sitio | Todos | Cambiar de hora no debería ser cancelar y perder la seña | IN | Ninguno | Sí | Chico | **Imprescindible** |
| **Bloquear unas horas** (y repetir cada semana) | Todos | Riego, escuelita, arreglo: hoy se pierde el día entero | IN bloquea horarios | Ninguno; la repetición, como la serie | Sí, arreglando la lectura | Chico | **Imprescindible** |
| **Duración, paso y extras por cancha** | Pádel y tenis | Un complejo mixto no puede vender pádel de 90 y fútbol de 60 | CA (1 h, 1:30 h) | Duración y extras elegidos en cada cancha | Sí, el motor ya los guarda por cancha | Chico | **Imprescindible** |
| **Suspender por lluvia:** elegir canchas y horas, avisar y mover o guardar la seña | Fútbol y tenis descubiertos | Son 10 llamados en una hora, y es donde se pelea la seña | IN; no figura en CY, SP, CA ni VO | Techada sí/no; reserva «a reprogramar» con vencimiento; saldo a favor | En parte: el bloqueo cuenta afectadas y no hace nada con ellas | Medio | **Útil, muy alta** |
| **Buscar por deporte y hora**, no por cancha | Mixtos | El jugador piensa «pádel a las 21» | ATC (en su app) | Deporte de cada cancha (hoy es texto libre) | En parte: se piden los horarios por cancha | Chico | Útil |
| **Jugadores y quién pagó** en la ficha del turno | Todos | Se cobra en partes y nadie sabe quién falta | CY divide el cobro (sin detalle) | Lista de jugadores: nombre, parte, pagó, medio | Los pagos parciales sí; por persona no | Medio | Útil |
| **Cantina:** cargar consumos al turno y stock | Todos | Plata de todas las noches que hoy no se ve | CY, CA, ATC | Productos, consumo por turno, stock | No: los extras se fijan al reservar. No hay módulo POS (`platform/modulos-negocio.ts`) | Medio sin stock; grande con stock | Útil |
| **Caja del día** por medio de pago | Todos | Cerrar la noche sin cuaderno | CY, SP, CA, ATC | Cada pago con su fecha y medio, gastos, apertura y cierre | No: la reserva guarda un total y **un** solo medio | Medio | Útil |
| **Clases y escuelita:** cupo, profe, cuota y asistencia | Pádel, tenis; escuelita en fútbol | Llena la tarde, el horario muerto | SP (con cupo), CA (sin detalle), PT | Actividad, profe, alumnos, cuota y **la cancha que ocupa** | No: `CLASE` es otro recurso y no tapa la cancha | Grande | Útil |
| **Torneos:** inscripción, fixture, tabla | Fútbol; americanos en pádel | Llena fines de semana y trae equipos | CY, SP, VO, UB, CA | Torneo, equipos, partidos, resultados, inscripción paga | No, solo bloquear el día | Grande | Después |
| **«Falta 1»** con link | Pádel, fútbol | Salva el turno del grupo incompleto | ATC, SP | Cupos abiertos y anotados | No | Medio, sobre jugadores | Después |
| **Pago online por jugador** | Pádel | El organizador no adelanta todo | Playtomic (estudio de noviembre) | Un cobro por persona y qué pasa si uno no paga | No | Grande | Después |
| **Avisame si se libera** | Todos | Revende lo que cancelan a último momento | [CanchaManager](https://www.canchamanager.com/) según el buscador, no confirmado | Lista de espera por hora | No: la de hoy es para clases | Medio | Después |
| **Dos tramos de horario y cierre después de las 24** | Todos | Hay quien corta a la siesta o cierra a la 1 | No confirmado | Ninguno para los tramos | Dos tramos sí; pasar las 24 no (`dominio/horario.ts:29`) | Chico / medio | Útil |
| **Luz según la hora** (incluida o con recargo automático) | Descubiertas | Hoy es opcional: de noche se puede reservar sin luz | CA prende luces, no cobra | Desde qué hora | Con un ajuste de franja, en % | Chico | Útil |

También falta para todo el módulo, no solo acá: recordatorio por WhatsApp y acceso de empleados (en un complejo la noche la atiende un encargado).

## 4. Módulos propios

**Deberían aparecer solo en canchas:**

| Módulo | Cómo se prende | Dónde va |
|---|---|---|
| **Turnos fijos** | De fábrica | Grupo Hoy, debajo de Reservas; marca propia en la agenda |
| **Lluvia** («Suspender por clima») | Solo si hay alguna cancha descubierta | Botón en la agenda, no una sección |
| **Jugadores** (quiénes son y quién pagó; después «Falta 1») | De fábrica, plegado en la ficha | Dentro del turno y de «Mi reserva» |
| **Cantina** | Lo prende el dueño | Grupo Hoy, más el botón «Agregar consumo» en el turno |
| **Clases y escuelita** | Lo prende el dueño | Grupo Canchas |
| **Torneos** | Lo prende el dueño, más adelante | Grupo Canchas |

**Se comparten con todo lo que se alquila por hora** (ensayo, boxes, estudios): plazo de seña corto, no vino, mover turno,
bloqueo por horas, duración por unidad y caja. Turnos fijos también le sirve a ensayo y a boxes [CP]: conviene
hacerlo en el motor y dejar que cada subrubro lo llame a su manera («banda fija», «consultorio fijo»). Lluvia, Torneos y
Jugadores no: son solo de acá.

**Lo que sobra o hay que cambiar:**
- **Calendarios (.ics):** esconder también en la demo; en el real ya no está.
- **Días bloqueados:** pasa a «Bloqueos» (horas y días), y los motivos rápidos quedan en Mantenimiento, Torneo, Feriado, Uso propio.
- **Qué hay libre:** repite en parte la agenda del día; en canchas puede ser un botón «Copiar horarios libres» para pegar en WhatsApp.
- **Extras:** se queda para lo que se elige antes (paletas, pecheras). «Iluminación» sale de los extras de fábrica y las bebidas van a Cantina.
- Nada más sobra: propiedades, temporadas, Airbnb, paquetes y eventos ya no aparecen en este modo.

## 5. Diferencias dentro del subrubro
Alcanza **un mismo conjunto**, con módulos que se prenden según las canchas cargadas. No hace falta partir `canchas` en tres.

| | Fútbol 5 | Pádel | Tenis |
|---|---|---|---|
| Turno típico [CP] | 60 min | 90 min | 60 min o más |
| Pesa más | Fijos, cantina, torneos | Jugadores, fijos, clases, americanos | Clases y lluvia |
| Lluvia | Descubiertas | Descubiertas; muchas son techadas | Casi siempre; el polvo de ladrillo tarda en secar |
| Extras | Pecheras, pelota | Paletas, pelotas | Raquetas, pelotas |

**El dato que ordena todo:** cada cancha tiene que decir **deporte** (fútbol 5, fútbol 7, pádel, tenis, otro) y **techada sí/no**, en
lugar de escribirlo en «Detalle». Con eso el panel sabe si mostrar Lluvia, qué duración proponer y qué filtro poner en el sitio.

## 6. Las tres que haría primero

**Antes, los arreglos chicos** (una tanda, casi sin tocar el motor): plazo de seña corto, «No vino», mover turno, bloqueo por horas y
deporte, techo y duración por cancha. Sin el plazo corto, abrir la agenda al público es riesgoso: cualquiera tapa la noche gratis.

**1. Turnos fijos.** Es lo primero que pide un complejo y lo tienen seis de los sistemas mirados: sin esto no se cambia de cuaderno.
- *En pantalla:* al agendar, un interruptor «Se repite todas las semanas» y desde cuándo. En la agenda el fijo lleva un ícono de repetir.
  La sección lista «Martes 21 h · Cancha 1 · Los de Nico · próximo: 5 ene» con **Saltear una fecha**, **Pausar** y **Dar de baja**.
- *Cómo:* una tabla de series que va creando reservas reales unas 8 semanas adelante, con el disparo que ya corre. Así la base sigue
  impidiendo pisarse. Si una fecha está ocupada, la saltea y avisa (como hace Ingresar).
- *Ojo:* las reservas ya creadas guardan su precio. Cuando el dueño aumenta, hay que ofrecerle actualizar los fijos que vienen.

**2. Suspender por lluvia.** Es el diferencial: de los locales leídos solo lo cuenta Ingresar, y le ahorra al dueño su peor hora.
- *En pantalla:* botón «Llueve» en la agenda. Vienen marcadas las descubiertas, desde ahora hasta el cierre: «Afecta 7 turnos, $180.000
  en señas». Al confirmar, una lista con un botón de WhatsApp por grupo y el mensaje escrito.
- *Quien reservó* abre su enlace y elige otro horario; la seña pasa sola. Si no elige en el plazo del dueño, queda a favor o se devuelve.
- *Primera versión sin automatismos:* bloquear, listar los afectados, WhatsApp uno por uno y mover. No depende del clima ni de mensajes pagos.

**3. Jugadores y consumos en el turno.** Es donde se pierde plata cada noche, y prepara Cantina, Caja, «Falta 1» y el pago por persona.
- *En pantalla:* en la ficha del turno, «Cancha $52.000 · Cantina $18.400 · Falta $31.000», una fila por jugador con su parte y un toque
  para «Pagó» (efectivo o transferencia), y botones grandes para sumar gaseosa, agua o cerveza.
- *Quien reservó* comparte un link para que cada uno anote su nombre, sin cuenta ni app.
- *Necesita* que cada pago sea un renglón con fecha y medio: hoy la reserva guarda un total. De ahí sale la caja del día. Stock, después.

**Datos nuevos, resumidos:** serie de turno fijo · deporte y techo de la cancha · minutos de plazo de la seña · reserva «a reprogramar» y saldo a
favor · pagos por renglón · jugadores del turno · productos y consumos. Deporte y techo entran en el campo libre de la cancha; serie, pagos y
consumos piden tablas (migración).

## 7. Qué no haría
- **Buscador de canchas de varios complejos o app de jugadores:** es el negocio de ATC y de Playtomic; Órbita le da al dueño su propio sitio.
- **Suspender solo según el pronóstico:** se equivoca y cancela plata. Que decida el dueño con un toque.
- **Cámaras, molinete, luces automáticas:** CanchaYa y Canchero los ofrecen, pero son equipos, instalación y soporte.
- **Torneos completos ahora:** Voleazo vive solo de eso. Para empezar alcanza con bloquear horas con motivo «Torneo».
- **Escuelita hecha de cero:** Gimnasio ya tiene clases, alumnos y cuotas. Primero ver cómo una clase ocupa una cancha; hasta entonces, bloqueo que se repite.
- **Cobrar online a cada jugador ya:** si uno no paga hay que decidir quién responde. Primero la lista con lo que pagó cada uno.
- **Ranking y niveles:** piden muchos jugadores activos; en un solo complejo chico no arrancan.

## Sin confirmar
- Que **ATC** tenga turnos fijos: la lectura automática de su página repitió mi pregunta y no la tomé como prueba. Su folleto dice reservas, pagos, caja, stock, cumpleaños, torneos, clases y «Falta 1».
- Precios publicados al 27/12 para 2 o 3 canchas: Sportia $25.000 (hasta 2), Voleazo Pro $25.000 (hasta 4), Canchero $49.999, CanchaYa $50.000 (hasta 3).
- Que no nombren la lluvia no prueba que no la tengan: leí solo sus páginas públicas. ArenaPro y Devolea no se pudieron leer.
- Cuánto pesa cada cosa para un dueño real: conviene preguntarle a dos complejos (uno de fútbol, uno de pádel) antes de Cantina y Clases.
