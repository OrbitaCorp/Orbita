import { aCentavos, aPesos } from './plata';

// Lo que se vende por kilo o por metro. El mismo cálculo que hace la caja (apps/web/src/modules/pos/datos/medida.ts).
//
// Las cantidades de la base son enteras y las comparte Tienda (stock, reportes, devoluciones, facturas). Por eso lo pesado
// se guarda en MILÉSIMAS (gramos o milímetros) y su renglón es "1 × el importe": quien lee cantidad × precio sigue
// sacando bien la cuenta sin saber nada de kilos.

export const UNIDADES = ['KG', 'M'] as const;
/** null, en un producto, es "por unidad". */
export type Unidad = (typeof UNIDADES)[number];
/** Cuánto se llevó y a cuánto el kilo o el metro. */
export interface Medida { unidad: Unidad; milesimas: number; precio: number }

export const MILESIMAS_MAX = 9_999_999;
export const esUnidad = (v: unknown): v is Unidad => (UNIDADES as readonly unknown[]).includes(v);

export const importeDe = (precio: number, milesimas: number): number => aPesos(Math.round((aCentavos(precio) * milesimas) / 1000));
/** "Dame $5.000 de asado": cuánto es. Nunca cero. */
export const milesimasDe = (importe: number, precio: number): number => Math.max(1, Math.round((aCentavos(importe) * 1000) / aCentavos(precio)));

/** Si el importe sale de esa medida. Pidiendo por importe, el peso se redondea al gramo: puede diferir en lo que vale medio (y un importe que no llega a medio gramo cuenta como uno). */
export const coincide = (importe: number, m: Medida): boolean =>
  (m.milesimas === 1 && importe <= importeDe(m.precio, 1)) ||
  Math.abs(aCentavos(importe) - aCentavos(importeDe(m.precio, m.milesimas))) <= Math.ceil(aCentavos(m.precio) / 2000) + 1;

/** Por cuánto se multiplica lo que se ve ("12,5 kg") para guardarlo. */
export const factorDe = (unidad: string | null | undefined): number => (unidad ? 1000 : 1);
export const aGuardar = (cantidad: number, unidad: string | null | undefined): number => Math.round(cantidad * factorDe(unidad));
export const aMostrar = (guardado: number, unidad: string | null | undefined): number => guardado / factorDe(unidad);

/** Lo que baja del stock, en lo que se cuenta hoy ese producto (pudo pasar de unidad a kilo mientras la caja no tenía internet). */
export const salidaDeStock = (r: { cantidad: number; medida: Medida | null }, unidadDelProducto: string | null): number =>
  unidadDelProducto ? r.medida?.milesimas ?? r.cantidad * 1000 : r.medida ? Math.max(1, Math.round(r.medida.milesimas / 1000)) : r.cantidad;

/** "1,250 kg", "2,5 m". El peso va siempre con sus tres cifras, como en la balanza. */
export function enTexto(m: Pick<Medida, 'unidad' | 'milesimas'>): string {
  const n = (m.milesimas / 1000).toFixed(3).replace('.', ',');
  return m.unidad === 'KG' ? `${n} kg` : `${n.replace(/,?0+$/, '')} m`;
}
