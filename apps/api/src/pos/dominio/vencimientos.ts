// Cuánto queda de lo que vence en cada fecha. Al vender nadie dice de qué fecha era lo que se llevó, así que no se
// descuenta de ningún lote: se supone que sale primero lo que vence primero, que es como se repone una góndola.

export interface Lote { id: string; vence: string; cantidad: number }

/** Lo que queda de cada lote. `stock` null: no se le lleva la cuenta, así que se muestra todo lo que entró. */
export function quedaDeCada(stock: number | null, lotes: Lote[]): (Lote & { queda: number })[] {
  const orden = [...lotes].sort((a, b) => a.vence.localeCompare(b.vence));
  if (stock === null) return orden.map((l) => ({ ...l, queda: l.cantidad }));
  // Lo que hay es lo último en vencer: se reparte desde atrás.
  let hay = Math.max(0, stock);
  return orden.reverse().map((l) => { const queda = Math.min(l.cantidad, hay); hay -= queda; return { ...l, queda }; }).reverse();
}
