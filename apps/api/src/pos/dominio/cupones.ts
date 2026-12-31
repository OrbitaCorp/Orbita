import { aCentavos, aPesos } from './plata';

// Un código que se dice en la caja y descuenta. Se aplica al final, sobre lo que queda después de las promociones y del
// descuento a mano. La caja lo resuelve sola (también sin internet) y el servidor revisa. La misma cuenta está en
// apps/web/src/modules/pos/datos/cupones.ts.

export interface Cupon {
  id: string; codigo: string;
  /** Uno de los dos. */
  porcentaje: number | null; monto: number | null;
  minimo: number | null;
  /** AAAA-MM-DD, los dos incluidos. */
  desde: string | null; hasta: string | null;
  usosMax: number | null; usos: number;
  activo: boolean;
}

/** Como se guarda: en mayúsculas y sin espacios. */
export const codigoDeCupon = (crudo: string): string => crudo.toUpperCase().replace(/\s+/g, '');

/** Por qué no se puede usar ahora. null: se puede. */
export function porQueNoVale(c: Cupon, { dia, base }: { dia: string; base: number }): string | null {
  if (!c.activo) return 'Ese cupón está pausado.';
  if (c.desde && dia < c.desde) return 'Ese cupón todavía no empezó.';
  if (c.hasta && dia > c.hasta) return 'Ese cupón ya venció.';
  if (c.usosMax !== null && c.usos >= c.usosMax) return 'Ese cupón ya se usó todas las veces que se podía.';
  if (c.minimo !== null && aCentavos(base) < aCentavos(c.minimo)) return `Vale desde $ ${c.minimo.toLocaleString('es-AR')} de compra.`;
  return null;
}

/** Cuánto descuenta sobre esa cuenta. Nunca más que la cuenta. */
export function descuentoDelCupon(c: Pick<Cupon, 'porcentaje' | 'monto'>, base: number): number {
  const tope = Math.max(0, aCentavos(base));
  const da = c.porcentaje !== null ? Math.round((tope * c.porcentaje) / 100) : aCentavos(c.monto ?? 0);
  return aPesos(Math.min(tope, da));
}
