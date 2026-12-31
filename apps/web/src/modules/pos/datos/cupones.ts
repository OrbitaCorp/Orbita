import { aCentavos, aPesos, pesos } from './plata'

// Un código que se dice en la caja y descuenta. Va al final, sobre lo que queda después de las promociones y del descuento
// a mano. La misma cuenta está en apps/api/src/pos/dominio/cupones.ts: si cambia una, cambia la otra.

export interface Cupon {
  id: string
  codigo: string
  /** Uno de los dos. */
  porcentaje: number | null
  monto: number | null
  minimo: number | null
  /** AAAA-MM-DD, los dos incluidos. */
  desde: string | null
  hasta: string | null
  usosMax: number | null
  usos: number
  activo: boolean
}
/** Lo que un cupón descontó en una venta. */
export interface CuponUsado { id: string; codigo: string; monto: number }

/** Como se guarda: en mayúsculas y sin espacios. */
export const codigoDeCupon = (crudo: string): string => crudo.toUpperCase().replace(/\s+/g, '')
export const buscarCupon = (cupones: Cupon[], codigo: string): Cupon | null => cupones.find(c => c.codigo === codigoDeCupon(codigo)) ?? null

/** Por qué no se puede usar ahora. null: se puede. */
export function porQueNoVale(c: Cupon, { dia, base }: { dia: string; base: number }): string | null {
  if (!c.activo) return 'Ese cupón está pausado.'
  if (c.desde && dia < c.desde) return 'Ese cupón todavía no empezó.'
  if (c.hasta && dia > c.hasta) return 'Ese cupón ya venció.'
  if (c.usosMax !== null && c.usos >= c.usosMax) return 'Ese cupón ya se usó todas las veces que se podía.'
  if (c.minimo !== null && aCentavos(base) < aCentavos(c.minimo)) return `Vale desde ${pesos(c.minimo)} de compra.`
  return null
}

/** Cuánto descuenta sobre esa cuenta. Nunca más que la cuenta. */
export function descuentoDelCupon(c: Pick<Cupon, 'porcentaje' | 'monto'>, base: number): number {
  const tope = Math.max(0, aCentavos(base))
  return aPesos(Math.min(tope, c.porcentaje !== null ? Math.round((tope * c.porcentaje) / 100) : aCentavos(c.monto ?? 0)))
}

export const queDescuenta = (c: Pick<Cupon, 'porcentaje' | 'monto'>): string => (c.porcentaje !== null ? `${c.porcentaje.toLocaleString('es-AR')}%` : pesos(c.monto ?? 0))

export type EstadoCupon = 'activo' | 'por_empezar' | 'pausado' | 'vencido' | 'agotado'
export function estadoDeCupon(c: Cupon, dia: string): EstadoCupon {
  if (c.hasta && dia > c.hasta) return 'vencido'
  if (c.usosMax !== null && c.usos >= c.usosMax) return 'agotado'
  if (!c.activo) return 'pausado'
  return c.desde && dia < c.desde ? 'por_empezar' : 'activo'
}
