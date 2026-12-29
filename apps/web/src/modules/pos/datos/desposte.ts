import { aCentavos, aPesos } from './plata'

// Cuánto cuesta el kilo de cada corte. La misma cuenta que apps/api/src/pos/dominio/desposte.ts: acá se muestra antes de
// guardar. Se reparte según lo que vale cada corte al venderlo, así todos quedan con el mismo margen.
export function costosPorKilo(total: number, cortes: { milesimas: number; precio: number }[]): number[] {
  const vale = cortes.map(c => c.milesimas * aCentavos(c.precio))
  const suma = vale.reduce((t, v) => t + v, 0)
  const kilos = cortes.reduce((t, c) => t + c.milesimas, 0)
  if (!kilos) return cortes.map(() => 0)
  return cortes.map(c => aPesos(Math.round(suma ? (aCentavos(total) * aCentavos(c.precio) * 1000) / suma : (aCentavos(total) * 1000) / kilos)))
}
