import { normal } from './whatsapp-dueno-borrador';
import type { ImportacionPendiente } from './whatsapp-dueno-importacion';
import { precioEnElTexto, productoNombrado } from './whatsapp-dueno-imagen';

// Varios productos de una, por foto (pedido de Mateo, 19/12/2026: un dueño cargó diez remeras de a una). El dueño manda las fotos
// juntas, una por producto; Orbi saca los nombres mirándolas, pide los precios en un solo mensaje y de ahí sigue como cualquier
// lista escrita (whatsapp-dueno-importacion.ts): el resumen, el botón "Importar" y cada foto va sola a su producto.
//
// Y si ve que viene cargando de a uno, se lo cuenta UNA vez, con un botón para seguir como venía.

export const MAX_PRODUCTOS_EN_TANDA = 10;
/** Al tercer producto del día cargado de a uno se lo sugiere, y no más de una vez por mes. */
export const CARGADOS_PARA_SUGERIR = 3;
export const SUGERIR_CADA_MS = 30 * 24 * 3600_000;

export const ID_TANDA = 'tanda-';
export const ID_TANDA_VARIOS = 'tanda-varios';
export const ID_TANDA_MISMO = 'tanda-mismo';
export const ID_TANDA_SI = 'tanda-si';
export const ID_TANDA_NO = 'tanda-no';
/** En el saliente que se lo sugiere: para no repetirlo. */
export const ID_TANDA_SUGERIDA = 'tanda-sugerida';

export interface ProductoDeLaTanda {
  fotos: string[];
  /** Lo que se ve en la foto. */
  nombre?: string;
  categoria?: string;
  /** Lo que escribió el dueño de este producto (con la foto, o contestando por número). */
  dicho?: string;
}

/** Va en whatsapp_owner_numbers.importacion, como la ronda de fotos y el lote de turismo. */
export interface TandaPendiente {
  /** ESPERANDO_FOTOS: dijo que manda varias. CUAL: mandó 3 o más sin decir nada. PRECIOS: falta que diga los precios. */
  tanda: 'ESPERANDO_FOTOS' | 'CUAL' | 'PRECIOS';
  productos: ProductoDeLaTanda[];
}

export const esTandaPendiente = (x: unknown): x is TandaPendiente =>
  !!x && typeof x === 'object' && typeof (x as { tanda?: unknown }).tanda === 'string' && Array.isArray((x as { productos?: unknown }).productos);

// ── Entender lo que manda ────────────────────────────────────────────────────

/** El nombre que escribió antes del precio ("Remera God Bless negra 45 mil"), sin las palabras que solo lo presentan. */
export function nombreDicho(dicho: string | undefined): string | undefined {
  if (!dicho) return undefined;
  const antes = dicho
    .split(/\$|\d/)[0]
    .replace(/^\s*(nombre|producto)\s*:?/i, '')
    .replace(/\b(a|al|el|la|por|en|precio|vale|valen|sale|salen|cuesta|lo vendo|tengo|hay|quedan|stock|son|cada uno|es)\s*:?\s*$/i, '')
    .replace(/[\s,;:./-]+$/, '')
    .trim();
  const n = normal(antes);
  if (n.length < 3 || /^(precio|vale|valen|sale|salen|cuesta|tengo|hay|quedan|stock|son|todos?|todas?|lo vendo|cada|a consultar)\b/.test(n)) return undefined;
  return antes.slice(0, 120);
}

const tienePrecio = (p: ProductoDeLaTanda) => precioEnElTexto(p.dicho ?? '') !== undefined || /^\D{0,12}\d{2,3}\b/.test(p.dicho ?? '');

/** ¿Cada foto vino con su nombre y su precio? Ahí no hace falta preguntar nada. */
export const estaCompleta = (productos: ProductoDeLaTanda[]): boolean => productos.length > 0 && productos.every((p) => tienePrecio(p) && !!(nombreDicho(p.dicho) ?? p.nombre));

/** Dos fotos o más, cada una con un texto distinto que tiene precio: son varios productos y ya lo dijo. */
export function sonVariosPorLoEscrito(mensajes: { fotos: string[]; texto: string }[]): boolean {
  const conFoto = mensajes.filter((m) => m.fotos.length > 0);
  const dichos = conFoto.map((m) => m.texto.trim());
  return conFoto.length >= 2 && dichos.every((d) => precioEnElTexto(d) !== undefined && !!nombreDicho(d)) && new Set(dichos.map(normal)).size === dichos.length;
}

export const diceVarios = (t: string): boolean => /\b(varios|varias|distint[oa]s|diferentes|uno por foto|una por (foto|producto)|cada (foto|una))\b/.test(normal(t)) && !/\bno son (varios|distint|diferent)/.test(normal(t));
export const esCancelarTanda = (t: string): boolean => /^\s*(cancelar|cancela|dejalo|dejala|nada|salir|no,? dejalo)\W*$/.test(normal(t));

/**
 * Lo que contestó con los precios: "1: 25000, tengo 3" por renglón (o seguidos), un renglón por producto en orden, o "todos 25 mil".
 * Null si no habla de esto (una pregunta suelta en el medio sigue su camino).
 */
export function aplicarLoDicho(productos: ProductoDeLaTanda[], texto: string): ProductoDeLaTanda[] | null {
  const dichos = new Map<number, string>();
  const marcas = [...texto.matchAll(/(^|[\n,;])\s*(?:el |la )?(\d{1,2})\s*(?:[:)]|[.-](?=\s))\s*/gi)].filter((m) => Number(m[2]) >= 1 && Number(m[2]) <= productos.length);
  if (marcas.length > 0) {
    marcas.forEach((m, i) => {
      const dicho = texto.slice(m.index! + m[0].length, marcas[i + 1]?.index ?? texto.length).replace(/\s+/g, ' ').trim();
      if (dicho) dichos.set(Number(m[2]) - 1, dicho);
    });
  } else {
    const renglones = texto.split('\n').map((l) => l.trim()).filter(Boolean);
    if (productos.length >= 2 && renglones.length === productos.length && renglones.every((l) => precioEnElTexto(l) !== undefined)) renglones.forEach((l, i) => dichos.set(i, l));
    else if (/\b(todos?|todas?|cada un[oa]|los \d+|las \d+)\b/.test(normal(texto)) && precioEnElTexto(texto) !== undefined) productos.forEach((_, i) => dichos.set(i, texto.replace(/\s+/g, ' ').trim()));
    else if (productos.length === 1 && /^\s*\$?\s*\d/.test(texto)) dichos.set(0, texto.replace(/\s+/g, ' ').trim());
  }
  if (dichos.size === 0) return null;

  const quedan = new Map<number, ProductoDeLaTanda>();
  productos.forEach((p, i) => {
    const dicho = dichos.get(i);
    const t = normal(dicho ?? '');
    if (/^(no|saca(la|lo|r)?|nada|borra(la|lo|r)?)\b.{0,12}$/.test(t)) return;
    // "3: es el mismo que el 1": la foto se suma a ese producto.
    const mismo = /\bmism[oa]s?\b\D{0,15}(\d{1,2})\b/.exec(t);
    const otro = mismo ? quedan.get(Number(mismo[1]) - 1) : undefined;
    if (otro) {
      otro.fotos = [...otro.fotos, ...p.fotos];
      return;
    }
    quedan.set(i, dicho ? { ...p, dicho: p.dicho && !tienePrecio(p) ? `${p.dicho} ${dicho}` : dicho } : { ...p });
  });
  return [...quedan.values()];
}

/** Los productos como una lista escrita, para leerla con la misma IA y las mismas validaciones que cualquier lista. */
export function listaDeLaTanda(productos: ProductoDeLaTanda[]): string {
  // Sin comas ni punto y coma: con la misma cantidad en cada renglón parecería un .csv.
  const limpio = (t: string) => t.replace(/[,;]\s+|\n+/g, ' / ').trim();
  return productos
    .map((p) => {
      const suyo = nombreDicho(p.dicho);
      const nombre = suyo ?? p.nombre ?? '';
      const resto = suyo && p.dicho ? p.dicho.slice(p.dicho.indexOf(suyo) + suyo.length) : (p.dicho ?? '');
      return `- ${limpio(nombre)}${p.categoria ? ` (categoría ${limpio(p.categoria)})` : ''}: ${limpio(resto).replace(/^[\s:/-]+/, '')}`;
    })
    .join('\n');
}

/** Cada producto leído, con sus fotos: por el nombre y, si no alcanza, por el orden. */
export function conSusFotos(pendiente: ImportacionPendiente, productos: ProductoDeLaTanda[]): ImportacionPendiente {
  const candidatos = productos.map((p, i) => ({ id: String(i), name: nombreDicho(p.dicho) ?? p.nombre ?? '' }));
  const usados = new Set<string>();
  return {
    ...pendiente,
    productos: pendiente.productos.map((p) => {
      const libres = candidatos.filter((c) => !usados.has(c.id));
      const exacto = libres.find((c) => normal(c.name) === normal(p.nombre));
      const elegido = exacto ?? productoNombrado(p.nombre, libres).uno ?? libres.find((c) => c.id === String(p.fila - 1));
      if (!elegido) return p;
      usados.add(elegido.id);
      return { ...p, fotos: productos[Number(elegido.id)].fotos };
    }),
  };
}

// ── Textos ───────────────────────────────────────────────────────────────────

export const CUAL_ES = '¿Son fotos del mismo producto, o es un producto por foto?';
export const MIRANDO = 'Dale, miro las fotos y te digo qué vi en cada una…';
export const CANCELADA = 'Listo, dejé esas fotos. Cuando quieras, mandame otras.';
export const DE_A_UNO = 'Perfecto, seguimos de a uno. Mandame la foto del próximo.';

export const invitacionATanda = (vidriera: boolean): string =>
  `Dale. Mandame las fotos juntas, una por producto (hasta ${MAX_PRODUCTOS_EN_TANDA}). Yo saco los nombres y después me pasás los precios.\n\nSi querés ir todavía más rápido, escribí en cada foto el nombre${vidriera ? ' y el precio' : ', el precio y cuántos tenés'}.`;

export const sugerenciaDeTanda = (cargados: number): string =>
  `Ya cargamos ${cargados} productos de a uno. Si te sirve, también podés mandarme varias fotos juntas, una por producto: yo saco los nombres y vos me pasás todos los precios en un solo mensaje. ¿Cómo preferís seguir?`;

export function pedirPrecios(productos: ProductoDeLaTanda[], o: { vidriera: boolean; deMas?: number }): string {
  const ejemplo = o.vidriera ? ['`1: 25000`', '`2: 40 mil`'] : ['`1: 25000, tengo 3`', '`2: 40 mil, 1 en S y 2 en M`'];
  const faltan = productos.filter((p) => !tienePrecio(p)).length;
  return [
    productos.length === 1 ? 'Esto es lo que veo:' : `Veo ${productos.length} productos:`,
    productos
      .map((p, i) => {
        const nombre = nombreDicho(p.dicho) ?? p.nombre;
        return `${i + 1}. ${nombre ? `*${nombre}*` : 'No me di cuenta qué es: escribime el nombre'}${tienePrecio(p) ? ' (ya tengo el precio)' : ''}`;
      })
      .join('\n'),
    `${faltan === productos.length ? 'Pasame' : 'Me falta'} el precio${o.vidriera ? '' : ' y cuántos tenés'} de cada uno, por número:\n${ejemplo.slice(0, Math.min(2, productos.length)).join('\n')}`,
    `Si algún nombre no es ese, escribilo también: \`1: Remera negra 25000\`. Para dejarlo, escribí *cancelar*.${o.deMas ? `\n\nOjo: entran hasta ${MAX_PRODUCTOS_EN_TANDA} por vez; las últimas ${o.deMas} mandámelas después.` : ''}`,
  ].join('\n\n');
}
