// ─── A dónde va cada persona después de entrar a la app ─────────────────────
//
// La app tiene una sola puerta (/app): usuario y contraseña. Desde ahí cada
// uno va a lo suyo, sin elegir nada:
//
//   - Equipo de Órbita (platform_admin) → el superadmin, en el dominio raíz.
//   - Dueño o empleado de un negocio (member) → el panel de SU negocio, en el
//     subdominio del negocio. Qué panel (Tienda, Turnos, Alquileres…) lo
//     decide el rubro del negocio con la misma regla que usa la web:
//     lib/reservas/destinoPanel.ts. Un rubro nuevo se suma allá y la app lo
//     sigue sola.
//   - Cliente de una tienda (customer) → no tiene panel. No debería llegar acá
//     (sin subdominio el login solo busca dueños y equipo), pero se contempla.
//
// Va en una función pura, con las URLs inyectadas, para poder probar todos los
// casos sin navegador.

import type { AuthUser } from '@/lib/auth/AuthContext'
import { destinoDelPanel } from '@/lib/reservas/destinoPanel'

export interface ArmadoDeUrls {
  /** La sesión recién creada en el dominio raíz, ¿llega al subdominio del negocio? Ver lib/tenant.ts#sesionViajaASubdominios. */
  viajaASubdominios: boolean
  /** URL absoluta dentro del subdominio de un negocio. Ver lib/tenant.ts#tenantUrl. */
  urlDelNegocio: (subdominio: string, ruta: string) => string
  /** URL absoluta en el dominio raíz. Ver lib/tenant.ts#apexUrl. */
  urlDeOrbita: (ruta: string) => string
}

export type DestinoDeEntrada = { tipo: 'ir'; url: string } | { tipo: 'sin-panel' }

// ─── Lo que abre una notificación del teléfono ──────────────────────────────
//
// Al tocar una notificación (un pedido nuevo, un turno), la app abre
// /app?ir=<pantalla>&negocio=<subdominio> (apps/mobile/src/notificaciones). La
// pantalla la arma la API (apps/api/src/notificaciones-app/avisos.ts#rutaDelAviso)
// con la forma del subdominio: /admin/ventas/pedidos?vista=detalle&id=… o
// /panel/turnos?vista=agenda. Pasa por acá, y no directo al panel, para que
// valga lo mismo que al entrar: sin sesión pide la contraseña y después va a
// esa pantalla, y con la sesión de otro negocio va a su panel de siempre.

export interface PedidoDeLaNotificacion {
  /** La pantalla del panel, con su consulta. Solo rutas del panel de un negocio. */
  ir: string
  /** El subdominio del negocio del aviso; null si no vino. */
  negocio: string | null
}

const RUTA_DEL_PANEL = /^\/(admin|panel)(\/[A-Za-z0-9\-._~/]*)?(\?[A-Za-z0-9\-._~%&=+]*)?$/
const SUBDOMINIO = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/** La pantalla pedida, si es una del panel de un negocio y nada más: otro sitio, el superadmin o un `..` no se abren. */
export function rutaDeNotificacion(ir: unknown): string | null {
  if (typeof ir !== 'string' || ir.length > 300) return null
  if (!RUTA_DEL_PANEL.test(ir) || ir.includes('//') || ir.includes('..')) return null
  return ir
}

/** Lo que pide la URL de /app (`window.location.search`), o null si no pide nada válido. */
export function pedidoDeLaUrl(search: string): PedidoDeLaNotificacion | null {
  const q = new URLSearchParams(search)
  const ir = rutaDeNotificacion(q.get('ir'))
  if (!ir) return null
  const negocio = q.get('negocio')
  if (negocio === null || negocio === '') return { ir, negocio: null }
  return SUBDOMINIO.test(negocio) ? { ir, negocio } : null
}

export function destinoDeEntrada(user: AuthUser, urls: ArmadoDeUrls, pedido?: PedidoDeLaNotificacion | null): DestinoDeEntrada {
  if (user.type === 'platform_admin') return { tipo: 'ir', url: urls.urlDeOrbita('/superadmin') }
  if (user.type !== 'member') return { tipo: 'sin-panel' }

  const { business } = user
  // La notificación es de este negocio: a esa pantalla. Si es de otro (la
  // persona entró después con otra cuenta), se ignora y va a su panel.
  const ir = pedido && (pedido.negocio === null || pedido.negocio === business.subdomain) ? pedido.ir : null

  // Desarrollo sin subdominios (ROOT_DOMAIN=localhost): la cookie no llega a
  // `negocio.localhost`, así que se entra por el mismo host con el negocio en
  // la ruta. Mismo criterio que pages/login.tsx.
  if (!urls.viajaASubdominios) {
    if (ir?.startsWith('/admin/')) {
      return { tipo: 'ir', url: ir.startsWith(`/admin/${business.id}/`) ? ir : ir.replace(/^\/admin\//, `/admin/${business.id}/`) }
    }
    return { tipo: 'ir', url: ir ?? `/admin/${business.id}/ventas/dashboard` }
  }
  if (ir) return { tipo: 'ir', url: urls.urlDelNegocio(business.subdomain, ir) }

  // El rubro viene en GET /auth/me (sesión que ya existía), no en la respuesta
  // del login. Si la sesión lo trae (aunque sea vacío: un negocio sin rubro es
  // una tienda) se va derecho a su panel; si no lo trae, a /panel, que lo
  // resuelve con la sesión completa. Es un salto menos en cada arranque de la
  // app, que es el caso de todos los días.
  const ruta = 'industry' in business ? destinoDelPanel(business.industry, '', business.subrubros) : '/panel'
  return { tipo: 'ir', url: urls.urlDelNegocio(business.subdomain, ruta) }
}
