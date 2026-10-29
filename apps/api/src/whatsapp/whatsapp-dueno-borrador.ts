// El producto que el dueño está armando por WhatsApp. Sin dependencias de Nest ni de la base: se guarda como JSON en su número
// vinculado (whatsapp_owner_numbers.borrador) y todo lo que el modelo "dice" pasa por acá antes de tocarlo, así que ningún dato
// llega al producto sin validar: la IA propone, el sistema valida y el dueño confirma.
//
// Los campos son los del formulario de alta de producto (CreateProductDto) para un producto sin variantes. Las variantes
// (talle, color, y la foto de cada una) se suman sobre este mismo borrador.

export const ID_PUBLICAR = 'prod-publicar';
export const ID_COMO_BORRADOR = 'prod-borrador';
export const ID_CAMBIAR = 'prod-cambiar';

/** El borrador se descarta solo si el dueño lo deja quieto este tiempo. */
export const VIGENCIA_DEL_BORRADOR_MS = 2 * 60 * 60 * 1000;
/** Fotos por producto desde WhatsApp (el panel deja hasta 30). */
export const MAX_FOTOS_POR_WHATSAPP = 10;
const MAX_PRECIO = 1_000_000_000;
const MAX_STOCK = 1_000_000;

export interface BorradorProducto {
  nombre?: string;
  precio?: number;
  /** El precio "de antes", tachado en la tienda. */
  precioAnterior?: number;
  /** Lo que le cuesta al negocio (privado: no se muestra en la tienda). */
  costo?: number;
  descripcion?: string;
  categoria?: { id: string; nombre: string };
  /** Unidades que hay. */
  stock?: number;
  /** Se hace por pedido: no lleva stock. */
  porPedido?: boolean;
  /** Direcciones de las fotos ya guardadas (la primera es la principal). */
  fotos: { url: string }[];
  /** RECOLECTANDO: faltan datos o los está cambiando. CONFIRMANDO: ya vio el resumen y espera su respuesta. */
  fase: 'RECOLECTANDO' | 'CONFIRMANDO';
  actualizadoEn: string;
}

export const borradorVacio = (ahora = new Date()): BorradorProducto => ({ fotos: [], fase: 'RECOLECTANDO', actualizadoEn: ahora.toISOString() });

const esTexto = (v: unknown): v is string => typeof v === 'string';
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** El borrador guardado, o null si no hay, está roto o venció. Nada de lo que lee se da por bueno sin mirarlo. */
export function borradorVigente(crudo: unknown, ahora = Date.now()): BorradorProducto | null {
  if (!crudo || typeof crudo !== 'object') return null;
  const b = crudo as Record<string, unknown>;
  const cuando = esTexto(b.actualizadoEn) ? Date.parse(b.actualizadoEn) : NaN;
  if (!Number.isFinite(cuando) || ahora - cuando > VIGENCIA_DEL_BORRADOR_MS) return null;
  const fotos = Array.isArray(b.fotos) ? b.fotos.filter((f): f is { url: string } => !!f && typeof f === 'object' && esTexto((f as { url?: unknown }).url)).map((f) => ({ url: f.url })) : [];
  const cat = b.categoria as { id?: unknown; nombre?: unknown } | undefined;
  return {
    ...(esTexto(b.nombre) ? { nombre: b.nombre } : {}),
    ...(esNumero(b.precio) ? { precio: b.precio } : {}),
    ...(esNumero(b.precioAnterior) ? { precioAnterior: b.precioAnterior } : {}),
    ...(esNumero(b.costo) ? { costo: b.costo } : {}),
    ...(esTexto(b.descripcion) ? { descripcion: b.descripcion } : {}),
    ...(cat && esTexto(cat.id) && esTexto(cat.nombre) ? { categoria: { id: cat.id, nombre: cat.nombre } } : {}),
    ...(esNumero(b.stock) ? { stock: b.stock } : {}),
    ...(typeof b.porPedido === 'boolean' ? { porPedido: b.porPedido } : {}),
    fotos,
    fase: b.fase === 'CONFIRMANDO' ? 'CONFIRMANDO' : 'RECOLECTANDO',
    actualizadoEn: b.actualizadoEn as string,
  };
}

/** Un número que el modelo mandó como número o como texto de solo dígitos ("45000"). Todo lo demás ("45 mil", "$45.000") no pasa. */
function comoNumero(v: unknown): number | null {
  if (esNumero(v)) return v;
  if (esTexto(v) && /^\d+([.,]\d{1,2})?$/.test(v.trim())) return Number(v.trim().replace(',', '.'));
  return null;
}

export interface ResultadoDeCambios {
  borrador: BorradorProducto;
  errores: string[];
}

/**
 * Aplica lo que el modelo quiere cambiar: nombre, precio, precio_anterior, costo, descripcion, stock, por_pedido. Cada campo se valida
 * con los mismos topes que el formulario; lo que no pasa se devuelve como error (para que el modelo se lo pregunte al dueño) y no
 * toca el borrador. La categoría se resuelve aparte (necesita las de la tienda). Cualquier cambio vuelve a pedir confirmación.
 */
export function aplicarCambios(actual: BorradorProducto, args: Record<string, unknown>, ahora = new Date()): ResultadoDeCambios {
  const b: BorradorProducto = { ...actual, fotos: [...actual.fotos] };
  const errores: string[] = [];
  // null es "sin dato" (los modelos lo mandan por los campos que no corresponden): se ignora. Solo precio_anterior y costo lo usan para sacarse.
  const tiene = (k: string) => k in args && args[k] !== undefined && (args[k] !== null || k === 'precio_anterior' || k === 'costo');
  let cambio = false;

  if (tiene('nombre')) {
    const n = esTexto(args.nombre) ? args.nombre.replace(/\s+/g, ' ').trim() : '';
    if (n.length >= 2 && n.length <= 150) { b.nombre = n; cambio = true; } else errores.push('El nombre tiene que tener entre 2 y 150 caracteres.');
  }
  if (tiene('precio')) {
    const p = comoNumero(args.precio);
    if (p !== null && p > 0 && p <= MAX_PRECIO) { b.precio = Math.round(p * 100) / 100; cambio = true; } else errores.push('El precio tiene que ser un número mayor a 0 (por ejemplo 45000, sin puntos ni signos).');
  }
  if (tiene('precio_anterior')) {
    if (args.precio_anterior === null) { delete b.precioAnterior; cambio = true; } else {
      const p = comoNumero(args.precio_anterior);
      if (p !== null && p > 0 && p <= MAX_PRECIO) { b.precioAnterior = Math.round(p * 100) / 100; cambio = true; } else errores.push('El precio anterior tiene que ser un número mayor a 0.');
    }
  }
  if (tiene('costo')) {
    if (args.costo === null) { delete b.costo; cambio = true; } else {
      const c = comoNumero(args.costo);
      if (c !== null && c >= 0 && c <= MAX_PRECIO) { b.costo = Math.round(c * 100) / 100; cambio = true; } else errores.push('El costo tiene que ser un número de 0 en adelante.');
    }
  }
  if (tiene('descripcion')) {
    const d = esTexto(args.descripcion) ? args.descripcion.trim() : '';
    if (d.length > 0 && d.length <= 2000) { b.descripcion = d; cambio = true; } else errores.push('La descripción tiene que tener entre 1 y 2000 caracteres.');
  }
  if (tiene('stock')) {
    const s = comoNumero(args.stock);
    if (s !== null && Number.isInteger(s) && s >= 0 && s <= MAX_STOCK) { b.stock = s; cambio = true; } else errores.push('El stock tiene que ser un número entero de 0 en adelante.');
  }
  if (tiene('por_pedido')) {
    if (typeof args.por_pedido === 'boolean') { b.porPedido = args.por_pedido; cambio = true; } else errores.push('por_pedido tiene que ser verdadero o falso.');
  }

  // El precio de antes solo tiene sentido si es MAYOR que el de ahora: si no, se descarta y se avisa.
  if (b.precio !== undefined && b.precioAnterior !== undefined && b.precioAnterior <= b.precio) {
    errores.push('El precio anterior tiene que ser mayor al precio actual: no se aplicó.');
    if (actual.precioAnterior !== undefined && actual.precioAnterior > b.precio) b.precioAnterior = actual.precioAnterior; else delete b.precioAnterior;
  }

  if (cambio) { b.fase = 'RECOLECTANDO'; b.actualizadoEn = ahora.toISOString(); }
  return { borrador: b, errores };
}

/** Lo que falta para poder mostrar el resumen. El stock solo se pide si el producto lleva stock (no es por pedido ni de una vidriera). */
export function faltantes(b: BorradorProducto, opciones: { vidriera: boolean }): string[] {
  const f: string[] = [];
  if (!b.nombre) f.push('el nombre');
  if (b.precio === undefined) f.push('el precio');
  if (!b.categoria) f.push('la categoría');
  if (b.stock === undefined && !b.porPedido && !opciones.vidriera) f.push('el stock (cuántas unidades hay)');
  return f;
}

export const plata = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;

/** El resumen que ve el dueño antes de publicar. Armado por el sistema con los datos validados, nunca por el modelo. */
export function resumenDelBorrador(b: BorradorProducto): string {
  const lineas = [`*${b.nombre ?? 'Sin nombre'}*`];
  lineas.push(`Precio: ${b.precio !== undefined ? plata(b.precio) : '—'}${b.precioAnterior !== undefined ? ` (antes ${plata(b.precioAnterior)})` : ''}`);
  lineas.push(`Categoría: ${b.categoria?.nombre ?? '—'}`);
  lineas.push(b.porPedido ? 'Se hace por pedido (sin stock)' : b.stock !== undefined ? `Stock: ${b.stock} ${b.stock === 1 ? 'unidad' : 'unidades'}` : 'Stock: sin cargar');
  lineas.push(`Fotos: ${b.fotos.length === 0 ? 'ninguna' : b.fotos.length}`);
  if (b.costo !== undefined) lineas.push(`Costo: ${plata(b.costo)} (privado)`);
  if (b.descripcion) lineas.push('', b.descripcion.length > 280 ? `${b.descripcion.slice(0, 279)}…` : b.descripcion);
  lineas.push('', '¿Lo publico?');
  return lineas.join('\n');
}

/** El borrador tal como lo ve el modelo en cada vuelta (para que no tenga que acordarse de nada). */
export function estadoParaElModelo(b: BorradorProducto, opciones: { vidriera: boolean }) {
  return {
    nombre: b.nombre ?? null,
    precio: b.precio ?? null,
    precio_anterior: b.precioAnterior ?? null,
    costo: b.costo ?? null,
    categoria: b.categoria?.nombre ?? null,
    stock: b.stock ?? null,
    por_pedido: b.porPedido ?? false,
    descripcion: b.descripcion ?? null,
    cantidad_de_fotos: b.fotos.length,
    fase: b.fase,
    falta: faltantes(b, opciones),
  };
}

/** Texto de un "sí" para publicar, ya con el resumen a la vista. Estricto: una frase con otra cosa no cuenta. */
export const esConfirmacion = (t: string | undefined): boolean => /^\s*(s[ií]|dale|ok|okey|listo|publicalo|publicar|confirmo|confirmado|de una|perfecto)\s*[.!]*\s*$/i.test(t ?? '');
