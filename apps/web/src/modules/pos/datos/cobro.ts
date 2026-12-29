import type { Metodo, PorMedio } from './tipos'
import { sumar } from './plata'

// Cobrar una venta, con uno o varios medios. `recibido` es el efectivo que entregó: el vuelto es lo que sobra.

export interface Cobro { pagos: PorMedio[]; fiado: number; recibido: number | null }
export type MedioDeCobro = Metodo | 'FIADO'
export const SIN_COBRAR: Cobro = { pagos: [], fiado: 0, recibido: null }

export const falta = (total: number, c: Cobro): number => sumar(total, -c.fiado, ...c.pagos.map(p => -p.monto))

/** Suma un pago. `monto` null es "lo que falta". Con efectivo puede ser más: la diferencia es vuelto. */
export function cobrar(total: number, c: Cobro, medio: MedioDeCobro, monto: number | null): { cobro: Cobro; error?: undefined } | { cobro?: undefined; error: string } {
  const resta = falta(total, c)
  const pone = monto ?? resta
  if (pone <= 0) return { error: 'Poné un importe.' }
  if (pone > resta && medio !== 'CASH') return { error: 'Es más de lo que falta cobrar.' }
  const entra = Math.min(pone, resta)
  if (medio === 'FIADO') return { cobro: { ...c, fiado: sumar(c.fiado, entra) } }
  const pagos = c.pagos.some(p => p.metodo === medio) ? c.pagos.map(p => (p.metodo === medio ? { ...p, monto: sumar(p.monto, entra) } : p)) : [...c.pagos, { metodo: medio, monto: entra }]
  return { cobro: { ...c, pagos, recibido: medio === 'CASH' ? sumar(c.recibido ?? 0, pone) : c.recibido } }
}
export const quitarPago = (c: Cobro, medio: MedioDeCobro): Cobro =>
  medio === 'FIADO' ? { ...c, fiado: 0 } : { ...c, pagos: c.pagos.filter(p => p.metodo !== medio), recibido: medio === 'CASH' ? null : c.recibido }
