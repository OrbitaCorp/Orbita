// Valorización del inventario: cuánta plata hay metida en el stock y cuánto se
// ganaría si se vendiera todo. La usan las métricas de Productos y el dashboard
// avanzado, así los dos muestran el mismo número.
//
// Reglas (las mismas que ya tenía el "Valor de inventario" del encabezado):
// - El costo de una variante es el suyo propio si lo tiene y, si no, el del
//   producto (ver costoDeVariante); el precio de venta es de cada variante.
// - Una variante con stock pero sin costo (ni propio ni del producto) NO entra en
//   ningún total (no se estima con el precio de venta: mezclaría plata invertida
//   con plata a cobrar) y su producto se cuenta aparte en `sinCosto` para
//   avisarle al dueño.
// - El stock negativo (sobreventa) no resta valor: cuenta como cero.

type Numerico = number | { toString(): string } | null | undefined;

export interface ProductoValorizable {
  cost: Numerico;
  variants: { price?: Numerico; cost?: Numerico; stock: { quantity: number }[] }[];
}

/**
 * El costo que vale para una variante: el suyo si lo tiene (un talle que se
 * repuso a otro precio) y, si no, el del producto. Null = no hay costo cargado.
 */
export function costoDeVariante<T>(costoVariante: T | null | undefined, costoProducto: T | null | undefined): T | null {
  if (costoVariante !== null && costoVariante !== undefined) return costoVariante;
  return costoProducto ?? null;
}

export interface ValorInventario {
  /** Plata invertida: costo × unidades, de los productos con costo. */
  valorCosto: number;
  /** Lo que se cobraría vendiendo ese mismo stock a los precios de hoy. */
  valorVenta: number;
  /** valorVenta − valorCosto. Es una estimación: no descuenta envíos, comisiones ni descuentos. */
  gananciaPotencial: number;
  /** Margen sobre el precio de venta, en %. Null si no hay nada que valorizar. */
  margenPct: number | null;
  /** Productos con stock pero sin costo cargado (quedan afuera de los totales). */
  sinCosto: number;
}

const aNumero = (v: Numerico): number => {
  if (v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const redondear2 = (n: number) => Math.round(n * 100) / 100;

export function valorizarInventario(productos: ProductoValorizable[]): ValorInventario {
  let valorCosto = 0;
  let valorVenta = 0;
  let sinCosto = 0;

  for (const p of productos) {
    const unidadesPorVariante = p.variants.map((v) => Math.max(0, v.stock.reduce((s, st) => s + st.quantity, 0)));
    if (unidadesPorVariante.every((u) => u === 0)) continue;
    let faltaCosto = false;
    p.variants.forEach((v, i) => {
      if (unidadesPorVariante[i] === 0) return;
      const costo = costoDeVariante(v.cost, p.cost);
      if (costo === null) {
        faltaCosto = true;
        return;
      }
      valorCosto += unidadesPorVariante[i] * aNumero(costo);
      valorVenta += unidadesPorVariante[i] * aNumero(v.price);
    });
    if (faltaCosto) sinCosto++;
  }

  return {
    valorCosto: redondear2(valorCosto),
    valorVenta: redondear2(valorVenta),
    gananciaPotencial: redondear2(valorVenta - valorCosto),
    margenPct: valorVenta > 0 ? Math.round(((valorVenta - valorCosto) / valorVenta) * 1000) / 10 : null,
    sinCosto,
  };
}
