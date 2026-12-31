import { SetMetadata } from '@nestjs/common';

export const PERMISSION_KEY = 'permission';

/**
 * Restringe un endpoint al permiso indicado (code de `permissions`). Ej: @RequirePermission('catalog.manage').
 * Con más de uno alcanza cualquiera de ellos: @RequirePermission('pos.products', 'pos.manage').
 */
export const RequirePermission = (permission: string, ...otros: string[]) => SetMetadata(PERMISSION_KEY, otros.length ? [permission, ...otros] : permission);
