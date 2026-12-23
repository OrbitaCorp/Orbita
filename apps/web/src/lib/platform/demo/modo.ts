// ─── El modo demostración del superadmin ────────────────────────────────────
//
// La app de celular de Órbita (apps/mobile) muestra el superadmin y se publica
// en App Store y Google Play. Las dos tiendas exigen un usuario y una
// contraseña para revisar una app con inicio de sesión, y el superadmin muestra
// los datos de todos los negocios. Por eso existe una cuenta con el rol
// REVISOR: la API le niega todo salvo su propia sesión (apps/api: AuthGuard y
// @AbiertoAlRevisor) y lo que ve en pantalla lo arma la web con negocios y
// consultas inventados (este directorio), sin pedirle nada a la API.
//
// Este archivo es lo único de la demostración que carga toda la web: lo importa
// AuthContext, que está en todas las páginas. Por eso no trae los datos de
// ejemplo ni el resolvedor: esos los importa lib/platform/api.ts, que solo
// cargan las pantallas del superadmin.
//
// El interruptor es una variable de módulo, igual que el token de acceso
// (lib/auth/authClient.ts): el cliente de plataforma lo lee en cada pedido,
// fuera de React. Lo prende y lo apaga AuthContext en el mismo momento en que
// cambia el usuario de la sesión, ANTES de avisarle a React. Un efecto del
// proveedor no sirve: los efectos de los hijos corren antes que los del padre,
// y el superadmin ya habría salido a pedirle datos reales a la API (que se los
// niega con un 403 y la pantalla quedaría en "No se pudo cargar").

import type { AuthUser } from '@/lib/auth/AuthContext'

/** El rol de la cuenta de demostración (PlatformAdminRole en la API). */
export const ROL_DE_DEMOSTRACION = 'REVISOR'

/** Si esa sesión es la de la cuenta de demostración. Función pura: es la que usan las pantallas al dibujar. */
export function esCuentaDeDemostracion(user: AuthUser | null | undefined): boolean {
  return user?.type === 'platform_admin' && user.admin.role === ROL_DE_DEMOSTRACION
}

let activo = false

/** Lo llama AuthContext cada vez que cambia el usuario de la sesión. Nadie más. */
export function establecerModoDemo(siONo: boolean): void {
  activo = siONo
}

/**
 * Si los pedidos del superadmin se contestan con los datos de ejemplo. Es para
 * el cliente de plataforma (fuera de React); una pantalla que necesite saberlo
 * al dibujar usa `esCuentaDeDemostracion(user)`, que sale del estado de React.
 */
export function enModoDemo(): boolean {
  return activo
}
