import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import type { MiembroPos } from './dominio/sucursal';

/**
 * El miembro del equipo que pide, con la sucursal de su computadora (encabezado `x-pos-sucursal`). El negocio sale siempre
 * del token; que la sucursal sea de ese negocio lo mira PosService.contexto.
 */
export const Miembro = createParamDecorator((_: unknown, ctx: ExecutionContext): MiembroPos => {
  const pedido = ctx.switchToHttp().getRequest<{ user?: AuthContext; headers: Record<string, string | string[] | undefined> }>();
  const sucursal = pedido.headers['x-pos-sucursal'];
  return { ...assertMemberContext(pedido.user as AuthContext), ...(typeof sucursal === 'string' && sucursal ? { sucursalId: sucursal.slice(0, 60) } : {}) };
});
