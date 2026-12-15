// Lo que dice Orbi en el alta por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md). Aparte de la lógica para poder ajustar el
// tono sin tocar la máquina de estados. Mismo estilo que el bot de ventas (contenido.ts de instagram-ventas): mensajes
// cortos, de a uno, sin emojis. La única excepción a "sin listas" es el resumen final (resumenDeLaTienda, accesoAlPanel
// y primerosPasos), que el dueño va a querer volver a leer. Los precios NUNCA van escritos acá: salen de SubscriptionsService.ofertaPublica()
// (el repo es público y la campaña se prende y apaga desde el super panel).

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

/** Cuánto sale el plan Base después de la prueba, con el precio de la campaña si hay. */
function precioDespues(p: PreciosDeAlta): string {
  return p.campania
    ? `${pesos(p.campania.base)} por mes los primeros ${p.campania.meses} ${p.campania.meses === 1 ? 'mes' : 'meses'} (precio de lanzamiento, mientras queden lugares) y luego ${pesos(p.base)}`
    : `${pesos(p.base)} por mes`;
}

/** Paso 1: qué se hace y cuánto sale. Desde el primer mensaje (pedido del usuario, 08/12). */
export function condiciones(dias: number, p: PreciosDeAlta): string[] {
  const despues = `Después, el plan sale ${precioDespues(p)}.`;
  return [
    'Te armo tu tienda online acá mismo, en un par de minutos.',
    `Los primeros ${dias} días son gratis y sin tarjeta, con todo incluido. ${despues} Sin permanencia: si no te sirve, no pagás nada.`,
    '¿Arrancamos?',
  ];
}

export const PIDE_NOMBRE = '¡Buenísimo! ¿Cómo se llama tu negocio?';
export const NOMBRE_INVALIDO = 'Contame el nombre del negocio, de 2 a 60 letras. Por ejemplo: Ropa Lucía.';
export const NOMBRE_NO_PERMITIDO = 'Ese nombre no lo puedo usar. ¿Probamos con otro?';

export const ofreceLink = (url: string) => `Tu tienda va a estar en ${url}. ¿Te gusta así?`;
export const PIDE_LINK =
  '¿Qué link querés? Escribí solo la primera parte, sin espacios. Por ejemplo: ropalucia (queda ropalucia.orbita.site).';
export const linkNoDisponible = (motivo?: string) =>
  `${motivo ? `${motivo}.` : 'Ese link ya está usado.'} Probá con otro.`;

export const PIDE_RUBRO = '¿Qué vendés? Contámelo con tus palabras, por ejemplo: ropa de mujer y accesorios.';
export const confirmaRubro = (nombres: string[]) => `Te anoto como: ${nombres.join(', ')}. ¿Está bien?`;
export const ELEGI_RUBRO = 'Elegí el que más se parezca. Si no está, tocá "Otro".';

export const PIDE_MODO = [
  '¿Cómo querés vender?',
  'Con carrito, tus clientes compran desde la tienda. Solo catálogo: muestran tus productos y te consultan por WhatsApp. Lo podés cambiar cuando quieras.',
];

export const PIDE_EMAIL = '¿A qué email te mandamos los avisos de tu cuenta?';
export const EMAIL_INVALIDO = 'No me parece un email válido. Escribilo así: nombre@gmail.com';
export const emailUsado = (login: string) =>
  `Ese email ya tiene una cuenta en Órbita. Si es tuya, entrá desde ${login} (ahí mismo podés recuperar la contraseña). Si querés crear otra tienda, escribime otro email.`;

export const terminos = (sitio: string) =>
  `Último paso: para crearla tenés que aceptar los Términos (${sitio}/terminos) y la Política de privacidad (${sitio}/privacidad).`;

export const CREANDO = 'Perfecto, estoy creando tu tienda...';

/** Cierre del alta, mensaje 1 de 3: qué quedó creado (pedido del usuario: "un breve resumen"). */
export function resumenDeLaTienda(t: {
  nombre: string; url: string; rubros: string[]; modo: 'FULL' | 'SHOWCASE'; email: string; vence: Date; precios: PreciosDeAlta;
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
    `- Gratis hasta el ${fechaCorta(t.vence)}, sin tarjeta. Después, ${precioDespues(t.precios)}. Antes de que venza te avisamos por email con el link para activarlo.`,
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

/** Cierre del alta, mensaje 3 de 3 (lleva el botón "Cómo cargo productos"). */
export function primerosPasos(modo: 'FULL' | 'SHOWCASE', porWhatsapp = false): string {
  const pasos = [
    porWhatsapp
      ? 'Cargá tus productos desde este chat: mandame una foto con el nombre y el precio. También podés pedirme cambios de precio, stock, descuentos y cupones, o mandarme un Excel.'
      : 'Cargá tus productos: con una foto, Orbi te completa el nombre y la descripción.',
    'Confirmá tu email en Mi perfil (te llega un código): ahí te avisamos antes de que termine la prueba.',
    'Elegí colores y logo en Configuración → Apariencia.',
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
export const linkDePago = (nombre: string, link: string) =>
  `Para activar el plan de *${nombre}* abrí este link: elegís Base o Avanzado y pagás con Mercado Pago. ${link}`;
export const planYaActivo = (nombre: string, link: string) =>
  `El plan de *${nombre}* ya está activo: no tenés que pagar nada más por ahora. Si querés cambiarlo, es desde tu panel, en Configuración → Suscripción: ${link}`;
/** Una tienda que no es una prueba gratis (se creó desde la web): el mismo link sin sesión, sin hablar de "activar". */
export const linkDePagoDelPlan = (nombre: string, link: string) =>
  `Para pagar el plan de *${nombre}* abrí este link: elegís Base o Avanzado y pagás con Mercado Pago, sin entrar al panel. ${link}`;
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
  'Mandame una foto del producto acá mismo, con el nombre y el precio (por ejemplo: "Remera lisa, 15 mil"). Te armo la ficha y antes de publicarla te la muestro para que la confirmes.',
  'Si son muchos, mandame el Excel (o pegá las filas copiadas). Y para cambiar precios, stock, descuentos o cupones, pedímelo como a una persona: "subí 10% los precios de remeras".',
];

export const yaTenesTienda = (nombre: string, url: string) =>
  `Con este número ya creaste ${nombre}: ${url}. Si necesitás entrar a tu panel, escribime "link del panel".`;

export const RECORDATORIO = 'Hola, ¿seguimos con tu tienda? Quedó a mitad de camino. Si preferís dejarlo, escribí "cancelar".';

export const CANCELADA = 'Listo, lo dejamos acá. Cuando quieras retomarlo, escribí "crear mi tienda".';
export const SIN_TERMINOS = 'Sin problema. Si después querés crearla, escribí "crear mi tienda" y seguimos.';
export const DUDAS = 'Dale, preguntame lo que quieras. Cuando quieras arrancar, escribí "crear mi tienda".';
export const TRABADO = 'Me parece que me estoy trabando. Le paso la charla al equipo y te ayudan a terminarla por acá.';
export const FALLO_AL_CREAR = 'Uy, no pude crear la tienda por un problema de nuestro lado. Ya le avisé al equipo y te escriben por acá.';
export const TOPE_DIARIO = 'Hoy se crearon muchas tiendas y tengo que esperar un rato. Le paso tu pedido al equipo y te escriben por acá para terminarla.';
