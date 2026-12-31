// Lo que dice el bot de ventas de Órbita en Instagram (Superadmin → Marketing → Instagram → Respuestas automáticas).
//
// Todo sale de lo que ya dice la web de Órbita: las preguntas frecuentes de la portada (Cierre.tsx), las prestaciones
// de los planes (planesDatos.ts) y los precios vigentes de la API. Un test (instagram-ventas.unit-spec.ts) compara las
// preguntas frecuentes con la web: si cambian allá, este archivo tiene que cambiar también. Además, la IA conoce la
// lista completa de funcionalidades con su plan (funcionalidades.ts).
//
// Límites de Instagram (verificados en la documentación de Meta, 24/11/2026):
// - respuestas rápidas: hasta 13, título de hasta 20 caracteres;
// - tarjetas (generic template): hasta 10, título y subtítulo de hasta 80 caracteres, hasta 3 botones (web_url o postback);
// - preguntas frecuentes (ice breakers): hasta 4;
// - texto: hasta 1000 bytes.
// Las tarjetas, los botones y las preguntas frecuentes NO se ven desde la computadora: cada mensaje lleva en el texto
// lo necesario para seguir sin ellos.

import { funcionalidadesParaPrompt } from './funcionalidades';
import { GRUPOS_TURNOS, type GrupoTurnos, type PreciosTurnos } from '../../subscriptions/planes-turnos';

export const OPCION = {
  COMO: 'ORB_COMO',
  PRECIOS: 'ORB_PRECIOS',
  DEMO: 'ORB_DEMO',
  EMPEZAR: 'ORB_EMPEZAR',
  PERSONA: 'ORB_PERSONA',
} as const;
export type Opcion = (typeof OPCION)[keyof typeof OPCION];
export const OPCIONES: readonly string[] = Object.values(OPCION);

export interface Boton {
  titulo: string;
  /** Una opción del bot (vuelve como postback) o una dirección que se abre en el navegador. */
  opcion?: Opcion;
  url?: string;
}
export interface Tarjeta {
  titulo: string;
  subtitulo: string;
  imagen: string;
  botones: Boton[];
}
export type Pieza = { texto: string } | { tarjetas: Tarjeta[] };
export interface Respuesta {
  piezas: Pieza[];
  /** Botones al pie de la última pieza (respuestas rápidas). */
  siguientes: Opcion[];
  /** Pidió una persona: el bot se calla en la charla y avisa al equipo. */
  derivar?: boolean;
}

export const TITULO_OPCION: Record<Opcion, string> = {
  ORB_COMO: 'Cómo funciona',
  ORB_PRECIOS: 'Precios',
  ORB_DEMO: 'Ver la demo',
  ORB_EMPEZAR: 'Empezar ahora',
  ORB_PERSONA: 'Hablar con alguien',
};

/** Las cuatro preguntas frecuentes que Instagram muestra al abrir el chat por primera vez. */
export const PREGUNTAS_FRECUENTES: { pregunta: string; opcion: Opcion }[] = [
  { pregunta: '¿Qué es Órbita?', opcion: OPCION.COMO },
  { pregunta: '¿Cuánto cuesta?', opcion: OPCION.PRECIOS },
  { pregunta: 'Quiero ver una demo', opcion: OPCION.DEMO },
  { pregunta: 'Quiero hablar con alguien', opcion: OPCION.PERSONA },
];

export const MENU: Opcion[] = [OPCION.COMO, OPCION.PRECIOS, OPCION.DEMO, OPCION.PERSONA];

// Cómo escribe el bot (pedido del equipo, 25/11/2026): como una persona por chat. Mensajes cortos, de a uno, con el
// "escribiendo…" entre uno y otro (cada texto de `piezas` es un mensaje aparte), sin tirar toda la información junta, y
// ofreciendo antes de mandar: "¿Querés ver una tienda de ejemplo?" en vez de pegar los links de la demo.

// Instagram deja UN solo mensaje privado por comentario: este va en uno, corto y con las opciones.
export const SALUDO_COMENTARIO_POR_DEFECTO =
  '¡Hola! Te escribo por tu comentario. ¿Querés que te cuente cómo funciona Órbita, los precios o ver una tienda de ejemplo?';
export const RESPUESTAS_PUBLICAS_POR_DEFECTO = ['¡Te escribimos por privado!', '¡Listo, te mandamos un mensaje!', 'Te contamos todo por mensaje privado.'];
export const PALABRAS_CLAVE_POR_DEFECTO = ['info', 'precio', 'precios', 'quiero', 'cuanto', 'costo', 'me interesa'];

/** El saludo: dos mensajes cortos. El último lleva el menú (y lo dice en el texto, para la computadora). */
export const SALUDO = '¡Hola! Gracias por escribirnos.';
export const BIENVENIDA = '¿Querés vender online? Contame qué vendés, o elegí: cómo funciona, precios, la demo o hablar con alguien.';
/** En el WhatsApp de la empresa, con Turnos abierto en el superadmin: también se arman páginas de reservas. */
export const BIENVENIDA_CON_TURNOS = '¿Querés vender online, o que te saquen turno solos? Contame a qué te dedicás, o elegí: cómo funciona, precios, la demo o hablar con alguien.';

/**
 * La pregunta con la que el bot ofrece la demo. Si la persona contesta que sí ("dale", "sí"), le llega la demo: por eso la
 * IA la tiene que usar tal cual (está en el prompt).
 */
export const OFRECE_DEMO = '¿Querés ver una tienda de ejemplo?';

export const AVISA_AL_DERIVAR = 'Listo, le aviso al equipo y te responden por acá.';
export const PIDE_DATOS_AL_DERIVAR = '¿Qué vendés y más o menos cuántos productos tenés? Así llegamos con la respuesta.';

export interface Enlaces {
  sitio: string;
  alta: string;
  planes: string;
  demoTienda: string;
  demoPanel: string;
  imagen: (archivo: string) => string;
}

/**
 * Las direcciones salen del sitio público de Órbita; el alta lleva el origen para medir lo que sale del chat. `origen`:
 * de qué chat sale (el bot de ventas de Instagram o Orbi en el WhatsApp de la empresa).
 */
export function enlacesDe(sitio: string, origen: 'instagram' | 'whatsapp' = 'instagram'): Enlaces {
  const base = sitio.replace(/\/+$/, '');
  let dominio = 'orbita.site';
  try {
    dominio = new URL(base).hostname.replace(/^www\./, '');
  } catch {
    /* queda el de producción */
  }
  const protocolo = base.startsWith('http://') ? 'http' : 'https';
  return {
    sitio: base,
    alta: `${base}/onboarding/rubro?utm_source=${origen}&utm_medium=dm&utm_campaign=bot`,
    planes: `${base}/planes`,
    demoTienda: `${protocolo}://demo-moda.${dominio}/`,
    demoPanel: `${protocolo}://demo.${dominio}/panel`,
    imagen: (archivo) => `${base}/instagram-bot/${archivo}`,
  };
}

export interface Precios {
  base: number;
  avanzado: number;
  /** Promo vigente de la web, si hay. */
  campania: { base: number; avanzado: number; meses: number } | null;
}

/** Los días gratis del alta, en la web y por WhatsApp (ALTA_WHATSAPP_DIAS_PRUEBA en la API; los dice también la web). */
export const DIAS_PRUEBA = 25;

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;

export function respuestaDe(opcion: Opcion, e: Enlaces, p: Precios): Respuesta {
  switch (opcion) {
    case OPCION.COMO:
      return {
        piezas: [
          { texto: 'Órbita es tu tienda online con panel propio: catálogo, stock y pedidos en un solo lugar.' },
          { texto: 'La armás en minutos eligiendo tu rubro, cobrás con tu Mercado Pago y no te cobramos comisión por venta.' },
          { texto: OFRECE_DEMO },
        ],
        siguientes: [OPCION.DEMO, OPCION.PRECIOS, OPCION.PERSONA],
      };
    case OPCION.PRECIOS: {
      const c = p.campania;
      const lista = c
        ? `Base: ${pesos(c.base)} por mes los primeros ${c.meses} ${c.meses === 1 ? 'mes' : 'meses'} (después ${pesos(p.base)}).\nCon el paquete Avanzado: ${pesos(c.avanzado)} (después ${pesos(p.avanzado)}).`
        : `Base: ${pesos(p.base)} por mes.\nCon el paquete Avanzado (juegos, anuncios, plantillas y más): ${pesos(p.avanzado)} por mes.`;
      return {
        piezas: [
          { texto: 'Es un solo panel con todo incluido y sin comisión por venta.' },
          { texto: lista },
          { texto: `Sin permanencia: cancelás cuando quieras. ${OFRECE_DEMO}` },
        ],
        siguientes: [OPCION.DEMO, OPCION.EMPEZAR, OPCION.PERSONA],
      };
    }
    case OPCION.DEMO:
      return {
        piezas: [
          { texto: '¡Dale! Podés recorrer una tienda y su panel sin crear cuenta.' },
          {
            tarjetas: [
              { titulo: 'Tienda de ejemplo', subtitulo: 'Navegá, armá un carrito y mirá el checkout como lo vería tu cliente.', imagen: e.imagen('tienda.jpg'), botones: [{ titulo: 'Abrir la tienda', url: e.demoTienda }] },
              { titulo: 'Panel de ejemplo', subtitulo: 'Cargá un producto, mirá los pedidos y los reportes.', imagen: e.imagen('panel.png'), botones: [{ titulo: 'Abrir el panel', url: e.demoPanel }] },
            ],
          },
          // En la computadora no se ven las tarjetas: los links van también en el texto.
          { texto: `Tienda: ${e.demoTienda}\nPanel: ${e.demoPanel}` },
          { texto: 'Cuando la recorras, contame qué te pareció.' },
        ],
        siguientes: [OPCION.PRECIOS, OPCION.EMPEZAR, OPCION.PERSONA],
      };
    case OPCION.EMPEZAR:
      return {
        piezas: [
          { texto: '¡Buenísimo! Creás tu cuenta acá, te lleva unos minutos:' },
          { texto: e.alta },
          { texto: 'Si te trabás en algún paso, escribime por acá.' },
        ],
        siguientes: [OPCION.PERSONA],
      };
    case OPCION.PERSONA:
      return {
        piezas: [{ texto: AVISA_AL_DERIVAR }, { texto: PIDE_DATOS_AL_DERIVAR }],
        siguientes: [],
        derivar: true,
      };
  }
}

// Cuando la IA deja un mensaje para el equipo (pedido del equipo, 12/12/2026): saluda, dice que es un asistente y avisa que
// lo pasa. Antes contestaba "Esa no la sé con seguridad…" a secas, también a quien escribía para proponer algo.

/**
 * Por qué la IA lo deja para el equipo. NO_SABE: una consulta que no puede responder. PROPUESTA: no es una consulta sobre
 * Órbita (una invitación, una colaboración, prensa, trabajo, alguien que ofrece un servicio).
 */
export type Derivacion = 'NO_SABE' | 'PROPUESTA';

export const PRESENTACION_AL_DERIVAR = '¡Hola! ¿Qué tal? Soy el asistente virtual de Órbita.';
export const TEXTO_AL_DERIVAR: Record<Derivacion, string> = {
  NO_SABE: 'Esto prefiero que te lo responda una persona. Ahí le paso tu mensaje al equipo y te contestan por acá.',
  PROPUESTA: '¡Gracias por escribirnos! Ahí le paso tu mensaje al equipo, así lo ven y te responden por acá.',
};

/** Pasado este tiempo sin mensajes nuestros, es otra charla: vuelve a saludar y a presentarse. */
export const PLAZO_PRESENTACION_MS = 12 * 3_600_000;

/** Lo que se le dice al derivar. Se presenta solo si no venía hablando (`ultimoNuestro`: cuándo fue el último mensaje de Órbita). */
export function textosAlDerivar(tipo: Derivacion, ultimoNuestro: Date | null | undefined, ahora = Date.now()): string[] {
  const enCharla = !!ultimoNuestro && ahora - new Date(ultimoNuestro).getTime() < PLAZO_PRESENTACION_MS;
  return enCharla ? [TEXTO_AL_DERIVAR[tipo]] : [PRESENTACION_AL_DERIVAR, TEXTO_AL_DERIVAR[tipo]];
}

/**
 * ¿La IA dice que el mensaje lo mandó un contestador automático (el saludo de WhatsApp Business de otro comercio, su
 * aviso de ausencia, la invitación a su grupo)? No se contesta ni se pasa al equipo: no lo escribió nadie. Solo en
 * WhatsApp, donde la captación le escribe a comercios (ver promptDeVentas).
 */
export const esMarcaAutomatica = (respuesta: string | null | undefined) => !!respuesta && /\[\s*AUTOMATICO\s*\]/i.test(respuesta);

/** ¿La IA dice que la persona no puede o no quiere? Va una despedida fija y no se insiste. Solo en WhatsApp. */
export const esMarcaDeCierre = (respuesta: string | null | undefined) => !!respuesta && /\[\s*CIERRE\s*\]/i.test(respuesta);

/** Dónde está hecha una tienda, por el dominio que dan gratis. */
const PLATAFORMAS: [RegExp, string][] = [
  [/(^|\.)(mitiendanube|tiendanube|lojavirtualnuvem|nuvemshop)\.com/, 'Tiendanube'],
  [/(^|\.)empretienda\.com/, 'Empretienda'],
  [/(^|\.)myshopify\.com/, 'Shopify'],
  [/(^|\.)mercadoshops\.com/, 'Mercado Shops'],
  [/(^|\.)wixsite\.com/, 'Wix'],
];
/** Links que no son una tienda: redes, chats, mapas, archivos y lo nuestro. */
const NO_ES_TIENDA = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|tiktok\.com|youtube\.com|youtu\.be|twitter\.com|x\.com|threads\.net|whatsapp\.com|wa\.me|linktr\.ee|google\.[a-z.]+|goo\.gl|bit\.ly|beacons\.ai|mpago\.la|mercadopago\.[a-z.]+|t\.me|orbita\.site)$/;

/**
 * ¿En el mensaje pasa el link de una tienda o una web propia? Devuelve en qué plataforma está (null si no se sabe), o
 * undefined si no hay ninguno. A quien ya tiene tienda no se le habla como si no vendiera por internet (22/12/2026: a un
 * comercio que mandó su link de Tiendanube, Orbi le dijo que no podía abrirlo y le ofreció ver una tienda de ejemplo).
 */
export function tiendaPropiaEn(texto: string | null | undefined): string | null | undefined {
  const dominio = dominioDeTienda(texto);
  return dominio === undefined ? undefined : (PLATAFORMAS.find(([r]) => r.test(dominio))?.[1] ?? null);
}

/** La dirección de esa tienda ("unatienda.com.ar"), o undefined si no pasó ninguna. */
export function dominioDeTienda(texto: string | null | undefined): string | undefined {
  for (const [todo, conProtocolo] of (texto ?? '').toLowerCase().matchAll(/(?:https?:\/\/|\bwww\.)([a-z0-9.-]+\.[a-z]{2,})|\b[a-z0-9-]+\.(?:mitiendanube|empretienda|myshopify|mercadoshops|wixsite)\.com\b/g)) {
    const dominio = (conProtocolo ?? todo).replace(/^www\./, '');
    if (!NO_ES_TIENDA.test(dominio)) return dominio;
  }
  return undefined;
}

/** Lo que se le suma al prompt cuando la persona pasó el link de su tienda. */
export const sabeQueTieneTienda = (plataforma: string | null) =>
  `ya tiene su tienda online propia${plataforma ? ` en ${plataforma}` : ''}: pasó el link en esta charla. Seguí la regla de quien ya tiene tienda${plataforma ? ` (esa dirección es de ${plataforma}, no un dominio propio: no le digas que la puede seguir usando)` : ''}. Pero si el mensaje es de un contestador automático, respondé [AUTOMATICO].`;

/** ¿La IA pidió pasarlo al equipo? Las marcas están en promptDeVentas. */
export function derivacionDe(respuesta: string): Derivacion | null {
  if (/\[\s*PROPUESTA\s*\]/i.test(respuesta)) return 'PROPUESTA';
  return /\[\s*DERIVAR\s*\]/i.test(respuesta) ? 'NO_SABE' : null;
}

/**
 * Después de derivar, el bot se calla. Pero si lo último que dijo fue una pregunta (o un "le paso tu mensaje al equipo") y la
 * persona contesta, quedarse mudo se lee como que nadie la leyó: agradece UNA vez y le pasa al equipo lo que contó.
 */
export const GRACIAS_AL_DERIVAR = '¡Gracias! Ya se lo pasé al equipo con lo que me contaste. Te responden por acá en cuanto puedan.';
export const ULTIMOS_DEL_BOT_AL_DERIVAR: readonly string[] = [PIDE_DATOS_AL_DERIVAR, ...Object.values(TEXTO_AL_DERIVAR)];

/**
 * Cuánto vale la pregunta de "¿qué vendés?" después de derivar. Pasado este plazo (o si el equipo todavía no contestó
 * y la persona vuelve a escribir), lo nuevo ya no es la respuesta a esa pregunta: el bot vuelve a atender.
 */
export const PLAZO_DERIVADO_MS = 2 * 3_600_000;

/**
 * Cuando ya contestó una persona del equipo, el bot vuelve solo si la persona escribe de nuevo y pasó este plazo desde
 * el último mensaje del equipo: es otra consulta. Antes no volvía nunca, salvo que alguien tocara «Que vuelva a atender»
 * en el superadmin (pedido del usuario, 14/12/2026). Mientras la charla con el equipo sigue viva, el bot no se mete.
 */
export const PLAZO_EQUIPO_MS = 12 * 3_600_000;

/** ¿El bot retoma una charla que tenía el equipo? Sí, si lo último nuestro lo escribió una persona hace más del plazo. */
export function vuelveTrasElEquipo(ultimoNuestro: { viaOrbi: boolean; createdAt: Date } | null, ahora = Date.now()): boolean {
  return !!ultimoNuestro && !ultimoNuestro.viaOrbi && ahora - new Date(ultimoNuestro.createdAt).getTime() >= PLAZO_EQUIPO_MS;
}

const PALABRAS_DE_SALUDO = new Set([
  'hola', 'holi', 'buenas', 'buen', 'buenos', 'dia', 'dias', 'tardes', 'noches', 'que', 'tal', 'como', 'estas', 'andas',
  'va', 'todo', 'bien', 'hey', 'ey', 'saludos', 'hi', 'hello',
]);

/** ¿El mensaje es solo un saludo ("Hola", "hola que tal", "buenas tardes!!")? No es la respuesta a una pregunta. */
export function esSaludo(texto: string): boolean {
  const palabras = normalizar(texto).replace(/[^a-z0-9ñ ]/g, ' ').split(' ').filter(Boolean)
    .map((p) => p.replace(/(.)\1+$/, '$1'));
  return palabras.length > 0 && palabras.length <= 6 && palabras.every((p) => PALABRAS_DE_SALUDO.has(p));
}

const PALABRAS_DE_INFO = new Set([
  ...PALABRAS_DE_SALUDO, 'necesito', 'necesitaria', 'quiero', 'quisiera', 'queria', 'info', 'informacion', 'mas', 'me', 'das', 'pasas', 'pasan',
  'podes', 'podrias', 'pueden', 'dar', 'pasar', 'por', 'favor', 'porfa', 'una', 'consulta', 'consultar', 'sobre', 'orbita', 'de', 'la', 'el', 'y', 'mi', 'te',
]);

/**
 * ¿Pide información en general ("Hola necesito info", "quisiera más información por favor")? Sin una pregunta puntual:
 * va la presentación corta de Órbita (con la pregunta de la demo) en vez de que la IA conteste todo de una.
 */
export function esPedidoDeInfo(texto: string): boolean {
  const palabras = normalizar(texto).replace(/[^a-z0-9ñ ]/g, ' ').split(' ').filter(Boolean).map((p) => p.replace(/(.)\1+$/, '$1'));
  return palabras.length > 0 && palabras.length <= 12 && palabras.some((p) => p === 'info' || p === 'informacion' || p === 'consulta')
    && palabras.every((p) => PALABRAS_DE_INFO.has(p));
}

/** ¿Contestó que sí ("dale", "sí, porfa", "obvio")? Se usa para la pregunta de la demo. */
export function esSi(texto: string): boolean {
  const t = normalizar(texto).replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/(.)\1+/g, '$1');
  return /^(si|dale|ok|oka|okey|obvio|claro|bueno|de una|me encantaria|me interesa|si dale|dale si|si porfa|si por favor|si quiero|quiero|si me interesa|si claro|claro que si|porfa|mostrame|si mostrame)$/.test(t);
}

// ── Lo que la IA sabe de Órbita ──────────────────────────────────────────────
// Copiado de la web: las preguntas de fábrica de la portada, en apps/web/src/lib/sitio/defaults.ts (ver el test).
// Lo que se edite desde Superadmin → Sitio web no llega acá solo. La IA responde solo con esto y, si no alcanza, deriva.

export const PREGUNTAS_DE_LA_WEB: { q: string; a: string }[] = [
  { q: '¿Necesito saber de tecnología?', a: 'No. Elegís tu rubro, cargás tus productos o servicios y tu tienda queda publicada. No hay nada que instalar ni servidores que configurar.' },
  { q: '¿Tengo que pagar para empezar?', a: 'No. Tenés 25 días gratis, sin tarjeta, tanto si creás tu espacio en la web como por WhatsApp. Antes de que terminen te avisamos por mail; si querés seguir, elegís el plan y lo pagás desde tu panel. Si no, la tienda queda en pausa, sin que se borre nada.' },
  { q: '¿Puedo crear mi tienda por WhatsApp?', a: 'Sí. Le escribís a Orbi, te hace unas pocas preguntas y te deja la tienda online. Tenés 25 días gratis, sin tarjeta, y antes de que terminen te avisamos por mail cómo seguir. Esos días son con el plan Avanzado, que incluye manejar la tienda desde el mismo chat: cargar productos, cambiar precios y consultar tus ventas. Al panel entrás cuando quieras, con cualquier plan.' },
  { q: '¿Órbita se queda con una parte de mis ventas?', a: 'No. La comisión por venta es 0%: cobrás vos, en tu cuenta de Mercado Pago. Lo único que pagás es la suscripción del panel.' },
  { q: '¿Puedo usar mi propio dominio?', a: 'Sí. Podés conectar un dominio que ya tengas, sin importar dónde lo hayas comprado, o comprar uno nuevo desde el panel y queda vinculado solo.' },
  { q: '¿Y si doy turnos o tengo un gimnasio?', a: 'Hoy Órbita resuelve tiendas con productos y stock. Turnos y agenda (gimnasios incluido) es lo próximo que llega: cuando esté, tu cuenta lo va a tener sin que migres nada.' },
  { q: '¿Puedo vender productos con talles, números de serie o por peso?', a: 'Sí. Al elegir tu rubro, el panel se configura para eso: variantes por talle y color, control por número de serie o IMEI, o venta por metro, kilo y litro, según lo que vendas.' },
  { q: '¿Qué pasa si quiero dejarlo?', a: 'Cancelás cuando quieras desde tu panel, sin penalidad ni permanencia: se corta el débito y no se te vuelve a cobrar.' },
];

export const PRESTACIONES_DE_LA_WEB: string[] = [
  'Catálogo que entiende tu rubro: variantes por talle y color, número de serie o IMEI, o venta por metro, kilo y litro.',
  'Cobrás a tu manera: con tu Mercado Pago, por transferencia o coordinando el pago aparte con tu cliente.',
  'Tu dominio propio: comprá uno nuevo desde el panel, o conectá el que ya tenés sin importar dónde lo compraste.',
  'Pedidos de punta a punta: estados, historial y notas de crédito.',
  'Stock siempre al día: inventario por variante, alertas cuando queda poco y movimientos con su historial.',
  'Clientes, mensajes y equipo: quién te compra y cuánto, bandeja de conversaciones, y empleados con permisos por rol.',
  'Orbi, tu asistente con IA: te responde sobre tus ventas, tu stock y tus pedidos, y te ayuda a resolver cosas en el panel.',
  'Reportes que se entienden: ventas, productos, clientes, inventario y pagos.',
  'Descuentos y cupones con sus límites y vencimientos, aplicados solos en el carrito.',
  'Sin comisiones por venta: cobrás vos, en tu propia cuenta.',
  'Soporte prioritario por WhatsApp.',
  'Solo con el paquete Avanzado: plantillas de portada, modales de anuncios, juegos con premio, prueba social, 2x1 y 3x2, oferta relámpago, fotos sin fondo automáticas, y Orbi en WhatsApp (para manejar la tienda por chat y para que atienda a los clientes).',
];

// ── Turnos ──────────────────────────────────────────────────────────────────
// Lo que la IA sabe de Turnos, solo cuando Turnos está abierto en el superadmin (Superadmin → Wizard, modulos-alta.ts):
// si está cerrado, vale la pregunta frecuente de la web ("es lo próximo que llega"). Las prestaciones son las de los
// planes de la web (apps/web/src/modules/turnos/datos/planes.ts: sumaDelPlan, sumaDelAvanzado e incluyeTodos) y los precios salen de la
// API (ofertaPublica().turnos), nunca escritos acá.

const NOMBRE_GRUPO_TURNOS: Record<GrupoTurnos, string> = {
  belleza: 'Belleza y cuidado personal (barbería, peluquería, uñas, pestañas, estética, spa, tatuajes)',
  profesionales: 'Profesionales y consultorios (médicos, odontología, kinesiología, psicología, nutrición y otros de salud)',
  bienestar: 'Bienestar y clases (electroestimulación, clases particulares)',
};

export function turnosParaPrompt(t: PreciosTurnos, altaPorChat: boolean): string[] {
  return [
    'Turnos (para negocios que atienden con turno: barberías, peluquerías, uñas, pestañas, estética, consultorios, kinesiología, psicología, nutrición, clases y más):',
    '- Página de reservas propia: los clientes eligen el servicio, el día y el horario, y sacan turno solos las 24 horas.',
    '- Agenda online del negocio, por profesional o por sala o cabina, con los servicios, su duración y su precio.',
    '- Recordatorios automáticos por email y WhatsApp para que no falten.',
    '- Seña al reservar, cobrada con Mercado Pago directo en la cuenta del negocio.',
    '- Lista de espera, y turnos y clientes sin límite. Sin comisión por turno.',
    '- Regla para quien falta: al próximo turno se le pide seña.',
    'Planes de Turnos, por mes. El plan es el tamaño del negocio, cuántos atienden: Independiente (1 agenda, solo el dueño), Equipo (hasta 5 agendas, con una cuenta para cada uno, cada uno ve solo su agenda, y las comisiones de cada uno) y Centro (hasta 15 agendas, con el Avanzado incluido y ayuda del equipo de Órbita para cargar el equipo y los servicios). El precio depende del tipo de negocio:',
    ...GRUPOS_TURNOS.map((g) => `- ${NOMBRE_GRUPO_TURNOS[g]}: Independiente ${pesos(t[g].independiente)}, Equipo ${pesos(t[g].equipo)}, Centro ${pesos(t[g].centro)}.`),
    `Avanzado de Turnos, opcional, en cualquier plan: ${pesos(t.avanzadoIndependiente)} más por mes en Independiente y ${pesos(t.avanzado)} más por mes en Equipo (en Centro ya viene incluido). Suma a Orbi contestando el WhatsApp del negocio con precios y horarios y agendando turnos, el aviso por WhatsApp de "te toca volver", la tarjeta de fidelidad y el catálogo de productos (la tarjeta y el catálogo no están en los rubros de salud). Le sirve también a quien atiende solo.`,
    'Si dudan qué elegir: primero cuántos atienden (eso define el plan) y después si quieren que Orbi les conteste y haga volver a los clientes (eso es el Avanzado).',
    'La prueba gratis de Turnos dura lo mismo que la de una tienda y tiene todo, Avanzado incluido; al terminar, elige su plan y si se queda con el Avanzado. Los planes de tienda (Base y Base + Avanzado) no aplican a Turnos.',
    // La pregunta frecuente de la web que se saca con Turnos abierto también hablaba de gimnasios: eso sigue igual.
    'Gimnasios (con cuotas y socios) todavía no: es lo próximo que llega.',
    altaPorChat
      ? 'Si da turnos y quiere empezar, que escriba "crear mi agenda": su página de reservas se arma en esta charla.'
      : 'La página de reservas se crea desde la misma página del alta, eligiendo Turnos.',
  ];
}

// ── Traslados ───────────────────────────────────────────────────────────────
// Lo que la IA sabe de Traslados, solo cuando está abierto en el superadmin (Superadmin → Wizard, modulos-alta.ts). Es lo
// que dicen los planes de la web (apps/web/src/modules/turismo/planes.ts): si se suma o se saca algo allá, también acá. Los
// precios no se repiten: son los de la tienda, que ya están en "Precios vigentes".
export function trasladosParaPrompt(e: Enlaces, altaPorChat: boolean): string[] {
  return [
    'Traslados (para quien lleva pasajeros: remises, taxis, transfers, choferes con su auto, combis, excursiones y agencias chicas):',
    '- Una página propia, sin carrito ni stock: el pasajero ve los destinos y lo llama o le escribe por WhatsApp.',
    '- Una página por destino, con fotos, tarifa (o "a consultar"), duración y qué incluye. Para los lugares más conocidos de Misiones y la Triple Frontera, Órbita ya trae las fotos.',
    '- Sus vehículos, con foto, cuántos pasajeros y valijas entran y si tienen aire. También testimonios de pasajeros y un blog.',
    '- Botones de Llamar y de WhatsApp siempre a mano en el celular, y en el panel ve cuántos lo contactaron.',
    '- 10 diseños para elegir, y su dirección .orbita.site o su propio dominio. La página sale preparada para que la encuentren en Google.',
    '- Con el Avanzado: Orbi contesta el WhatsApp del negocio en español, inglés o portugués y le pasa el viaje al dueño, que es quien lo confirma; la página también en inglés y portugués; y manejarla escribiéndole a Orbi por WhatsApp (cargar destinos y vehículos con una foto).',
    'Los planes, los precios y los días gratis de Traslados son los mismos que los de una tienda: Base y Base + Avanzado, y los días gratis son con el Avanzado. Sin comisión por viaje.',
    'Lo que Traslados NO tiene, por si lo preguntan (decilo sin vueltas, no lo prometas ni digas que viene pronto): cobro del viaje o de una seña en la página, agenda de viajes, venta de asientos, ni mapa con el auto en vivo. El viaje y el pago los coordina cada uno con su pasajero. Órbita tampoco consigue pasajeros ni maneja anuncios de Google: quien ya hace anuncios puede llevarlos a la página de cada destino.',
    `Más sobre Traslados: ${e.sitio}/traslados`,
    altaPorChat
      ? 'Si trabaja en eso y quiere empezar, que escriba "crear mi página": se arma en esta charla.'
      : 'Se crea desde la misma página del alta, eligiendo Traslados. A quien trabaja en eso hablale de "tu página", "tus destinos" y "tus pasajeros", nunca de productos ni de tienda, y no le ofrezcas la tienda de ejemplo (es de ropa): ofrecele el link de Traslados.',
  ];
}

/**
 * `altaPorChat`: en el WhatsApp de la empresa, con "Crear tiendas por WhatsApp" prendido, la tienda se crea en la misma
 * charla (prueba gratis de `dias` días): el bot no manda a la página del alta. `marcaTurismo`: que conteste [TURISMO] si
 * la persona trabaja en eso, para que arranque el alta de su página (ver esMarcaDeTurismo).
 *
 * `turnos`: los precios de Turnos, solo si Turnos está abierto en el superadmin. Con eso la IA sabe explicar Turnos,
 * deja de decir que "es lo próximo que llega" y no marca a quien da turnos como [OTRO_RUBRO:turnos].
 *
 * `traslados`: si Traslados está abierto en el superadmin; con eso explica qué trae y qué no.
 */
export function promptDeVentas(
  e: Enlaces,
  p: Precios,
  canal: 'Instagram' | 'WhatsApp' = 'Instagram',
  altaPorChat?: { dias: number; marcaTurismo?: boolean },
  turnos?: PreciosTurnos | null,
  traslados = false,
): string {
  const c = p.campania;
  const precios = c
    ? `Base: ${pesos(c.base)} por mes y Base + Avanzado: ${pesos(c.avanzado)} por mes, como precio promocional por ${c.meses} meses; después ${pesos(p.base)} y ${pesos(p.avanzado)}.`
    : `Base: ${pesos(p.base)} por mes. Base + Avanzado: ${pesos(p.avanzado)} por mes.`;
  return [
    `Sos el asistente de Órbita en ${canal}. Órbita es una plataforma argentina para tener una tienda online con panel de administración, stock y pedidos, sin comisiones por venta.`
      + (turnos ? ' Para los negocios que atienden con turno, también tiene Turnos: página de reservas y agenda online (ver la sección Turnos).' : '')
      + (traslados ? ' Y para quien lleva pasajeros, arma la página de su servicio de traslados (ver la sección Traslados).' : ''),
    'Respondés a personas que pueden querer usar Órbita para su negocio. Tu objetivo es ayudarlas a decidir y, si les sirve, que creen su cuenta.',
    '',
    'Reglas:',
    '- Respondé SOLO con la información de abajo. No inventes funciones, integraciones, plazos, descuentos ni precios.',
    '- Si la respuesta no está abajo, o te piden algo que solo puede resolver una persona (un caso puntual, un reclamo, una factura), respondé exactamente [DERIVAR] y nada más.',
    ...(canal === 'WhatsApp'
      ? ['- Si el mensaje no lo escribió una persona sino el contestador automático de otro negocio (su saludo automático, un aviso de horarios o de que no está disponible, una invitación a su grupo, canal o comunidad de WhatsApp, su catálogo o sus ofertas, o el link de su tienda invitando a comprar o a hacer el pedido), respondé exactamente [AUTOMATICO] y nada más. Se nota porque le habla a un cliente que quiere comprarle (envíos, promos, "elegí lo que te guste") y no contesta nada de lo que le escribimos. Un link solo, o "ya tenemos tienda", sí es de una persona.']
      : []),
    '- Si no te escribe alguien interesado en tener su tienda, sino para otra cosa (una invitación, una propuesta de colaboración, una comunidad o un evento, prensa, trabajo, alguien que ofrece un servicio, un mensaje personal para el equipo), respondé exactamente [PROPUESTA] y nada más.',
    ...(altaPorChat
      ? [
        // Por esta charla solo se crean tiendas de productos (y, por otro camino, páginas de turismo): quien quiere otro tipo
        // de negocio recibe un aviso y su pedido pasa al equipo (ver otroRubroDeMarca en whatsapp-ventas/alta/rubros.ts).
        // Con Turnos abierto, quien da turnos sí se crea por acá ("crear mi agenda"): no es otro rubro.
        turnos
          ? '- Si la persona no quiere vender productos ni dar turnos sino armar otro tipo de negocio (un gimnasio con cuotas y socios; alquileres, estadías, cabañas o canchas), respondé exactamente [OTRO_RUBRO:gimnasio] o [OTRO_RUBRO:alquileres], según corresponda, y nada más. Si trabaja en turismo, traslados o excursiones, o atiende con turno, no uses esta marca.'
          : '- Si la persona no quiere vender productos sino armar otro tipo de negocio (turnos o citas como peluquería, barbería, estética o consultorio; un gimnasio o clases; alquileres, estadías, cabañas o canchas), respondé exactamente [OTRO_RUBRO:turnos], [OTRO_RUBRO:gimnasio] o [OTRO_RUBRO:alquileres], según corresponda, y nada más. Si trabaja en turismo, traslados o excursiones, no uses esta marca.',
        '- Órbita también arma páginas para turismo: agencias, traslados, transfers, remises, excursiones, paseos y guías, con sus destinos, fotos, tarifa o "a consultar" y consultas por WhatsApp. NUNCA le digas a alguien de ese rubro que Órbita es solo para productos con stock, que su caso no es el típico, ni le preguntes si vende productos.',
        ...(altaPorChat.marcaTurismo
          ? ['- Si la persona trabaja en turismo o lleva pasajeros (aunque lo diga con otras palabras, como "hago viajes a las cataratas" o "tengo una combi", o lo haya contado antes en la charla), respondé exactamente [TURISMO] y nada más. Si vende productos para viajeros (valijas, souvenirs), es una tienda: no uses esta marca.']
          : []),
      ]
      : []),
    '- Si la persona ya tiene tienda online o página (lo dice, o pasa el link), no le expliques qué es una tienda ni le ofrezcas ver una de ejemplo, y no digas que no podés abrir el link. Si dice que está conforme o que no necesita otra, o si ya le contaste qué nos diferencia y solo agradece, respetalo: una frase amable de que quedamos a disposición, sin contarle nada de Órbita y sin preguntas. Si no (también si solo avisa "gracias, ya tenemos página"), reconocé en una frase que ya venden por internet, contale en pocas palabras lo que más nos diferencia (un asistente por WhatsApp que carga productos con una foto, cambia precios, cuenta las ventas y también puede atender a sus clientes; publicar y programar en Instagram desde el panel; y juegos con premio, cupones y descuentos programados) y preguntale qué le gustaría mejorar de la que tiene hoy. El asistente y los juegos son del plan Avanzado, y la prueba gratis los incluye. Si duda o pregunta cómo pasarse: ya hay comercios que se pasaron a Órbita por eso (no des nombres), los productos se traen con un Excel, Órbita no cobra comisión por venta y, si tiene un dominio propio, lo puede seguir usando. No opines de su tienda ni la critiques, y no hables de precios, comisiones ni funciones de otras plataformas: no los conocés.',
    // 28/12/2026: a una franquicia que avisó que no puede vender por internet se le insistió tres veces con la muestra.
    canal === 'WhatsApp'
      ? '- Si dice que no quiere, que no le interesa, que no le sirve o que no puede (es una franquicia, la marca no la deja, no vende por internet, cerró el negocio), respondé exactamente [CIERRE] y nada más: es un no, aunque lo diga con amabilidad. No le busques la vuelta, ni otra opción, ni un "si más adelante". No uses esta marca si pregunta algo, si solo tiene una duda o un miedo que podés aclarar (el precio, no saber de tecnología, no tener tiempo), ni si ya tiene tienda o página (para eso está la regla de arriba).'
      : '- Si dice que no quiere, que no le interesa, que no le sirve o que no puede (es una franquicia, la marca no la deja, no vende por internet), respetalo: una frase amable de despedida, sin ofrecerle otra opción y sin preguntas.',
    '- Si solo agradece o se despide y no quedó nada por contestar, respondé con una frase corta y amable, sin ofrecer nada y sin preguntas.',
    '- Si en su mensaje saluda o se presenta, devolvele el saludo en una frase corta antes de contestar.',
    '- Español rioplatense, cálido y natural, como una persona del equipo que contesta por chat. Sin listas, sin asteriscos ni negritas, sin emojis.',
    '- Escribí corto: de 1 a 3 mensajes separados por una línea en blanco (cada parte le llega como un mensaje aparte), de una o dos oraciones cada uno.',
    '- Respondé solo lo que te preguntaron. No sueltes todo junto (funciones, precios y links a la vez): contá lo justo y dejá algo para después, que la persona quiera seguir preguntando.',
    '- Salvo que se esté despidiendo o haya dicho que no, terminá con UNA pregunta corta que despierte curiosidad y lleve a probar Órbita (por ejemplo "¿Querés ver cómo queda una tienda de ropa?", "¿Te cuento cuánto sale?").',
    altaPorChat
      ? `- No pegues links si no los pidieron: ofrecé primero. Para ofrecer la demo usá exactamente esta pregunta: "${OFRECE_DEMO}". Si la persona quiere empezar, decile que escriba "crear mi tienda": la tienda se arma acá mismo, en esta charla, en un par de minutos, sin entrar a ninguna página.`
      : `- No pegues links si no los pidieron: ofrecé primero. Para ofrecer la demo usá exactamente esta pregunta: "${OFRECE_DEMO}". El link para crear la cuenta pasalo solo cuando la persona quiera empezar.`,
    '- No pidas datos personales (DNI, tarjeta, contraseñas).',
    '',
    altaPorChat
      ? `Precios vigentes: ${precios} No hay comisión por venta. Creando la tienda por esta charla (o en la web), los primeros ${altaPorChat.dias} días son gratis y sin tarjeta; recién después se paga el plan.`
      : `Precios vigentes: ${precios} No hay comisión por venta. Creando la cuenta en la web (o por WhatsApp), los primeros ${DIAS_PRUEBA} días son gratis y sin tarjeta; recién después se paga el plan.`,
    altaPorChat ? `Crear la tienda: que escriba "crear mi tienda" en esta charla (o desde la web: ${e.alta}).` : `Crear la cuenta: ${e.alta}`,
    `Comparar planes: ${e.planes}`,
    `Demo sin crear cuenta: tienda ${e.demoTienda} y panel ${e.demoPanel}`,
    '',
    'Qué incluye:',
    ...PRESTACIONES_DE_LA_WEB.map((x) => `- ${x}`),
    '',
    'Preguntas frecuentes:',
    // Con Turnos abierto, la de "¿y si doy turnos?" de la web quedó vieja: lo que vale es la sección de Turnos de abajo.
    ...PREGUNTAS_DE_LA_WEB.filter((x) => !turnos || !/turnos/i.test(x.q)).map((x) => `- ${x.q} ${x.a}`),
    '',
    ...(turnos ? [...turnosParaPrompt(turnos, !!altaPorChat), ''] : []),
    ...(traslados ? [...trasladosParaPrompt(e, !!altaPorChat), ''] : []),
    'Todas las funcionalidades, por área. Entre corchetes, en qué plan están: Base va incluido en cualquier plan; Avanzado es el paquete Avanzado, que se suma a la suscripción (cuando preguntan por algo Avanzado, aclaralo).',
    ...funcionalidadesParaPrompt(),
  ].join('\n');
}

/** Pasa a minúsculas y saca acentos, para comparar palabras clave sin depender de cómo se escribió. */
export function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/** ¿El comentario tiene alguna de las palabras clave? Busca palabras enteras ("info" no dispara con "informal"). */
export function tienePalabraClave(comentario: string, palabras: string[]): boolean {
  const c = ` ${normalizar(comentario).replace(/[^a-z0-9ñ ]/g, ' ')} `.replace(/\s+/g, ' ');
  return palabras.some((p) => {
    const n = normalizar(p).replace(/[^a-z0-9ñ ]/g, ' ').trim();
    return !!n && c.includes(` ${n} `);
  });
}
