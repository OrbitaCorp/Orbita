// La conversión de Google Ads del dueño de un sitio de Traslados: cuando alguien toca Llamar o WhatsApp, su página se lo
// avisa a Google, y así Google sabe qué anuncios traen contactos.
//
// Las mismas reglas que el píxel de Meta de una tienda (pixelTienda.ts): solo en el sitio del negocio, nunca en
// orbita.site, el panel, una vista previa ni con Do Not Track; "Solo necesarias" lo apaga; y si algo falla, no pasa nada.
//
// El script de Google se carga al entrar y no recién al tocar: es el que guarda de qué anuncio vino la persona.
import { EVENTO_CAMBIO, publicidadPermitida } from '@/lib/cookies/consentimiento'
import { esPreview } from '@/lib/storefront/previewBridge'

export type ConversionGoogle = { conversionId: string; label: string }

/** Se sabe si el sitio mide con Google: el aviso de cookies (BannerCookies.tsx) tiene que preguntar por publicidad. */
export const EVENTO_GOOGLE_ADS = 'orbita:google-ads'

const HOSTS_ORBITA = new Set(['orbita.site', 'www.orbita.site'])
const AVISADO = 'orbita_conv'

let conversion: ConversionGoogle | null = null
let iniciado = false
let escuchando = false

function entornoPermite(): boolean {
  if (typeof window === 'undefined') return false
  if (window.navigator.doNotTrack === '1') return false
  return !HOSTS_ORBITA.has(window.location.hostname.toLowerCase()) && !esPreview()
}

/** ¿Este sitio mide con Google? (sin mirar la elección del visitante). */
export function sitioConGoogleAds(): boolean {
  return !!conversion && entornoPermite()
}

// Google solo entiende el objeto `arguments`: con un array común no hace nada.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function gtag(..._args: unknown[]): void {
  const w = window as unknown as { dataLayer?: unknown[] }
  // eslint-disable-next-line prefer-rest-params
  ;(w.dataLayer ??= []).push(arguments)
}

const permisos = (si: boolean) => {
  const valor = si ? 'granted' : 'denied'
  // Solo se mide: nunca se arman públicos para perseguir a quien visitó la página.
  return { ad_storage: valor, ad_user_data: valor, ad_personalization: 'denied', analytics_storage: 'denied' }
}

function iniciar(): boolean {
  if (!sitioConGoogleAds() || !publicidadPermitida()) return false
  if (iniciado) return true
  iniciado = true
  gtag('consent', 'default', permisos(true))
  gtag('js', new Date())
  gtag('config', conversion!.conversionId)
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${conversion!.conversionId}`
  document.head.appendChild(s)
  return true
}

function alCambiarConsentimiento(): void {
  try {
    if (iniciado) gtag('consent', 'update', permisos(publicidadPermitida()))
    else iniciar()
  } catch {
    // Silencio deliberado.
  }
}

/** Cada página del sitio lo llama al montar. */
export function configurarGoogleAds(c: ConversionGoogle | null | undefined): void {
  try {
    if (typeof window === 'undefined') return
    const valida = c && /^AW-\d{6,15}$/.test(c.conversionId) && /^[\w-]{6,80}$/.test(c.label) ? c : null
    if (conversion?.conversionId === valida?.conversionId && conversion?.label === valida?.label) return
    // Ya arrancó con otra cuenta (en local, al pasar de un sitio a otro sin recargar): no se mezclan.
    conversion = iniciado ? null : valida
    window.dispatchEvent(new Event(EVENTO_GOOGLE_ADS))
    if (!escuchando) {
      escuchando = true
      window.addEventListener(EVENTO_CAMBIO, alCambiarConsentimiento)
    }
    iniciar()
  } catch {
    // idem
  }
}

/** Alguien tocó Llamar o WhatsApp. Una vez por visita: quien llama y además escribe es un solo interesado. */
export function avisarConversion(): void {
  try {
    if (!iniciar()) return
    try {
      if (sessionStorage.getItem(AVISADO)) return
      sessionStorage.setItem(AVISADO, '1')
    } catch {
      // Sin sessionStorage: se avisa igual.
    }
    gtag('event', 'conversion', { send_to: `${conversion!.conversionId}/${conversion!.label}`, transport_type: 'beacon' })
  } catch {
    // idem
  }
}

/** Solo para las pruebas. */
export function _reiniciarGoogleAds(): void {
  conversion = null
  iniciado = false
}
