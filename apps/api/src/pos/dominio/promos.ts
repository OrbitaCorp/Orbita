import { aCentavos, aPesos } from './plata';

// El mismo cálculo que hace la caja (apps/web/src/modules/pos/datos/promos.ts). El que vale es el de la caja, que vende sin
// internet; acá se repite para avisar si una venta descontó más de lo que dan las promociones cargadas.

/** Una promoción por cantidad: de cada `lleva` unidades se pagan enteras `paga`, y las demás llevan `descuento`%. */
export interface Promo {
  id: string;
  nombre: string;
  lleva: number;
  paga: number;
  /** 100: salen gratis (2x1). 50: a mitad de precio (la segunda al 50%). */
  descuento: number;
  /** true: los productos elegidos se cuentan juntos. false: cada producto se cuenta por su lado. */
  combina: boolean;
  variantes: string[];
  categorias: string[];
  /** Primer y último día (AAAA-MM-DD), los dos incluidos. null: sin tope de ese lado. */
  desde: string | null;
  hasta: string | null;
  /** 0 = domingo … 6 = sábado. Vacío: todos. */
  dias: number[];
  activa: boolean;
}
/** Un precio por cantidad de un producto: la docena a $X, el cajón de 24 a $X. `precio` es el de todas juntas. */
export interface Escala { varianteId: string; nombre: string; unidades: number; precio: number }
export interface PromoHecha { id: string; nombre: string; monto: number }
/** Lo que va por kilo o por metro (`medida`) no entra: su cantidad es siempre 1. */
interface Vendido { varianteId: string | null; cantidad: number; precio: number; medida?: unknown }

export const estaVigente = (p: Promo, dia: { fecha: string; semana: number }): boolean =>
  p.activa && (!p.desde || dia.fecha >= p.desde) && (!p.hasta || dia.fecha <= p.hasta) && (!p.dias.length || p.dias.includes(dia.semana));

export const alcanza = (p: Promo, varianteId: string, categoriaId: string | null): boolean =>
  p.variantes.includes(varianteId) || (categoriaId !== null && p.categorias.includes(categoriaId));

/** De las primeras `x` unidades (de la más cara a la más barata), cuántas llevan descuento. */
const conDescuento = (p: Promo, x: number): number => Math.floor(x / p.lleva) * (p.lleva - p.paga) + Math.max(0, (x % p.lleva) - p.paga);

interface Prueba { total: number; montos: Map<number, number>; usa: Map<number, number> }

/** Lo que descuenta una promoción sobre lo que queda libre, por renglón y en centavos, y las unidades que ocupa. */
function probar(p: Promo, renglones: Vendido[], libres: number[], sirve: boolean[]): Prueba {
  const grupos = new Map<string, number[]>();
  renglones.forEach((r, i) => {
    if (!sirve[i] || libres[i] < 1) return;
    const clave = p.combina ? '' : r.varianteId!;
    grupos.set(clave, [...(grupos.get(clave) ?? []), i]);
  });
  const montos = new Map<number, number>();
  const usa = new Map<number, number>();
  let total = 0;
  for (const indices of grupos.values()) {
    // De la más cara a la más barata: en cada grupo el descuento cae en la más barata, y lo que sobra es lo de menos
    // valor. Así sumar un producto barato nunca achica el descuento que ya había.
    indices.sort((a, b) => aCentavos(renglones[b].precio) - aCentavos(renglones[a].precio) || a - b);
    const unidades = indices.reduce((t, i) => t + libres[i], 0);
    const completas = Math.floor(unidades / p.lleva) * p.lleva;
    let van = 0;
    for (const i of indices) {
      const hasta = Math.min(van + libres[i], completas);
      if (hasta <= van) break;
      const monto = (conDescuento(p, hasta) - conDescuento(p, van)) * Math.round((aCentavos(renglones[i].precio) * p.descuento) / 100);
      usa.set(i, hasta - van);
      if (monto > 0) montos.set(i, monto);
      total += monto;
      van = hasta;
    }
  }
  return { total, montos, usa };
}

/** Lo que se ahorra llevando grupos completos: la docena, el cajón. Lo que sobra va al precio de siempre. */
function probarEscala(e: Escala, renglones: Vendido[], libres: number[], sirve: boolean[]): Prueba {
  const montos = new Map<number, number>();
  const usa = new Map<number, number>();
  let total = 0;
  renglones.forEach((r, i) => {
    if (!sirve[i]) return;
    const veces = Math.floor(libres[i] / e.unidades);
    const monto = veces * (aCentavos(r.precio) * e.unidades - aCentavos(e.precio));
    if (monto <= 0) return;
    montos.set(i, monto);
    usa.set(i, veces * e.unidades);
    total += monto;
  });
  return { total, montos, usa };
}

/**
 * Las promociones y los precios por cantidad de una venta. Una unidad entra en una sola: si le tocan varias, se aplica primero la que más descuenta
 * y las demás ven lo que quedó. `promos` ya viene filtrada por vigencia. El importe libre no entra en ninguna.
 */
export function aplicarPromos(renglones: Vendido[], promos: Promo[], categoriaDe: (varianteId: string) => string | null, escalas: Escala[] = []): { porRenglon: number[]; promos: PromoHecha[] } {
  const porRenglon = renglones.map(() => 0);
  const libres = renglones.map((r) => r.cantidad);
  const hechas: PromoHecha[] = [];
  const entra = (vale: (varianteId: string) => boolean) => renglones.map((r) => r.varianteId !== null && !r.medida && vale(r.varianteId));
  let quedan = [
    ...promos.filter((p) => p.lleva > p.paga).map((p) => ({ id: p.id, nombre: p.nombre, sirve: entra((v) => alcanza(p, v, categoriaDe(v))), probar: (s: boolean[]) => probar(p, renglones, libres, s) })),
    ...escalas.filter((e) => e.unidades >= 2).map((e) => ({ id: e.varianteId, nombre: e.nombre, sirve: entra((v) => v === e.varianteId), probar: (s: boolean[]) => probarEscala(e, renglones, libres, s) })),
  ].filter((x) => x.sirve.some(Boolean));
  while (quedan.length) {
    const pruebas = quedan.map((x) => ({ x, r: x.probar(x.sirve) })).filter((y) => y.r.total > 0);
    if (!pruebas.length) break;
    const mejor = pruebas.reduce((a, b) => (b.r.total > a.r.total ? b : a));
    for (const [i, monto] of mejor.r.montos) porRenglon[i] += monto;
    for (const [i, unidades] of mejor.r.usa) libres[i] -= unidades;
    hechas.push({ id: mejor.x.id, nombre: mejor.x.nombre, monto: aPesos(mejor.r.total) });
    quedan = pruebas.map((y) => y.x).filter((x) => x !== mejor.x);
  }
  return { porRenglon: porRenglon.map(aPesos), promos: hechas };
}
