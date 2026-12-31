// Lo que dice Orbi en el alta por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md). Aparte de la lógica para poder ajustar el
// tono sin tocar la máquina de estados. Mismo estilo que el bot de ventas (contenido.ts de instagram-ventas): mensajes
// cortos, de a uno, sin emojis. La única excepción a "sin listas" es el resumen final (resumenDeLaTienda, accesoAlPanel
// y primerosPasos), que el dueño va a querer volver a leer. Los precios NUNCA van escritos acá: salen de SubscriptionsService.ofertaPublica()
// (el repo es público y la campaña se prende y apaga desde el super panel).

import { NOMBRE_PLAN_TURNOS, PLANES_TURNOS, type PlanTurnos } from '../../../subscriptions/planes-turnos';

/** Precios que dice Orbi: los de lista y, si hay, la campaña vigente. */
export interface PreciosDeAlta {
  base: number;
  avanzado: number;
  campania: { base: number; avanzado: number; meses: number } | null;
}

/**
 * La versión de los Términos que se acepta en el chat: la fecha de "Última actualización" de
 * apps/web/src/modules/landing/components/ui/LegalModal.tsx. Si cambian los Términos, cambia esto.
 */
export const TERMINOS_VERSION = '2026-10-06';

export const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;

export function fechaCorta(d: Date): string {
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' });
}

/** Viene de ver su muestra: ya sabe qué es y cuánto sale. */
export const DESDE_LA_MUESTRA = '¡Buenísimo! Tus productos ya están: faltan el link, tu email y aceptar los términos.';

/** Cuánto salen los dos planes después de la prueba, con el precio de la campaña si hay. */
function precioDespues(p: PreciosDeAlta): string {
  return p.campania
    ? `el plan Base sale ${pesos(p.campania.base)} y el Avanzado ${pesos(p.campania.avanzado)} por mes los primeros ${p.campania.meses} ${p.campania.meses === 1 ? 'mes' : 'meses'} (precio de lanzamiento, mientras queden lugares); luego, ${pesos(p.base)} y ${pesos(p.avanzado)}`
    : `el plan Base sale ${pesos(p.base)} por mes y el Avanzado ${pesos(p.avanzado)}`;
}

/** Orbi como asistente en el chat es del Avanzado (19/12): se dice desde el principio, para que nadie se lleve una sorpresa al pagar. */
const SEGUIR_CONMIGO = 'Para seguir manejándola conmigo desde este chat, elegís el Avanzado.';

/**
 * Paso 1: qué se hace y cuánto sale. Desde el primer mensaje (pedido del usuario, 08/12). El plan no se pregunta: se cuenta que
 * los días gratis son con el Avanzado, y que eso incluye tenerlo a Orbi de asistente en el chat (pedido del usuario, 19/12).
 *
 * Con Turnos abierto (`turnos`: desde cuánto sale el plan más barato de Turnos) se ofrecen las dos cosas, porque todavía
 * no se sabe a qué se dedica. Si ya pidió su agenda ("crear mi agenda", `soloTurnos`), se habla solo de Turnos: su
 * prueba es con todo incluido y el plan se elige al terminar, según el tamaño del equipo.
 */
export function condiciones(
  dias: number,
  p: PreciosDeAlta,
  turismo = false,
  porWhatsapp = false,
  turnos?: { desde: number | null; soloTurnos?: boolean },
): string[] {
  const final = 'Sin permanencia: si no te sirve, no pagás nada.';
  if (turnos?.soloTurnos) {
    return [
      'Te armo tu página de reservas acá mismo, en un par de minutos: te sacan turno solos, a cualquier hora, y vos ves todo en tu agenda.',
      `Los primeros ${dias} días son gratis y sin tarjeta, con todo incluido.${porWhatsapp ? ' Eso incluye tenerme de asistente en este chat: me pedís que anote un turno o que cierre una tarde, y lo hago.' : ''}${turnos.desde ? ` Después, el plan sale desde ${pesos(turnos.desde)} por mes, según el tamaño de tu equipo.` : ''} ${final}`,
      '¿Arrancamos?',
    ];
  }
  if (turnos && !turismo) {
    const deTurnos = turnos.desde ? `, y una página de turnos desde ${pesos(turnos.desde)} por mes` : '';
    return [
      'Te armo tu tienda online, o tu página de reservas si das turnos, acá mismo y en un par de minutos.',
      `Los primeros ${dias} días son gratis y sin tarjeta, con todo incluido.`,
      `Después, en una tienda ${precioDespues(p)}${deTurnos}.${porWhatsapp ? ` ${SEGUIR_CONMIGO}` : ''} ${final}`,
      '¿Arrancamos?',
    ];
  }
  const asistente = turismo
    ? 'Eso incluye tenerme de asistente en este chat: me mandás las fotos de tus destinos y los cargo, o me pedís un cambio y lo hago.'
    : 'Eso incluye tenerme de asistente en este chat: me mandás la foto de un producto y lo cargo, o me pedís un cambio de precio y lo hago.';
  return [
    turismo
      ? 'Te armo la página de tu servicio de turismo o traslados acá mismo, en un par de minutos: tus destinos, tus vehículos y un botón para que te consulten por WhatsApp.'
      : 'Te armo tu tienda online acá mismo, en un par de minutos.',
    `Los primeros ${dias} días son gratis y sin tarjeta, con el plan *Avanzado*, el más completo.${porWhatsapp ? ` ${asistente}` : ''}`,
    `Después, ${precioDespues(p)}.${porWhatsapp ? ` ${SEGUIR_CONMIGO}` : ''} ${final}`,
    '¿Arrancamos?',
  ];
}

/**
 * El equipo venía hablando y activa a Orbi en la charla de alguien que ya dijo que sí (pedido de Mateo, 23/12/2026): arranca con
 * lo que hace falta, sin la presentación ni el botón «Empezar».
 */
export const arrancaAlActivar = (dias: number, p: PreciosDeAlta, turismo: boolean, turnos?: { desde: number | null }): string =>
  turnos
    ? '¡Hola! Soy Orbi, el asistente de Órbita. Veo que querés armar tu página de reservas, así que seguimos por acá.\n\n' +
      'Necesito el nombre del negocio, tus servicios, tus horarios y un email. Son un par de minutos.\n\n' +
      `Los primeros ${dias} días son gratis y sin tarjeta.${turnos.desde ? ` Después, el plan sale desde ${pesos(turnos.desde)} por mes, según cuántos atienden,` : ' Después elegís tu plan,'} sin permanencia.`
    : `¡Hola! Soy Orbi, el asistente de Órbita. Veo que querés armar ${turismo ? 'tu página' : 'tu tienda'}, así que seguimos por acá.\n\n` +
  `Necesito el nombre del negocio, ${turismo ? 'tu ciudad, tus vehículos' : 'qué vendés'} y un email. Son un par de minutos.\n\n` +
  `Los primeros ${dias} días son gratis y sin tarjeta. Después, ${precioDespues(p)}, sin permanencia.`;
export const NOMBRE_AL_ACTIVAR = 'Empecemos: ¿cómo se llama tu negocio?';
/** Había dejado el alta por la mitad: se sigue desde la pregunta donde quedó. */
export const sigueAlActivar = (que: string): string => `¡Hola! Soy Orbi, el asistente de Órbita. Seguimos con ${que} desde donde quedó.`;

export const PIDE_NOMBRE = '¡Buenísimo! ¿Cómo se llama tu negocio?';
export const NOMBRE_INVALIDO = 'Contame el nombre del negocio, de 2 a 60 letras. Por ejemplo: Ropa Lucía.';
export const NOMBRE_NO_PERMITIDO = 'Ese nombre no lo puedo usar. ¿Probamos con otro?';

/**
 * `que`: true (turismo) o "Tu página" dicen página: una de turismo, o mientras no se sabe si es una tienda o un negocio
 * de Turnos. Si no, "Tu tienda".
 */
export const ofreceLink = (url: string, que: boolean | string = false) =>
  `${typeof que === 'string' ? que : `Tu ${que ? 'página' : 'tienda'}`} va a estar en ${url}. ¿Te gusta así?`;
export const PIDE_LINK =
  '¿Qué link querés? Escribí solo la primera parte, sin espacios. Por ejemplo: ropalucia (queda ropalucia.orbita.site).';
export const linkNoDisponible = (motivo?: string) =>
  `${motivo ? `${motivo}.` : 'Ese link ya está usado.'} Probá con otro.`;

export const PIDE_RUBRO = '¿Qué vendés? Contámelo con tus palabras, por ejemplo: ropa de mujer y accesorios.';
/** Con Turnos abierto: puede vender productos o atender con turno. */
export const PIDE_RUBRO_O_SERVICIO = '¿Qué vendés o a qué te dedicás? Contámelo con tus palabras, por ejemplo: ropa de mujer, o soy barbero.';
/** Ya dijo que da turnos ("crear mi agenda", o tocó "Doy turnos"). */
export const PIDE_SERVICIO = '¿A qué te dedicás? Contámelo con tus palabras, por ejemplo: barbería, uñas, kinesiología o psicología.';
export const confirmaRubro = (nombres: string[]) => `Te anoto como: ${nombres.join(', ')}. ¿Está bien?`;
export const ELEGI_RUBRO = 'Elegí el que más se parezca. Si no está, tocá "Otro".';

/** Un solo mensaje que explica las dos, para que no haga falta preguntar (pedido de Mateo, 24/12/2026). */
export const PIDE_MODO = [
  '¿Cómo querés vender?',
  '',
  '*Carrito y pago*: funciona como una tienda online. Tu cliente elige los productos, pone sus datos y hace el pedido solo. A vos te llega el pedido armado.',
  '',
  '*Solo catálogo*: es una vidriera. Tu cliente mira los productos y, si algo le gusta, te escribe por WhatsApp. La venta la cerrás vos en el chat.',
  '',
  'Lo podés cambiar cuando quieras.',
].join('\n');

export const PIDE_EMAIL = '¿A qué email te mandamos los avisos de tu cuenta?';
export const EMAIL_INVALIDO = 'No me parece un email válido. Escribilo así: nombre@gmail.com';
export const emailUsado = (login: string, que = 'tienda') =>
  `Ese email ya tiene una cuenta en Órbita. Si es tuya, entrá desde ${login} (ahí mismo podés recuperar la contraseña). Si querés crear otra ${que}, escribime otro email.`;

export const terminos = (sitio: string) =>
  `Último paso: para crearla tenés que aceptar los Términos (${sitio}/terminos) y la Política de privacidad (${sitio}/privacidad).`;

export const CREANDO = 'Perfecto, estoy creando tu tienda...';
export const CREANDO_TURNOS = 'Perfecto, estoy creando tu página de reservas...';

// ── Turismo / Traslados ────────────────────────────────────────────────────
// Lo que cambia cuando quien escribe tiene una agencia, hace traslados o excursiones (ver RUBRO_TURISMO en rubros.ts):
// no es una tienda con productos y carrito, es una página con sus destinos, y le consultan por WhatsApp.

/**
 * Lo que la IA tiene que saber cuando habla con alguien de turismo (se suma al prompt de ventas, que habla de tiendas).
 * Solo nombra lo que la página de turismo tiene de verdad (apps/web/src/modules/turismo).
 */
export const SABE_DE_TURISMO =
  'Esta persona trabaja en turismo o traslados: tiene una agencia, un taxi, un remís o una combi, o hace excursiones. Para ese rubro Órbita no arma una tienda con carrito: ' +
  'arma una página con sus destinos y traslados (fotos, qué incluye y la tarifa, o "a consultar"), sus vehículos (foto, cuántos pasajeros entran y si tiene aire), un botón para que lo llamen o le consulten por WhatsApp, ' +
  'testimonios de pasajeros, un blog, una sección Sobre nosotros, una sección opcional de Choferes y 10 diseños para elegir. ' +
  'No tiene cobro de viajes ni de señas, agenda de viajes ni venta de asientos: el viaje lo coordina con su pasajero. ' +
  'Los días gratis y los precios son los mismos. Hablale de "tu página" y "tus destinos", nunca de productos, stock, carrito ni pedidos. ' +
  'No le ofrezcas la tienda de ejemplo: es de ropa. Si quiere arrancar, que escriba "crear mi página".';

export const PIDE_NOMBRE_TURISMO = '¡Buenísimo! ¿Cómo se llama tu agencia o tu servicio?';
export const NOMBRE_INVALIDO_TURISMO = 'Contame el nombre, de 2 a 60 letras. Por ejemplo: Traslados Iguazú.';
export const PIDE_LINK_TURISMO =
  '¿Qué link querés? Escribí solo la primera parte, sin espacios. Por ejemplo: trasladosiguazu (queda trasladosiguazu.orbita.site).';
export const PIDE_CIUDAD = '¿Desde qué ciudad salís? Aparece en tu página y ayuda a que te encuentren en Google. Por ejemplo: Puerto Iguazú, Misiones.';
export const CIUDAD_INVALIDA = 'Escribime solo la ciudad y la provincia. Por ejemplo: Puerto Iguazú, Misiones.';
export const PIDE_VEHICULOS =
  '¿En qué vehículos llevás a la gente? Contame el modelo y cuántos pasajeros entran. Por ejemplo: Toyota Corolla, 4 pasajeros con aire, y una Trafic para 8. Las fotos me las mandás después.';
export const VEHICULOS_INVALIDOS = 'No te entendí los vehículos. Escribilos uno por renglón, con el modelo y cuántos pasajeros entran. Por ejemplo: Toyota Corolla, 4 pasajeros.';
export const confirmaVehiculos = (lista: string) => `Anoté:\n${lista}\n\n¿Está bien?`;
/** Traslados apagado en Superadmin → Wizard: no se crea por acá, igual que en la web. El pedido pasa al equipo. */
export const TRASLADOS_CERRADO = 'Las páginas para traslados todavía no las puedo crear por acá. Ya le pasé tu pedido al equipo y te escriben por este mismo chat.';
export const CREANDO_TURISMO = 'Perfecto, estoy creando tu página...';
export const DUDAS_TURISMO = 'Dale, preguntame lo que quieras. Cuando quieras arrancar, escribí "crear mi página".';
export const CANCELADA_TURISMO = 'Listo, lo dejamos acá. Cuando quieras retomarlo, escribí "crear mi página".';
export const SIN_TERMINOS_TURISMO = 'Sin problema. Si después querés crearla, escribí "crear mi página" y seguimos.';
export const RECORDATORIO_TURISMO = 'Hola, ¿seguimos con tu página? Quedó a mitad de camino. Si preferís dejarlo, escribí "cancelar".';

/** El renglón del plan, igual en los dos resúmenes. */
const lineaDelPlan = (t: { vence: Date; precios: PreciosDeAlta; porWhatsapp?: boolean }) =>
  `- Plan *Avanzado* gratis hasta el ${fechaCorta(t.vence)}, sin tarjeta${t.porWhatsapp ? ' (conmigo de asistente en este chat)' : ''}. Después, ${precioDespues(t.precios)}.${t.porWhatsapp ? ` ${SEGUIR_CONMIGO}` : ''} Antes de que venza te avisamos por email con el link para activarlo.`;

/** Cierre del alta de turismo, mensaje 1 de 3. */
export function resumenDeTurismo(t: { nombre: string; url: string; rubro: string; ciudad?: string | null; vehiculos?: string[]; email: string; vence: Date; precios: PreciosDeAlta; porWhatsapp?: boolean }): string {
  return [
    `¡Listo! *${t.nombre}* ya está online: ${t.url}`,
    '',
    'Te dejo el resumen:',
    `- Rubro: ${t.rubro}`,
    ...(t.ciudad ? [`- Salís desde ${t.ciudad}`] : []),
    ...(t.vehiculos?.length ? [`- ${t.vehiculos.length === 1 ? 'Tu vehículo' : 'Tus vehículos'}: ${t.vehiculos.join(', ')}`] : []),
    '- Tus destinos y traslados se muestran con fotos y tarifa (o "a consultar"), y te consultan por WhatsApp a este número.',
    `- Email de la cuenta: ${t.email}`,
    lineaDelPlan(t),
  ].join('\n');
}

/**
 * Cierre del alta de turismo si el dueño NO maneja su página por este chat (lleva el botón "Cómo cargo destinos"). Si la maneja,
 * los pasos van de a uno: whatsapp-dueno-pasos.ts.
 */
export function primerosPasosTurismo(): string {
  const pasos = [
    'Cargá tus destinos y traslados en tu panel, en Destinos: fotos, qué incluye y la tarifa (o "a consultar").',
    'Subí las fotos de tus vehículos en Mi Página.',
    'Completá Sobre nosotros y elegí una de las 10 plantillas de turismo en Mi Página.',
    'Confirmá tu email en Mi perfil (te llega un código): ahí te avisamos antes de que termine la prueba.',
  ];
  return [
    '*Primeros pasos*',
    ...pasos.map((p, i) => `${i + 1}. ${p}`),
    '',
    'Compartí el link en tu Instagram y en tu estado de WhatsApp. Cualquier duda, escribime por acá.',
  ].join('\n');
}

export const COMO_CARGO_DESTINOS = [
  'Entrá a tu panel, andá a Destinos y cargá cada uno con sus fotos, qué incluye y la tarifa (o "a consultar por WhatsApp").',
  'Las zonas (por ejemplo Argentina, Brasil, Aeropuertos, Excursiones) las armás en Destinos → Zonas / Categorías.',
];

/** "Cómo cargo destinos" cuando el dueño puede manejar su página desde este mismo chat. */
export const COMO_CARGO_DESTINOS_POR_WHATSAPP = [
  'Mandame acá mismo varias fotos juntas de los lugares a los que llevás gente (hasta 10 por envío), sin texto. Reconozco cada lugar, le armo la descripción y la zona, y te pregunto una sola vez si van con tarifa o "a consultar".',
  'Si preferís de a uno: una foto con el nombre, la zona, qué incluye y la tarifa. Por ejemplo: "Cataratas lado argentino, día completo, a consultar".',
];

/** Cierre del alta, mensaje 1 de 3: qué quedó creado (pedido del usuario: "un breve resumen"). */
export function resumenDeLaTienda(t: {
  nombre: string; url: string; rubros: string[]; modo: 'FULL' | 'SHOWCASE'; email: string; vence: Date; precios: PreciosDeAlta; porWhatsapp?: boolean;
}): string {
  const modo = t.modo === 'FULL'
    ? 'Con carrito: te compran desde la tienda. El pago queda "a coordinar" por WhatsApp hasta que cargues cómo cobrás o conectes Mercado Pago.'
    : 'Solo catálogo: ven tus productos y te consultan por WhatsApp a este número.';
  return [
    `¡Listo! *${t.nombre}* ya está online: ${t.url}`,
    '',
    'Te dejo el resumen:',
    `- Rubro: ${t.rubros.join(', ')}`,
    `- ${modo}`,
    `- Email de la cuenta: ${t.email}`,
    lineaDelPlan(t),
  ].join('\n');
}

/** Cierre del alta, mensaje 2 de 3: cómo entra al panel. La contraseña la elige con el link: nunca pasa por el chat. */
/** Después de crear la tienda (pedido del equipo, 14/12). */
export const SEGUINOS = '¿Nos seguís en Instagram? Nos ayuda un montón: https://www.instagram.com/orbita.site/';

export const accesoAlPanel = (t: { email: string; link: string; horas: number; sitio: string }) =>
  [
    '*Tu acceso al panel*',
    `Usuario: ${t.email}`,
    `Contraseña: la elegís vos con este link (vale ${t.horas} horas): ${t.link}`,
    '',
    `Después entrás siempre desde ${t.sitio}/login. Si se te vence el link o te olvidás la contraseña, escribime "link del panel".`,
  ].join('\n');

/** Cierre del alta si el dueño NO maneja su tienda por este chat (lleva el botón "Cómo cargo productos"). Si la maneja: whatsapp-dueno-pasos.ts. */
export function primerosPasos(modo: 'FULL' | 'SHOWCASE'): string {
  const pasos = [
    'Cargá tus productos: con una foto, Orbi te completa el nombre y la descripción.',
    'Confirmá tu email en Mi perfil (te llega un código): ahí te avisamos antes de que termine la prueba.',
    'Elegí colores, logo y diseño en Configuración → Apariencia.',
    ...(modo === 'FULL' ? ['Cargá cómo cobrás (transferencia, efectivo o Mercado Pago) en Configuración → Pagos.'] : []),
  ];
  return [
    '*Primeros pasos*',
    ...pasos.map((p, i) => `${i + 1}. ${p}`),
    '',
    'Compartí el link en tu Instagram y en tu estado de WhatsApp. Cualquier duda, escribime por acá.',
  ].join('\n');
}

export const accesoNuevo = (link: string, horas: number) =>
  `Abrí este link para elegir tu contraseña (vale ${horas} horas): ${link}`;
/** Qué planes se eligen en el link: los de la tienda, o los tres de Turnos (la página /activar muestra los de cada uno). */
const planesAElegir = (turnos: boolean) => (turnos ? 'Independiente, Equipo o Centro, con o sin Avanzado,' : 'Base o Avanzado');
export const linkDePago = (nombre: string, link: string, turnos = false) =>
  `Para activar el plan de *${nombre}* abrí este link: elegís ${planesAElegir(turnos)} y pagás con Mercado Pago. ${link}`;
export const planYaActivo = (nombre: string, link: string) =>
  `El plan de *${nombre}* ya está activo: no tenés que pagar nada más por ahora. Si querés cambiarlo, es desde tu panel, en Configuración → Suscripción: ${link}`;
/** Una tienda que no es una prueba gratis (se creó desde la web): el mismo link sin sesión, sin hablar de "activar". */
export const linkDePagoDelPlan = (nombre: string, link: string, turnos = false) =>
  `Para pagar el plan de *${nombre}* abrí este link: elegís ${planesAElegir(turnos)} y pagás con Mercado Pago, sin entrar al panel. ${link}`;
/** Contestó "No quiero pagar" al aviso del día que se terminó la prueba. */
export const noPaga = (nombre: string, hasta: Date, pausada: boolean) =>
  [
    'Listo, no se te cobra nada.',
    pausada
      ? `*${nombre}* está en pausa, pero no se borró nada.`
      : `*${nombre}* sigue online hasta el ${fechaCorta(hasta)} y después queda en pausa, sin que se borre nada.`,
    'Si cambiás de idea, escribime "quiero pagar" y te mando el link.',
  ].join(' ');

export const COMO_CARGO = [
  'Entrá a tu panel, andá a Productos y tocá "Nuevo producto".',
  'Podés sacarle una foto al producto y Orbi te completa el nombre, la categoría y la descripción. Después ponés el precio y listo.',
];

/** "Cómo cargo productos" cuando el dueño puede manejar la tienda desde este mismo chat. */
export const COMO_CARGO_POR_WHATSAPP = [
  'Mandame una foto del producto acá mismo. Te propongo el nombre, la categoría y la descripción, y vos me decís el precio y cuántos tenés. Antes de publicarlo te lo muestro para que lo confirmes.',
  'Si tenés varios, mandame hasta 10 fotos juntas, una por producto, y te paso la lista para que me digas los precios. Si son muchos más, mandame el Excel o pegá las filas copiadas.',
  'También podés pedirme una imagen para publicar ("haceme una imagen de la remera con el precio") o cambiar precios, stock, descuentos y cupones, como a una persona: "subí 10% los precios de remeras".',
];

// ── Turnos ──────────────────────────────────────────────────────────────────
// El alta de un negocio que da turnos (barbería, uñas, consultorio...). Se habla de "página de reservas" y "turnos",
// nunca de "tienda" ni "productos". Los precios de los planes salen de SubscriptionsService.ofertaPublica().turnos.

/** No quedó claro si vende productos o atiende con turno ("estética", "uñas"). */
export const TIPO_DE_NEGOCIO = '¿Vendés productos o atendés a tus clientes con turno?';

/** Turnos está apagado en el superadmin y la persona da turnos. */
export const TURNOS_CERRADO =
  'Por ahora las páginas de turnos no las puedo crear por acá. Si además vendés productos, contame cuáles y te armo la tienda; si no, escribí "cancelar".';

/** Rubro y servicios en un solo mensaje, para que sean pocos pasos. */
export const confirmaRubroTurnos = (rubro: string, servicios: string, propios: boolean) =>
  [
    `Te anoto como *${rubro}*.`,
    propios ? 'Tus servicios:' : 'Te dejo estos servicios para empezar (después los cambiás desde el panel):',
    servicios,
    '',
    '¿Seguimos así?',
  ].join('\n');
export const ELEGI_RUBRO_TURNOS = 'Elegí tu rubro de la lista, o escribime a qué te dedicás.';
export const MAS_RUBROS_TURNOS = 'Acá tenés más. Si no está el tuyo, contámelo con tus palabras.';
export const PIDE_SERVICIOS =
  'Escribime tus servicios, uno por línea, con cuánto dura y cuánto sale. Por ejemplo:\nCorte, 30 min, 12000\nCorte y barba, 45 min, 16500\nTambién podés pedirme un cambio: "el corte sale 15 mil".';
export const SERVICIOS_INVALIDOS = 'No llegué a entender los servicios. Escribilos uno por línea así: Corte, 30 min, 12000';

/** Cuántos atienden (o cuántas cabinas, salas...): define la agenda y el plan que se recomienda. Ahora no se paga nada. */
export const pideTamano = (pregunta: string): string => `${pregunta} Es para dejarte la agenda armada. Ahora no pagás nada, y lo podés cambiar cuando quieras.`;
export const TAMANO_INVALIDO = 'Contame cuántos son, por ejemplo: 3.';

export const pideHorario = (horario: string, propio: boolean) =>
  propio ? `Te anoto este horario: ${horario}. ¿Está bien?` : `¿En qué horario atendés? Te propongo ${horario}.`;
export const PIDE_HORARIO_TEXTO = 'Escribime tus días y horarios. Por ejemplo: lunes a viernes de 10 a 19, sábados de 9 a 13.';
export const HORARIO_INVALIDO = 'No llegué a entender el horario. Escribilo así: lunes a viernes de 9 a 13 y de 16 a 20.';

export const pideLugar = (gente: string) => `¿Dónde atendés a tus ${gente}?`;
export const PIDE_DIRECCION = '¿Cuál es la dirección? Así aparece en tu página. Si preferís cargarla después, tocá el botón.';

export const pideSena = (porcentaje: number) =>
  `¿Pedís seña para reservar? Ayuda a que no falten. En tu rubro se suele pedir el ${porcentaje}%. Se cobra con Mercado Pago, que conectás después desde el panel.`;

/** Cierre del alta de Turnos, mensaje 1 de 3: qué quedó creado. */
export function resumenDeTurnos(t: {
  nombre: string; url: string; rubro: string; servicios: number; horario: string; lugar: string; sena: number; email: string; vence: Date;
  /** El tamaño que contó: qué plan se le recomienda y cómo se dice ("Hasta 5 barberos"). */
  plan?: { cual: PlanTurnos; tamano: string } | null;
  planes: { independiente: number; equipo: number; centro: number } | null;
  /** Lo que suma el Avanzado por mes en cada plan. null si no se pudieron leer los precios. */
  avanzado?: { independiente: number; equipo: number } | null;
}): string {
  const cual = t.plan?.cual;
  const otros = PLANES_TURNOS.filter((p) => p !== cual);
  const planes = t.planes && cual
    ? `Después, para tu tamaño va el plan ${NOMBRE_PLAN_TURNOS[cual]}: ${pesos(t.planes[cual])} por mes (${otros.map((p) => `${NOMBRE_PLAN_TURNOS[p]} sale ${pesos(t.planes![p])}`).join(' y ')}).`
      + (cual === 'centro' ? ' Ya viene con Orbi contestando el WhatsApp de tu negocio.' : t.avanzado ? ` Si querés que Orbi siga contestando tu WhatsApp, se suma el Avanzado: ${pesos(t.avanzado[cual])} más por mes.` : '')
    : t.planes
    ? `Después elegís tu plan: Independiente ${pesos(t.planes.independiente)}, Equipo ${pesos(t.planes.equipo)} o Centro ${pesos(t.planes.centro)} por mes.`
      + (t.avanzado ? ` Si querés que Orbi siga contestando tu WhatsApp, se suma el Avanzado: ${pesos(t.avanzado.independiente)} más en Independiente o ${pesos(t.avanzado.equipo)} más en Equipo (en Centro ya viene).` : '')
    : 'Después elegís tu plan.';
  return [
    `¡Listo! La página de reservas de *${t.nombre}* ya está online: ${t.url}`,
    '',
    'Te dejo el resumen:',
    `- Rubro: ${t.rubro}, con ${t.servicios} ${t.servicios === 1 ? 'servicio' : 'servicios'}`,
    ...(t.plan ? [`- ${t.plan.tamano}`] : []),
    `- Horario: ${t.horario}`,
    `- ${t.lugar}`,
    `- ${t.sena > 0 ? `Seña del ${t.sena}% al reservar` : 'Sin seña al reservar'}`,
    `- Email de la cuenta: ${t.email}`,
    `- Gratis hasta el ${fechaCorta(t.vence)}, sin tarjeta y con todo incluido. ${planes} Antes de que venza te avisamos por email con el link para activarlo.`,
  ].join('\n');
}

/** Cierre del alta de Turnos, mensaje 3 de 3. Sin botón: no hay productos que cargar. */
export function primerosPasosTurnos(sena: number): string {
  const pasos = [
    'Revisá tus servicios, con su duración y su precio, en Servicios.',
    sena > 0
      ? 'Para cobrar la seña sola, conectá Mercado Pago en Pagos → Cobro online.'
      : 'Si después querés pedir seña, se prende en Reglas de reserva.',
    'Elegí colores y logo en Configuración → Apariencia.',
  ];
  return [
    '*Primeros pasos*',
    ...pasos.map((p, i) => `${i + 1}. ${p}`),
    '',
    'Compartí el link de reservas en tu Instagram y en tu estado de WhatsApp. Cualquier duda, escribime por acá.',
  ].join('\n');
}

export const yaTenesTienda = (nombre: string, url: string) =>
  `Con este número ya creaste ${nombre}: ${url}. Si necesitás entrar a tu panel, escribime "link del panel".`;

/** Ya tiene una tienda hecha con este número y ahora quiere la página de turismo: por número se crea un solo espacio, lo sigue el equipo. */
export const TURISMO_CON_TIENDA = [
  'Sí, para turismo y traslados también armamos tu página: tus destinos con fotos, la tarifa o "a consultar", y un botón para que te consulten por WhatsApp.',
  'Con este número ya creaste un espacio y desde esta charla puedo armar uno solo, así que le pasé tu pedido al equipo para que te lo arme. Te escriben por acá.',
];

export const RECORDATORIO = 'Hola, ¿seguimos con tu tienda? Quedó a mitad de camino. Si preferís dejarlo, escribí "cancelar".';
export const RECORDATORIO_TURNOS = 'Hola, ¿seguimos con tu página de reservas? Quedó a mitad de camino. Si preferís dejarlo, escribí "cancelar".';

export const CANCELADA = 'Listo, lo dejamos acá. Cuando quieras retomarlo, escribí "crear mi tienda".';
export const CANCELADA_TURNOS = 'Listo, lo dejamos acá. Cuando quieras retomarlo, escribí "crear mi agenda".';
export const SIN_TERMINOS = 'Sin problema. Si después querés crearla, escribí "crear mi tienda" y seguimos.';
export const SIN_TERMINOS_TURNOS = 'Sin problema. Si después querés crearla, escribí "crear mi agenda" y seguimos.';
/** Turnos se apagó en el superadmin mientras la persona hacía el alta. */
export const TURNOS_CERRADO_AL_CREAR = 'Justo ahora no puedo crear páginas de turnos por acá. Le paso tu pedido al equipo y te escriben por acá para terminarla.';
export const DUDAS = 'Dale, preguntame lo que quieras. Cuando quieras arrancar, escribí "crear mi tienda".';
export const TRABADO = 'Me parece que me estoy trabando. Le paso la charla al equipo y te ayudan a terminarla por acá.';
export const FALLO_AL_CREAR_TURISMO = 'Uy, no pude crear tu página por un problema de nuestro lado. Ya le avisé al equipo y te escriben por acá.';
export const FALLO_AL_CREAR = 'Uy, no pude crear la tienda por un problema de nuestro lado. Ya le avisé al equipo y te escriben por acá.';
export const FALLO_AL_CREAR_TURNOS = 'Uy, no pude crear tu página de reservas por un problema de nuestro lado. Ya le avisé al equipo y te escriben por acá.';
export const TOPE_DIARIO = 'Hoy se crearon muchas páginas y tengo que esperar un rato. Le paso tu pedido al equipo y te escriben por acá para terminarla.';

/**
 * Pide un rubro que el alta por WhatsApp no crea (turnos, gimnasio, alquileres: ver OTROS_RUBROS en rubros.ts). Se le dice
 * qué se puede crear hoy por acá y que el pedido ya le llegó al equipo, sin prometer fechas (pedido de Mateo, 18/12/2026).
 * `pide`: lo que quiere, como lo diría Orbi ("un sistema de turnos").
 */
export function otroRubro(pide: string): string[] {
  return [
    `Por ahora, desde esta charla armo tiendas online para vender productos, así que ${pide} todavía no lo puedo crear por acá.`,
    'Ya le pasé tu pedido al equipo para que te escriban por acá con una solución pronto. Estamos en constante expansión y sumando rubros nuevos.',
  ];
}
