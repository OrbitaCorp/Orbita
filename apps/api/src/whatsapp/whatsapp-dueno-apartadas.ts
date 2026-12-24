import { MAX_FOTOS_POR_WHATSAPP, autoAsignarFotos, borradorVacio, normal, opcionConFotos, type BorradorProducto, type FotoDelBorrador, type ProductoApartado } from './whatsapp-dueno-borrador';
import { nombreDicho } from './whatsapp-dueno-tanda';

// Fotos de OTRO producto mientras hay uno a medio cargar. Pasó el 22/12/2026: con "Musculosa over gris" esperando el stock llegaron
// las fotos de "Musculosa over negro", se sumaron todas al mismo borrador y la gris se publicó con seis fotos. Ahora las que traen
// escrito el nombre de otro producto quedan APARTE (en `siguientes` del borrador), se termina el que está y Orbi sigue solo con ese.
//
// Decide el sistema, no la IA. Es un aviso con vuelta atrás: si se equivocó, "Son del mismo" las junta.

/** Con el momento en que se apartaron atrás: el botón de un aviso viejo no junta las de otro. */
export const ID_JUNTAR = 'prod-juntar-';

/** Un álbum puede entrar partido en dos: las fotos sin texto que llegan enseguida son de las que se apartaron recién. */
const SIGUE_EL_ALBUM_MS = 60_000;

const VACIAS = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'es', 'la', 'las', 'lo', 'los', 'mi', 'para', 'por', 'sin', 'un', 'una', 'y']);
/** Lo que se escribe para contar qué se ve en la foto, o para pedirle algo a Orbi: no es el nombre de un producto. */
const NO_ES_NOMBRE =
  /^(tela|material|algodon|estampa|estampado|fondo|medidas?|tabla|guia|modelo|caja|empaque|etiqueta|version)\b|\b(fotos?|imagen|espalda|frente|atras|adelante|detalles?|costado|lateral|dorso|reverso|vista|lado|cerca|zoom|puest[oa]|asi|queda|vienen?|otr[oa]s?|est[eao]s?|mas|igual|mism[oa]s?|tambien|tod[oa]s?|ambos|mando|hola|gracias|favor|ahi|aca|quiero|podes|unic[oa]|(carga|subi|publica|pone|saca|cambia|suma|agrega|reemplaza|borra)(r|la|lo|las|los|le|me)?)\b/;
const COLOR = /^(negr|blanc|gris|roj|azul|verd|amarill|naranja|violet|lila|ros|bordo|marron|chocolate|crud|beige|bei|celeste|turquesa|dorad|platead|nude|natural|clar|oscur|fucsia|coral|mostaza|camel|terracota|multicolor)/;

const palabras = (t: string) => normal(t).replace(/[^a-z0-9ñ ]/g, ' ').split(' ').filter((p) => p.length >= 2 && !VACIAS.has(p));
const raiz = (p: string) => p.replace(/(e?s)+$/, '').replace(/[oa]$/, '');
/** "negro" y "negras" son la misma palabra; "musculsa" es "musculosa" mal escrita. */
const iguales = (a: string, b: string) => raiz(a) === raiz(b) || (a.length >= 6 && Math.abs(a.length - b.length) <= 1 && a.slice(0, 5) === b.slice(0, 5));
const lasQueNoEstanEn = (unas: string[], otras: string[]) => unas.filter((a) => !otras.some((b) => iguales(a, b)));
const mismoNombre = (a: string, b: string) => lasQueNoEstanEn(palabras(a), palabras(b)).length === 0 && lasQueNoEstanEn(palabras(b), palabras(a)).length === 0;

/** El nombre de producto que trae la leyenda de una foto ("Portada: musculosa over crudo" → "musculosa over crudo"), si trae uno. */
export function nombreEnLaLeyenda(leyenda: string): string | undefined {
  const sinRotulos = leyenda.replace(/\s+/g, ' ').trim().replace(/^((foto\s+)?(de\s+)?(la\s+)?(portada|principal|tapa|nombre|producto)\b[\s:,.-]*)+/i, '');
  const antesDeLosDatos = sinRotulos.split(/\b(?:talles?|colou?r(?:es)?|precio|costo|stock|disponibles?|tengo|hay|quedan)\b/i)[0];
  const nombre = nombreDicho(antesDeLosDatos);
  if (!nombre || nombre.includes('?') || NO_ES_NOMBRE.test(normal(nombre))) return undefined;
  const suyas = palabras(nombre);
  // Una palabra sola ("negra", "buzo") o solo colores no alcanzan para decir que es otro producto.
  if (suyas.length < 2 || suyas.length > 8 || suyas.every((p) => COLOR.test(p))) return undefined;
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

/** El nombre del OTRO producto que trae la leyenda, o undefined si la foto puede ser del que está armando. */
export function otroProductoEnLaLeyenda(b: BorradorProducto, leyenda: string): string | undefined {
  if (!b.nombre || b.destino) return undefined;
  // Al nombre lo propuso Orbi mirando la foto y todavía no lo confirmó: lo que escribe ahora es el nombre de este.
  if (b.nombrePropuesto && b.precio === undefined) return undefined;
  const nombre = nombreEnLaLeyenda(leyenda);
  if (!nombre) return undefined;
  const actuales = palabras(b.nombre);
  const nuevas = lasQueNoEstanEn(palabras(nombre), actuales);
  // Tiene que decir algo distinto Y no decir algo del actual: "Remera Nike negra" sigue siendo la "Remera Nike".
  if (nuevas.length === 0 || lasQueNoEstanEn(actuales, palabras(nombre)).length === 0) return undefined;
  // Un color o un talle de los que ya tiene (o uno más, si se carga por color) es una variante, no otro producto.
  const valores = (b.opciones ?? []).flatMap((o) => o.valores.flatMap(palabras));
  const conColores = opcionConFotos(b) !== null;
  if (nuevas.every((p) => valores.some((v) => iguales(p, v)) || (conColores && COLOR.test(p)))) return undefined;
  return nombre;
}

export interface MensajeConFotos {
  id: string;
  texto: string;
  fotos: string[];
}

export interface Reparto {
  borrador: BorradorProducto;
  /** Los mensajes cuyas fotos NO son del producto que está armando. */
  apartados: Set<string>;
  /** Lo que se apartó ahora, para avisarle. */
  nuevas: { nombre: string; fotos: number }[];
}

const recortar = (fotos: FotoDelBorrador[]) => fotos.slice(0, MAX_FOTOS_POR_WHATSAPP);

/** Suma al producto apartado que ya se llama así, o abre uno. */
function apartar(cola: ProductoApartado[], nombre: string, fotos: FotoDelBorrador[], textos: string[], mensajes: string[], cuando: string): ProductoApartado[] {
  const i = cola.findIndex((p) => mismoNombre(p.nombre, nombre));
  if (i < 0) return [...cola, { nombre, fotos: recortar(fotos), textos, mensajes, cuando }];
  const p = cola[i];
  return cola.map((x, j) => (j === i ? { ...p, fotos: recortar([...p.fotos, ...fotos]), textos: [...p.textos, ...textos], mensajes: [...p.mensajes, ...mensajes], cuando } : x));
}

/**
 * De las fotos que llegaron juntas, cuáles son de otro producto. Las que no dicen de qué son ("Portada", o nada) van con la que
 * tienen más cerca. `suelto`: lo que escribió después de las fotos, sin foto; si al producto actual no le falta nada, también es del otro.
 */
export function repartirFotos(b: BorradorProducto, mensajes: MensajeConFotos[], o: { completo: boolean; suelto?: MensajeConFotos[]; ahora?: Date }): Reparto {
  const ahora = o.ahora ?? new Date();
  const cuando = ahora.toISOString();
  const nada: Reparto = { borrador: b, apartados: new Set(), nuevas: [] };
  const conFotos = mensajes.filter((m) => m.fotos.length > 0);
  if (conFotos.length === 0 || !b.nombre || b.destino) return nada;

  const otros = conFotos.map((m) => otroProductoEnLaLeyenda(b, m.texto));
  if (!otros.some(Boolean)) {
    const ultimo = b.siguientes?.at(-1);
    if (!ultimo || ahora.getTime() - Date.parse(ultimo.cuando) > SIGUE_EL_ALBUM_MS || conFotos.some((m) => m.texto.trim()) || (o.suelto?.length ?? 0) > 0) return nada;
    otros.fill(ultimo.nombre);
  }
  // null: es del actual (lo nombra). undefined: no dice.
  const deQuien = conFotos.map((m, i) => otros[i] ?? (nombreEnLaLeyenda(m.texto) ? null : undefined));
  const resuelto = deQuien.map((d, i) => {
    if (d !== undefined) return d;
    for (let j = i - 1; j >= 0; j--) if (deQuien[j] !== undefined) return deQuien[j];
    return deQuien.slice(i + 1).find((x) => x !== undefined) ?? null;
  });

  let cola = b.siguientes ?? [];
  const apartados = new Set<string>();
  const nuevas: Reparto['nuevas'] = [];
  conFotos.forEach((m, i) => {
    const nombre = resuelto[i];
    if (!nombre) return;
    const leyenda = m.texto.trim().slice(0, 200);
    cola = apartar(cola, nombre, m.fotos.map((url) => ({ url, ...(leyenda ? { leyenda } : {}) })), leyenda ? [leyenda] : [], [m.id], cuando);
    apartados.add(m.id);
    const ya = nuevas.find((n) => mismoNombre(n.nombre, nombre));
    if (ya) ya.fotos += m.fotos.length;
    else nuevas.push({ nombre, fotos: m.fotos.length });
  });
  if (o.completo && nuevas.length > 0) {
    for (const m of o.suelto ?? []) {
      cola = apartar(cola, nuevas[nuevas.length - 1].nombre, [], [m.texto.trim()], [m.id], cuando);
      apartados.add(m.id);
    }
  }
  return { borrador: { ...b, siguientes: cola }, apartados, nuevas };
}

/**
 * La IA separa fotos que ya estaban mezcladas, porque el dueño le dijo cuáles son de otro producto. `numeros` desde 1. `deEste`: el
 * nombre del que queda, si estaba mal (el borrador se llamaba como el otro).
 */
export function separarFotos(actual: BorradorProducto, numeros: unknown, nombre: unknown, deEste?: unknown, ahora = new Date()): { borrador: BorradorProducto; error?: string } {
  const propio = typeof deEste === 'string' ? deEste.replace(/\s+/g, ' ').trim() : '';
  const b: BorradorProducto = propio.length >= 2 && propio.length <= 150 ? { ...actual, nombre: propio } : actual;
  const n = typeof nombre === 'string' ? nombre.replace(/\s+/g, ' ').trim() : '';
  if (n.length < 2 || n.length > 150) return { borrador: actual, error: 'Falta el nombre del otro producto (entre 2 y 150 caracteres): preguntáselo.' };
  if (!b.nombre) return { borrador: actual, error: 'Primero guardá el nombre del producto que se está armando (actualizar_borrador).' };
  if (mismoNombre(n, b.nombre)) return { borrador: actual, error: `"${n}" es el producto que se está armando: \`nombre\` tiene que ser el del OTRO. Si el que queda se llama distinto, mandá también nombre_de_este.` };
  const elegidas = new Set((Array.isArray(numeros) ? numeros : [numeros]).map(Number));
  if (elegidas.size === 0 || [...elegidas].some((x) => !Number.isInteger(x) || x < 1 || x > b.fotos.length)) return { borrador: actual, error: `Los números van de 1 a ${b.fotos.length}: el borrador tiene ${b.fotos.length} fotos.` };
  const fotos = b.fotos.filter((_, i) => elegidas.has(i + 1)).map(({ valor: _v, ...f }) => f);
  const cuando = ahora.toISOString();
  return {
    borrador: { ...b, fotos: b.fotos.filter((_, i) => !elegidas.has(i + 1)), siguientes: apartar(b.siguientes ?? [], n, fotos, [], [], cuando), fase: 'RECOLECTANDO', actualizadoEn: cuando },
  };
}

/** "Son del mismo": las que se apartaron en ese aviso (o las últimas) vuelven al producto que está armando. */
export function juntarApartadas(b: BorradorProducto, marca?: number, ahora = new Date()): { borrador: BorradorProducto; fotos: number } {
  const cola = b.siguientes ?? [];
  const cual = marca ?? Math.max(...cola.map((p) => Date.parse(p.cuando)));
  const vuelven = cola.filter((p) => Date.parse(p.cuando) === cual);
  if (vuelven.length === 0) return { borrador: b, fotos: 0 };
  const quedan = cola.filter((p) => !vuelven.includes(p));
  const { siguientes: _s, ...resto } = b;
  const fotos = recortar([...b.fotos, ...vuelven.flatMap((p) => p.fotos)]);
  return {
    borrador: autoAsignarFotos({ ...resto, fotos, ...(quedan.length > 0 ? { siguientes: quedan } : {}), fase: 'RECOLECTANDO', actualizadoEn: ahora.toISOString() }),
    fotos: fotos.length - b.fotos.length,
  };
}

export const diceQueSonDelMismo = (t: string): boolean => /^\W*(no,? )?(son|es|va|van) (todas? )?(del|el|de el|al|la|de la) mism[oa]( producto)?\W*$/.test(normal(t));

/** El producto apartado, como borrador nuevo. Los que esperan atrás siguen esperando. */
export function borradorDelSiguiente(cola: ProductoApartado[], ahora = new Date()): BorradorProducto {
  const [p, ...resto] = cola;
  return autoAsignarFotos({ ...borradorVacio(ahora), nombre: p.nombre, fotos: p.fotos, ...(resto.length > 0 ? { siguientes: resto } : {}) });
}

/** Lo que dijo de ese producto, si trae algún dato además del nombre (un precio, el stock, un talle). */
export function datosDelSiguiente(p: ProductoApartado): string | undefined {
  const texto = p.textos.join('\n');
  return /\d/.test(texto) || /\btalles?\b/i.test(texto) ? texto : undefined;
}

const cuantas = (n: number) => (n === 1 ? 'Esa foto parece' : `Esas ${n} fotos parecen`);

export function avisoDeApartadas(actual: string, nuevas: Reparto['nuevas']): string {
  const total = nuevas.reduce((s, n) => s + n.fotos, 0);
  const nombres = nuevas.map((n) => `*${n.nombre}*`).join(', ');
  return `${cuantas(total)} de ${nuevas.length === 1 ? `otro producto (${nombres})` : `otros productos (${nombres})`}, así que ${total === 1 ? 'la' : 'las'} guardé aparte. Primero terminamos *${actual}* y después seguimos con ${nuevas.length === 1 ? 'ese' : 'esos'}.`;
}
