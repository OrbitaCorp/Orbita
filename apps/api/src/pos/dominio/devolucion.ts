import { aCentavos, aPesos } from './plata';

/** Un renglón de una venta que volvió, como queda guardado. */
export interface RenglonDevuelto { itemId: string; varianteId: string | null; nombre: string; detalle: string | null; cantidad: number; importe: number; /** Lo que se vendió por kilo o por metro: cuánto era. */ milesimas?: number | null }

/** Reparte un importe según lo que pesa cada parte, al centavo: la suma da siempre el importe. */
export function repartir(monto: number, pesos: number[]): number[] {
  const total = pesos.reduce((t, p) => t + p, 0);
  const centavos = aCentavos(monto);
  let acumulado = 0;
  let dado = 0;
  return pesos.map((p, i) => {
    acumulado += p;
    const hasta = i === pesos.length - 1 || !total ? (i === pesos.length - 1 ? centavos : 0) : Math.round((centavos * acumulado) / total);
    const parte = hasta - dado;
    dado = hasta;
    return aPesos(parte);
  });
}

/**
 * De lo que se devuelve, cuánto se descuenta de lo que el cliente quedó debiendo por esa venta y cuánto se le da en mano.
 * Primero la deuda: no tiene sentido darle plata a quien todavía no pagó.
 */
export function comoSeDevuelve(monto: number, fiadoSinDevolver: number): { fiado: number; enMano: number } {
  const fiado = Math.min(aCentavos(monto), Math.max(0, aCentavos(fiadoSinDevolver)));
  return { fiado: aPesos(fiado), enMano: aPesos(aCentavos(monto) - fiado) };
}
