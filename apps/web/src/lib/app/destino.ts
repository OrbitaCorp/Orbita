// ─── A dónde va quien entra a la app ────────────────────────────────────────
//
// La app de Órbita (apps/mobile) es del equipo: quienes administran la
// plataforma (los platform_admin, con cualquier rol). Tiene una sola puerta
// (/app) y un solo destino, el superadmin.
//
// El dueño o el empleado de un negocio no entra por acá: su panel se usa en el
// navegador. Si prueba con su cuenta, la entrada se lo dice y no le deja la
// sesión abierta (pages/app/index.tsx).
//
// Va en funciones puras, con la URL inyectada, para probarlas sin navegador.

import type { AuthUser } from '@/lib/auth/AuthContext'

export interface ArmadoDeUrls {
  /** URL absoluta en el dominio raíz. Ver lib/tenant.ts#urlEnLaPlataforma. */
  urlDeOrbita: (ruta: string) => string
}

export type DestinoDeEntrada = { tipo: 'ir'; url: string } | { tipo: 'solo-equipo' }

// ─── Lo que abre una notificación del teléfono ──────────────────────────────
//
// Al tocar una notificación (una consulta de soporte, un negocio nuevo), la app
// abre /app?ir=<pantalla> (apps/mobile/src/notificaciones). La pantalla la arma
// la API (apps/api/src/notificaciones-app/avisos-del-equipo.ts) y es siempre
// una del superadmin: /superadmin?seccion=soporte. Pasar por acá hace que valga
// lo mismo que al entrar: sin sesión pide la contraseña y después va a esa
// pantalla. Con la sesión ya hecha, la app va directo a la pantalla desde la 1.0.2.

const RUTA_DEL_SUPERADMIN = /^\/superadmin(\/[A-Za-z0-9\-._~/]*)?(\?[A-Za-z0-9\-._~%&=+]*)?$/

/** La pantalla pedida, si es una del superadmin y nada más: otro sitio, el panel de un negocio o un `..` no se abren. */
export function rutaDeAviso(ir: unknown): string | null {
  if (typeof ir !== 'string' || ir.length > 300) return null
  if (!RUTA_DEL_SUPERADMIN.test(ir) || ir.includes('//') || ir.includes('..')) return null
  return ir
}

/** Lo que pide la URL de /app (`window.location.search`), o null si no pide nada válido. */
export function pedidoDeLaUrl(search: string): string | null {
  return rutaDeAviso(new URLSearchParams(search).get('ir'))
}

/** `ir`: la pantalla de una notificación, ya validada con rutaDeAviso. Sin ella, el inicio del superadmin. */
export function destinoDeEntrada(user: AuthUser, urls: ArmadoDeUrls, ir?: string | null): DestinoDeEntrada {
  if (user.type === 'platform_admin') return { tipo: 'ir', url: urls.urlDeOrbita(rutaDeAviso(ir) ?? '/superadmin') }
  return { tipo: 'solo-equipo' }
}
