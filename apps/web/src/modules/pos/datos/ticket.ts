import type { Producto, RenglonVendido } from './tipos'
import { aCentavos, aPesos, sumar } from './plata'
import { aplicarPromos, type Promo, type PromoHecha } from './promos'

// La venta que se está armando y el buscador. Todo puro: la pantalla solo lo dibuja.

export interface Renglon extends RenglonVendido { clave: string }
export interface Descuento { tipo: 'monto' | 'porciento'; valor: number }
export interface Ticket { renglones: Renglon[]; clienteId: string | null; descuento: Descuento | null }
export interface EnEspera { id: string; nombre: string; desde: string; ticket: Ticket }

export const VACIO: Ticket = { renglones: [], clienteId: null, descuento: null }
export const CANTIDAD_MAXIMA = 9999

export const totalRenglon = (r: { cantidad: number; precio: number }): number => aPesos(aCentavos(r.precio) * r.cantidad)

export interface Totales {
  subtotal: number
  promos: PromoHecha[]
  /** Lo que las promociones le descuentan a cada renglón, en el mismo orden. */
  porRenglon: number[]
  /** Lo que queda después de las promociones: sobre esto va el descuento a mano. */
  conPromos: number
  descuento: number
  total: number
  unidades: number
}
/** `promos`: las que valen hoy. Las pantallas usan `cuentaDe` de usePos, que ya las trae. */
export function totales(t: Pick<Ticket, 'renglones' | 'descuento'>, promos: Promo[] = [], categoriaDe: (varianteId: string) => string | null = () => null): Totales {
  const subtotal = t.renglones.reduce((s, r) => s + aCentavos(r.precio) * r.cantidad, 0)
  const enPromo = aplicarPromos(t.renglones, promos, categoriaDe)
  const conPromos = subtotal - enPromo.promos.reduce((s, p) => s + aCentavos(p.monto), 0)
  const pedido = !t.descuento ? 0 : t.descuento.tipo === 'monto' ? aCentavos(t.descuento.valor) : Math.round((conPromos * t.descuento.valor) / 100)
  const descuento = Math.min(Math.max(0, pedido), conPromos)
  return {
    subtotal: aPesos(subtotal), ...enPromo, conPromos: aPesos(conPromos), descuento: aPesos(descuento), total: aPesos(conPromos - descuento),
    unidades: t.renglones.reduce((s, r) => s + r.cantidad, 0),
  }
}
/** El total de una venta ya hecha: sale de lo que quedó anotado, no de las promociones de ahora. */
export const totalVendido = (v: { renglones: { cantidad: number; precio: number }[]; promos?: PromoHecha[]; descuento: number }): number =>
  sumar(...v.renglones.map(totalRenglon), ...(v.promos ?? []).map(p => -p.monto), -v.descuento)

const acotar = (n: number) => Math.min(CANTIDAD_MAXIMA, Math.max(1, Math.trunc(n)))

/** Suma un producto. Si ya estaba, le suma la cantidad y lo deja donde estaba. */
export function agregar(t: Ticket, p: Producto, cantidad = 1): Ticket {
  const i = t.renglones.findIndex(r => r.varianteId === p.id && r.precio === p.precio)
  if (i >= 0) return cambiarCantidad(t, t.renglones[i].clave, t.renglones[i].cantidad + cantidad)
  return { ...t, renglones: [...t.renglones, { clave: `${p.id}:${p.precio}`, varianteId: p.id, nombre: p.nombre, detalle: p.detalle, precio: p.precio, cantidad: acotar(cantidad) }] }
}
export function agregarLibre(t: Ticket, clave: string, nombre: string, precio: number, cantidad = 1): Ticket {
  return { ...t, renglones: [...t.renglones, { clave, varianteId: null, nombre: nombre.trim() || 'Varios', detalle: null, precio, cantidad: acotar(cantidad) }] }
}
export const quitar = (t: Ticket, clave: string): Ticket => ({ ...t, renglones: t.renglones.filter(r => r.clave !== clave) })
export const cambiarCantidad = (t: Ticket, clave: string, cantidad: number): Ticket =>
  cantidad < 1 ? quitar(t, clave) : { ...t, renglones: t.renglones.map(r => (r.clave === clave ? { ...r, cantidad: acotar(cantidad) } : r)) }

// ─── El buscador y el lector ───

/** "3*7790001" son tres de ese. Sin nada antes, uno. */
export function leerEntrada(texto: string): { cantidad: number; texto: string } {
  const m = /^\s*(\d{1,4})\s*[*x×]\s*(.*)$/i.exec(texto)
  // "2x" suelto puede ser parte de un nombre ("2x1"): la x solo vale con un espacio o un número largo detrás.
  if (m && (texto.includes('*') || /^\s*\d{1,4}\s*[x×](\s|\d{6,})/i.test(texto)) && Number(m[1]) > 0) return { cantidad: Number(m[1]), texto: m[2].trim() }
  return { cantidad: 1, texto: texto.trim() }
}

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Un mismo código puede venir con ceros adelante o sin ellos (UPC de 12 cifras leído como EAN de 13). */
const claveDeCodigo = (c: string) => { const s = c.replace(/\s+/g, '').toLowerCase(); return /^\d{8,}$/.test(s) ? s.replace(/^0+/, '') : s }

export interface Indice { porCodigo: Map<string, Producto>; fichas: { p: Producto; texto: string }[] }
export function indexar(productos: Producto[], categorias: Map<string, string> = new Map()): Indice {
  const porCodigo = new Map<string, Producto>()
  for (const p of productos) if (p.codigo) porCodigo.set(claveDeCodigo(p.codigo), p)
  return { porCodigo, fichas: productos.map(p => ({ p, texto: normal(`${p.nombre} ${p.detalle ?? ''} ${p.codigo ?? ''} ${categorias.get(p.categoriaId ?? '') ?? ''}`) })) }
}
export const buscarCodigo = (i: Indice, codigo: string): Producto | null => i.porCodigo.get(claveDeCodigo(codigo)) ?? null

/** Los que tienen todas las palabras, primero los que empiezan con lo que se escribió. */
export function buscar(i: Indice, texto: string, tope = 60): Producto[] {
  const t = normal(texto.trim())
  if (!t) return []
  const palabras = t.split(/\s+/)
  const peso = (x: string) => (x.startsWith(t) ? 0 : x.includes(` ${t}`) ? 1 : palabras.every(w => x.startsWith(w) || x.includes(` ${w}`)) ? 2 : 3)
  return i.fichas.filter(f => palabras.every(w => f.texto.includes(w))).map(f => ({ p: f.p, peso: peso(f.texto) })).sort((a, b) => a.peso - b.peso).slice(0, tope).map(x => x.p)
}
/** ¿Parece leído por el lector (o copiado de un envase), y no un nombre? */
export const pareceCodigo = (texto: string): boolean => /^\d{7,}$/.test(texto.replace(/\s+/g, ''))
