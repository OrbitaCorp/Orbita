// El manual de Turnos que lee Orbi: lo que hace cada pantalla del panel y del
// sitio de reservas, con los nombres exactos de los botones (entre [[ ]]).
// Mismo vocabulario que el de Tienda (lib/manual), sin importar a Tienda. Lo
// junta el generador del artefacto (modules/orbi/manual/artefacto.ts) y viaja
// aparte de los temas de Tienda: Orbi todavía no lo usa en el panel (los
// módulos no usan Orbi, no se paga IA por ellos), pero queda escrito y al día.
//
// Regla del equipo (.claude/rules/modulos.md § 4): todo cambio de pantalla,
// botón, paso o sección de Turnos se corrige acá. El test
// __tests__/manual.test.ts falla si un [[botón]] no existe en el panel o en el
// sitio. Un botón cuyo texto se arma con un dato ("Marcar como pagado · $
// 12.000") va en **negrita**, no entre [[ ]]: el contrato no lo puede ver.
//
// Cómo se llama a quien viene depende del rubro (Clientes en una barbería,
// Pacientes en un consultorio): el manual dice "cliente o paciente". Describe
// el negocio real, no la demo: lo que todavía no guarda se dice como tal.
import type { ManualDeModulo } from '@/lib/manual/modulos'

export const MANUAL_TURNOS: ManualDeModulo = {
    modulo: 'turnos',
    nombre: 'Turnos',
    capitulos: [
        {
            id: 'panel', titulo: 'El panel de Turnos',
            resumen: 'Qué hay en cada sección, qué ve cada persona del equipo y qué todavía no guarda.',
            temas: [
                {
                    id: 'secciones', titulo: 'Las secciones del panel',
                    pista: 'dónde está cada cosa, el menú de la izquierda',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En la computadora, todo está en la barra de la izquierda, agrupado en **Hoy**, **Negocio** y **Reservas**, más Configuración y Avanzado.' },
                        { tipo: 'campos', items: [
                            { label: 'Resumen', texto: 'Cómo viene el día: los turnos, la ocupación, los huecos libres y lo que falta confirmar.' },
                            { label: 'Agenda', texto: 'Los turnos por día, semana o mes, con quién atiende cada uno. También la lista de espera.' },
                            { label: 'Clientes o Pacientes', texto: 'Cada persona que reservó, con sus visitas, lo que gastó y su historial.' },
                            { label: 'Servicios', texto: 'Lo que se ofrece, con su duración y su precio.' },
                            { label: 'Equipo', texto: 'Quién trabaja en el negocio, su agenda, su rol y cómo cobra.' },
                            { label: 'Espacios', texto: 'Solo en los negocios que agendan por sala, cabina o equipo (no por profesional): cada espacio es una columna de la agenda.' },
                            { label: 'Ganancias', texto: 'Lo facturado y cobrado, y la liquidación de cada persona del equipo.' },
                            { label: 'Facturas', texto: 'La factura electrónica de ARCA con el CUIT del negocio. Aparece solo si el servicio está habilitado.' },
                            { label: 'Reglas de reserva', texto: 'Cuándo se puede reservar, la confirmación, la seña y las cancelaciones.' },
                            { label: 'Recordatorios y mensajes', texto: 'El recordatorio automático, el WhatsApp del negocio y los mensajes para cada turno.' },
                            { label: 'Pagos', texto: 'Las señas que faltan cobrar, y el cobro online de la seña con Mercado Pago.' },
                            { label: 'Configuración', texto: 'Datos del negocio, Horarios, Apariencia, Dominio y Suscripción.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Arriba está el buscador de turnos y clientes, y la campanita con lo que necesita atención: turnos por confirmar y turnos nuevos.' },
                        { tipo: 'nota', variante: 'dato', texto: 'En Avanzado están Tarjeta de fidelidad, Regla para quien falta, Te toca volver y Catálogo online; según el rubro aparecen todas o algunas. La regla para quien falta va en todos los planes. Las demás, y Orbi contestando tu WhatsApp, son del paquete Avanzado, que se suma a cualquier plan desde Configuración → Suscripción (Centro y la prueba gratis ya lo traen). Vender paquetes de sesiones, cobrar abonos mensuales y poner precios por horario todavía no se puede.' },
                    ],
                },
                {
                    id: 'en-el-celular', titulo: 'El panel en el celular',
                    pista: 'usar el panel desde el teléfono, el botón más, dónde está la configuración en el celular, cerrar sesión, modo oscuro, cambiar de negocio',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En el celular el panel se usa como una app, con una barra abajo: **Resumen**, **Agenda**, el botón **+**, **Clientes** (o Pacientes) y **Más**. Quien no ve los clientes tiene ahí otra de sus secciones.' },
                        { tipo: 'campos', items: [
                            { label: 'El botón +', texto: 'Crea lo que elijas: un turno, un cliente, un servicio, un gasto, alguien del equipo o un espacio. Muestra solo lo que tu rol y tu plan permiten. Desde la Agenda, el turno arranca con el día que estás mirando.' },
                            { label: 'Más', texto: 'El buscador y todas las demás secciones: servicios, equipo, ganancias, reservas, configuración y Avanzado. También cambiar de espacio, el modo oscuro, ver tu página, ver el panel como alguien del equipo y cerrar sesión.' },
                            { label: 'Volver', texto: 'Con la flecha de arriba a la izquierda, o con el botón atrás del teléfono.' },
                        ] },
                        { tipo: 'nota', variante: 'dato', texto: 'En las pantallas de configuración la barra no está, para que el botón de guardar quede a mano. Con la flecha volvés a Más.' },
                    ],
                },
                {
                    id: 'primeros-pasos', titulo: 'Los primeros pasos',
                    pista: 'por dónde empiezo, recién creé mi negocio, tutorial, guía',
                    bloques: [
                        { tipo: 'parrafo', texto: 'La primera vez que el dueño entra al panel, una guía lo lleva de a un paso: revisar los **servicios y precios**, sumar al **equipo** (o cargar las **cabinas, consultorios o equipos**, según el rubro), elegir cómo se ve **su página** y agendar el **primer turno**. Quien eligió el plan Independiente no tiene el paso del equipo.' },
                        { tipo: 'parrafo', texto: 'Cada paso se abre desde el Resumen y, ya en su pantalla, una franja arriba dice qué tocar. **Más tarde** la calla por un día y **Ahora no** saltea ese paso. Al final muestra las secciones que más se usan, el link de reservas para copiar y cómo escribirle a Orbi por WhatsApp.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Aparece solo en un negocio nuevo, sin turnos ni clientes cargados. La ven el dueño y los administradores.' },
                    ],
                },
                {
                    id: 'tutoriales', titulo: 'El tutorial de cada sección',
                    pista: 'ver tutorial, cómo funciona esta pantalla, no entiendo una sección, volver a ver la explicación',
                    bloques: [
                        { tipo: 'parrafo', texto: 'La primera vez que entrás a una sección, un aviso te pregunta si querés ver cómo funciona. Si tocás [[Ver tutorial]], señala lo importante de la pantalla y lo explica en pocos pasos. Con [[Ahora no]] se cierra y no vuelve a preguntar.' },
                        { tipo: 'parrafo', texto: 'Los formularios también tienen el suyo: crear un servicio, dar un turno, agregar a alguien a tu lista, invitar al equipo o anotar un gasto.' },
                        { tipo: 'nota', variante: 'tip', texto: 'Para verlo de nuevo, tocá [[Ver tutorial]]: está arriba en cada sección, y en la cabecera de cada formulario.' },
                    ],
                },
                {
                    id: 'que-ve-cada-uno', titulo: 'Qué ve cada persona del equipo',
                    pista: 'permisos, por qué alguien no ve una sección, ver el panel como otro',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Cada persona ve solo lo que le permite su rol. El dueño ve todo. Alguien que solo atiende ve **Mi agenda**, sus clientes y **Mis ganancias**, y no ve los números de teléfono si su rol no lo permite.' },
                        { tipo: 'parrafo', texto: 'Para ver el panel como lo ve alguien, en Equipo tocá [[Ver su panel]] al lado de esa persona o de un rol. Arriba aparece una franja que dice como quién estás mirando, y [[Volver a mi panel]] te devuelve al tuyo.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Los roles y sus permisos se arman en Equipo → Roles y permisos.' },
                    ],
                },
                {
                    id: 'resumen', titulo: 'El Resumen del día',
                    pista: 'indicadores, ocupación, ingresos estimados, huecos libres para ofrecer',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Es la primera pantalla. Arriba dice cuántos turnos hay hoy y si alguno falta confirmar: tocándolo se abre para confirmarlo o mandarle un recordatorio.' },
                        { tipo: 'campos', items: [
                            { label: 'Turnos hoy', texto: 'Los turnos del día.' },
                            { label: 'Ocupación', texto: 'El tiempo tomado sobre el horario de atención de cada agenda.' },
                            { label: 'Ausencias', texto: 'Los que no vinieron.' },
                            { label: 'Ingresos estimados', texto: 'Lo que valen los turnos según el precio de cada servicio. Lo cobrado de verdad está en Ganancias.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Más abajo están los próximos turnos, los **huecos para ofrecer** (los ratos libres de acá al cierre en cada agenda) y la semana contra la pasada. [[Compartir]] arma un mensaje con esos huecos y el link de reservas para mandarlo por WhatsApp o copiarlo.' },
                        { tipo: 'nota', variante: 'dato', texto: 'El Resumen se actualiza solo cada dos minutos mientras está abierto, y al volver a la pestaña: así entra lo que se reservó desde el sitio. Si no pudo traer los números, tocá [[Reintentar]].' },
                    ],
                },
            ],
        },
        {
            id: 'agenda', titulo: 'Agenda',
            resumen: 'Los turnos del día, dar un turno, y qué hacer con cada uno.',
            temas: [
                {
                    id: 'ver-la-agenda', titulo: 'Ver la agenda',
                    pista: 'día, semana, mes, turnos de otro día, de otra persona',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Arriba elegís cómo verla: [[Día]], [[Semana]] o [[Mes]]. Las flechas pasan al anterior o al siguiente y [[Hoy]] vuelve al día de hoy. En el día, cada agenda (cada profesional o cada espacio) es una columna.' },
                        { tipo: 'parrafo', texto: 'Cada turno dice la hora, el cliente y el servicio, con el color de su estado. Tocalo para abrirlo. Los días y horarios cerrados se ven grisados, igual que los días especiales y las vacaciones cargados en Horarios.' },
                        { tipo: 'parrafo', texto: 'En la compu, el día, la semana y el mes se pueden ver de cuatro formas. La elegís en **Ver como**, en la barra de arriba: vale para las tres vistas y queda guardada. Si no entran los cuatro nombres se ven los íconos, y el nombre aparece al pasar el mouse. En todas, la agenda ocupa la pantalla entera.' },
                        { tipo: 'campos', items: [
                            { label: 'Columnas', texto: 'Las horas a la izquierda y una columna por agenda (en la semana, una por día). En el mes se llama **Calendario**. Es la que viene elegida. Un turno se arrastra a otra hora, a otro día o a otra persona, y tocar un horario libre da uno nuevo.' },
                            { label: 'Tablero', texto: 'Con quién está cada uno ahora y quién sigue, el día en una línea, lo que falta confirmar y los lugares libres. En el día, un turno se arrastra por la línea a otra hora o a otra persona. En la semana, una tarjeta por día, y se arrastra de un día a otro; en el mes, una por semana con cuántos turnos hay cada día.' },
                            { label: 'Libreta', texto: 'La mañana y la tarde en dos hojas, un renglón por turno, con **Confirmar** o **Atendido** al lado cuando corresponde. En la semana va día por día, y se arrastra de un día a otro; en el mes, un renglón por día.' },
                            { label: 'Por estado', texto: 'Los que faltan confirmar, los confirmados, a quién están atendiendo y los atendidos. Se pasa al estado que sigue con un toque o arrastrándolo a otra columna. Al arrastrar aparecen abajo **No vino** y **Cancelar el turno**, que pregunta antes.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Para resolver varios de una vez, **Confirmar los…** confirma juntos los que esperan (en Por estado y en el Tablero) y **Marcar atendidos los…** cierra los que ya pasaron (en Por estado). Antes de hacerlo te pregunta.' },
                        { tipo: 'parrafo', texto: 'Con la Agenda abierta, los turnos que entran desde tu página o desde WhatsApp aparecen solos (se fija cada dos minutos). Los que faltan confirmar de cualquier día están juntos en el botón **Por confirmar** de la barra, que dice cuántos son: al tocarlo se abre la lista al costado, con [[Confirmar]] al lado de cada uno.' },
                        { tipo: 'parrafo', texto: 'En la semana y en el mes, tocar un día del **Tablero** (o de la **Libreta** del mes) lo abre. Con más de una agenda, arriba elegís si ver a **Todos** o a uno.' },
                        { tipo: 'nota', variante: 'dato', texto: '**Ver como** está también en Clientes, Servicios, Equipo, Espacios y Ganancias. Cada persona elige la suya, y se recuerda en ese navegador. En el celular no aparece.' },
                        { tipo: 'nota', variante: 'tip', texto: 'En el día y en la semana, tocar un horario libre abre el turno nuevo con el día, la hora y la agenda ya elegidos. Y un turno se puede arrastrar para moverlo.' },
                    ],
                },
                {
                    id: 'dar-un-turno', titulo: 'Dar un turno a mano',
                    pista: 'agendar, reservar por alguien que llamó o escribió, cliente nuevo',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí el turno nuevo', texto: 'Tocá [[Nuevo turno]] (en la Agenda o en el Resumen; en el celular, el **+** de abajo y después **Turno**), o un horario libre de la agenda, en la vista del día o de la semana.' },
                            { titulo: 'Elegí para quién es', texto: 'Escribí el nombre o el teléfono para buscarlo en tu lista. Si viene por primera vez, tocá **Agregar a "…"** y cargá su nombre, su teléfono y, si querés, su email: se suma a tu lista.' },
                            { titulo: 'Elegí el servicio, el día y el horario', texto: 'El formulario abre en el primer día con lugar, y solo muestra los horarios en que entra ese servicio entero. Si hay más de una agenda, elegí también con quién o dónde.' },
                            { titulo: 'Sumá una nota, si hace falta', texto: 'Tocá [[Agregar una nota]]. Es opcional, y solo la ve tu equipo. Después se cambia desde el turno.' },
                            { titulo: 'Agendalo', texto: 'Tocá [[Agendar turno]]. El turno aparece en la agenda, ya confirmado.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Si alguien vino sin turno, tocá [[Ya vino, sin turno]] debajo de los horarios: elegís a qué hora fue, hoy o hasta seis días atrás, y [[Anotar que vino]]. Queda atendido y se abre para que le cobres.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Quien atiende con un rol que solo ve su agenda da turnos solo en la suya.' },
                    ],
                },
                {
                    id: 'estados', titulo: 'Los estados de un turno',
                    pista: 'pendiente, por confirmar, confirmado, atendido, ausente, cancelado',
                    bloques: [
                        { tipo: 'campos', items: [
                            { label: 'Pendiente', texto: 'Reservó, pero el negocio todavía no lo aceptó. Pasa cuando en Reglas de reserva la confirmación es "La reviso yo".' },
                            { label: 'Confirmado', texto: 'El turno está en pie.' },
                            { label: 'Atendido', texto: 'Vino y se lo atendió: cuenta para lo facturado.' },
                            { label: 'Ausente', texto: 'No vino.' },
                            { label: 'Cancelado', texto: 'Se canceló: el horario quedó libre.' },
                        ] },
                    ],
                },
                {
                    id: 'que-hacer-con-un-turno', titulo: 'Confirmar, atender o marcar ausente',
                    pista: 'aceptar un turno, cerrar el turno, no vino',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Al abrir un turno, abajo están las acciones. Cambian según el momento:' },
                        { tipo: 'campos', items: [
                            { label: 'Confirmar turno', texto: 'Aparece mientras está pendiente y todavía no pasó. [[Confirmar turno]] lo acepta y le avisa por email, si dejó uno.' },
                            { label: 'Marcar atendido', texto: 'Aparece cuando el turno ya empezó. [[Marcar atendido]] lo pasa a atendido.' },
                            { label: 'Ausente', texto: 'También desde que empezó. [[Ausente]] lo marca como que no vino y el horario vuelve a quedar libre.' },
                            { label: 'Mandar recordatorio', texto: 'En un turno confirmado que todavía no llegó, [[Mandar recordatorio]] abre el mensaje de WhatsApp armado (ver Recordatorios y mensajes).' },
                        ] },
                        { tipo: 'parrafo', texto: 'Si marcaste mal, abrí el turno y tocá **Deshacer «Atendido»** o **Deshacer «Ausente»**: vuelve a estar confirmado. Uno ya facturado no se deshace, y un ausente tampoco si en su lugar ya hay otro turno.' },
                        { tipo: 'parrafo', texto: 'Cuando el turno ya está atendido, ausente o cancelado, el botón de abajo es [[Agendar otro turno]], con la misma persona ya elegida.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Más abajo están los datos del cliente. **Historial** se abre al tocarlo: cuándo se reservó, se confirmó, se movió o se canceló, y quién lo hizo.' },
                    ],
                },
                {
                    id: 'mover-o-cancelar', titulo: 'Mover o cancelar un turno',
                    pista: 'reprogramar, cambiar el horario, cambiar de día, arrastrar, pasar a otra persona',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Lo más rápido es arrastrarlo en la Agenda: en el día, a otra hora o a la columna de otra persona o espacio; en la semana, a otra hora o a otro día; en el mes, a otro día. En el celular, mantené el dedo apretado sobre el turno y después movelo. Al soltarlo, confirmá con [[Mover turno]].' },
                        { tipo: 'parrafo', texto: 'También se mueve desde el turno:' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí el turno', texto: 'Desde la Agenda, el Resumen o la ficha del cliente.' },
                            { titulo: 'Tocá Mover', texto: 'Tocá [[Mover]]. Aparecen los días y los horarios libres en que entra el turno entero. Si hay más de una agenda, arriba elegís con quién. [[Más días]] muestra hasta dos meses.' },
                            { titulo: 'Elegí día y horario', texto: 'El botón de abajo dice adónde va (por ejemplo, **Mover a mañana, a las 10:30**). Tocalo para moverlo. [[Dejarlo como está]] vuelve sin cambiar nada.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Para cancelarlo, tocá [[Cancelar turno]] y confirmá con [[Sí, cancelar]]. Arriba dice si a la persona le llega el aviso por email o si tenés que avisarle vos. [[Volver]] lo deja como estaba.' },
                        { tipo: 'parrafo', texto: 'Si ya había pagado algo, elegís qué pasa con esa plata: [[Cancelar y devolver]] o [[Cancelar sin devolver]]. El email que le llega dice lo mismo. La devolución la hacés vos.' },
                        { tipo: 'nota', variante: 'aviso', texto: 'Cancelar no se deshace: el horario queda libre para otra persona. Si fue un error, hay que darle el turno de nuevo.' },
                    ],
                },
                {
                    id: 'cambiar-el-servicio', titulo: 'Cambiar el servicio de un turno',
                    pista: 'reservó corte y quiere corte y barba, agregar algo al turno, otro servicio',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Abrí el turno y tocá [[Cambiar el servicio]]. Elegí el nuevo y confirmá con [[Cambiar servicio]]: el turno sigue a la misma hora, con el precio y la duración del servicio nuevo.' },
                        { tipo: 'parrafo', texto: 'Si el nuevo dura más y se pisa con el turno que sigue, o termina después del cierre, no se puede elegir. Primero mové uno de los dos.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Si ya había pagado la seña, no se le pide más. Si tiene una membresía o le toca el premio de la tarjeta, se vuelve a calcular con el servicio nuevo.' },
                        { tipo: 'nota', variante: 'aviso', texto: 'Hacelo antes de marcarlo **Atendido**: después ya no se puede cambiar.' },
                    ],
                },
                {
                    id: 'precio-de-un-turno', titulo: 'Hacerle un descuento a un turno',
                    pista: 'cambiar el precio de un turno, descuento, cobrarle menos, cobrarle más',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Abrí el turno y tocá [[Cambiar el precio]]. Escribí el nuevo, o tocá un descuento (10, 20 o 50% menos), y [[Guardar el precio]]. Cambia solo ese turno: el servicio sigue igual.' },
                        { tipo: 'nota', variante: 'dato', texto: 'No puede quedar por debajo de lo que ya pagó, y uno facturado no se cambia. Lo puede hacer quien maneja los precios de los servicios.' },
                    ],
                },
                {
                    id: 'sena-de-un-turno', titulo: 'Cobrar un turno o su seña',
                    pista: 'me pagó, cobrar, efectivo, transferencia, tarjeta, me pagó la seña, seña pendiente, cargué mal un cobro',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí el turno', texto: 'Dice cuánto pagó y cuánto falta. Tocá **Cobrar $…** o, si el negocio pide seña, **Registrar la seña de $…**.' },
                            { titulo: 'Elegí cómo pagó', texto: 'Viene puesto lo que falta: si te pagó una parte, cambiá el monto. Elegí efectivo, transferencia, tarjeta, Mercado Pago u otro.' },
                            { titulo: 'Guardalo', texto: 'Tocá [[Registrar cobro]]. Suma a lo cobrado en Ganancias.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Los cobros quedan listados en el turno. Si cargaste uno mal, [[Deshacer]] lo saca y lo cargás de nuevo. Los que entraron por Mercado Pago online no se deshacen desde acá.' },
                        { tipo: 'parrafo', texto: 'Las señas que faltan están todas juntas en Pagos, con [[Registrar]] al lado.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Si prendiste el cobro online en Pagos, la seña que pagan con Mercado Pago se registra sola. Si no, se coordina con cada persona.' },
                    ],
                },
                {
                    id: 'cerrar-un-rato', titulo: 'Cerrar un rato la agenda',
                    pista: 'salgo antes, vacaciones de un empleado, bloquear un horario, me voy al médico, día libre de una persona',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrilo', texto: 'En la Agenda, tocá [[Cerrar un rato]].' },
                            { titulo: 'Elegí de quién y cuándo', texto: 'A **Todos** o a una sola persona o espacio, desde qué día hasta cuál, y si son **Unas horas** o **Todo el día**.' },
                            { titulo: 'Guardalo', texto: 'Tocá [[Cerrar ese horario]]. Deja de poder reservarse en el momento.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Los turnos que ya estaban dados ahí no se cancelan: el panel te dice cuántos quedaron, para que los muevas o los canceles.' },
                        { tipo: 'parrafo', texto: 'Abajo, en esa misma ventana, está lo que ya cerraste. [[Abrir]] lo vuelve a ofrecer.' },
                    ],
                },
                {
                    id: 'lista-de-espera', titulo: 'La lista de espera',
                    pista: 'alguien espera un lugar, darle el lugar',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Cuando alguien espera un lugar, en la barra de la Agenda aparece el botón **Lista de espera**, con cuántos son. Al tocarlo ves a cada uno, con el día y el horario que busca.' },
                        { tipo: 'parrafo', texto: 'Si se libera exactamente ese horario (mismo inicio y mismo fin), **el lugar pasa solo** al primero que esperaba. Si se libera otro rato en que entra, tocá [[Darle el lugar]]: el panel mira si entra y le da el turno. El aviso dice si le llegó el email o si tenés que avisarle vos.' },
                        { tipo: 'parrafo', texto: '[[Quitar]] lo saca de la lista.' },
                    ],
                },
            ],
        },
        {
            id: 'clientes', titulo: 'Clientes o pacientes',
            resumen: 'La lista de quienes reservaron, su ficha y su historial, y unir fichas de la misma persona.',
            temas: [
                {
                    id: 'lista-de-clientes', titulo: 'La lista de clientes',
                    pista: 'buscar a alguien, frecuentes, nuevos, cuánto gastó',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Están todas las personas que alguna vez reservaron, con sus visitas, su última visita y lo que gastaron. Se buscan por nombre o teléfono, y el filtro separa **Frecuentes** y **Nuevos**.' },
                        { tipo: 'parrafo', texto: 'En renglones van agrupadas: quienes vienen hoy, quienes hace más de un mes que no vienen, y las demás. En **Ver como** se cambia a tarjetas (**Tablero**) o a una lista por orden alfabético (**Libreta**).' },
                        { tipo: 'parrafo', texto: 'Tocá a alguien para abrir su ficha: su próximo turno, su historial completo (también los turnos de hace años), las veces que faltó, y los botones [[WhatsApp]] y [[Agendar turno]].' },
                        { tipo: 'nota', variante: 'dato', texto: 'Una persona se reconoce por su teléfono o, si no lo dejó, por su email: si reserva siempre con el mismo, todo queda en una sola ficha.' },
                        { tipo: 'nota', variante: 'aviso', texto: '[[Agregar]] suma a alguien aunque todavía no tenga turno. Dos personas con el mismo nombre se distinguen por su teléfono o su email.' },
                        { tipo: 'parrafo', texto: 'Para corregir su nombre, su teléfono o su email, abrí su ficha y tocá [[Editar sus datos]]: también se corrigen en sus turnos. Si esa persona tiene cuenta en tu página, su email se cambia desde esa cuenta.' },
                    ],
                },
                {
                    id: 'unir-fichas', titulo: 'Unir dos fichas de la misma persona',
                    pista: 'cliente repetido, reservó con dos teléfonos, separar fichas',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Si la misma persona reservó con dos teléfonos, o una vez con el email y otra con el teléfono, aparece dos veces. Se juntan así:' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí la ficha que querés que quede', texto: 'Desde Clientes.' },
                            { titulo: 'Tocá Unir con otra ficha', texto: 'Tocá [[Unir con otra ficha]] y buscá la otra por nombre o teléfono.' },
                            { titulo: 'Confirmá', texto: 'Elegila y tocá [[Unir]]. La otra deja de aparecer en la lista: sus visitas, sus ausencias, lo gastado y su historial pasan a la ficha abierta.' },
                        ] },
                        { tipo: 'parrafo', texto: 'La ficha muestra abajo las **Fichas unidas**. [[Separar]] deja cada una como estaba.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Solo lo puede hacer quien ve todos los clientes y puede dar turnos.' },
                    ],
                },
            ],
        },
        {
            id: 'servicios', titulo: 'Servicios',
            resumen: 'Lo que se ofrece: crearlo, cambiarlo, pausarlo o borrarlo.',
            temas: [
                {
                    id: 'crear-servicio', titulo: 'Crear o cambiar un servicio',
                    pista: 'agregar un servicio, cambiar el precio, la duración',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí el formulario', texto: 'Tocá [[Nuevo servicio]], o [[Editar]] en uno que ya existe.' },
                            { titulo: 'Completá', texto: 'El nombre (así lo ven tus clientes al reservar), la duración y el precio. Si está incluido en un abono o no se cobra, dejá el precio en 0.' },
                            { titulo: 'Decí quién lo hace', texto: 'Si son varios, marcá en **Quién lo hace** (o **Dónde se hace**) solo a quienes hacen ese servicio. Al reservar no se ofrece con los demás.' },
                            { titulo: 'Elegí quién lo reserva', texto: '**Se reserva online** lo muestra en tu página de reservas; **Solo lo agendás vos** lo deja solo para dar desde el panel.' },
                            { titulo: 'Guardalo', texto: 'Tocá [[Crear servicio]] o [[Guardar cambios]].' },
                        ] },
                    ],
                },
                {
                    id: 'cambiar-precios', titulo: 'Subir varios precios juntos',
                    pista: 'aumentar los precios, porcentaje, inflación, actualizar la lista',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Servicios, tocá [[Cambiar precios]] y poné el porcentaje. Cada servicio muestra cómo queda, redondeado; destildá los que no quieras tocar y confirmá con [[Guardar los precios]].' },
                        { tipo: 'nota', variante: 'dato', texto: 'Los turnos que ya estaban dados quedan con el precio que tenían.' },
                    ],
                },
                {
                    id: 'pausar-servicio', titulo: 'Pausar o borrar un servicio',
                    pista: 'dejar de ofrecer un servicio por un tiempo, eliminarlo',
                    bloques: [
                        { tipo: 'parrafo', texto: '[[Pausar]] lo saca de la página de reservas sin perderlo, y [[Reanudar]] lo vuelve a ofrecer. [[Eliminar servicio]] (dentro de Editar) lo borra.' },
                        { tipo: 'nota', variante: 'aviso', texto: 'El único servicio activo no se puede pausar: sin él no habría nada para reservar. Creá otro antes.' },
                    ],
                },
            ],
        },
        {
            id: 'equipo', titulo: 'Equipo y espacios',
            resumen: 'Quién trabaja, su agenda y su rol; los espacios donde se atiende.',
            temas: [
                {
                    id: 'sumar-persona', titulo: 'Sumar a alguien al equipo',
                    pista: 'agregar un profesional, un empleado, invitar',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí el formulario', texto: 'En Equipo, tocá [[Invitar miembro]].' },
                            { titulo: 'Completá sus datos', texto: 'Nombre completo y email.' },
                            { titulo: 'Elegí su rol', texto: 'De eso depende qué ve cuando entra al panel; abajo dice para qué es. Si su rol atiende turnos, entra con su agenda, en los días y el horario del negocio.' },
                            { titulo: 'Invitalo', texto: 'Tocá [[Enviar invitación]]. Le llega un email con el acceso y una contraseña temporal, que también podés copiar. Su agenda aparece como una columna más.' },
                            { titulo: 'Ajustá su agenda y cómo cobra', texto: 'Desde la pantalla que sigue, [[Agenda y pago]] abre su ficha: sus días y su horario, dónde atiende y cómo cobra (comisión, sueldo fijo, sueldo más comisión o alquiler, y cada cuánto se le liquida, que es lo que usa Ganancias). Guardalo con [[Guardar cambios]], o tocá [[Listo]] para dejarlo como entró.' },
                        ] },
                        { tipo: 'nota', variante: 'aviso', texto: 'Entra al panel con su usuario y ve solo lo que su rol le permite. Si cambiás su rol o lo sacás del equipo, su cuenta cambia también. El email con el que entra no se cambia desde su ficha. Las invitaciones las manda el dueño del negocio.' },
                        { tipo: 'nota', variante: 'dato', texto: 'El equipo es de los planes Equipo y Centro. En Independiente, que es para quien atiende solo, esta pantalla muestra tu ficha y [[Ver planes]] para pasarte.' },
                        { tipo: 'parrafo', texto: 'Para cambiar sus datos, tocá [[Editar]]. [[Sacar del equipo]] lo quita y borra su agenda. Si tiene turnos por delante, primero hay que pasárselos a otra persona: en su ficha, **Pasar a…** los mueve todos juntos, a la misma hora. La única persona que atiende no se puede sacar.' },
                    ],
                },
                {
                    id: 'roles', titulo: 'Roles y permisos',
                    pista: 'qué puede ver o hacer cada uno, crear un rol',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Equipo, [[Roles y permisos]] lista los roles: para qué es cada uno y quién lo tiene. Un rol se edita y vale para todos los que lo tienen.' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Creá el rol', texto: 'Tocá [[Crear un rol]], ponele un nombre y, si querés, para qué es.' },
                            { titulo: 'Elegí desde dónde empezar', texto: 'De cero (solo ve su agenda) o copiando uno que ya existe.' },
                            { titulo: 'Prendé lo que puede', texto: 'Cada permiso dice si no lo ve, si ve solo lo suyo o si ve todo.' },
                            { titulo: 'Guardalo', texto: 'Tocá [[Crear rol]]. Ya se lo podés dar a alguien.' },
                        ] },
                        { tipo: 'nota', variante: 'dato', texto: 'Los roles son de los planes Equipo y Centro.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Quien maneja el equipo sin ser el dueño solo puede dar permisos que su propio rol tiene.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Un rol no se puede eliminar mientras alguien lo tenga: primero pasá a esas personas a otro.' },
                    ],
                },
                {
                    id: 'espacios', titulo: 'Espacios: salas, cabinas o equipos',
                    pista: 'agregar una cabina, un consultorio, una sala',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Está en los negocios que agendan por espacio. Cada espacio tiene su columna en la agenda. [[Agregar]] suma uno (con su nombre y un tipo que se muestra debajo), [[Editar]] lo cambia y [[Eliminar]] lo borra.' },
                        { tipo: 'nota', variante: 'dato', texto: 'La agenda necesita al menos un espacio: el último no se puede eliminar.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Cada espacio cuenta como una agenda del plan: 1 en Independiente, hasta 5 en Equipo y hasta 15 en Centro. Al llegar al tope aparece [[Ver planes]].' },
                    ],
                },
            ],
        },
        {
            id: 'ganancias', titulo: 'Ganancias',
            resumen: 'Lo facturado y lo cobrado, cuánto le toca a cada persona del equipo, los gastos y las métricas.',
            temas: [
                {
                    id: 'ver-ganancias', titulo: 'Ver lo facturado y lo cobrado',
                    pista: 'cuánto ganó el negocio, cuánto se le debe a cada uno',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Arriba elegís el período: **Hoy**, **Esta semana**, **Este mes** o **Mes pasado**.' },
                        { tipo: 'campos', items: [
                            { label: 'Facturado', texto: 'Lo que valen los turnos atendidos.' },
                            { label: 'Cobrado', texto: 'Lo que se registró como pagado en esos turnos, también las señas.' },
                            { label: 'Para el equipo', texto: 'Lo que le corresponde a cada persona según cómo cobra.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Debajo, una fila por persona: cómo cobra, sus turnos, lo que facturó, lo que le corresponde y si está al día o tiene algo pendiente (a quien nunca le registraste un pago se le cuenta desde que empezó). Tocala para ver su liquidación.' },
                        { tipo: 'parrafo', texto: 'En **Ver como**, **Tablero** muestra lo facturado con su gráfico y una tarjeta por persona, y **Libreta** pone de un lado lo que entró y del otro lo que es del equipo. La forma que elijas vale también para los gastos y las métricas.' },
                        { tipo: 'parrafo', texto: 'Quien todavía no tiene cargado cómo cobra figura **Sin definir**: no se le liquida nada hasta que lo cargues. Lo cargás desde su liquidación, con [[Definir cómo cobra]], o desde Equipo.' },
                        { tipo: 'nota', variante: 'dato', texto: 'En el plan Independiente no hay con quién repartir: ves lo facturado, lo cobrado, el promedio por turno y la lista de lo que atendiste.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Lo cobrado es lo registrado en Órbita: lo que se cobró en el local y no se marcó no aparece.' },
                    ],
                },
                {
                    id: 'liquidar', titulo: 'Pagarle a alguien del equipo',
                    pista: 'liquidar, marcar como pagado, deshacer un pago, alquiler',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí su liquidación', texto: 'Tocá a la persona en Ganancias. Se ve la cuenta renglón por renglón y los turnos que la componen.' },
                            { titulo: 'Registrá el pago', texto: 'Tocá **Marcar como pagado · $…**. Queda al día hasta hoy y lo pendiente vuelve a cero.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Si le diste adelantos, se restan solos: la liquidación muestra cuánto le corresponde, cuánto ya le adelantaste y lo que queda por pagarle. Un adelanto que no entra entero queda para la próxima.' },
                        { tipo: 'parrafo', texto: 'Si la persona alquila el lugar, es al revés: ella le paga al negocio, y el botón es **Registrar cobro · $…**.' },
                        { tipo: 'parrafo', texto: 'Abajo de la liquidación está la lista de pagos hechos, del más nuevo al más viejo. Si el último se registró por error, [[Deshacer]] lo borra y lo que cubría vuelve a figurar como pendiente. Solo se puede deshacer el último.' },
                        { tipo: 'parrafo', texto: '[[Cambiar cómo cobra]] cambia su forma de pago, y [[Avisarle]] arma un mensaje con su liquidación para mandarle por WhatsApp.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Quien solo ve lo suyo ve **Mis ganancias**: su liquidación, sus pagos y sus adelantos, sin poder registrar ni deshacer pagos.' },
                    ],
                },
                {
                    id: 'gastos-y-adelantos', titulo: 'Anotar gastos y adelantos',
                    pista: 'alquiler, insumos, luz, vale, adelanto de sueldo, cuánto queda limpio, gastos del barbero',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Ganancias, la parte **Gastos** junta lo que sale: tocá para anotar uno, con su monto, la fecha y en qué fue. Arriba ves lo que queda de verdad: lo del negocio menos los gastos.' },
                        { tipo: 'parrafo', texto: 'Con equipo podés elegir **Gasto del negocio** o **Adelanto**. El adelanto es para una persona y se descuenta solo de su próximo pago.' },
                        { tipo: 'parrafo', texto: 'Cada persona del equipo, desde su cuenta, anota sus propios gastos (herramientas, viajes, monotributo) y ve cuánto le queda limpio. Eso es solo suyo: no se resta de lo que gana el negocio.' },
                        { tipo: 'nota', variante: 'aviso', texto: 'Un adelanto que ya se descontó en un pago no se puede borrar. Si estuvo mal, primero hay que deshacer ese pago.' },
                    ],
                },
                {
                    id: 'metricas', titulo: 'Métricas del negocio y de cada persona',
                    pista: 'ocupación, promedio por turno, clientes que vuelven, ausencias, servicio más pedido, comparar el equipo',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Ganancias, la parte **Métricas** muestra cómo viene el período y lo compara con la misma cantidad de días del anterior.' },
                        { tipo: 'campos', items: [
                            { label: 'Promedio por turno', texto: 'Lo facturado dividido por los turnos atendidos.' },
                            { label: 'Ocupación', texto: 'Qué parte del horario de atención estuvo tomada.' },
                            { label: 'Clientes que vuelven', texto: 'De los que vinieron en el período, cuántos ya habían venido o vinieron más de una vez.' },
                            { label: 'Ausencias', texto: 'Los que no vinieron, y qué parte son de los turnos que tenían que venir.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Debajo están lo facturado por día y lo que más se pide. El dueño elige **De quién** ver los números y compara al equipo lado a lado; quien solo ve lo suyo ve los propios.' },
                    ],
                },
                {
                    id: 'activar-facturas', titulo: 'Activar la factura electrónica (ARCA)',
                    pista: 'facturar, AFIP, ARCA, CAE, punto de venta, monotributo, delegar, IVA',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Facturas activás la factura electrónica: facturas A, B o C con tu CUIT, sin entrar a la página de ARCA. Es opcional y la sección aparece solo cuando el servicio está habilitado: si no la ves, todavía no está disponible.' },
                        { tipo: 'lista', items: [
                            'Tocá [[Quiero facturar]].',
                            'En ARCA, creá un punto de venta para web services (con clave fiscal nivel 3).',
                            'En ARCA, delegá "Facturación Electrónica" al CUIT de Órbita que muestra la pantalla.',
                            'Completá tus datos fiscales y tocá [[Guardar datos]]. Si sos responsable inscripto, elegí también el IVA de tus servicios: 21%, 10,5% o exento. Si no sabés cuál te corresponde, preguntale a tu contador.',
                            'El equipo de Órbita revisa la delegación y habilita tu CUIT. Después, con [[Probar conexión con ARCA]] ves si falta algo.',
                        ] },
                    ],
                },
                {
                    id: 'facturar-un-turno', titulo: 'Facturar un turno, anular y descargar el PDF',
                    pista: 'hacer una factura, nota de crédito, PDF, factura pendiente, factura A, consumidor final',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Abrí un turno ya atendido y tocá [[Facturar]]. Elegí a nombre de quién y confirmá con [[Emitir factura]]: sale por el precio del turno. La letra la elige Órbita según tu condición y la del comprador. Nunca se factura sola, y lo puede hacer quien tiene permiso para cobrar.' },
                        { tipo: 'parrafo', texto: 'Con [[Descargar PDF]] bajás la factura con su CAE y su código QR. Para anularla usá [[Anular con nota de crédito]]: es por el total y no se puede deshacer.' },
                        { tipo: 'parrafo', texto: 'Si ARCA no responde, la factura queda pendiente: tocá [[Reintentar]] más tarde y no se duplica. Todo lo emitido está en Facturas, y desde ahí también se anula.' },
                    ],
                },
            ],
        },
        {
            id: 'reservas', titulo: 'Reservas',
            resumen: 'Las reglas para reservar, los recordatorios y mensajes, y las señas.',
            temas: [
                {
                    id: 'reglas', titulo: 'Reglas de reserva',
                    pista: 'anticipación, confirmar a mano, pedir seña, política de cancelación, flexible, firme',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Arriba elegís cómo querés trabajar: **Flexible**, **Equilibrado** o **Firme**. Cada uno trae su seña, su plazo para cancelar o cambiar, cuánto esperás a quien llega tarde y cómo se confirma el turno. No toca las demás reglas.' },
                        { tipo: 'parrafo', texto: 'En **Ajustá lo que quieras** está cada regla con lo que vale hoy. Tocá una para cambiarla: elegís un valor de la lista o escribís el tuyo en **Otro**. Si lo que queda no coincide con un estilo, figura como **A tu manera**.' },
                        { tipo: 'campos', items: [
                            { label: 'Horarios', texto: 'La anticipación mínima, hasta cuánto antes se ve la agenda, cada cuánto se ofrecen horarios y el margen entre turnos.' },
                            { label: 'Confirmación', texto: '**Automática**, o **La reviso yo**: el turno queda pendiente hasta que lo aceptás desde la agenda.' },
                            { label: 'Seña', texto: 'Pedir seña para reservar: un porcentaje del precio o un monto fijo. Se cobra online si lo prendés en Pagos; si no, se coordina y se registra ahí.' },
                            { label: 'Cancelaciones', texto: 'Hasta cuándo se cancela sin cargo, si se puede cambiar el turno de día y cuántas veces, qué pasa con la seña y la tolerancia si alguien llega tarde.' },
                            { label: 'Lista de espera', texto: 'Si un horario está lleno, se anotan. Si alguien cancela, el primero que esperaba se queda con el lugar.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Abajo, **Lo que leen tus clientes** es tu política ya escrita: [[Copiar el texto]] la copia para pegarla en WhatsApp, Instagram o un cartel. Arriba, **Ver como cliente** muestra cómo queda la reserva.' },
                        { tipo: 'parrafo', texto: 'Los cambios se guardan con [[Guardar cambios]] en la barra de abajo, y [[Descartar]] vuelve a lo guardado. Valen para las reservas nuevas.' },
                    ],
                },
                {
                    id: 'recordatorio-automatico', titulo: 'El recordatorio automático',
                    pista: 'avisar antes del turno, que no falten, recordatorio por email o WhatsApp',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Recordatorios y mensajes se ve como un chat: cada globo es un mensaje, en el orden en que llegan. El que dice “horas antes” es el **Recordatorio automático**: le llega solo a cada persona antes de su turno confirmado, con el link para cancelar o cambiar.' },
                        { tipo: 'campos', items: [
                            { label: 'No sale', texto: 'No se manda nada.' },
                            { label: 'Por email', texto: 'Gratis, a quien dejó su email al reservar.' },
                            { label: 'Por WhatsApp', texto: 'Desde el número del negocio. Hace falta tener WhatsApp Business conectado (más abajo en la misma pantalla), y Meta cobra cada mensaje a la cuenta del negocio. A quien no tiene un celular que se pueda usar le llega por email.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Tocá el globo para elegir cómo sale y cuánto antes: un valor de la lista o las horas que escribas, hasta 72. El texto de este mensaje es fijo. Se guarda con [[Guardar cambios]].' },
                        { tipo: 'nota', variante: 'dato', texto: 'Por WhatsApp, el mensaje lo tiene que aprobar Meta: la pantalla dice si ya está aprobado. Mientras tanto, o si Meta lo pausa, sale por email.' },
                    ],
                },
                {
                    id: 'que-avisa-orbita', titulo: 'Qué correos manda Órbita y cómo apagarlos',
                    pista: 'emails automáticos, avisos al dueño, avisos al barbero, muchos correos, turno sin confirmar, resumen de la semana, turnos de hoy, gracias por venir',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Recordatorios y mensajes, al costado del chat (abajo en el celular), están los correos que salen solos, sin costo, agrupados según quién los recibe. Tocá uno para prenderlo o apagarlo: se guarda en el momento.' },
                        { tipo: 'campos', items: [
                            { label: 'A tus clientes, siempre', texto: 'Cuando reservan, cuando se confirma, cuando cambia el horario, cuando se cancela, cuando les toca un lugar de la lista de espera, cuando pagan la seña con Mercado Pago y, una sola vez, si la seña no entró. Si faltan 2 horas y nadie les confirmó el turno, les decimos que se comuniquen antes de ir. Estos no se apagan. La confirmación y el recordatorio llevan tu dirección con el mapa y un link para guardar el turno en Google Calendar: la dirección se carga en Configuración, en los datos del negocio.' },
                            { label: 'A tus clientes, si querés', texto: '**Gracias por venir**, al día siguiente, con el link para sacar otro turno. **Te esperábamos**, a quien faltó: viene apagado. Si ese mensaje ya sale solo por tu WhatsApp, no se repite por correo.' },
                            { label: 'A vos', texto: '**Por confirmar, cancelados y cambiados** es lo que necesita que hagas algo: si un turno pasa 3 horas sin confirmar, te lo recordamos. **Turnos ya confirmados** son los que entran confirmados y las señas que te pagan: si tenés muchos por día, podés apagar solo ese. Además, los turnos de hoy a las 7 de la mañana y, los lunes, cómo fue la semana.' },
                            { label: 'A tu equipo', texto: 'A cada persona, solo lo suyo: los turnos de su agenda, sus turnos de hoy, los pagos y adelantos que le registrás en Ganancias y su semana.' },
                        ] },
                        { tipo: 'nota', variante: 'dato', texto: 'Al equipo le llegan recién cuando entró con su cuenta (Equipo → invitar). Al email escrito en una ficha sin cuenta no se le manda nada.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Quien tiene la app en el celular recibe también una notificación de cada turno. Si su rol solo ve su agenda, le llegan únicamente los suyos.' },
                    ],
                },
                {
                    id: 'costo-de-whatsapp', titulo: 'Cuánto cuestan los recordatorios por WhatsApp',
                    pista: 'precio por mensaje, cobro de Meta, cuánto se gasta por mes, mensajes gratis',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Los mensajes que salen solos desde tu WhatsApp Business los cobra Meta, en dólares, a la tarjeta que cargás en tu cuenta de Meta. Órbita no te cobra los mensajes.' },
                        { tipo: 'parrafo', texto: 'En Recordatorios y mensajes está el precio de cada uno. **Cuánto sería por mes** abre una tabla, de 100 a 1.000 recordatorios. Meta puede cambiar los precios: el dato final está en su cuenta.' },
                        { tipo: 'nota', variante: 'dato', texto: 'El recordatorio por email es gratis, y los mensajes que mandás vos desde tu WhatsApp con un toque tampoco los cobra Meta.' },
                    ],
                },
                {
                    id: 'manejar-por-whatsapp', titulo: 'Manejar tu negocio por WhatsApp',
                    pista: 'escribirle a Orbi, el lunes no trabajo, cerrar un día, cambiar un precio, varios negocios con el mismo celular',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Le escribís a Orbi al WhatsApp de Órbita desde el celular que cargaste en tu negocio y te reconoce solo. El número está en Recordatorios y mensajes, en **Manejá tu agenda por WhatsApp**. Tus clientes no ven esa charla.' },
                        { tipo: 'campos', items: [
                            { label: 'Preguntarle', texto: 'Qué turnos hay hoy o el viernes, qué horarios quedan libres, cuánto se facturó y qué servicios hay.' },
                            { label: 'Cerrar o abrir la agenda', texto: '«El lunes no trabajo» cierra el día, entero o en un rato, para todos o para una persona. Si ya había turnos, te avisa cuántos: no los cancela solo.' },
                            { label: 'Turnos', texto: 'Anotar uno, moverlo, cancelarlo o marcar que vino o que faltó.' },
                            { label: 'Servicios y plata', texto: 'Cambiar un precio o la duración, sumar un servicio, anotar un gasto o un adelanto.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Antes de cambiar algo te muestra qué va a hacer y espera que toques **Confirmar**.' },
                        { tipo: 'parrafo', texto: 'Si con el mismo celular tenés más de un negocio, Orbi te pregunta con cuál seguir. También podés nombrarlo («en la barbería, el lunes no trabajo») o escribirle «cambiar de negocio».' },
                        { tipo: 'nota', variante: 'dato', texto: 'Es del Avanzado y también anda en los días de prueba. Lo usan el dueño y los administradores; otro celular se suma con el código de **Sumar otro número**.' },
                    ],
                },
                {
                    id: 'whatsapp-y-orbi', titulo: 'Conectar WhatsApp y que Orbi conteste',
                    pista: 'WhatsApp Business, número del negocio, respuestas automáticas',
                    bloques: [
                        { tipo: 'pasos', items: [
                            { titulo: 'Conectá el número', texto: 'En Recordatorios y mensajes, en WhatsApp Business, tocá [[Conectar con Meta]]. Conviene hacerlo desde la computadora, con el celular a mano: iniciás sesión con Facebook, escribís el número de tu app WhatsApp Business, elegís tu negocio y escaneás con el celular el código QR que muestra la ventana de Meta (te llega un mensaje de Facebook Business para hacerlo). Te pregunta si querés compartir tus chats anteriores: lo elegís vos. Ahí mismo hay un video corto con lo que se puede hacer y estos pasos. La app del celular sigue funcionando igual.' },
                            { titulo: 'Prendé a Orbi, si querés', texto: 'Con el número conectado aparece **Orbi en WhatsApp**: contesta con los servicios, los precios y los horarios libres, y saca el turno él mismo. Es del Avanzado, que se suma a cualquier plan; Centro ya lo trae.' },
                            { titulo: 'Dale indicaciones', texto: 'Opcional: escribí cómo querés que conteste y tocá [[Guardar indicaciones]].' },
                        ] },
                        { tipo: 'parrafo', texto: 'Todo lo que escribe Orbi se ve en la app WhatsApp Business. Para desconectar el número, [[Desconectar]].' },
                    ],
                },
                {
                    id: 'orbi-saca-turnos', titulo: 'Orbi saca turnos por WhatsApp',
                    pista: 'que Orbi agende, reservar por WhatsApp, audios, notas de voz, cancelar por WhatsApp',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Con Orbi prendido, Orbi no solo ofrece horarios: saca el turno. Pregunta el servicio, el día, el horario (y con quién, si atienden varios) y el nombre y apellido. Antes de reservar siempre confirma los datos y el precio, y solo reserva si la persona dice que sí.' },
                        { tipo: 'parrafo', texto: 'El turno sigue tus Reglas de reserva, igual que el sitio: si confirmás a mano queda **Por confirmar**; si cobrás la seña con Mercado Pago, Orbi le manda el link para pagarla; si no, le dice que la seña se coordina con vos. Queda en la agenda con el teléfono de WhatsApp de la persona.' },
                        { tipo: 'parrafo', texto: 'Orbi también muestra, cambia o cancela los turnos que esa persona sacó por WhatsApp desde su mismo número, con los plazos de tus reglas. Si ya pasó el plazo, no lo hace: deja de contestar en ese chat y te avisa para que lo resuelvas vos.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Orbi entiende notas de voz de hasta 2 o 3 minutos: las pasa a texto y contesta como si se lo hubieran escrito. En la bandeja se ven escritas, con un micrófono adelante.' },
                    ],
                },
                {
                    id: 'mensajes-whatsapp', titulo: 'Los mensajes de WhatsApp de cada turno',
                    pista: 'escribirle a un cliente, pedir que confirme, gracias por venir, cambiar el texto',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Hay un mensaje armado para cada estado del turno: **Pedir que confirme**, **Recordatorio**, **Gracias por venir**, **No vino** y **Turno cancelado**. Desde el detalle de un turno, el botón de WhatsApp abre tu WhatsApp con el mensaje que corresponde, listo para mandar.' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Abrí el mensaje', texto: 'En Recordatorios y mensajes, tocá el globo del que querés cambiar.' },
                            { titulo: 'Escribilo a tu manera', texto: 'Tocá un dato (el nombre, la hora, el servicio, el link) para sumarlo donde está el cursor. El globo muestra cómo queda.' },
                            { titulo: 'Guardalo', texto: 'Tocá [[Guardar cambios]]. [[Volver al texto sugerido]] recupera el original.' },
                        ] },
                        { tipo: 'nota', variante: 'dato', texto: 'Así los mandás vos desde tu WhatsApp, con un toque: no pasan por Meta y andan con cualquier WhatsApp, conectado o no.' },
                    ],
                },
                {
                    id: 'mensajes-que-salen-solos', titulo: 'Que los mensajes de después del turno salgan solos',
                    pista: 'mensajes automáticos, gracias por venir automático, revisión de Meta, plantilla aprobada',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Con WhatsApp Business conectado, **Gracias por venir**, **No vino** y **Turno cancelado** pueden salir solos: cuando marcás el turno como atendido, cuando marcás que no vino o cuando se cancela. Salen de 9 a 21 h, una vez por turno.' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Mandalo a revisión', texto: 'Abrí el mensaje, escribilo como quieras y tocá [[Enviar a revisión de Meta]]. Meta revisa cada texto antes de dejarlo salir solo: suele tardar unos minutos, a veces un día.' },
                            { titulo: 'Prendelo', texto: 'En **Cómo sale**, elegí **Sale solo**. Debajo dice cómo va: en revisión, aprobado o rechazado.' },
                        ] },
                        { tipo: 'nota', variante: 'aviso', texto: 'Si cambiás el texto, hay que mandarlo a revisión otra vez. Mientras Meta revisa el nuevo, sale el que ya tenías aprobado; si no había ninguno aprobado, no sale nada solo. Pedir que confirme y Recordatorio no salen solos: para eso está el recordatorio automático.' },
                    ],
                },
                {
                    id: 'senas', titulo: 'Las señas por cobrar',
                    pista: 'quién debe la seña, cobrar señas',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Pagos están las señas de los próximos turnos que todavía no se pagaron. La fecha abre el turno y [[Registrar]] la marca como pagada.' },
                        { tipo: 'parrafo', texto: 'Si el negocio no pide seña, la pantalla lo dice y [[Pedir seña desde Reglas de reserva]] lleva a configurarla.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Para cobrarla online, en Cobro online tocá [[Conectar Mercado Pago]] y prendé **Cobrar la seña online**. La plata va directo a tu cuenta.' },
                    ],
                },
            ],
        },
        {
            id: 'avanzado', titulo: 'Avanzado',
            resumen: 'Que los clientes vuelvan y falten menos, y vender tus productos: tarjeta de fidelidad, membresías por mes, el QR del mostrador, regla para quien falta, "te toca volver" y catálogo online.',
            temas: [
                {
                    id: 'tarjeta-de-fidelidad', titulo: 'La tarjeta de fidelidad',
                    pista: 'tarjeta de sellos, el séptimo corte gratis, premio por volver, fidelizar',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Avanzado → **Tarjeta de fidelidad** con **Con sellos**, elegís qué turno es el de regalo (por ejemplo **El 7.º**, o cualquier otro número), si sale gratis o con descuento y qué servicios suman. Al costado ves la tarjeta como la ve la persona. Cuando esté a tu gusto, tocá [[Encender]]: queda guardada y encendida. Lo que cambies después se guarda con [[Guardar cambios]].' },
                        { tipo: 'parrafo', texto: 'Cada turno que marcás como **Atendido** es un sello. Con la tarjeta llena, el próximo turno que reserve sale con el premio solo, sin que nadie tenga que acordarse; si pedís seña, baja en la misma proporción. La persona ve su tarjeta en el link de su turno.' },
                        { tipo: 'nota', variante: 'dato', texto: 'No está en los rubros de salud, salvo medicina alternativa. La tarjeta es de la persona, no del dispositivo: se reconoce por el teléfono o el email con que reserva, igual que su ficha en Clientes. Las faltas y los turnos cancelados no suman.' },
                    ],
                },
                {
                    id: 'puntos-y-premios', titulo: 'Puntos y premios',
                    pista: 'sumar puntos, canjear premios, programa de puntos, puntos que vencen, regalar un producto',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Es el otro modo de la tarjeta de fidelidad: en lugar de sellos, cada turno da puntos y la persona los cambia por premios. Se usa uno o el otro. Está en barbería, peluquería, uñas, pestañas y cejas, depilación, estética, spa, estilistas, electroestética y medicina alternativa, con el Avanzado.' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Elegí Con puntos', texto: 'En Avanzado → **Tarjeta de fidelidad**, en **¿Cómo premiás?**' },
                            { titulo: 'Decí cuántos puntos da un turno', texto: 'Uno solo para todos o, si querés, otra cantidad en cada servicio. Con 0, ese servicio no suma.' },
                            { titulo: 'Cargá los premios', texto: 'Con [[Agregar premio]], o con [[Traer del catálogo]] si ya tenés productos ahí. Al lado ves cuántos turnos hacen falta para cada uno.' },
                            { titulo: 'Elegí la bienvenida y el vencimiento', texto: 'Los puntos pueden vencer a los 6 meses, al año o nunca. Un mes antes de que venzan sale un correo a quien dejó su email.' },
                            { titulo: 'Encendela', texto: 'Tocá [[Encender]], arriba. Queda guardada como la ves.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Los puntos se suman solos cuando marcás el turno como **Atendido**. Para dar un premio, abrí la ficha de la persona en Clientes y tocá [[Canjear]]: ahí también están sus movimientos y, con [[Sumar o restar]], lo que corregís a mano, siempre con un motivo. La persona ve su saldo y los premios en el link de su turno.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Canjea quien puede dar turnos; sumar o restar a mano, solo quien puede cambiar la configuración. Los turnos atendidos antes de prenderlo no dan puntos, y quien no dejó teléfono ni email no tiene ficha, así que no suma.' },
                    ],
                },
                {
                    id: 'membresias', titulo: 'Membresías: que paguen por mes',
                    pista: 'membresía, abono mensual, pagar por mes, plan de cortes, cobrar una membresía por alias, quién no pagó la membresía, renovar, vencimiento',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Avanzado → **Membresías** armás una o varias: la persona paga una vez por mes y sus turnos ya están incluidos. No está en tatuajes, y en salud va solo en algunos rubros, como kinesiología.' },
                        { tipo: 'pasos', items: [
                            { titulo: 'Armala', texto: 'Con [[Agregar]] sumás una: su nombre, el precio por mes y, en **¿Qué incluye?**, qué servicios entran y cuántas veces (o sin límite). Podés contar cada servicio aparte con [[Incluir algo más]].' },
                            { titulo: 'Ajustala si querés', texto: 'En **Días, horarios y extras** elegís qué días y a qué hora vale, con quién, si lo que no usa pasa al mes siguiente y si hay descuento en lo demás.' },
                            { titulo: 'Decí cómo te la pagan', texto: 'En **¿Cómo te la pagan?** escribís tu alias o lo que arregles. Mercado Pago es opcional: solo si lo tenés conectado y lo dejás prendido.' },
                            { titulo: 'Encendela', texto: 'Tocá [[Encender]], arriba. Si las mostrás en tu página, las piden desde ahí.' },
                        ] },
                        { tipo: 'parrafo', texto: 'Para dársela a alguien, abrí su ficha en Clientes y tocá [[Darle una]]. Cada vez que te paga, tocá [[Registrar pago]]: cuánto, cómo (transferencia, efectivo, tarjeta, Mercado Pago u otro), qué día y por cuántos meses. Si te equivocaste, [[Deshacer]] saca ese pago. Ahí también se pone en pausa con [[Pausar]], se sigue con [[Retomar]] y se termina con [[Dar de baja]].' },
                        { tipo: 'parrafo', texto: 'En Clientes, el filtro **Con membresía** muestra quién la tiene, hasta cuándo y quién tiene que pagar. En Ganancias, lo que entró por membresías va aparte de los turnos.' },
                        { tipo: 'parrafo', texto: 'Cuando reserva un turno que entra en su membresía, sale sin cargo y sin seña, y ve cuántos le quedan. Si lo cancela, lo recupera. Unos días antes de que venza le llega un correo, si dejó su email.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Si cambiás el precio o lo que incluye, vale desde el próximo pago de cada uno. Todavía no hay débito automático: cada mes se paga y se anota.' },
                    ],
                },
                {
                    id: 'qr-del-mostrador', titulo: 'El QR del mostrador',
                    pista: 'cartel con QR, código QR fijo, canjear puntos en el local, vine sin turno, orden de llegada, reseñas de Google, pedir reseña',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Avanzado → **QR del mostrador** bajás un cartel con [[Descargar cartel]] (o [[Solo el QR]]) y lo dejás a la vista. El QR es siempre el mismo: lo imprimís una vez. Tocá [[Encender]] para que funcione.' },
                        { tipo: 'parrafo', texto: 'Quien lo escanea con la cámara, sin bajar nada, ve sus puntos y su membresía, avisa que vino sin turno, te deja una reseña en Google o reserva.' },
                        { tipo: 'parrafo', texto: 'Lo que pide te aparece en Resumen y en Agenda, en **Esperan tu respuesta**, con un número: es el mismo que la persona ve en su celular. Escanear no suma ni descuenta nada, eso pasa cuando lo aceptás:' },
                        { tipo: 'lista', items: [
                            'Quiere ver lo suyo y no dejó email: fijate que el número sea el de su celular y tocá [[Sí, es]].',
                            'Quiere un premio: con [[Entregar]] se le descuentan los puntos; con [[Rechazar]] queda todo como estaba.',
                            'Vino sin turno: [[Darle un turno]] te abre uno a su nombre, y [[Ya lo atendí]] lo anota como atendido.',
                            'Pidió una membresía: [[Anotar el pago]] la deja activa.',
                        ] },
                        { tipo: 'parrafo', texto: 'Para las reseñas, pegá una sola vez tu enlace en **¿Dónde te dejan una reseña?** Lo encontrás en la app de Google Maps, en tu negocio, en **Pedir reseñas**. También se lo mostramos en el link de su turno después de atenderlo.' },
                        { tipo: 'nota', variante: 'aviso', texto: 'No des puntos ni premios por una reseña: Google no lo permite y las puede borrar.' },
                    ],
                },
                {
                    id: 'regla-para-quien-falta', titulo: 'La regla para quien falta',
                    pista: 'clientes que faltan sin avisar, ausentes, pedir seña, bloquear reservas',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Avanzado → **Regla para quien falta**: a quien faltó sin avisar (un turno marcado **Ausente**), el próximo turno que reserve por tu página le queda **Por confirmar** y con la seña que elijas (30%, 50%, todo u otro porcentaje). Con las faltas que pongas de tope, la página ya no le toma el turno y le pide que te escriba.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Las faltas se cuentan desde la última vez que vino: si volvés a atenderlo, arranca de cero. Los turnos que das vos desde el panel no cambian.' },
                    ],
                },
                {
                    id: 'te-toca-volver', titulo: 'Te toca volver: el aviso por WhatsApp',
                    pista: 'mantenimiento, service de pestañas, recordar que vuelva, cuándo debe venir de nuevo',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Avanzado → **Te toca volver** tocás cada servicio y elegís cada cuánto conviene volver (por ejemplo, el service de pestañas cada 3 semanas). [[Usar sugeridos]] completa los tiempos típicos y después los ajustás. Con [[Encender]] queda guardado y encendido.' },
                        { tipo: 'parrafo', texto: 'Cuando se cumple ese tiempo y la persona no volvió ni tiene otro turno, le llega un WhatsApp con el botón para reservar. Sale solo, de 10 a 20 h y una vez por visita. En la misma pantalla está la lista de a quiénes les toca hoy, con [[Escribirle]] para mandarle un mensaje vos.' },
                        { tipo: 'nota', variante: 'aviso', texto: 'Con tu WhatsApp conectado, al encender la función se pide a Meta el mensaje (o con [[Crear el mensaje]]); Meta lo revisa una vez y hasta que lo aprueba no sale ningún aviso. Si no conectaste WhatsApp, le llega por correo a quien dejó su email.' },
                    ],
                },
                {
                    id: 'catalogo-online', titulo: 'El catálogo online',
                    pista: 'vender productos, mostrar productos en la página, pomadas, esmaltes, catálogo',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Avanzado → **Catálogo online** mostrás en tu página de reservas los productos que vendés en el local (por ejemplo, pomadas o aceite para barba). Podés [[Empezar con ejemplos]] de tu rubro y cambiarlos, o [[Empezar de cero]].' },
                        { tipo: 'parrafo', texto: 'Para sumar uno completá nombre y precio (la foto, la descripción y la categoría son opcionales; la foto se carga con [[Subir foto]]) y tocá [[Agregar producto]]. Tocá uno de la lista para cambiarlo, moverlo con [[Subirlo]] o [[Bajarlo]], o sacarlo con [[Borrarlo]]. Si se te acabó, elegí [[Se terminó]] y deja de verse. Con [[Encender]], arriba, el catálogo aparece en tu página; lo que cambies después llega al tocar [[Guardar cambios]].' },
                        { tipo: 'parrafo', texto: 'Tus clientes ven cada producto con el botón [[Pedirlo por WhatsApp]], que les arma el mensaje con el producto y el precio, y la aclaración de que lo retiran en el local o se lo llevan en su próximo turno. No hay carrito ni cobro online.' },
                        { tipo: 'parrafo', texto: 'Si Orbi contesta tu WhatsApp, también conoce esos productos: dice cuáles hay y cuánto salen, y cuando alguien quiere uno te pasa el chat para que lo separes.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Si tu negocio no tiene WhatsApp cargado en los datos del negocio, el botón no aparece. No está en consulta médica, centro médico, clínica, psicología ni fonoaudiología; en los demás rubros de salud va solo con productos de venta libre, sin medicamentos.' },
                    ],
                },
            ],
        },
        {
            id: 'configuracion', titulo: 'Configuración',
            resumen: 'Los datos del negocio, el horario, cómo se ve la página, el dominio y la suscripción.',
            temas: [
                {
                    id: 'datos-del-negocio', titulo: 'Los datos del negocio, el link y el QR',
                    pista: 'cambiar el nombre, la dirección, el WhatsApp o el logo, compartir el link de reservas, QR para el mostrador',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Configuración → Datos del negocio están el nombre, la descripción, el logo, la dirección, el WhatsApp, el email y el Instagram. Es lo que se ve en tu página de reservas.' },
                        { tipo: 'parrafo', texto: 'Para el logo, tocá [[Subir logo]] y elegí la imagen. Los cambios quedan al tocar [[Guardar cambios]]; [[Descartar]] vuelve a lo último guardado.' },
                        { tipo: 'parrafo', texto: 'Arriba está **tu link de reservas**: [[Copiar link]] lo copia para compartirlo, y [[Ver QR]] muestra el código para el mostrador, que se baja con [[Descargar PNG]].' },
                        { tipo: 'parrafo', texto: 'Si todavía no confirmaste el email de tu cuenta, ahí mismo aparece el aviso para pedir el código y confirmarlo.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Si atendés solo a domicilio, dejá la dirección vacía.' },
                    ],
                },
                {
                    id: 'apariencia', titulo: 'Cómo se ve la página de reservas',
                    pista: 'cambiar el diseño, los colores, la letra, la foto de portada, la plantilla',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Configuración → Apariencia elegís la plantilla y, debajo, los **Colores**, la **Tipografía**, los **Bordes y botones** y la **Portada**. La vista previa muestra cada cambio antes de guardarlo.' },
                        { tipo: 'parrafo', texto: 'Nada cambia en tu página hasta que tocás [[Guardar cambios]].' },
                        { tipo: 'nota', variante: 'dato', texto: 'El nombre, la descripción y el logo no se cambian acá: salen de Datos del negocio.' },
                    ],
                },
                {
                    id: 'dominio-y-suscripcion', titulo: 'El dominio y la suscripción',
                    pista: 'usar mi propio dominio, pagar Órbita, ver mi plan, cambiar de plan, sumar agendas, cuentas del equipo, contratar el Avanzado, sacar el Avanzado, cuánto sale Orbi',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Configuración → Dominio ves la dirección de tu página y podés conectar un dominio propio (por ejemplo, uno de NIC Argentina).' },
                        { tipo: 'parrafo', texto: 'En Configuración → Suscripción ves tu plan de Órbita, cuánto pagás por mes, lo que usás y tus pagos. Ahí también cambiás de plan y lo activás con débito automático de Mercado Pago.' },
                        { tipo: 'parrafo', texto: 'Abajo de todo, [[Dar de baja]] corta el débito y tu página deja de verse. Los turnos ya dados no se cancelan solos. Durante 60 días, [[Recuperar mi negocio]] lo deja como estaba; después se borra.' },
                        { tipo: 'parrafo', texto: 'El plan es según cuántos atiendan:' },
                        { tipo: 'lista', items: [
                            'Independiente: una agenda, solo tu cuenta.',
                            'Equipo: hasta 5 agendas y una cuenta para cada uno.',
                            'Centro: hasta 15 agendas y 15 cuentas, con el Avanzado incluido.',
                        ] },
                        { tipo: 'parrafo', texto: 'Los tres incluyen la seña con Mercado Pago, la lista de espera y la regla para quien falta.' },
                        { tipo: 'parrafo', texto: 'El **Avanzado** se suma a Independiente o a Equipo por un monto fijo por mes, que ves en la tarjeta **Avanzado** de Suscripción: Orbi contesta tu WhatsApp y saca turnos, y corren Te toca volver, la tarjeta de fidelidad y el catálogo. Ahí mismo lo sumás o tocás [[Sacar el Avanzado]]. Si lo sacás, lo que configuraste queda guardado.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Durante la prueba gratis tenés todo, con el Avanzado incluido, y en esa tarjeta ves lo que hizo: los mensajes que contestó Orbi y los turnos que sacó. Si no lo sumás, se apaga al terminar la prueba. Si lo que armaste no entra en el plan que elegiste, para activarlo elegí uno más grande o desactivá lo que no uses.' },
                    ],
                },
                {
                    id: 'horarios', titulo: 'El horario de atención',
                    pista: 'cambiar el horario, qué días abro, horario de mañana y tarde',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En Configuración → Horarios elegís **El mismo todos los días** o **Un horario por día**, los días que abrís y el horario de cada uno (mañana y tarde, si cortás al mediodía). [[Copiar a los demás días]] repite un horario en todos los que abrís.' },
                        { tipo: 'parrafo', texto: 'Se guarda con [[Guardar cambios]]: la agenda y la reserva del sitio usan el horario nuevo enseguida.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Cada persona o espacio puede tener un horario propio, dentro del del negocio: se elige en Equipo o en Espacios.' },
                    ],
                },
                {
                    id: 'dias-especiales', titulo: 'Feriados, días especiales y vacaciones',
                    pista: 'cerrar un día, feriado, horario distinto un día, me voy de vacaciones',
                    bloques: [
                        { tipo: 'nota', variante: 'tip', texto: 'Esto cierra todo el negocio. Para una sola persona o unas horas, usá **Cerrar un rato** en la Agenda.' },
                        { tipo: 'parrafo', texto: 'En Horarios, en **Días especiales y feriados**, tocá [[Agregar día]], elegí la fecha y si ese día está **Cerrado** o tiene **Otro horario**. [[Quitar]] lo borra.' },
                        { tipo: 'parrafo', texto: 'Para cerrar varios días seguidos sin tocar el horario de siempre, tocá [[Me voy de vacaciones]] y elegí desde cuándo hasta cuándo.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Esos días dejan de poder reservarse en el sitio y se ven cerrados en la agenda. Los turnos que ya estaban dados no se cancelan solos: movelos o cancelalos desde la agenda.' },
                    ],
                },
            ],
        },
        {
            id: 'sitio', titulo: 'El sitio de reservas',
            resumen: 'Lo que ve quien reserva: la página del negocio, la reserva, su turno y sus turnos.',
            temas: [
                {
                    id: 'reservar-desde-el-sitio', titulo: 'Cómo reserva un cliente desde el sitio',
                    pista: 'reservar online, los pasos de la reserva, sin registrarse',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En la página del negocio, [[Reservar turno]] abre la reserva. No hace falta registrarse.' },
                        { tipo: 'pasos', items: [
                            { titulo: 'El servicio', texto: 'Elige qué se quiere hacer. El precio que ve es el final.' },
                            { titulo: 'Con quién o dónde', texto: 'Si hay más de una agenda, elige con quién atenderse o "Cualquiera disponible", que es la opción con más horarios.' },
                            { titulo: 'Día y horario', texto: 'Solo se ofrecen los horarios libres en que entra el servicio, según el horario del negocio y las reglas de reserva.' },
                            { titulo: 'Sus datos', texto: 'Nombre y apellido, celular y, si quiere, email (ahí le llegan la confirmación y el link para cambiar el turno). Si entró con su cuenta, el nombre y el email ya están escritos.' },
                            { titulo: 'Confirmar', texto: 'Toca [[Confirmar reserva]].' },
                        ] },
                        { tipo: 'parrafo', texto: 'Al terminar ve su turno **Confirmado**, o **Por confirmar** si el negocio confirma a mano, con un QR y los botones [[Ver mi turno]], [[Agregar al calendario]], [[Cómo llegar]] y [[Compartir por WhatsApp]]. En el panel el turno aparece en la agenda.' },
                        { tipo: 'nota', variante: 'dato', texto: 'Si el negocio pide seña y cobra online, al terminar aparece **Pagar la seña con Mercado Pago** (también en el link del turno). Si no, el sitio dice que se coordina con el negocio.' },
                    ],
                },
                {
                    id: 'cambiar-o-cancelar-desde-el-sitio', titulo: 'Cómo cambia o cancela su turno un cliente',
                    pista: 'el cliente quiere reprogramar o cancelar, el link del turno',
                    bloques: [
                        { tipo: 'parrafo', texto: 'Con el link de su turno (está en el email de confirmación y en "Ver mi turno") la persona ve su turno y puede:' },
                        { tipo: 'campos', items: [
                            { label: 'Cambiar el horario', texto: '[[Cambiar el horario]], elige otro día y hora libres y toca [[Cambiar]].' },
                            { label: 'Cancelar', texto: '[[Cancelar el turno]] y [[Sí, cancelar]]. El horario queda libre.' },
                        ] },
                        { tipo: 'nota', variante: 'dato', texto: 'Solo puede hacerlo dentro del plazo y las veces que permiten las Reglas de reserva. Fuera de eso, tiene que escribirle al negocio.' },
                    ],
                },
                {
                    id: 'mis-turnos', titulo: 'Mis turnos: la cuenta del cliente',
                    pista: 'el cliente quiere ver todos sus turnos, cuenta, iniciar sesión',
                    bloques: [
                        { tipo: 'parrafo', texto: 'En [[Mis turnos]] el cliente entra con su cuenta del sitio (la misma de la tienda del negocio) y ve sus turnos **Próximos** y **Anteriores**.' },
                        { tipo: 'parrafo', texto: 'Un turno queda en su cuenta si lo reservó con la sesión abierta, o si lo guarda desde su link con [[Guardar en Mis turnos]] (o [[Ingresar y guardar en Mis turnos]] si todavía no entró).' },
                        { tipo: 'nota', variante: 'dato', texto: 'Los turnos que da el negocio a mano no aparecen solos en su cuenta: se guardan desde el link del turno, que le llega por email.' },
                    ],
                },
            ],
        },
    ],
}
