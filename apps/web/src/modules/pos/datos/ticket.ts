import { codigoDeCupon, descuentoDelCupon, porQueNoVale, type Cupon, type CuponUsado } from './cupones'
import type { ClaseDocumento, Devuelto, Documento, Producto, RenglonVendido } from './tipos'
import { importeDe, type Medida } from './medida'
import { aCentavos, aPesos, sumar } from './plata'
import { aplicarPromos, type Escala, type Promo, type PromoHecha } from './promos'

// La venta que se está armando y el buscador. Todo puro: la pantalla solo lo dibuja.

export interface Renglon extends RenglonVendido { clave: string; /** Lo que se cobra por cada envase que no trajo. */ envase?: number | null }
export interface Descuento { tipo: 'monto' | 'porciento'; valor: number }
export interface Ticket { renglones: Renglon[]; clienteId: string | null; descuento: Descuento | null
  /** Toda la venta a precio mayorista. */
  mayor?: boolean
  /** Lo que trajo para cambiar. */
  devueltos?: (Devuelto & { clave: string })[]
  /** El código del cupón que trajo. */
  cupon?: string | null
  /** El encargo o presupuesto que se está cobrando: sus precios son los que se le dijeron. */
  documento?: { id: string; clase: ClaseDocumento; nombre: string; sena: number } | null
}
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
  /** Lo que descontó el cupón, después de lo demás. null: no hay, o ahora no vale (y `cuponNo` dice por qué). */
  cupon: CuponUsado | null
  cuponNo: string | null
  /** Los envases que no trajo. Van aparte: no llevan descuento. */
  envases: number
  /** Lo que se lleva. */
  total: number
  /** Lo que ya está pago: con la seña y con lo que devolvió. */
  sena: number
  cambio: number
  /** Lo que hay que cobrarle ahora. */
  aCobrar: number
  /** Lo que hay que darle: devolvió más de lo que se lleva. */
  aFavor: number
  unidades: number
}
/** `promos` y `escalas`: las que valen hoy. Las pantallas usan `cuentaDe` de usePos, que ya las trae. */
export function totales(t: Omit<Ticket, 'clienteId'>, promos: Promo[] = [], categoriaDe: (varianteId: string) => string | null = () => null, escalas: Escala[] = [], cupones: { lista: Cupon[]; dia: string } = { lista: [], dia: '' }): Totales {
  const subtotal = t.renglones.reduce((s, r) => s + aCentavos(r.precio) * r.cantidad, 0)
  const enPromo = aplicarPromos(t.renglones, promos, categoriaDe, escalas)
  const conPromos = subtotal - enPromo.promos.reduce((s, p) => s + aCentavos(p.monto), 0)
  const pedido = !t.descuento ? 0 : t.descuento.tipo === 'monto' ? aCentavos(t.descuento.valor) : Math.round((conPromos * t.descuento.valor) / 100)
  const descuento = Math.min(Math.max(0, pedido), conPromos)
  const envases = t.renglones.reduce((s, r) => s + aCentavos(r.envase ?? 0) * r.cantidad, 0)
  const base = aPesos(conPromos - descuento)
  const dado = t.cupon ? cupones.lista.find(c => c.codigo === codigoDeCupon(t.cupon!)) : undefined
  const cuponNo = !t.cupon ? null : !dado ? 'Ese cupón ya no está.' : porQueNoVale(dado, { dia: cupones.dia, base })
  const cupon = dado && !cuponNo ? { id: dado.id, codigo: dado.codigo, monto: descuentoDelCupon(dado, base) } : null
  const total = conPromos - descuento - aCentavos(cupon?.monto ?? 0) + envases
  const pagado = aCentavos(t.documento?.sena ?? 0)
  const sena = Math.min(pagado, total)
  const devuelto = (t.devueltos ?? []).reduce((s, d) => s + aCentavos(d.precio) * d.cantidad, 0)
  const cambio = Math.min(devuelto, total - sena)
  return {
    subtotal: aPesos(subtotal), ...enPromo, conPromos: aPesos(conPromos), descuento: aPesos(descuento), cupon, cuponNo, envases: aPesos(envases), total: aPesos(total),
    sena: aPesos(sena), cambio: aPesos(cambio), aCobrar: aPesos(total - sena - cambio), aFavor: aPesos(pagado - sena + devuelto - cambio),
    unidades: t.renglones.reduce((s, r) => s + r.cantidad, 0),
  }
}
/** El total de una venta ya hecha: sale de lo que quedó anotado, no de las promociones de ahora. */
export const totalVendido = (v: { renglones: { cantidad: number; precio: number }[]; promos?: PromoHecha[]; cupon?: { monto: number } | null; descuento: number }): number =>
  sumar(...v.renglones.map(totalRenglon), ...(v.promos ?? []).map(p => -p.monto), -v.descuento, -(v.cupon?.monto ?? 0))

/** Los renglones como se guardan: cada envase que no trajo es un renglón más, al lado del suyo. */
export function paraGuardar(renglones: Renglon[], porRenglon: number[]): RenglonVendido[] {
  return renglones.flatMap(({ varianteId, nombre, detalle, cantidad, precio, medida, serie, envase }, i) => [
    { varianteId, nombre, detalle, cantidad, precio, promo: porRenglon[i] ?? 0, ...(medida && { medida }), ...(serie && { serie }) },
    ...(envase ? [{ varianteId: null, nombre: `Envase de ${nombre}`.slice(0, 160), detalle: null, cantidad, precio: envase, promo: 0 }] : []),
  ])
}

const acotar = (n: number) => Math.min(CANTIDAD_MAXIMA, Math.max(1, Math.trunc(n)))

/** Suma un producto. Si ya estaba, le suma la cantidad y lo deja donde estaba. */
export function agregar(t: Ticket, p: Producto, cantidad = 1): Ticket {
  const i = t.renglones.findIndex(r => r.varianteId === p.id && r.precio === p.precio && !r.medida && r.serie === undefined)
  if (i >= 0) return cambiarCantidad(t, t.renglones[i].clave, t.renglones[i].cantidad + cantidad)
  return { ...t, renglones: [...t.renglones, { clave: `${p.id}:${p.precio}`, varianteId: p.id, nombre: p.nombre, detalle: p.detalle, precio: p.precio, cantidad: acotar(cantidad), ...(p.envase && { envase: p.envase }) }] }
}
/** Con número de serie, cada unidad es un renglón. */
export function agregarSerie(t: Ticket, clave: string, p: Producto, serie: string | null): Ticket {
  const r: Renglon = { clave, varianteId: p.id, nombre: p.nombre, detalle: p.detalle, precio: p.precio, cantidad: 1, serie, ...(p.envase && { envase: p.envase }) }
  return { ...t, renglones: t.renglones.some(x => x.clave === clave) ? t.renglones.map(x => (x.clave === clave ? { ...x, serie } : x)) : [...t.renglones, r] }
}
/** Trajo el envase (no se cobra) o no. */
export const ponerEnvase = (t: Ticket, clave: string, envase: number | null): Ticket => ({ ...t, renglones: t.renglones.map(r => (r.clave === clave ? { ...r, envase } : r)) })

/**
 * Pasa la venta a la otra lista de precios. Lo que no tiene precio mayorista queda como está. Un renglón que se cobró con
 * otro precio (un importe redondeado a mano, uno que cambió recién) también pasa: es lo que se pidió.
 */
export function cambiarLista(t: Ticket, mayor: boolean, productos: Producto[]): Ticket {
  const porId = new Map(productos.map(p => [p.id, p]))
  const renglones = t.renglones.map(r => {
    const p = r.varianteId ? porId.get(r.varianteId) : undefined
    if (!p?.mayor) return r
    const precio = mayor ? p.mayor : p.precio
    return r.medida ? { ...r, medida: { ...r.medida, precio }, precio: importeDe(precio, r.medida.milesimas) } : { ...r, precio, clave: r.clave === `${p.id}:${r.precio}` ? `${p.id}:${precio}` : r.clave }
  })
  return { ...t, mayor, renglones }
}

/** Para cobrar un encargo o un presupuesto: con sus precios, aunque hayan cambiado. Lo que lleva serie, la pide ahora. */
export function ticketDe(d: Documento, productos: Producto[]): Ticket {
  const conSerie = new Set(productos.filter(p => p.pideSerie).map(p => p.id))
  return {
    renglones: d.renglones.map(({ serie, ...r }, i) => ({ ...r, promo: 0, clave: `${d.id}:${i}`, ...(serie || (r.varianteId && r.cantidad === 1 && conSerie.has(r.varianteId)) ? { serie: serie ?? null } : {}) })), clienteId: d.clienteId,
    descuento: d.descuento > 0 ? { tipo: 'monto', valor: d.descuento } : null, documento: { id: d.id, clase: d.clase, nombre: d.nombre, sena: d.sena?.monto ?? 0 },
  }
}
export function agregarLibre(t: Ticket, clave: string, nombre: string, precio: number, cantidad = 1): Ticket {
  return { ...t, renglones: [...t.renglones, { clave, varianteId: null, nombre: nombre.trim() || 'Varios', detalle: null, precio, cantidad: acotar(cantidad) }] }
}
/** Lo que va por kilo o por metro: cada pesada es un renglón. `importe` va cuando lo que se pidió fue un importe. */
export function agregarMedida(t: Ticket, clave: string, p: Producto, medida: Medida, importe = importeDe(medida.precio, medida.milesimas)): Ticket {
  const r: Renglon = { clave, varianteId: p.id, nombre: p.nombre, detalle: p.detalle, precio: importe, cantidad: 1, medida }
  return { ...t, renglones: t.renglones.some(x => x.clave === clave) ? t.renglones.map(x => (x.clave === clave ? r : x)) : [...t.renglones, r] }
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
/** Un mismo código puede venir con ceros adelante o sin ellos: un UPC de 12 cifras leído como EAN de 13, o el 0012 de la balanza. */
const claveDeCodigo = (c: string) => { const s = c.replace(/\s+/g, '').toLowerCase(); return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s }

export interface Indice { porCodigo: Map<string, Producto>; fichas: { p: Producto; texto: string }[] }
export function indexar(productos: Producto[], categorias: Map<string, string> = new Map()): Indice {
  const porCodigo = new Map<string, Producto>()
  for (const p of productos) if (p.codigo) porCodigo.set(claveDeCodigo(p.codigo), p)
  return { porCodigo, fichas: productos.map(p => ({ p, texto: normal(`${p.nombre} ${p.detalle ?? ''} ${p.codigo ?? ''} ${p.marca ?? ''} ${categorias.get(p.categoriaId ?? '') ?? ''}`) })) }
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
