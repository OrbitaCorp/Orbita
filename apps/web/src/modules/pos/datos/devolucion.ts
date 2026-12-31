import { aCentavos, aPesos, sumar } from './plata'
import type { Venta } from './tipos'

// Devolver una parte de una venta. Lo que se propone sale de lo que se cobró de verdad (`vale`, con descuentos y cupón ya
// repartidos): si pagó con 10% menos, se le devuelve con 10% menos. Quien atiende lo puede cambiar. Lo que fue por kilo
// vuelve entero: es un renglón con cantidad 1.

export type RenglonDeVenta = Venta['renglones'][number]

export const queda = (r: RenglonDeVenta): number => r.cantidad - (r.devuelto ?? 0)
/** Lo que corresponde devolver por `cuanto` más de ese renglón. Devolver todo de a partes da justo lo que se cobró. */
export function importeDeVuelta(r: RenglonDeVenta, cuanto: number): number {
  const hasta = (n: number) => Math.round((aCentavos(r.vale ?? 0) * n) / r.cantidad)
  return aPesos(hasta((r.devuelto ?? 0) + cuanto) - hasta(r.devuelto ?? 0))
}
/** Lo que todavía se puede devolver de la venta. */
export const sinDevolver = (v: Venta): number => sumar(v.total, ...(v.devoluciones ?? []).map(d => -d.monto))
/** Lo que se fió en esa venta y todavía no se descontó: eso va antes que devolver plata. */
export const fiadoSinDevolver = (v: Venta): number => Math.max(0, sumar(v.fiado, ...(v.devoluciones ?? []).map(d => -d.fiado)))
