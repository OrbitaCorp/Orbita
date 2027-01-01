import type { MemberContext } from '../../common/types/auth-context.type';

/** Lo que se le puede dar a un empleado de a una tarea. `pos.manage` da todas, y además la configuración. */
export const PERMISOS_POS = {
  descuentos: 'pos.discount', devoluciones: 'pos.refund', productos: 'pos.products', compras: 'pos.purchases', clientes: 'pos.customers', reportes: 'pos.reports',
} as const;
export type TareaPos = keyof typeof PERMISOS_POS;

/** Cada tarea en palabras de la caja, como en web (datos/tareas.ts). */
const EN_PALABRAS: Record<TareaPos, string> = {
  descuentos: 'hacer descuentos', devoluciones: 'anular ventas y devolver', productos: 'cambiar productos, precios y stock',
  compras: 'cargar compras, proveedores y gastos', clientes: 'cambiar datos y límites de clientes', reportes: 'ver reportes y cierres',
};
/** Lo que puede hacer alguien con estos permisos, dicho a esa persona. */
export function queHace(permisos: readonly string[]): string {
  if (permisos.includes('pos.manage')) return 'Podés hacer todo: precios, costos, anular y la configuración.';
  if (!permisos.includes('pos.sell')) return 'Con este rol no se entra a la caja.';
  const suyas = (Object.keys(PERMISOS_POS) as TareaPos[]).filter((t) => permisos.includes(PERMISOS_POS[t])).map((t) => EN_PALABRAS[t]);
  if (!suyas.length) return 'Podés vender, fiar y manejar la caja.';
  return `Podés vender y manejar la caja, y también ${suyas.length > 1 ? `${suyas.slice(0, -1).join('; ')}; y ${suyas.at(-1)}` : suyas[0]}.`;
}
/** El nombre del rol como lo muestra el panel (nombreRol, en web admin/Equipo.tsx). */
export const nombreDelRol = (rol: string): string => ({ owner: 'Propietario', admin: 'Propietario', empleado: 'Cajero' })[rol] ?? rol.charAt(0).toUpperCase() + rol.slice(1);

type Quien = Pick<MemberContext, 'roleName' | 'permissions'>;
export const gestiona = (m: Quien): boolean => m.roleName === 'owner' || m.permissions.includes('pos.manage');
export const puede = (m: Quien, tarea: TareaPos): boolean => gestiona(m) || m.permissions.includes(PERMISOS_POS[tarea]);
export const permisosDe = (m: Quien) => ({
  gestiona: gestiona(m), ...(Object.fromEntries((Object.keys(PERMISOS_POS) as TareaPos[]).map((t) => [t, puede(m, t)])) as Record<TareaPos, boolean>),
});
