import { normal, type BorradorProducto } from './whatsapp-dueno-borrador';
import { parsearPrecioTexto } from './whatsapp-turismo-lote';
import { claveDeNombre } from '../orbi/tools/acciones/resolver-nombres';

// "¿Me podrías hacer una imagen para publicarlo con el precio?" (pedido de un dueño, 18/12/2026): qué está pidiendo, qué precio y
// qué fondo, y los textos que se le contestan. Sin dependencias de Nest: la imagen la arma whatsapp-dueno-imagen.service.ts.
//
// La regla de Mateo: la foto que manda el dueño NO se toca salvo que él lo pida. Por eso se detecta con frases, no con el modelo.
// Lo que estas frases no reconocen llega a Orbi, que puede hacer la imagen de un producto YA cargado (orbi/whatsapp/imagen-para-el-dueno.ts).

export const ID_IMAGEN = 'img-';
/** Botones. Después de los dos puntos va el id del mensaje que guarda el pedido. */
export const ID_IMAGEN_USAR = 'img-usar:';
export const ID_IMAGEN_OTRA = 'img-otra:';
export const ID_IMAGEN_CON_PRECIO = 'img-con-precio:';
export const ID_IMAGEN_SIN_PRECIO = 'img-sin-precio:';
/** En un saliente: qué se le preguntó o mandó (para entender lo que conteste después). */
export const ID_IMAGEN_FALTA_FOTO = 'img-falta-foto:';
export const ID_IMAGEN_FALTA_PRECIO = 'img-falta-precio:';
export const ID_IMAGEN_LISTA = 'img-lista:';
export const ID_IMAGEN_USADA = 'img-usada:';

export interface PedidoDeImagen {
  tipo: 'imagen-ia';
  /** La foto de la que sale (en la carpeta del negocio). */
  foto?: string;
  nombre?: string;
  descripcion?: string;
  categoria?: { id: string; nombre: string };
  precio?: number;
  /** Con el nombre y el precio abajo, o la foto sola. */
  conPrecio: boolean;
  /** Un fondo del catálogo, o descripto por el dueño. Sin ninguno: claro de estudio. */
  estilo?: string;
  escena?: string;
  /** Hay una mano en la foto. Sin saberlo todavía: undefined. */
  limpiar?: boolean;
  /** Ya se miró la foto con la IA (nombre, categoría, mano): no se vuelve a mirar. */
  mirada?: boolean;
  /** Si la foto es de un producto que ya está en la tienda. */
  producto?: { id: string; nombre: string };
  /** La foto ya trabajada, sin el precio: la que se usa en la tienda. */
  limpia?: string;
  motor?: 'ia' | 'recorte';
}

export const esPedidoGuardado = (v: unknown): v is PedidoDeImagen => !!v && typeof v === 'object' && (v as { tipo?: unknown }).tipo === 'imagen-ia' && typeof (v as { conPrecio?: unknown }).conPrecio === 'boolean';

// ── Entender el pedido ───────────────────────────────────────────────────────

const PIEZA = '(imagen|imagenes|imagencita|placa|placas|flyer|flayer|flyers|folleto|afiche|cartel|posteo|post|publicidad|grafica)';
const HACER = new RegExp(`\\b(hac|hag|haria|arm|cre|gener|disen|prepar)\\w*\\b[^.?!]{0,30}\\b(una?|unas?|otra|la|el|este|esta)\\s+(\\w+\\s+)?${PIEZA}\\b`);
const QUERER = new RegExp(`\\b(quiero|quisiera|necesito|podes|podrias|podrian|me das)\\b[^.?!]{0,20}\\b(una?|otra)\\s+(\\w+\\s+)?${PIEZA}\\b`);
/**
 * "Me puedes pasar una imagen de eso", "mandame una foto del mate para publicar": se la pide a Orbi. "Te paso una imagen" o "te la mando"
 * es el dueño avisando que manda él: por eso se exige que el pedido sea hacia él ("me…", "…me") o en segunda persona.
 */
const PIDE_QUE_LE_PASE = '(?:(?:pas|mand|envi|compart|reenvi)[ae]me|dame|me (?:pas|mand|envi)as|me compartis|me das|me darias|me (?:pas|mand|envi)arias|me (?:podes|podras|podrias|podrian|puedes|puede) (?:pasar|mandar|enviar|compartir|dar)|(?:podes|podras|podrias|podrian|puedes|puede) (?:pasar|mandar|enviar|compartir|dar)(?:me|nos)?)';
const PASAR = new RegExp(`\\b${PIDE_QUE_LE_PASE}\\s+(?:\\w+\\s+){0,2}?(?:una?|unas|otra|alguna)\\s+(?:\\w+\\s+)?(?:${PIEZA}|fotos?)\\b`);
/** "Haceme una historia", "pasame algo para publicar". */
const HISTORIA = new RegExp(`\\b(?:${PIDE_QUE_LE_PASE}|(?:hac|hag|haria|arm|cre|gener|disen|prepar)\\w*|quiero|necesito)\\s+(?:\\w+\\s+){0,2}?(?:(?:una|otra) historia|(?:un|otro) estado|algo para (?:public|sub|post|las? historias?|los? estados?|instagram)\\w*)\\b(?! (?:de(?:l| la| los| mi)? )?(?:cuenta|pedidos?|negocio|tienda|marca|emprendimiento|empresa|local)\\b)`);
const MEJORAR = /\b(mejor|edit|retoc|arregl|limpi|embellec)\w*\b[^.?!]{0,20}\b(foto|imagen)\b/;
const FONDO = /\b(pon|sac|quit|cambi|borr|elimin|hac|hag|agreg|dej|aplic|quiero|mejor)\w*\b[^.?!]{0,30}\bfondo\b/;
const MANO = /\b(sac|quit|borr|elimin)\w*\b[^.?!]{0,12}\b(la|mi) mano\b/;
const PROFESIONAL = /\b(foto|imagen)\b[^.?!]{0,15}\b(profesional|de estudio)\b/;
/** Otra cosa que también se llama imagen o foto: el diseño de la tienda, o cambiar las fotos de un producto. */
const NO_ES = /\b(portada|banner|baner|slider|slide|logo|plantillas?|color de fondo|fondo de (la |mi )?(tienda|pagina|web))\b|^\W*como\b/;

/** ¿Pide que Orbi le arme una imagen o le trabaje la foto? */
export function esPedidoDeImagen(texto: string): boolean {
  const t = normal(texto);
  if (!t || t.length > 400 || NO_ES.test(t)) return false;
  return [HACER, QUERER, PASAR, HISTORIA, MEJORAR, FONDO, MANO, PROFESIONAL].some((r) => r.test(t));
}

/**
 * De qué es la imagen que pide: 'eso' (o no lo dice: es lo que venían hablando) u 'otro', cuando nombra algo ("una placa del termo").
 * Con 'otro' no se adivina con el producto de antes.
 */
export function deQueEsLaImagen(texto: string): 'eso' | 'otro' {
  const t = normal(texto);
  if (/\b(de|con|para|a) (eso|esto|ese|esa|este|esta|esos|esas|estos|estas|aquel|aquella)\b/.test(t)) return 'eso';
  const nombrado = /\b(?:del|de la|de los|de las|de mis?|de una?|de|para el|para la|para los|para las) (?!(?:la|los|las|mis?|una?|mism[oa]|producto|fondo|calidad|estudio|instagram|facebook|whatsapp|precio|oferta|promo|promocion|estados?|historias?|redes|tienda|nuevo)\b)\w{3,}/.test(t);
  return nombrado ? 'otro' : 'eso';
}

/** El precio que escribió, en una frase ("con el precio de 25 mil"). Un número suelto chico ("la foto 2") no es un precio. */
export function precioEnElTexto(texto: string): number | undefined {
  const t = texto.toLowerCase();
  const m =
    t.match(/\$\s*\d[\d.,]*(\s*(mil|k|lucas?)\b)?/) ??
    t.match(/\b\d+([.,]\d{1,2})?\s*(mil|k|lucas?)\b/) ??
    t.match(/\b(\d{1,3}(\.\d{3})+|\d{4,9})\b/);
  const n = m ? parsearPrecioTexto(m[0].replace(/[.,]+$/, '')) : null;
  return n && n > 0 ? n : undefined;
}

/** Contestando "¿qué precio le pongo?": ahí cualquier número es el precio. */
export function precioContestado(texto: string): number | 'sin' | undefined {
  const t = normal(texto);
  if (/\bsin (el )?precio\b|^no\b.{0,20}$|^(sin|ninguno)\W*$/.test(t)) return 'sin';
  const n = precioEnElTexto(texto) ?? (/^\D{0,20}\d[\d.,]*\D{0,10}$/.test(t) ? parsearPrecioTexto(t) : null);
  return n && n > 0 ? n : undefined;
}

/** Las palabras con las que el dueño nombra un fondo → el estilo del catálogo de "Fondo con IA". */
const FONDOS: [RegExp, string][] = [
  [/\b(blanco|transparente|liso)\b/, 'blanco_liso'],
  [/\b(negro|oscuro)\b/, 'negro_liso'],
  [/\bmadera\b/, 'madera'],
  [/\bmarmol\b/, 'marmol_plantas'],
  [/\b(flores|floral|lino)\b/, 'lino_flores'],
  [/\b(playa|verano|arena)\b/, 'ropa_playa'],
  [/\b(invierno|nieve)\b/, 'ropa_invierno'],
  [/\b(cemento|hormigon|concreto)\b/, 'cemento_pulido'],
  [/\bpiedra\b/, 'piedra_clara'],
  [/\b(terciopelo|joyeria)\b/, 'joyeria_terciopelo'],
  [/\bmetal(ico)?\b/, 'industrial_metal'],
  [/\b(pastel|papel)\b/, 'papel_pastel'],
  [/\bceramica\b/, 'ceramica'],
  [/\b(calle|urbano)\b/, 'calle_urbana'],
  [/\bescritorio\b/, 'escritorio_tech'],
  [/\balfombra\b/, 'alfombra_pelo_real'],
  [/\b(dorado|mantel)\b/, 'mantel_dorado'],
];

/** El fondo que pidió: uno del catálogo, o lo que escribió. Solo se mira lo que dice DEL fondo, no del producto ("mate de madera"). */
export function fondoPedido(texto: string): { estilo?: string; escena?: string } {
  const t = normal(texto);
  if (/\b(sac|quit|borr|elimin)\w*\b[^.?!]{0,12}\bfondo\b|\bsin fondo\b/.test(t)) return { estilo: 'blanco_liso' };
  const de = /\bfondo\s+(?!con ia\b|profesional\b|y\b|de la\b)([^.,;!?\n]{2,80})/.exec(t)?.[1]?.replace(/\b(y )?(con|ponele|poniendole)? ?(el )?precio.*$/, '').trim();
  if (!de) return {};
  const estilo = FONDOS.find(([r]) => r.test(de))?.[1];
  if (estilo) return { estilo };
  const escena = de.replace(/^(de|con|en|tipo|que sea|como)\s+/, '').trim();
  return escena.length >= 4 ? { escena } : {};
}

/** Es para publicar o habla de precio: va con el nombre y el precio. "Sacale el fondo" o "mejorá la foto", no. */
export function pideConPrecio(texto: string): boolean {
  const t = normal(texto);
  if (/\bsin (el )?precio\b/.test(t)) return false;
  return /\b(precios?|valor)\b/.test(t) || precioEnElTexto(texto) !== undefined || /\b(public|promo|vend|difund)\w*\b/.test(t) || /\b(placa|flyer|flayer|folleto|afiche|cartel|posteo|post|historia|estado|estados)\b/.test(t);
}

/** Con una imagen recién mandada: "otra", "hacé otra versión", "no me gusta". */
export const esOtraVersion = (texto: string): boolean => {
  const t = normal(texto);
  return t.length <= 60 && (/^(hace(me)?|quiero|dame|proba|a ver|no,?)?\s*(con )?otra( version| mas| opcion| vez)?\W*$/.test(t) || /\bno me (gusta|gusto|convence)\b/.test(t));
};
/** "Usala", "subila a la tienda", "publicala". */
export const esUsarla = (texto: string): boolean => /^\s*(si,? )?(usala|subila|cargala|publicala|ponela)\b.{0,40}$/.test(normal(texto));

const PALABRAS_VACIAS = new Set(['con', 'para', 'por', 'los', 'las', 'del', 'una', 'uno', 'que', 'foto', 'imagen', 'precio', 'fondo', 'placa', 'flyer', 'producto', 'tienda', 'publicar', 'publicarlo', 'fotos', 'imagenes', 'historia', 'historias', 'estado', 'estados']);
const palabras = (t: string) => normal(t).replace(/[^a-z0-9ñ ]/g, ' ').split(' ').filter((p) => p.length >= 3 && !PALABRAS_VACIAS.has(p)).map(claveDeNombre);

/** El producto de la tienda que nombra el texto. `varios`: hay más de uno que encaja igual de bien. */
export function productoNombrado<T extends { id: string; name: string }>(texto: string, productos: T[]): { uno?: T; varios?: T[] } {
  const dichas = new Set(palabras(texto));
  if (dichas.size === 0) return {};
  let mejor = 0;
  let candidatos: T[] = [];
  for (const p of productos) {
    const suyas = palabras(p.name);
    if (suyas.length === 0) continue;
    const dice = suyas.filter((x) => dichas.has(x)).length;
    // Cuentan las palabras que coinciden; a igual cantidad, el nombre más completo.
    const puntos = dice === 0 || dice / suyas.length < 0.34 ? 0 : dice + dice / suyas.length / 10;
    if (puntos === 0 || puntos < mejor) continue;
    if (puntos > mejor) { mejor = puntos; candidatos = []; }
    candidatos.push(p);
  }
  return candidatos.length === 1 ? { uno: candidatos[0] } : candidatos.length > 1 ? { varios: candidatos } : {};
}

/**
 * El último producto que se nombró en la charla, con el nombre completo ("Listo ✅ Cambiar "Mate de algarrobo": precio…"). `textos`, del
 * más nuevo al más viejo. Si en el mismo mensaje se nombraron varios, hay que preguntar cuál.
 */
export function productoDeLaCharla<T extends { id: string; name: string }>(textos: string[], productos: T[]): { uno?: T; varios?: T[] } {
  const conClave = productos.map((p) => ({ p, clave: claveDeNombre(p.name) })).filter((x) => x.clave.length >= 3);
  for (const texto of textos) {
    let queda = ` ${claveDeNombre(texto)} `;
    const dichos: T[] = [];
    // Del nombre más largo al más corto, sacando lo que ya se reconoció: "Mate imperial" no es además "Mate".
    for (const { p, clave } of [...conClave].sort((a, b) => b.clave.length - a.clave.length)) {
      if (!queda.includes(` ${clave} `)) continue;
      dichos.push(p);
      queda = queda.split(` ${clave} `).join(' | ');
    }
    if (dichos.length > 0) return dichos.length === 1 ? { uno: dichos[0] } : { varios: dichos };
  }
  return {};
}

// ── Anticiparse con la foto ──────────────────────────────────────────────────

/** ¿El texto habla de un producto que ya está cargado ("agregale esta foto a la remera")? Ahí no hay nada que proponer. */
export const esFotoParaOtroProducto = (texto: string): boolean => /\b(cambi|reemplaz|agreg|sum|pon)\w*\b[^.?!]{0,25}\b(foto|fotos|imagen|esta|estas)\b/.test(normal(texto));

/**
 * Lo que Orbi le propone apenas llega la foto: el nombre y la categoría que se ven, y pregunta solo lo que la foto no dice.
 * Pedido de Mateo (19/12/2026): que se anticipe, en vez de preguntar cómo se llama.
 */
export function propuestaDesdeLaFoto(b: BorradorProducto, o: { vidriera: boolean }): string {
  const pregunta = preguntaDeLoQueFalta(b, o);
  return [
    `Por la foto parece *${b.nombre}*.${b.categoria ? ` Lo pongo en *${b.categoria.nombre}*.` : ''}`,
    ...(pregunta ? [pregunta] : []),
    'Si el nombre no es ese, decímelo y lo cambio.',
  ].join('\n\n');
}

export function preguntaDeLoQueFalta(b: BorradorProducto, o: { vidriera: boolean }): string {
  const stock = !o.vidriera && !b.porPedido && b.stock === undefined && !b.variantes?.length;
  if (!b.nombre) return '¿Cómo se llama el producto?';
  if (b.precio === undefined) return stock ? '¿A qué precio lo vendés y cuántos tenés?' : '¿A qué precio lo vendés?';
  if (stock) return '¿Cuántas unidades tenés?';
  return b.categoria ? '' : '¿En qué categoría va?';
}

// ── Textos ───────────────────────────────────────────────────────────────────

export const IMAGENES_POR_DIA = 10;
export const PIDE_FOTO = 'Dale. Mandame la foto del producto y te armo la imagen. Si ya lo tenés cargado en la tienda, decime cuál es.';
export const PIDE_PRECIO = '¿Qué precio le pongo a la imagen?';
export const ARMANDO = 'Dale, la estoy armando. Dame unos segundos…';
export const NO_SE_PUDO = 'No pude armar la imagen ahora. Probá de nuevo en un rato.';
export const TOPE_DE_IMAGENES = `Por hoy ya armamos ${IMAGENES_POR_DIA} imágenes. Mañana te hago más.`;
export const leyendaDeLaImagen = (motor: 'ia' | 'recorte' | undefined) =>
  motor === 'ia' ? 'Acá va. Miralo bien antes de publicarlo: la IA puede cambiar algún detalle del producto.' : 'Acá va.';
export const QUE_HACEMOS = 'Guardala para subirla a tus estados o a Instagram. ¿Hacemos algo más con ella?';
export const sinFotos = (nombre: string) => `*${nombre}* todavía no tiene fotos. Mandame una y te armo la imagen.`;
export const cualDeEstos = (nombres: string[]) => `¿De cuál la hago? Encontré ${nombres.slice(0, 6).map((n) => `*${n}*`).join(', ')}${nombres.length > 6 ? ' y otros' : ''}.`;
