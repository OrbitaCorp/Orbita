import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ABIERTO_AL_REVISOR_KEY, PLATFORM_PERMISO_KEY, PLATFORM_ROLE_KEY } from '../decorators/platform-role.decorator';
import { AuthContext } from '../types/auth-context.type';

interface RequestWithUser {
  user?: AuthContext;
}

/**
 * Restringe un endpoint a super admins de plataforma (fuera del multi-tenant).
 *
 * El AuthGuard global corre primero y ya pobló `req.user`: validó el JWT, que el
 * PlatformAdmin exista y esté activo. Acá se chequean dos cosas:
 *
 * 1. Que la identidad autenticada sea efectivamente un platform_admin (no un
 *    member/customer con token válido de su propio negocio).
 * 2. Si el endpoint lleva `@SoloSuperadmin()` / `@PlatformRole(...)`, que el
 *    rol del admin esté entre los permitidos. Sin ese decorador, cualquier
 *    admin de plataforma pasa: la mayoría de `/platform` es de lectura y la
 *    ve todo el equipo (ver platform-role.decorator.ts para el criterio).
 * 3. El rol MARKETING va al revés: lo que no lo nombra a propósito le queda
 *    cerrado, también la lectura. Así una función nueva del super panel no
 *    queda abierta para marketing sin que nadie lo decida.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (!user || user.type !== 'platform_admin') {
      throw new ForbiddenException('Este recurso es exclusivo del panel de plataforma');
    }

    // 0. La cuenta de demostración (REVISOR) no es del equipo: solo pasa por lo que la nombra (`AbiertoAlRevisor`).
    //    El AuthGuard global ya la frena antes; esto es el segundo candado, y va antes que los permisos: a ella
    //    un permiso no le abre nada.
    if (user.adminRole === 'REVISOR') {
      const abierta = this.reflector.getAllAndOverride<boolean>(ABIERTO_AL_REVISOR_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (!abierta) throw new ForbiddenException('La cuenta de demostración no tiene acceso a esta parte');
      return true;
    }

    // 4. Un permiso habilitado a esta persona (ver `ConPermiso`) le abre la ruta sea cual sea su rol. Va antes que
    //    los roles a propósito: es justamente la excepción a ellos.
    const permiso = this.reflector.getAllAndOverride<string | undefined>(PLATFORM_PERMISO_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (permiso && user.permisos?.includes(permiso)) return true;

    const rolesPermitidos = this.reflector.getAllAndOverride<string[] | undefined>(PLATFORM_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (user.adminRole === 'MARKETING' && !rolesPermitidos?.includes('MARKETING')) {
      throw new ForbiddenException('Tu cuenta es de marketing: esta parte del panel no está disponible para tu rol');
    }
    if (rolesPermitidos?.length && !rolesPermitidos.includes(user.adminRole)) {
      throw new ForbiddenException('Esta acción es exclusiva de un superadmin');
    }

    return true;
  }
}
