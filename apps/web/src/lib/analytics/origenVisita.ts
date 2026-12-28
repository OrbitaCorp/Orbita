// De dónde llegó la visita a orbita.site: anuncio de Instagram, Google, link de WhatsApp, directo… Se manda UNA vez
// por pestaña como evento `landing_view` de la analítica del alta (wizardTracker.ts) y el Superadmin → Wizard lo
// cruza con el embudo: cuánta gente trajo cada origen y cuántos terminaron el alta (pedido de Mateo, 14/12/2026).
//
// No es otro píxel: es la misma tabla anónima del wizard (dos ids al azar, sin nombre ni mail). Va solo en las
// páginas donde corre el píxel de Meta (rutaConPixel) y se apaga con "Solo necesarias" en el aviso de cookies y con
// Do Not Track, igual que el resto.
//
// Del sitio anterior se manda solo una palabra (instagram, google, otro…), no la dirección: la API redacta los
// dominios del `meta` y además no hace falta más. La categoría final la decide la API (wizard-analytics/origen.ts).
//
// Las mismas señales quedan en la pestaña y viajan con el alta (startPendingCheckout, en lib/api.ts): así el aviso que
// le llega al equipo dice de dónde vino ese negocio. Con «Solo necesarias» no van, aunque se haya elegido después, y con
// Do Not Track tampoco.

import { estadisticasPermitidas } from '@/lib/cookies/consentimiento'
import { rutaConPixel } from './metaPixel'
import { flush, track } from './wizardTracker'

/** Las señales de la visita ya contada. */
const CLAVE_VISITA = 'orbita_visita_contada'

export type Sitio = 'instagram' | 'facebook' | 'google' | 'whatsapp' | 'orbita' | 'otro'

/** El sitio anterior, como palabra. '' si no hay (se escribió la dirección, o el navegador no lo dice). */
export function sitioDe(referrer: string): Sitio | '' {
  if (!referrer) return ''
  let host: string
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return ''
  }
  if (/(^|\.)instagram\.com$/.test(host)) return 'instagram'
  if (/(^|\.)(facebook|fb|messenger)\.com$/.test(host)) return 'facebook'
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return 'google'
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return 'whatsapp'
  if (/(^|\.)orbita\.(site|local)$/.test(host) || host === 'localhost') return 'orbita'
  return 'otro'
}

/** La app donde se abrió el link (el navegador interno de Instagram o de Facebook se delata en el user agent). */
export function appDe(userAgent: string): 'instagram' | 'facebook' | '' {
  if (/Instagram/i.test(userAgent)) return 'instagram'
  if (/FBAN|FBAV|FB_IAB/i.test(userAgent)) return 'facebook'
  return ''
}

export type Senales = Record<string, string | boolean>

/** Las señales que viajan en el `meta` del evento. Solo lo que haya: sin claves vacías. */
export function senalesDeOrigen(href: string, referrer: string, userAgent: string): Senales {
  const url = new URL(href)
  const q = url.searchParams
  const corto = (v: string | null) => (v ?? '').trim().slice(0, 40)
  const senales: Senales = {}
  const utmSource = corto(q.get('utm_source'))
  const utmMedium = corto(q.get('utm_medium'))
  const utmCampaign = corto(q.get('utm_campaign'))
  if (utmSource) senales.utmSource = utmSource
  if (utmMedium) senales.utmMedium = utmMedium
  if (utmCampaign) senales.utmCampaign = utmCampaign
  if (q.has('fbclid')) senales.fbclid = true
  if (q.has('gclid')) senales.gclid = true
  const ref = sitioDe(referrer)
  if (ref) senales.ref = ref
  const app = appDe(userAgent)
  if (app) senales.app = app
  senales.pagina = url.pathname.slice(0, 40)
  return senales
}

/** Cuenta la visita (una vez por pestaña). Llamarlo al entrar y en cada cambio de ruta: él decide. */
export function registrarVisitaWeb(): void {
  try {
    if (typeof window === 'undefined') return
    if (!rutaConPixel(window.location.pathname)) return
    if (!estadisticasPermitidas()) return
    if (window.sessionStorage.getItem(CLAVE_VISITA)) return
    const senales = senalesDeOrigen(window.location.href, document.referrer, window.navigator.userAgent)
    window.sessionStorage.setItem(CLAVE_VISITA, JSON.stringify(senales))
    track('landing_view', { meta: senales })
    flush()
  } catch {
    // Como toda la analítica: nunca rompe la página.
  }
}

/** De dónde llegó esta visita, para mandarlo con el alta. undefined si pidió que no se la siga o si no se sabe. */
export function origenDeLaVisita(): Senales | undefined {
  try {
    if (typeof window === 'undefined' || window.navigator.doNotTrack === '1' || !estadisticasPermitidas()) return undefined
    const guardado: unknown = JSON.parse(window.sessionStorage.getItem(CLAVE_VISITA) ?? 'null')
    return guardado && typeof guardado === 'object' ? (guardado as Senales) : undefined
  } catch {
    // Nunca frena un alta.
    return undefined
  }
}
