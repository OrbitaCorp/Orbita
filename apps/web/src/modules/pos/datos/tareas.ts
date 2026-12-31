import type { Tarea } from './tipos'

// Lo que se le puede dar a un empleado, en palabras de la caja. Los códigos son los del catálogo de la API
// (apps/api/src/common/permisos/catalogo.ts).

export const TAREAS: { id: Tarea; codigo: string; nombre: string; ayuda: string }[] = [
  { id: 'descuentos', codigo: 'pos.discount', nombre: 'Hacer descuentos', ayuda: 'Bajarle el precio a una venta, a mano.' },
  { id: 'devoluciones', codigo: 'pos.refund', nombre: 'Anular ventas y devolver', ayuda: 'También devolver la plata y la mercadería.' },
  { id: 'productos', codigo: 'pos.products', nombre: 'Cambiar productos, precios y stock', ayuda: 'También promociones, cupones, merma y pases entre sucursales.' },
  { id: 'compras', codigo: 'pos.purchases', nombre: 'Cargar compras, proveedores y gastos', ayuda: 'Ve los costos y lo que se les debe a los proveedores.' },
  { id: 'clientes', codigo: 'pos.customers', nombre: 'Cambiar datos y límites de clientes', ayuda: 'Hasta cuánto se le fía a cada uno.' },
  { id: 'reportes', codigo: 'pos.reports', nombre: 'Ver reportes y cierres', ayuda: 'Cuánto se vendió, la ganancia y cómo cerró cada caja.' },
]
export const VENDE = 'pos.sell'
export const GESTIONA = 'pos.manage'

/** Los permisos de un rol con otras tareas de la caja. Los de los demás módulos no se tocan. */
export function permisosCon(antes: string[], elegido: { todo: boolean; tareas: Tarea[] }): string[] {
  const deLaCaja = new Set([VENDE, GESTIONA, ...TAREAS.map(t => t.codigo)])
  return [...antes.filter(c => !deLaCaja.has(c)), VENDE, ...(elegido.todo ? [GESTIONA] : TAREAS.filter(t => elegido.tareas.includes(t.id)).map(t => t.codigo))]
}
/** "Vende y maneja la caja. También puede hacer descuentos y ver reportes." */
export function queHace(permisos: string[]): string {
  if (permisos.includes(GESTIONA)) return 'Puede todo: precios, costos, anular y la configuración.'
  if (!permisos.includes(VENDE)) return 'No entra a la caja.'
  const suyas = TAREAS.filter(t => permisos.includes(t.codigo)).map(t => t.nombre.charAt(0).toLowerCase() + t.nombre.slice(1))
  if (!suyas.length) return 'Vende, fía y maneja la caja. No cambia precios ni anula ventas.'
  return `Vende y maneja la caja. También puede ${suyas.length > 1 ? `${suyas.slice(0, -1).join('; ')}; y ${suyas.at(-1)}` : suyas[0]}.`
}
