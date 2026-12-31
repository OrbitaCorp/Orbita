// El tutorial de cada módulo del panel de Turnos y de cada formulario, como en Tienda (ventas/panel/ayuda/recorridos.ts):
// dos a cuatro pasos que señalan algo de la pantalla y lo explican en dos renglones. El detalle largo vive en ../manual.ts.
//
// Los textos se arman con el rubro (clientes o pacientes; cabinas, consultorios o equipos) y con quién mira: quien ve
// solo lo suyo, o atiende solo, no tiene los mismos botones. Lo que se señala va escrito como se ve en pantalla:
// recorridos.test.ts recorre los 23 rubros y avisa si un módulo queda sin tutorial o si un rótulo cambió.
import type { Recorrido, PasoRecorrido } from '@/modules/ventas/panel/ayuda/recorridos'
import { espaciosTxt, esSalud, pideSena, type RubroTurnos } from '../datos'
import { clientesTxt } from '../datos/equipo'
import { unidadesTxt } from '../datos/planes'

/** Los formularios y las fichas que tienen su propia guía. Cada uno la pide con <VerTutorial clave="…" />. */
export const CLAVES_DE_FORMULARIO = [
  'servicios/form', 'agenda/nuevo', 'agenda/turno', 'clientes/nuevo', 'clientes/ficha',
  'equipo/invitar', 'equipo/persona', 'equipo/rol', 'espacios/form', 'ganancias/gasto',
] as const
export type ClaveFormulario = (typeof CLAVES_DE_FORMULARIO)[number]

/** Quién mira, para no nombrarle algo que en su panel no está. */
export interface QuienMira {
  /** Su plan no suma gente (Independiente): Equipo muestra solo su ficha. */
  sinInvitar: boolean
  /** Atiende solo: no hay con quién repartir las ganancias. */
  solo: boolean
  puedeAgendar: boolean
  /** Ve solo su agenda, y solo sus ganancias. */
  propiaAgenda: boolean
  propiasGanancias: boolean
  /** Ve cómo cobra cada uno, y puede registrar los pagos. */
  puedeLiquidar: boolean
}

export const DUENO: QuienMira = { sinInvitar: false, solo: false, puedeAgendar: true, propiaAgenda: false, propiasGanancias: false, puedeLiquidar: true }

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
/** Pasos que van solo a veces. */
const si = (cond: boolean, ...pasos: PasoRecorrido[]) => (cond ? pasos : [])

const PRENDER = (que: string): PasoRecorrido => ({
  donde: { ayuda: 'turnos-prender' }, titulo: 'Encendela', texto: `Cuando esté a tu gusto, tocá "Encender". Queda guardada como la ves. ${que}`,
})

/** El tutorial de esa pantalla o formulario. `undefined`: no tiene. */
export function recorridoTurnosDe(clave: string, r: RubroTurnos, q: QuienMira = DUENO): Recorrido | undefined {
  const clientes = clientesTxt(r)
  const cliente = esSalud(r) ? 'paciente' : 'cliente'
  const conSena = pideSena(r)
  const porPersona = r.modo === 'profesional'
  const [, varios] = unidadesTxt(r)
  const ejemplo = r.servicios[0]?.nombre ?? 'Consulta'

  switch (clave) {
    // ── Hoy ──
    case 'resumen': return { titulo: 'el Resumen', pasos: [
      { donde: { texto: 'Turnos hoy', tarjeta: true }, titulo: 'Tu día, de un vistazo', texto: 'Cuántos turnos tenés, qué tan ocupado viene el día y quién faltó.' },
      { donde: { texto: 'Próximos turnos' }, titulo: 'Lo que viene', texto: 'Tocá un turno para ver de quién es, confirmarlo o moverlo.' },
      ...si(q.puedeAgendar, { donde: { texto: 'Huecos para ofrecer', tarjeta: true }, titulo: 'Tus horarios libres', texto: 'Tocá una hora para dar un turno ahí. Con "Compartir" los mandás por WhatsApp.' }),
    ] }

    case 'agenda': return { titulo: q.propiaAgenda ? 'tu agenda' : 'la Agenda', pasos: [
      { dibujo: 'agenda/leer', titulo: 'Así se lee', texto: 'Cada bloque es un turno. Los que reservan en tu página aparecen solos, y lo rayado es cuando no atendés.' },
      ...si(q.puedeAgendar,
        { dibujo: 'agenda/tocar', donde: { ayuda: 'turnos-nuevo' }, alTocar: 'agenda/nuevo', titulo: 'Tocá un horario libre', texto: 'Se abre un turno nuevo con ese día y esa hora. También podés empezar desde este botón.' },
        { dibujo: 'agenda/abrir', titulo: 'Tocá un turno para abrirlo', texto: 'Ves de quién es, y desde ahí lo confirmás, lo movés, lo cancelás o le escribís.' },
        { dibujo: 'agenda/arrastrar', titulo: 'Arrastralo para moverlo', texto: 'Llevalo a otra hora o a otro día. En el celular, dejá el dedo apoyado y después movelo. Antes de cambiarlo te pregunta.' }),
      ...si(!q.puedeAgendar, { dibujo: 'agenda/ver', titulo: 'Tocá un turno para abrirlo', texto: 'Vas a ver de quién es y qué se va a hacer.' }),
      { dibujo: 'agenda/vistas', donde: { ayuda: 'turnos-vistas' }, titulo: 'Día, semana o mes', texto: 'Cambiá la vista acá. Con las flechas te movés, y "Hoy" te trae de vuelta.' },
    ] }

    // ── Negocio ──
    case 'clientes': return { titulo: esSalud(r) ? 'Pacientes' : 'Clientes', pasos: [
      ...si(q.puedeAgendar, { donde: { boton: 'Agregar' }, alTocar: 'clientes/nuevo', titulo: `Sumá un ${cliente}`, texto: 'Quien reserva en tu página se agrega solo. Acá cargás a los que ya tenías.' }),
      { donde: { ayuda: 'turnos-buscar-cliente' }, titulo: 'Encontrá a cualquiera', texto: 'Buscá por nombre, o mirá quiénes vienen seguido y quiénes son nuevos.' },
      { donde: { ayuda: 'turnos-ver-como' }, titulo: 'Mirala como prefieras', texto: 'En renglones, en tarjetas o como una libreta. Queda guardado como lo dejes.', opcional: true },
      { titulo: 'Cada uno tiene su ficha', texto: 'Tocá a alguien de la lista y vas a ver su próximo turno, su historial y sus notas.' },
    ] }

    case 'servicios': return { titulo: 'Servicios', pasos: [
      { donde: { boton: 'Nuevo servicio' }, alTocar: 'servicios/form', titulo: 'Creá un servicio', texto: `Cada cosa que ofrecés va acá, por ejemplo «${ejemplo}». Es lo que tus ${clientes} eligen al reservar.` },
      { donde: { boton: 'Editar' }, alTocar: 'servicios/form', titulo: 'Cambiá el precio o la duración', texto: `La duración es lo que ocupa en tu agenda.${conSena ? ' La seña se calcula sobre el precio.' : ''}`, opcional: true },
      { donde: { boton: 'Cambiar precios' }, titulo: 'Subí varios juntos', texto: 'Ponés un porcentaje y ves cómo queda cada precio antes de guardar.', opcional: true },
      { donde: { texto: 'Reserva online' }, titulo: 'Quién lo puede reservar', texto: 'Prendido, aparece en tu página. Apagado, solo lo agendás vos.', opcional: true },
      { donde: { boton: 'Pausar' }, titulo: 'Dejá de ofrecerlo un tiempo', texto: 'Pausarlo no lo borra: lo volvés a activar cuando quieras.', opcional: true },
    ] }

    case 'equipo': return q.sinInvitar
      ? { titulo: 'Equipo', pasos: [{ donde: { boton: 'Editar' }, alTocar: 'equipo/persona', titulo: 'Tu ficha', texto: porPersona ? 'Acá ponés los días y el horario en que atendés.' : 'Acá están tu nombre y tu teléfono.' }] }
      : { titulo: 'Equipo', pasos: [
        { donde: { ayuda: 'turnos-invitar' }, alTocar: 'equipo/invitar', titulo: 'Sumá a alguien', texto: `Le llega un email para entrar a su propio panel. ${porPersona ? `Podés sumar a todos tus ${varios}.` : 'Podés sumar a todos los que trabajan con vos.'}` },
        { donde: { boton: 'Editar' }, alTocar: 'equipo/persona', titulo: porPersona ? 'Su horario y cómo cobra' : 'Dónde atiende y cómo cobra', texto: porPersona ? 'A cada uno le ponés sus días, su horario y si cobra comisión o sueldo.' : 'A cada uno le decís en qué lugar atiende y si cobra comisión o sueldo.' },
        { donde: { boton: 'Ver su panel' }, titulo: 'Mirá lo que ve', texto: 'Entrás a su panel como si fueras esa persona. Volvés con la franja de arriba.', opcional: true },
        { donde: { boton: 'Roles y permisos' }, titulo: 'Qué puede hacer cada uno', texto: 'Por ejemplo, que vea solo su agenda y no los números del negocio.' },
      ] }

    case 'espacios': return { titulo: espaciosTxt(r), pasos: [
      { donde: { ayuda: 'turnos-espacio' }, alTocar: 'espacios/form', titulo: 'Agregá los que tengas', texto: 'Cada uno es una columna de tu agenda: así no se pisan dos turnos en el mismo lugar.', opcional: true },
      { donde: { boton: 'Editar' }, alTocar: 'espacios/form', titulo: 'Nombre, días y horario', texto: 'Si alguno se usa solo algunos días, ponéselo acá.' },
    ] }

    case 'ganancias': return q.propiasGanancias
      ? { titulo: 'tus ganancias', pasos: [
        { donde: { boton: 'Mi liquidación' }, titulo: 'Lo que te toca', texto: 'Los turnos que atendiste y cuánto te corresponde cobrar.' },
        { donde: { boton: 'Mis gastos' }, titulo: 'Anotá tus gastos', texto: 'Herramientas, viajes, un curso. Los ves solo vos, y sabés cuánto te queda limpio.' },
        { donde: { boton: 'Mis métricas' }, titulo: 'Cómo venís', texto: 'Tus mejores días y los servicios que más hacés.' },
      ] }
      : { titulo: 'Ganancias', pasos: [
        { donde: { boton: 'Este mes' }, titulo: 'Elegí el período', texto: 'Todo lo de abajo cambia según lo que elijas.' },
        q.solo
          ? { donde: { boton: 'Lo que atendiste' }, titulo: 'Lo que facturaste', texto: 'Se suma solo cada vez que marcás un turno como atendido.' }
          : { donde: { boton: 'Liquidaciones' }, titulo: 'Cuánto le toca a cada uno', texto: `Se calcula solo, según cómo cobra. Tocá a alguien para ver el detalle${q.puedeLiquidar ? ' y anotar que le pagaste' : ''}.` },
        { donde: { boton: q.solo ? 'Gastos' : 'Gastos y adelantos' }, titulo: 'Anotá lo que se va', texto: q.solo ? 'Alquiler, insumos, luz. Se restan y ves cuánto te queda.' : 'Alquiler, insumos, o plata que le adelantaste a alguien: se le descuenta sola.' },
        { donde: { boton: 'Métricas' }, titulo: 'Cómo viene el negocio', texto: 'Los mejores días y los servicios que más dejan.' },
      ] }

    case 'facturas': return { titulo: 'Facturas', pasos: [
      { donde: { boton: 'Quiero facturar' }, titulo: 'Activalo una sola vez', texto: 'Te muestra qué hacer en ARCA y qué datos cargar. Es opcional.', opcional: true },
      { donde: { texto: 'Tus datos fiscales', tarjeta: true }, titulo: 'Tus datos', texto: 'Con el CUIT y la condición que pongas acá salen tus facturas.', opcional: true },
      { titulo: 'Facturá un turno', texto: 'Abrí un turno ya atendido y tocá "Facturar". Acá te queda la lista de todas.' },
    ] }

    // ── Reservas ──
    case 'reglas': return { titulo: 'las Reglas de reserva', pasos: [
      { donde: { ayuda: 'reglas-estilos' }, titulo: 'Elegí cómo trabajar', texto: 'Tres maneras ya armadas, de la más flexible a la más firme. Tocá una y listo.' },
      { donde: { ayuda: 'reglas-ajustar' }, titulo: 'Cambiá lo que quieras', texto: 'Tocá una regla y elegí otro valor, o escribí el tuyo. Ninguna es obligatoria.' },
      { donde: { ayuda: 'reglas-leen' }, titulo: 'Tu política, ya escrita', texto: 'Se arma sola con lo que elegís. Copiala para tus redes o un cartel.' },
      { donde: { boton: 'Ver como', parcial: true }, titulo: 'Mirá cómo queda', texto: 'Te muestra la reserva como la ve quien saca el turno.' },
    ] }

    case 'mensajes': return { titulo: 'los recordatorios', pasos: [
      { donde: { ayuda: 'mensajes-hoy' }, titulo: 'Quién falta confirmar', texto: 'Si alguien no confirmó su turno de hoy, aparece acá.', opcional: true },
      { donde: { ayuda: 'mensajes-chat' }, titulo: 'Esto es lo que lee', texto: `Los mensajes que recibe cada ${cliente}, en orden. Tocá uno para cambiarlo.` },
      { donde: { ayuda: 'mensajes-editor' }, titulo: 'Cambialo acá', texto: 'Qué dice, cuándo y por dónde sale. El globo cambia mientras escribís.', opcional: true },
      { donde: { ayuda: 'mensajes-avisos' }, titulo: 'Los correos', texto: 'Prendé o apagá cada uno con un toque. Se guarda solo.', opcional: true },
    ] }

    case 'pagos': return { titulo: 'Pagos', pasos: [
      conSena
        ? { donde: { texto: 'Señas por cobrar', tarjeta: true }, titulo: 'Las que faltan', texto: 'Si te la pagan en mano o por transferencia, tocá "Registrar" y queda anotada.' }
        : { donde: { texto: 'Señas', tarjeta: true }, titulo: 'Hoy no pedís seña', texto: `Tus ${clientes} reservan sin pagar nada. Si querés pedirla, se prende en Reglas de reserva.` },
      { donde: { texto: 'Cobro online', tarjeta: true }, titulo: 'Cobrá al reservar', texto: 'Conectá tu Mercado Pago y te pagan desde tu página. La plata va directo a tu cuenta.', opcional: true },
    ] }

    // ── Configuración ──
    case 'configuracion/negocio': return { titulo: 'los Datos del negocio', pasos: [
      { donde: { texto: 'Tu link de reservas', tarjeta: true }, titulo: 'Tu link', texto: 'Copialo y ponelo en tu Instagram y en tu WhatsApp: ahí te reservan.' },
      { donde: { texto: 'Logo', tarjeta: true }, titulo: 'Tu logo', texto: 'Subí una imagen. Va arriba de todo en tu página.', opcional: true },
      { donde: { texto: 'Contacto', tarjeta: true }, titulo: 'Dónde te escriben', texto: 'Tu WhatsApp aparece en tu página, para el que tenga una duda.' },
    ] }
    case 'configuracion/horarios': return { titulo: 'los Horarios', pasos: [
      { donde: { texto: 'Horario semanal', tarjeta: true }, titulo: 'Cuándo atendés', texto: 'Marcá los días y el horario. Fuera de eso nadie puede reservar.' },
      { donde: { texto: 'Días especiales y feriados', tarjeta: true }, titulo: 'Un día distinto', texto: 'Para un feriado, o un día que cerrás más temprano.' },
      { donde: { texto: 'Vacaciones', tarjeta: true }, titulo: 'Te vas unos días', texto: 'Cerrás la agenda entre dos fechas, sin tocar tu horario de siempre.' },
    ] }
    case 'configuracion/apariencia': return { titulo: 'la Apariencia', pasos: [
      { donde: { texto: 'Plantilla' }, titulo: 'Elegí un diseño', texto: `Son diseños pensados para ${minuscula(r.label)}. Tocá uno y miralo antes de guardar.` },
      { donde: { texto: 'Colores', tarjeta: true }, titulo: 'Ponele tu color', texto: 'Es el de los botones y los detalles de tu página.' },
      { donde: { texto: 'Portada', tarjeta: true }, titulo: 'Tu foto', texto: `Es lo primero que ven tus ${clientes} al entrar.` },
      { donde: { boton: 'Guardar cambios' }, titulo: 'Guardá para publicar', texto: 'Hasta que no guardes, tu página sigue como estaba.', opcional: true },
    ] }
    case 'configuracion/dominio': return { titulo: 'el Dominio', pasos: [
      { titulo: 'Ya tenés tu dirección', texto: 'La de Órbita es gratis y ya funciona. Un dominio propio es opcional.' },
      { donde: { texto: 'Vincular un dominio que ya tenés' }, titulo: 'Si ya tenés uno', texto: 'Escribilo acá y te decimos cómo conectarlo.', opcional: true },
      { donde: { texto: 'Comprar un dominio nuevo' }, titulo: 'Si querés uno nuevo', texto: 'Buscá el nombre y lo comprás desde acá. Queda conectado solo.', opcional: true },
    ] }
    case 'configuracion/suscripcion': return { titulo: 'la Suscripción', pasos: [
      { donde: { texto: 'Tu plan', tarjeta: true }, titulo: 'Qué tenés hoy', texto: 'Tu plan, cuánto sale y cuándo se renueva.' },
      { donde: { texto: 'Avanzado', tarjeta: true }, titulo: 'El Avanzado', texto: 'Suma herramientas a tu plan. Lo agregás o lo sacás desde acá.', opcional: true },
      { donde: { texto: 'Cambiar de plan', tarjeta: true }, titulo: 'Si cambia tu equipo', texto: 'Elegí el plan según cuántos atienden.', opcional: true },
    ] }

    // ── Avanzado ──
    case 'avanzado': return { titulo: 'Avanzado', pasos: [
      { titulo: 'Herramientas para crecer', texto: `Para que tus ${clientes} vuelvan, no falten y te compren más. Cada dibujo es lo que les llega.` },
      { donde: { ayuda: 'avanzado-primera' }, titulo: 'Empezá por esta', texto: `Es de las que mejor andan para ${minuscula(r.label)}. Tocala para elegir cómo la querés y encenderla.` },
    ] }
    case 'avanzado/fidelidad': return { titulo: 'la Tarjeta de fidelidad', pasos: [
      { donde: { texto: '¿Cómo premiás?', tarjeta: true }, titulo: 'Sellos o puntos', texto: 'Con sellos, cada tantos turnos uno sale gratis. Con puntos, los cambian por premios.', opcional: true },
      { donde: { texto: '¿Qué turno es el de regalo?', tarjeta: true }, titulo: 'Cuándo llega el premio', texto: 'Solo cuentan los turnos que marcás como atendidos.', opcional: true },
      { donde: { texto: '¿Cuál es el regalo?', tarjeta: true }, titulo: 'Qué se lleva', texto: 'El turno gratis, o con descuento. Se aplica solo al reservar.', opcional: true },
      { donde: { texto: '¿Cuántos puntos da un turno?', tarjeta: true }, titulo: 'Cuánto suma', texto: 'Los puntos se suman solos cuando marcás el turno como atendido.', opcional: true },
      { donde: { texto: '¿Por qué los cambian?', tarjeta: true }, titulo: 'Qué pueden canjear', texto: 'Cargá los premios y cuántos puntos sale cada uno.', opcional: true },
      PRENDER(`Tus ${clientes} la ven en el link de su turno.`),
    ] }
    case 'avanzado/membresias': return { titulo: 'las Membresías', pasos: [
      { donde: { texto: 'Tus membresías', tarjeta: true }, titulo: 'Armá la tuya', texto: 'Tocá una para cambiarle el nombre y el precio. Con "Agregar" sumás otra.' },
      { donde: { texto: '¿Qué incluye?', tarjeta: true }, titulo: 'Qué entra por mes', texto: 'Qué servicios y cuántas veces. Cada turno que reserva se descuenta solo.', opcional: true },
      { donde: { texto: '¿Cómo te la pagan?', tarjeta: true }, titulo: 'Cobrala como quieras', texto: 'Por alias, en efectivo o como arreglen. El pago lo anotás vos en su ficha: cuándo y cómo.' },
      PRENDER('Quién la tiene lo ves en su ficha.'),
    ] }
    case 'avanzado/mostrador': return { titulo: 'el QR del mostrador', pasos: [
      { donde: { texto: 'Imprimilo', tarjeta: true }, titulo: 'Un cartel para siempre', texto: 'Bajalo, imprimilo y dejalo a la vista. El QR no cambia, aunque toques algo acá.' },
      { donde: { texto: '¿Pueden avisar que llegaron sin turno?', tarjeta: true }, titulo: 'Quien llega sin turno', texto: 'Te aparece en el Resumen y en la Agenda, y vos decidís cuándo lo atendés.' },
      { donde: { texto: '¿Dónde te dejan una reseña?', tarjeta: true }, titulo: 'Tus reseñas', texto: 'Pegá una vez tu enlace de Google. Después de cada turno les pedimos que te dejen una.' },
      PRENDER('Nada pasa solo: cada pedido lo aceptás vos.'),
    ] }
    case 'avanzado/faltas': return { titulo: 'la Regla para quien falta', pasos: [
      { donde: { texto: 'Con una falta, ¿cuánta seña deja?', tarjeta: true }, titulo: 'Si faltó una vez', texto: 'La próxima reserva con seña, y el turno queda hasta que lo confirmes vos.' },
      { donde: { texto: '¿Cuándo ya no reserva solo?', tarjeta: true }, titulo: 'Si falta seguido', texto: 'Después de esas faltas, tu página le pide que te escriba.' },
      PRENDER('Si vuelve y lo atendés, empieza de cero.'),
    ] }
    case 'avanzado/volver': return { titulo: 'Te toca volver', pasos: [
      { donde: { ayuda: 'volver-tiempos' }, titulo: 'Elegí el tiempo', texto: 'Tocá un servicio y elegí cada cuánto conviene volver. "Usar sugeridos" los completa por vos.', opcional: true },
      { donde: { ayuda: 'avanzado-vista' }, titulo: 'El aviso sale solo', texto: 'Le llega por WhatsApp con el link para reservar. Antes, Meta revisa el mensaje una vez.' },
      { donde: { ayuda: 'volver-quienes' }, titulo: 'A quién escribirle', texto: 'También podés escribirles vos, desde esta lista.' },
      PRENDER('A quien ya tiene turno no le llega nada.'),
    ] }
    case 'avanzado/catalogo': return { titulo: 'el Catálogo online', pasos: [
      { donde: { texto: 'Nuevo producto', tarjeta: true }, titulo: 'Cargá un producto', texto: 'Nombre, precio y una foto. Con foto se venden mejor.', opcional: true },
      { donde: { texto: 'Tus productos', tarjeta: true }, titulo: 'Tu lista', texto: 'Tocá uno para cambiarlo, moverlo o decir que se terminó.' },
      PRENDER('Te los piden por WhatsApp y los retiran en tu local.'),
    ] }

    // ── Formularios y fichas ──
    case 'servicios/form': return { titulo: 'un servicio', pregunta: '¿Querés ver cómo se carga un servicio?', pasos: [
      { donde: { texto: 'Nombre', campo: true }, titulo: 'Cómo se llama', texto: `Corto y claro, por ejemplo «${ejemplo}».` },
      { donde: { texto: 'Duración', campo: true }, titulo: 'Cuánto dura', texto: 'Es lo que ocupa en tu agenda. Sumale el tiempo que necesitás entre uno y otro.' },
      { donde: { texto: 'Precio', campo: true }, titulo: 'Cuánto sale', texto: conSena ? 'Abajo te decimos cuánto se pide de seña.' : 'Es el que se ve en tu página.' },
      { donde: { ayuda: 'turnos-servicio-online' }, titulo: 'Dónde se reserva', texto: 'Prendido, aparece en tu página. Después guardalo con el botón de abajo.' },
    ] }

    case 'agenda/nuevo': return { titulo: 'un turno nuevo', pregunta: '¿Querés ver cómo se da un turno?', pasos: [
      { donde: { ayuda: 'turnos-nt-cliente' }, titulo: 'Para quién es', texto: 'Escribí el nombre y elegilo. Si viene por primera vez, lo agregás ahí mismo.', opcional: true },
      { donde: { texto: 'Servicio', campo: true }, titulo: 'Qué se va a hacer', texto: 'Elegí el servicio. La duración y el precio se completan solos.' },
      { donde: { ayuda: 'turnos-nt-quien' }, titulo: porPersona ? 'Con quién' : 'En qué lugar', texto: 'Los horarios libres cambian según lo que elijas.', opcional: true },
      { donde: { ayuda: 'turnos-nt-cuando' }, titulo: 'Día y hora', texto: 'Solo ves lo que está libre. Si ya vino, tocá "Ya vino, sin turno" y elegí a qué hora fue.' },
    ] }

    case 'agenda/turno': return { titulo: 'un turno', pregunta: '¿Querés ver qué podés hacer con un turno?', pasos: [
      { titulo: 'Todo sobre este turno', texto: `Qué se va a hacer, cuánto sale y los datos del ${cliente}.` },
      { donde: { boton: 'Confirmar turno' }, titulo: 'Confirmalo', texto: 'Queda firme en tu agenda.', opcional: true },
      { donde: { boton: 'Marcar atendido' }, titulo: 'Cuando ya vino', texto: 'Marcalo y se suma a tus ganancias y a su historial. Si no vino, tocá "Ausente".', opcional: true },
      { donde: { boton: 'Cobrar', parcial: true }, titulo: 'Cuando te paga', texto: 'Anotá cuánto y cómo pagó. Si te equivocás, lo deshacés.', opcional: true },
      { donde: { boton: 'Cambiar el servicio' }, titulo: 'Si quiere hacerse otra cosa', texto: 'Elegís otro servicio, y cambian solos el precio y la duración.', opcional: true },
      { donde: { boton: 'Mover' }, titulo: 'Cambialo de día u hora', texto: 'Elegís otro lugar libre. Con "Cancelar turno", el horario vuelve a quedar disponible.', opcional: true },
    ] }

    case 'clientes/nuevo': return { titulo: `un ${cliente} nuevo`, pregunta: `¿Querés ver cómo se agrega un ${cliente}?`, pasos: [
      { donde: { texto: 'Nombre y apellido', campo: true }, titulo: 'Quién es', texto: 'Es lo único obligatorio.' },
      { donde: { texto: 'Teléfono', campo: true }, titulo: 'Su celular', texto: 'Así le podés escribir por WhatsApp desde acá.' },
      ...si(esSalud(r), { donde: { texto: 'Cobertura', campo: true }, titulo: 'Su cobertura', texto: 'Obra social o prepaga. Si no tiene, dejá Particular.' }),
      { donde: { texto: 'Nota', campo: true }, titulo: 'Algo para acordarte', texto: 'La ve solo tu equipo. Después tocá "Agregar".' },
    ] }

    case 'clientes/ficha': return { titulo: 'la ficha', pregunta: `¿Querés ver qué hay en la ficha de un ${cliente}?`, pasos: [
      { donde: { ayuda: 'turnos-ficha-numeros' }, titulo: 'Cómo viene', texto: 'Cuántas veces vino, cuándo fue la última y si faltó alguna vez.' },
      { donde: { texto: 'Historial' }, titulo: 'Todo lo que se hizo', texto: 'Sus turnos anteriores. Tocá uno para abrirlo.' },
      { donde: { boton: 'Agendar turno' }, titulo: 'Dale el próximo', texto: 'El turno nuevo ya queda a su nombre.', opcional: true },
    ] }

    case 'equipo/invitar': return { titulo: 'una invitación', pregunta: '¿Querés ver cómo se suma a alguien?', pasos: [
      { donde: { texto: 'Nombre completo', campo: true }, titulo: 'Quién es', texto: porPersona ? `Con este nombre lo ven tus ${clientes} al reservar.` : 'Con este nombre lo ves en tu equipo.' },
      { donde: { texto: 'Email', campo: true }, titulo: 'Su email', texto: 'Ahí le llega el acceso, con una contraseña para entrar la primera vez.' },
      { donde: { ayuda: 'turnos-inv-roles' }, titulo: 'Qué va a poder hacer', texto: 'Elegí un rol: abajo dice para qué es. Después tocá "Enviar invitación".' },
    ] }

    case 'equipo/persona': return { titulo: 'esta ficha', pregunta: '¿Querés ver qué se puede cambiar acá?', pasos: [
      { donde: { texto: 'Nombre y apellido', campo: true }, titulo: 'Sus datos', texto: porPersona ? `Es el nombre que ven tus ${clientes} al reservar.` : 'El nombre con el que aparece en tu equipo.' },
      { donde: { texto: 'Rol', campo: true }, titulo: 'Qué puede hacer', texto: 'De su rol depende lo que ve cuando entra al panel.', opcional: true },
      ...(porPersona
        ? [{ donde: { texto: 'Su agenda' }, titulo: 'Cuándo atiende', texto: 'Sus días y su horario. Solo ahí le pueden reservar.', opcional: true }]
        : [{ donde: { texto: 'Dónde atiende', campo: true }, titulo: 'Dónde atiende', texto: 'Lo que se hace en ese lugar cuenta para lo que le toca cobrar.', opcional: true }]),
      { donde: { texto: 'Cómo cobra' }, titulo: 'Cómo cobra', texto: 'Comisión, sueldo o las dos cosas. Con eso, Ganancias calcula solo cuánto le toca.', opcional: true },
    ] }

    case 'equipo/rol': return { titulo: 'un rol', pregunta: '¿Querés ver cómo se arma un rol?', pasos: [
      { donde: { texto: 'Nombre del rol', campo: true }, titulo: 'Ponele un nombre', texto: 'Por ejemplo, «Recepción». Después se lo das a quien quieras.' },
      { donde: { texto: 'Empezar desde', campo: true }, titulo: 'No arranques de cero', texto: 'Copiá uno parecido y cambiá solo lo que haga falta.', opcional: true },
      { donde: { ayuda: 'turnos-rol-atiende' }, titulo: 'Si atiende turnos', texto: porPersona ? 'Prendelo y va a tener su columna en la agenda.' : 'Prendelo si le vas a dar turnos.' },
      { titulo: 'Qué puede ver', texto: 'Más abajo elegís cada permiso: no, solo lo suyo, o todo.' },
    ] }

    case 'espacios/form': return { titulo: 'un espacio', pregunta: '¿Querés ver cómo se carga?', pasos: [
      { donde: { texto: 'Nombre', campo: true }, titulo: 'Cómo le decís', texto: 'Con ese nombre lo ves en tu agenda.' },
      { donde: { texto: 'Días' }, titulo: 'Qué días se usa', texto: 'Apagá los días que no esté disponible.' },
      { donde: { texto: 'Horario' }, titulo: 'En qué horario', texto: 'El mismo del negocio, o uno propio. Después guardalo con el botón de abajo.' },
    ] }

    case 'ganancias/gasto': return { titulo: 'un gasto', pregunta: '¿Querés ver cómo se anota un gasto?', pasos: [
      ...si(!q.solo && !q.propiasGanancias, { donde: { texto: 'Qué es' }, titulo: 'Gasto o adelanto', texto: 'Un adelanto es plata que le diste a alguien: se le descuenta de su próximo pago.', opcional: true }),
      { donde: { texto: 'Monto', campo: true }, titulo: 'Cuánto fue', texto: 'Poné el total que pagaste.' },
      { donde: { texto: 'En qué', campo: true }, titulo: 'En qué se fue', texto: 'Escribilo, o tocá uno de los de siempre. Después tocá "Guardar".', opcional: true },
    ] }
  }
  return undefined
}
