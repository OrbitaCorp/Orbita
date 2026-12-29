import { aCentavos, aPesos } from './plata';

// De una media res salen cortes que se venden a precios muy distintos: si el costo se reparte por kilo, el lomo parece
// que deja una fortuna y el osobuco, que se pierde plata. Se reparte según lo que vale cada corte al venderlo, así todos
// quedan con el mismo margen. El hueso y la grasa que se tiran los pagan los cortes. El mismo cálculo está en la caja
// (apps/web/src/modules/pos/datos/desposte.ts), que lo muestra antes de guardar.

export interface Corte { milesimas: number; precio: number }

/** El costo por kilo de cada corte, en pesos. */
export function costosPorKilo(total: number, cortes: Corte[]): number[] {
  const vale = cortes.map((c) => c.milesimas * aCentavos(c.precio));
  const suma = vale.reduce((t, v) => t + v, 0);
  const kilos = cortes.reduce((t, c) => t + c.milesimas, 0);
  if (!kilos) return cortes.map(() => 0);
  // Sin precios cargados no hay con qué comparar: parejo por kilo.
  return cortes.map((c) => aPesos(Math.round(suma ? (aCentavos(total) * aCentavos(c.precio) * 1000) / suma : (aCentavos(total) * 1000) / kilos)));
}
