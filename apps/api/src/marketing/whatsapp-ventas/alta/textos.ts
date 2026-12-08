// Lo que dice Orbi en el alta por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md). Aparte de la lógica para poder ajustar el
// tono sin tocar la máquina de estados. Mismo estilo que el bot de ventas (contenido.ts de instagram-ventas): mensajes
// cortos, de a uno, sin listas ni emojis. Los precios NUNCA van escritos acá: salen de SubscriptionsService.ofertaPublica()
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

/** Paso 1: qué se hace y cuánto sale. Desde el primer mensaje (pedido del usuario, 08/12). */
export function condiciones(dias: number, p: PreciosDeAlta): string[] {
  const despues = p.campania
    ? `Después, el plan sale ${pesos(p.campania.base)} por mes los primeros ${p.campania.meses} ${p.campania.meses === 1 ? 'mes' : 'meses'} (precio de lanzamiento, mientras queden lugares) y luego ${pesos(p.base)}.`
    : `Después, el plan sale ${pesos(p.base)} por mes.`;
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
export const tiendaLista = (url: string) => `¡Listo! Tu tienda ya está online: ${url}`;
export const accesoAlPanel = (link: string, horas: number) =>
  `Para entrar a tu panel y elegir tu contraseña, abrí este link (vale ${horas} horas): ${link}`;
export const pruebaHasta = (dias: number, vence: Date) =>
  `Tenés ${dias} días gratis con todo incluido, hasta el ${fechaCorta(vence)}. Unos días antes te aviso para activar tu plan.`;
export const NUEVO_ACCESO = 'Te mando un link nuevo para entrar a tu panel:';

export const COMO_CARGO = [
  'Entrá a tu panel, andá a Productos y tocá "Nuevo producto".',
  'Podés sacarle una foto al producto y Orbi te completa el nombre, la categoría y la descripción. Después ponés el precio y listo.',
];

export const yaTenesTienda = (nombre: string, url: string) =>
  `Con este número ya creaste ${nombre}: ${url}. Si necesitás entrar a tu panel, escribime "link del panel".`;

export const CANCELADA = 'Listo, lo dejamos acá. Cuando quieras retomarlo, escribí "crear mi tienda".';
export const SIN_TERMINOS = 'Sin problema. Si después querés crearla, escribí "crear mi tienda" y seguimos.';
export const DUDAS = 'Dale, preguntame lo que quieras. Cuando quieras arrancar, escribí "crear mi tienda".';
export const TRABADO = 'Me parece que me estoy trabando. Le paso la charla al equipo y te ayudan a terminarla por acá.';
export const FALLO_AL_CREAR = 'Uy, no pude crear la tienda por un problema de nuestro lado. Ya le avisé al equipo y te escriben por acá.';
export const TOPE_DIARIO = 'Hoy se crearon muchas tiendas y tengo que esperar un rato. Le paso tu pedido al equipo y te escriben por acá para terminarla.';
