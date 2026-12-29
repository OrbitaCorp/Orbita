import { diaDeHoy } from './promos'
import { precioNuevo } from './producto'
import type { Vencimiento } from './api'
import type { Producto } from './tipos'

/** A cuántos días de vencer se avisa. */
export const DIAS_AVISO = 15

/** Días que faltan para un AAAA-MM-DD: 0 es hoy, negativo ya venció. */
export function diasHasta(vence: string, hoy = diaDeHoy().fecha): number {
  return Math.round((Date.parse(`${vence}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000)
}
export function cuandoVence(vence: string, hoy?: string): string {
  const d = diasHasta(vence, hoy)
  return d < -1 ? `Venció hace ${-d} días` : d === -1 ? 'Venció ayer' : d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : `Vence en ${d} días`
}
export const porVencer = (lista: Vencimiento[], hoy?: string): Vencimiento[] => lista.filter(v => diasHasta(v.vence, hoy) <= DIAS_AVISO)

/** Cambió el costo: el precio que mantiene el mismo margen que tenía. null si no hay con qué comparar o queda igual. */
export function precioSugerido(p: Pick<Producto, 'costo' | 'precio'>, costo: number | null): number | null {
  if (!costo || !p.costo || costo === p.costo) return null
  const nuevo = precioNuevo(p.precio, (costo / p.costo - 1) * 100, p.precio >= 100 ? 10 : 1)
  return nuevo > 0 && nuevo !== p.precio ? nuevo : null
}
