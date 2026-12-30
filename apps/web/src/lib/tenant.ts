// ─── Resolución de tenant (slug de la tienda) desde el subdominio ───────────
//
// El slug identifica al negocio. En este proyecto convive de dos formas:
//   1. Subdominio: `tienda1.orbita.local` → slug = "tienda1"
//   2. Path (legacy / rutas internas de Next): `/tienda/tienda1/...`
//
// El middleware reescribe las URLs de subdominio hacia la estructura de path
// `/tienda/[slug]/...` que ya existe, así que las pages siguen leyendo el slug
// desde `router.query.slug`. Estos helpers son para el código que necesita el
// slug ANTES de tener el router resuelto (ej. el authClient armando el header
// X-Business-Slug), o para construir URLs entre subdominios.

// El dominio raíz de la plataforma. En dev es `orbita.local`; en prod será el
// dominio real. Se puede sobrescribir por env sin recompilar la lógica.
export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'orbita.local'

// Host canónico para URLs de SEO (canonical, Open Graph, sitemap.xml,
// robots.txt) — encontrado 2026-09-22: en producción el apex (`ROOT_DOMAIN`
// sin www) redirige con 307 a `www.${ROOT_DOMAIN}` (config de dominio en
// Vercel, no de esta app). Google Search Console no sigue redirects al leer
// un sitemap, así que cualquier URL de SEO tiene que apuntar directo al host
// final (www) para no romper la lectura. NO usar esto para URLs de
// tiendas/tenants: los subdominios (`{slug}.${ROOT_DOMAIN}`) no llevan www,
// ese redirect es solo del apex exacto.
export const SEO_CANONICAL_HOST = process.env.NODE_ENV === 'production' ? `www.${ROOT_DOMAIN}` : ROOT_DOMAIN

/**
 * Extrae el slug del negocio a partir de un host.
 * - `tienda1.orbita.local`      → "tienda1"
 * - `tienda1.orbita.local:3001` → "tienda1"
 * - `orbita.local` (apex)       → null (no es una tienda; es la plataforma)
 * - `www.orbita.local`          → null (www no es un tenant)
 * - `localhost`                 → null
 */
export function slugFromHost(host: string | null | undefined): string | null {
  if (!host) return null
  const hostname = host.split(':')[0].toLowerCase() // saca el puerto

  // localhost puro no tiene tenant.
  if (hostname === 'localhost' || hostname === '127.0.0.1') return null

  // Debe terminar en el dominio raíz para ser un subdominio nuestro.
  if (!hostname.endsWith(`.${ROOT_DOMAIN}`) && hostname !== ROOT_DOMAIN) return null

  // Apex exacto → plataforma, sin tenant.
  if (hostname === ROOT_DOMAIN) return null

  let sub = hostname.slice(0, -(ROOT_DOMAIN.length + 1)) // quita ".orbita.local"
  if (!sub || sub === 'www') return null

  // "www.tienda.orbita.site" (habito de navegador al tipear/pegar el link) —
  // se saca el "www." de más antes de tomar el primer segmento. Sin esto,
  // devolvía "www" como si fuera el slug de la tienda.
  if (sub.startsWith('www.')) sub = sub.slice(4)
  if (!sub) return null

  // Solo tomamos el primer segmento (no soportamos subdominios anidados).
  return sub.split('.')[0]
}

/**
 * Slug del tenant actual, resuelto desde el host del navegador.
 * Devuelve null en el server (sin window) o en el apex.
 */
export function currentSlug(): string | null {
  if (typeof window === 'undefined') return null
  return slugFromHost(window.location.host)
}

/**
 * ¿Este host es el de la plataforma (orbita.site) y no el de un negocio?
 *
 * No alcanza con `slugFromHost(host) === null`: un negocio también vive en su
 * dominio propio (`midominiopropio.com`), que no se reconoce por el nombre, y
 * ahí `slugFromHost` devuelve null igual que en el apex. Por eso se pregunta al
 * revés: son de la plataforma el apex, su `www`, localhost y una IP (un negocio
 * nunca se sirve por IP). Cualquier otro nombre puede ser el de un negocio.
 */
export function esHostDePlataforma(host: string | null | undefined): boolean {
  if (!host) return false
  if (host.startsWith('[')) return true // una IPv6: [::1]:3001
  const hostname = host.split(':')[0].toLowerCase() // saca el puerto
  if (hostname === 'localhost' || hostname === ROOT_DOMAIN || hostname === `www.${ROOT_DOMAIN}`) return true
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)
}

/**
 * Canal de sesión de ESTA pestaña: 'panel' (dueño/member, o platform_admin)
 * vs 'customer' (cliente del storefront). Determina qué cookie de refresh
 * usar (ver bff.ts) para que loguearse como cliente en una pestaña no pise
 * la sesión de dueño abierta en otra.
 *
 * Mismo criterio que el passthrough de middleware.ts: `/panel` y `/admin`
 * son del dueño incluso bajo un subdominio de tienda; el resto de un
 * subdominio es storefront; sin slug (apex/localhost) siempre es panel — un
 * customer nunca existe sin negocio (ver auth.service.ts).
 */
export function authChannel(): 'panel' | 'customer' {
  if (typeof window === 'undefined') return 'panel'
  const { pathname } = window.location
  if (pathname === '/panel' || pathname.startsWith('/panel/') || pathname.startsWith('/admin')) return 'panel'
  return currentSlug() ? 'customer' : 'panel'
}

/**
 * URL absoluta hacia un path dentro del subdominio de un tenant, preservando
 * protocolo y puerto actuales. Se usa para el redirect del login de dueño
 * (apex → subdominio de su tienda), donde una URL relativa no alcanza porque
 * cambia el host.
 */
export function tenantUrl(slug: string, path = '/'): string {
  const proto = typeof window !== 'undefined' ? window.location.protocol : 'http:'
  const port = typeof window !== 'undefined' && window.location.port ? `:${window.location.port}` : ''
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return `${proto}//${slug}.${ROOT_DOMAIN}${port}${cleanPath}`
}

/**
 * ¿La sesión del apex viaja a los subdominios?
 *
 * La cookie de refresh se scopea a `.{ROOT_DOMAIN}` para poder compartirla
 * entre el apex y las tiendas. Eso funciona con un dominio real
 * (`.orbita.site`), pero en desarrollo, con ROOT_DOMAIN=localhost, no hay
 * dominio que compartir: la cookie queda atada al host y `tienda.localhost` no
 * la recibe. Quien redirija al panel después de crear una cuenta tiene que
 * preguntar esto antes, o manda al dueño recién registrado a un login.
 */
export function sesionViajaASubdominios(): boolean {
  return ROOT_DOMAIN !== 'localhost' && ROOT_DOMAIN.includes('.')
}

/**
 * URL absoluta hacia el apex (plataforma), preservando protocolo y puerto.
 * Se usa para redirigir al login de dueño cuando se pierde la sesión de panel.
 */
export function apexUrl(path = '/'): string {
  const proto = typeof window !== 'undefined' ? window.location.protocol : 'http:'
  const port = typeof window !== 'undefined' && window.location.port ? `:${window.location.port}` : ''
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return `${proto}//${ROOT_DOMAIN}${port}${cleanPath}`
}

/**
 * Lo mismo que apexUrl, pero sin cambiar de origen si la página ya es de la
 * plataforma. En producción orbita.site redirige a www.orbita.site: desde www,
 * pasar por el apex es un pedido de más en cada salto (0,4 s en un teléfono,
 * medidos el 28/12/2026 al abrir la app).
 */
export function urlEnLaPlataforma(path = '/'): string {
  if (typeof window === 'undefined' || !esHostDePlataforma(window.location.host)) return apexUrl(path)
  return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
}

/**
 * Ruta al panel admin de un negocio. Bajo el subdominio de la tienda —donde
 * vive el panel real— el slug ya está en el host, así que la URL no lo repite:
 * '/admin/ventas/dashboard'. Fuera del subdominio (apex/dev, acceso legacy
 * pendiente de limpieza, ver PENDIENTES.md) sí hace falta como segmento
 * explícito para poder identificar el negocio: '/admin/{negocioId}/ventas/dashboard'.
 */
export function adminPath(negocioId: string, moduloPadre: string, seccion: string): string {
  const base = currentSlug() ? '/admin' : `/admin/${negocioId}`
  return `${base}/${moduloPadre}/${seccion}`
}

/**
 * Base de las rutas del storefront según CÓMO se está accediendo:
 *  - Subdominio (`tienda1.orbita.local/...`) → '' (rutas relativas a la raíz,
 *    el middleware las reescribe a /tienda/[slug]/...).
 *  - Path legacy (`localhost/tienda/tienda1/...`) → '/tienda/{slug}'.
 * Así los links y redirects quedan bien en ambos modos de acceso.
 */
export function storefrontBase(slug: string): string {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/tienda/')) {
    return `/tienda/${slug}`
  }
  return ''
}
