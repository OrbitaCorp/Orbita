import type { MemberContext } from '../../common/types/auth-context.type';

/** Lo que se le puede dar a un empleado de a una tarea. `pos.manage` da todas, y además la configuración. */
export const PERMISOS_POS = {
  descuentos: 'pos.discount', devoluciones: 'pos.refund', productos: 'pos.products', compras: 'pos.purchases', clientes: 'pos.customers', reportes: 'pos.reports',
} as const;
export type TareaPos = keyof typeof PERMISOS_POS;

type Quien = Pick<MemberContext, 'roleName' | 'permissions'>;
export const gestiona = (m: Quien): boolean => m.roleName === 'owner' || m.permissions.includes('pos.manage');
export const puede = (m: Quien, tarea: TareaPos): boolean => gestiona(m) || m.permissions.includes(PERMISOS_POS[tarea]);
export const permisosDe = (m: Quien) => ({
  gestiona: gestiona(m), ...(Object.fromEntries((Object.keys(PERMISOS_POS) as TareaPos[]).map((t) => [t, puede(m, t)])) as Record<TareaPos, boolean>),
});
