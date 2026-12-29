import { aCentavos, aPesos } from './plata'

// Lo que se vende por kilo o por metro. La misma cuenta que apps/api/src/pos/dominio/medida.ts: si cambia una, cambia la
// otra. Se pesa en MILÉSIMAS (gramos o milímetros) y el renglón es "1 × el importe", con la medida al lado.

export type Unidad = 'KG' | 'M'
/** Cuánto se llevó y a cuánto el kilo o el metro. */
export interface Medida { unidad: Unidad; milesimas: number; precio: number }

export const MILESIMAS_MAX = 9_999_999
/** Cómo se nombra cada una: "por kilo", "$9.876 el kilo", "1,250 kg". */
export const UNIDADES: Record<Unidad, { nombre: string; corto: string }> = { KG: { nombre: 'kilo', corto: 'kg' }, M: { nombre: 'metro', corto: 'm' } }

export const importeDe = (precio: number, milesimas: number): number => aPesos(Math.round((aCentavos(precio) * milesimas) / 1000))
/** "Dame $5.000 de asado": cuánto es. Nunca cero. null si no tiene precio o se va de tope. */
export function milesimasDe(importe: number, precio: number): number | null {
  if (aCentavos(precio) <= 0 || aCentavos(importe) <= 0) return null
  const n = Math.max(1, Math.round((aCentavos(importe) * 1000) / aCentavos(precio)))
  return n <= MILESIMAS_MAX ? n : null
}

/** Un peso o un largo escrito, a milésimas: "1,250", "1.25", "0,5", "2". Acá el punto es decimal: nadie vende 1.250 kilos. */
export function leerMilesimas(texto: string): number | null {
  const t = texto.trim().replace(',', '.')
  if (!/^(\d{1,4}(\.\d{0,3})?|\.\d{1,3})$/.test(t)) return null
  const n = Math.round(Number(t) * 1000)
  return n > 0 && n <= MILESIMAS_MAX ? n : null
}
export const milesimasParaCampo = (milesimas: number): string => String(milesimas / 1000).replace('.', ',')

/** "1,250 kg", "2,5 m". El peso va siempre con sus tres cifras, como en la balanza. */
export function enTexto(m: Pick<Medida, 'unidad' | 'milesimas'>): string {
  const n = (m.milesimas / 1000).toFixed(3).replace('.', ',')
  return m.unidad === 'KG' ? `${n} kg` : `${n.replace(/,?0+$/, '')} m`
}
const suelto = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 })
/** El stock de un producto: "12", "8,744 kg". */
export const stockEnTexto = (stock: number, unidad: Unidad | null | undefined): string => (unidad ? `${suelto.format(stock)} ${UNIDADES[unidad].corto}` : String(stock))

/** Lo que baja del stock en pantalla, en lo que se cuenta ese producto. */
export const salidaDeStock = (r: { cantidad: number; medida?: Medida | null }, unidad: Unidad | null | undefined): number =>
  unidad ? (r.medida ? r.medida.milesimas / 1000 : r.cantidad) : r.medida ? Math.max(1, Math.round(r.medida.milesimas / 1000)) : r.cantidad
/** Restar kilos deja restos (0,1 + 0,2): se vuelve al gramo. */
export const alGramo = (n: number): number => Math.round(n * 1000) / 1000
