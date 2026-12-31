import { aCentavos, aPesos } from './plata'

// Las promociones por cantidad, calculadas en la caja: anda igual sin internet. La API repite esta cuenta para controlar
// (apps/api/src/pos/dominio/promos.ts): si cambia una, cambia la otra. Las dos corren los mismos casos en sus pruebas.

/** Una promoción por cantidad: de cada `lleva` unidades se pagan enteras `paga`, y las demás llevan `descuento`%. */
export interface Promo {
  id: string
  nombre: string
  lleva: number
  paga: number
  /** 100: salen gratis (2x1). 50: a mitad de precio (la segunda al 50%). */
  descuento: number
  /** true: los productos elegidos se cuentan juntos. false: cada producto se cuenta por su lado. */
  combina: boolean
  variantes: string[]
  categorias: string[]
  /** Primer y último día (AAAA-MM-DD), los dos incluidos. null: sin tope de ese lado. */
  desde: string | null
  hasta: string | null
  /** 0 = domingo … 6 = sábado. Vacío: todos. */
  dias: number[]
  activa: boolean
}
/** El precio de llevar `unidades` juntas de un producto: la docena, el cajón. `precio` es el de todas. */
export interface Escala { varianteId: string; nombre: string; unidades: number; precio: number }
interface Prueba { total: number; montos: Map<number, number>; usa: Map<number, number> }
export interface PromoHecha { id: string; nombre: string; monto: number }
/** Lo que va por kilo o por metro (`medida`) no entra: su cantidad es siempre 1. */
interface Vendido { varianteId: string | null; cantidad: number; precio: number; medida?: unknown }

export const estaVigente = (p: Promo, dia: { fecha: string; semana: number }): boolean =>
  p.activa && (!p.desde || dia.fecha >= p.desde) && (!p.hasta || dia.fecha <= p.hasta) && (!p.dias.length || p.dias.includes(dia.semana))

export const alcanza = (p: Promo, varianteId: string, categoriaId: string | null): boolean =>
  p.variantes.includes(varianteId) || (categoriaId !== null && p.categorias.includes(categoriaId))

/** De las primeras `x` unidades (de la más cara a la más barata), cuántas llevan descuento. */
const conDescuento = (p: Promo, x: number): number => Math.floor(x / p.lleva) * (p.lleva - p.paga) + Math.max(0, (x % p.lleva) - p.paga)

/** Lo que descuenta una promoción sobre lo que queda libre, por renglón y en centavos, y las unidades que ocupa. */
function probar(p: Promo, renglones: Vendido[], libres: number[], sirve: boolean[]): Prueba {
  const grupos = new Map<string, number[]>()
  renglones.forEach((r, i) => {
    if (!sirve[i] || libres[i] < 1) return
    const clave = p.combina ? '' : r.varianteId!
    grupos.set(clave, [...(grupos.get(clave) ?? []), i])
  })
  const montos = new Map<number, number>()
  const usa = new Map<number, number>()
  let total = 0
  for (const indices of grupos.values()) {
    // De la más cara a la más barata: en cada grupo el descuento cae en la más barata, y lo que sobra es lo de menos
    // valor. Así sumar un producto barato nunca achica el descuento que ya había.
    indices.sort((a, b) => aCentavos(renglones[b].precio) - aCentavos(renglones[a].precio) || a - b)
    const unidades = indices.reduce((t, i) => t + libres[i], 0)
    const completas = Math.floor(unidades / p.lleva) * p.lleva
    let van = 0
    for (const i of indices) {
      const hasta = Math.min(van + libres[i], completas)
      if (hasta <= van) break
      const monto = (conDescuento(p, hasta) - conDescuento(p, van)) * Math.round((aCentavos(renglones[i].precio) * p.descuento) / 100)
      usa.set(i, hasta - van)
      if (monto > 0) montos.set(i, monto)
      total += monto
      van = hasta
    }
  }
  return { total, montos, usa }
}

/** Lo que se ahorra llevando grupos completos: la docena, el cajón. Lo que sobra va al precio de siempre. */
function probarEscala(e: Escala, renglones: Vendido[], libres: number[], sirve: boolean[]): Prueba {
  const montos = new Map<number, number>()
  const usa = new Map<number, number>()
  let total = 0
  renglones.forEach((r, i) => {
    if (!sirve[i]) return
    const veces = Math.floor(libres[i] / e.unidades)
    const monto = veces * (aCentavos(r.precio) * e.unidades - aCentavos(e.precio))
    if (monto <= 0) return
    montos.set(i, monto)
    usa.set(i, veces * e.unidades)
    total += monto
  })
  return { total, montos, usa }
}

/**
 * Las promociones y los precios por cantidad de una venta. Una unidad entra en una sola: si le tocan varias, se aplica primero la que más descuenta
 * y las demás ven lo que quedó. `promos` ya viene filtrada por vigencia. El importe libre no entra en ninguna.
 */
export function aplicarPromos(renglones: Vendido[], promos: Promo[], categoriaDe: (varianteId: string) => string | null, escalas: Escala[] = []): { porRenglon: number[]; promos: PromoHecha[] } {
  const porRenglon = renglones.map(() => 0)
  const libres = renglones.map(r => r.cantidad)
  const hechas: PromoHecha[] = []
  const entra = (vale: (varianteId: string) => boolean) => renglones.map(r => r.varianteId !== null && !r.medida && vale(r.varianteId))
  let quedan = [
    ...promos.filter(p => p.lleva > p.paga).map(p => ({ id: p.id, nombre: p.nombre, sirve: entra(v => alcanza(p, v, categoriaDe(v))), probar: (s: boolean[]) => probar(p, renglones, libres, s) })),
    ...escalas.filter(e => e.unidades >= 2).map(e => ({ id: e.varianteId, nombre: e.nombre, sirve: entra(v => v === e.varianteId), probar: (s: boolean[]) => probarEscala(e, renglones, libres, s) })),
  ].filter(x => x.sirve.some(Boolean))
  while (quedan.length) {
    const pruebas = quedan.map(x => ({ x, r: x.probar(x.sirve) })).filter(y => y.r.total > 0)
    if (!pruebas.length) break
    const mejor = pruebas.reduce((a, b) => (b.r.total > a.r.total ? b : a))
    for (const [i, monto] of mejor.r.montos) porRenglon[i] += monto
    for (const [i, unidades] of mejor.r.usa) libres[i] -= unidades
    hechas.push({ id: mejor.x.id, nombre: mejor.x.nombre, monto: aPesos(mejor.r.total) })
    quedan = pruebas.map(y => y.x).filter(x => x !== mejor.x)
  }
  return { porRenglon: porRenglon.map(aPesos), promos: hechas }
}

// ─── Cómo se dicen ───

/** El día de hoy según este dispositivo. */
export function diaDeHoy(d = new Date()): { fecha: string; semana: number } {
  return { fecha: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, semana: d.getDay() }
}
/** "2x1", "3x2" o "50% en la 2.ª". */
export const terminosDe = (p: Pick<Promo, 'lleva' | 'paga' | 'descuento'>): string => (p.descuento === 100 ? `${p.lleva}x${p.paga}` : `${p.descuento}% en la ${p.lleva}.ª`)

const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const enLetras = (fecha: string) => { const [a, m, d] = fecha.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) }
/** "Del 5 ene al 12 ene · lunes y martes". Vacío si vale siempre. */
export function cuandoVale(p: Pick<Promo, 'desde' | 'hasta' | 'dias'>): string {
  const fechas = p.desde && p.hasta ? (p.desde === p.hasta ? `Solo el ${enLetras(p.desde)}` : `Del ${enLetras(p.desde)} al ${enLetras(p.hasta)}`) : p.desde ? `Desde el ${enLetras(p.desde)}` : p.hasta ? `Hasta el ${enLetras(p.hasta)}` : ''
  // De lunes a domingo, como se dice.
  const dias = [1, 2, 3, 4, 5, 6, 0].filter(d => p.dias.includes(d)).map(d => SEMANA[d])
  const semana = dias.length === 7 ? '' : dias.length > 1 ? `${dias.slice(0, -1).join(', ')} y ${dias.at(-1)}` : dias[0] ?? ''
  return [fechas, semana].filter(Boolean).join(' · ')
}
export type EstadoPromo = 'activa' | 'pausada' | 'por_empezar' | 'terminada' | 'otro_dia'
export function estadoDe(p: Promo, hoy = diaDeHoy()): EstadoPromo {
  if (p.hasta && hoy.fecha > p.hasta) return 'terminada'
  if (!p.activa) return 'pausada'
  if (p.desde && hoy.fecha < p.desde) return 'por_empezar'
  return estaVigente(p, hoy) ? 'activa' : 'otro_dia'
}
