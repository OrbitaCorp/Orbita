import type { Metodo } from './tipos'

// Se suma en centavos enteros: con decimales, 0.1 + 0.2 no da 0.3 y la caja no cierra. Igual que apps/api/src/pos/dominio/plata.ts.
export const aCentavos = (monto: number): number => Math.round(monto * 100)
export const aPesos = (centavos: number): number => centavos / 100
export const sumar = (...montos: number[]): number => aPesos(montos.reduce((t, m) => t + aCentavos(m), 0))

const entero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })
const conCentavos = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** "$1.500" o "$1.500,50": los centavos solo si hay. */
export function pesos(monto: number): string {
  const c = aCentavos(monto)
  const texto = (c % 100 === 0 ? entero : conCentavos).format(Math.abs(c) / 100)
  return `${c < 0 ? '−' : ''}$${texto}`
}

/**
 * Lo que alguien escribe en un importe, a número: "1500", "1.500", "1.500,50", "1500,5" y también "1500.50" (el punto
 * del teclado numérico). null si no es un importe.
 */
export function leerImporte(texto: string): number | null {
  const t = texto.replace(/[$\s]/g, '')
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(t)) return null
  let normal: string
  if (t.includes(',')) {
    if (t.indexOf(',') !== t.lastIndexOf(',') || t.indexOf('.') > t.indexOf(',')) return null
    normal = t.replace(/\./g, '').replace(',', '.')
  } else {
    const partes = t.split('.')
    // Un solo punto con uno o dos dígitos detrás son centavos; con tres, o más de un punto, son miles.
    if (partes.length === 1 || (partes.length === 2 && partes[1].length < 3)) normal = t
    else if (partes.slice(1).every(p => p.length === 3)) normal = partes.join('')
    else return null
  }
  const n = Number(normal)
  return Number.isFinite(n) && n <= 999_999_999 ? aPesos(aCentavos(n)) : null
}
/** Un número para mostrar adentro de un campo: "1500" o "1500,50". */
export const paraCampo = (monto: number): string => (aCentavos(monto) % 100 === 0 ? String(Math.round(monto)) : monto.toFixed(2).replace('.', ','))

export const MEDIOS: { id: Metodo; nombre: string }[] = [
  { id: 'CASH', nombre: 'Efectivo' },
  { id: 'QR', nombre: 'QR' },
  { id: 'TRANSFER', nombre: 'Transferencia' },
  { id: 'DEBIT_CARD', nombre: 'Débito' },
  { id: 'CREDIT_CARD', nombre: 'Crédito' },
]
export const nombreMedio = (m: string): string => MEDIOS.find(x => x.id === m)?.nombre ?? m

/** Con qué billetes es probable que paguen: el justo y los redondeos de arriba. */
export function billetes(total: number): number[] {
  const salen = new Set<number>()
  for (const paso of [500, 1000, 2000, 5000, 10000, 20000]) {
    const arriba = Math.ceil(total / paso) * paso
    if (arriba > total) salen.add(arriba)
  }
  return [...salen].sort((a, b) => a - b).slice(0, 4)
}
