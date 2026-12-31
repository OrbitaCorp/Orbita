import { aCentavos, aPesos } from './plata'
import type { Escala } from './promos'
import type { Producto } from './tipos'

/** Los precios por cantidad de un producto, como los ve la cuenta de promociones. La misma en la API (dominio/producto.ts). */
export function escalasDe(p: { id: string; nombre: string; docena?: number | null; bulto?: { unidades: number; precio: number } | null }): Escala[] {
  return [
    ...(p.docena ? [{ varianteId: p.id, nombre: `Docena de ${p.nombre}`.slice(0, 60), unidades: 12, precio: p.docena }] : []),
    ...(p.bulto ? [{ varianteId: p.id, nombre: `Bulto x${p.bulto.unidades} de ${p.nombre}`.slice(0, 60), unidades: p.bulto.unidades, precio: p.bulto.precio }] : []),
  ]
}

/** "Remera lisa M / Negro": como se lo nombra cuando hay que distinguirlo. */
export const nombreCompleto = (p: Pick<Producto, 'nombre' | 'detalle'>): string => [p.nombre, p.detalle].filter(Boolean).join(' ')

export const REDONDEOS = [1, 10, 50, 100, 500] as const
/** Un precio subido (o bajado) un porcentaje y llevado al múltiplo más cercano. Nunca llega a cero. */
export function precioNuevo(precio: number, porciento: number, redondeo: number): number {
  const paso = redondeo * 100
  return aPesos(Math.max(paso, Math.round((aCentavos(precio) * (1 + porciento / 100)) / paso) * paso))
}

/** Lo que se ve al vender: con talles y colores, un producto es uno solo y el talle se elige al tocarlo. */
export interface Ficha { producto: Producto; variantes: Producto[] }
export function agrupar(productos: Producto[], todos: Producto[]): Ficha[] {
  const porProducto = new Map<string, Producto[]>()
  for (const p of todos) porProducto.set(p.productoId, [...(porProducto.get(p.productoId) ?? []), p])
  const vistos = new Set<string>()
  return productos.flatMap(p => {
    if (vistos.has(p.productoId)) return []
    vistos.add(p.productoId)
    return [{ producto: p, variantes: porProducto.get(p.productoId) ?? [p] }]
  })
}
