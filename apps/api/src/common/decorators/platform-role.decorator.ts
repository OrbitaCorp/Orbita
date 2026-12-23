import { SetMetadata } from '@nestjs/common';

export const PLATFORM_ROLE_KEY = 'platformRole';

/**
 * Restringe un endpoint del super admin a los SUPERADMIN, dejando afuera a los
 * OPERATOR — ver `PlatformAdminGuard`.
 *
 * Los dos roles existen en el schema desde siempre (`PlatformAdminRole`:
 * "SUPERADMIN — acceso total (fundadores)" / "OPERATOR — soporte /
 * operaciones (acceso acotado)") y el rol viaja en el JWT y llega al contexto
 * como `adminRole`, pero hasta la auditoría interna del 09/09 (ítem
 * `api.platform`, verificación 3) no se leía en ningún lado: un OPERATOR
 * podía hacer exactamente lo mismo que un fundador, incluido crear y borrar
 * otros admins de plataforma y regalar suscripciones.
 *
 * El corte, decidido en esa auditoría: **leer, todos; lo que toca plata,
 * accesos o el estado de un negocio, solo SUPERADMIN.**
 */
export type RolDePlataforma = 'SUPERADMIN' | 'OPERATOR' | 'MARKETING';
export const PlatformRole = (...roles: RolDePlataforma[]) => SetMetadata(PLATFORM_ROLE_KEY, roles);

/** Atajo para el caso normal: solo fundadores. */
export const SoloSuperadmin = () => PlatformRole('SUPERADMIN');

/**
 * Lo que también usa el equipo de marketing (rol MARKETING): videos, TikTok, Instagram contenido, correo, el conector de
 * Claude. Un MARKETING solo entra a lo que lleve este decorador o `TodoElEquipo`: ver `PlatformAdminGuard`.
 */
export const SuperadminYMarketing = () => PlatformRole('SUPERADMIN', 'MARKETING');

/** Lectura abierta a todo el equipo, marketing incluido (por ejemplo el Resumen): el OPERATOR también pasa. */
export const TodoElEquipo = () => PlatformRole('SUPERADMIN', 'OPERATOR', 'MARKETING');

// ── La cuenta de demostración (rol REVISOR) ──────────────────────────────────
//
// Es la cuenta que se les da a quienes revisan la app en App Store y Google
// Play (las dos tiendas exigen un usuario para revisar una app con inicio de
// sesión). No es del equipo: el AuthGuard global le niega TODA ruta que no
// lleve este decorador, del controlador que sea, y por eso no se la nombra en
// `PlatformRole`. Lo que ve en la app son datos de ejemplo que arma la web sin
// pedirle nada a la API (apps/web/src/lib/platform/demo). Entra sin el código
// por mail (AuthService.segundoFactorOSesion): quien revisa no tiene ese correo.
export const ABIERTO_AL_REVISOR_KEY = 'abiertoAlRevisor';

/** Deja pasar a la cuenta de demostración. Solo para lo que es de su propia sesión. */
export const AbiertoAlRevisor = () => SetMetadata(ABIERTO_AL_REVISOR_KEY, true);

// ── Permisos que se habilitan por persona ────────────────────────────────────
//
// Un rol decide lo que alguien puede por defecto. Un PERMISO es una excepción que
// un superadmin le habilita (o le saca) a una persona puntual desde Superadmin →
// Admins, sin cambiarle el rol: por ejemplo, que alguien de marketing pueda
// publicar el sitio web. Vive en `platform_admins.permisos` y el AuthGuard lo lee
// de la base en cada pedido, así que sacarlo corta en el próximo request.
//
// Un SUPERADMIN ya puede todo: los permisos solo le suman a quien no lo es.
export const PLATFORM_PERMISO_KEY = 'platformPermiso';

/** Los permisos que existen. Sumar uno acá, en el DTO de admins (ya lo toma de esta lista) y en la web (modules/superadmin/permisos.ts). */
export const PERMISOS_DE_PLATAFORMA = ['sitio'] as const;
export type PermisoDePlataforma = (typeof PERMISOS_DE_PLATAFORMA)[number];

/**
 * Además de los roles que pida la ruta, la abre a quien tenga este permiso, sea
 * cual sea su rol. El sitio web, por ejemplo, es de superadmin, y un superadmin
 * se lo puede habilitar a alguien de marketing.
 */
export const ConPermiso = (permiso: PermisoDePlataforma) => SetMetadata(PLATFORM_PERMISO_KEY, permiso);
