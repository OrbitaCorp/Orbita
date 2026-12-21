// Píxel de Meta PROPIO de cada tienda (paquete Avanzado, panel → Difusión → Anuncios). El dueño pega el número de su
// píxel y su tienda le cuenta a Meta las visitas, los productos vistos, lo que se agrega al carrito, quién empieza a
// comprar y cada compra: así sus anuncios de Instagram y Facebook se muestran a gente parecida a sus compradores.
//
// Dónde corre y dónde NO:
//  - Solo en la tienda de ese dueño (subdominio o dominio propio): el número llega en la config pública de la tienda
//    (`business.metaPixelId`, la API lo manda solo con Avanzado y nunca en la demo) y _app.tsx lo pasa acá.
//  - Nunca en orbita.site (ahí corre el píxel de Órbita, lib/analytics/metaPixel.ts: los dos no se mezclan), ni en el
//    panel, ni en la vista previa de Apariencia (esPreview), ni con Do Not Track.
//  - Se apaga si el comprador elige "Solo necesarias" en el aviso de cookies de la tienda (campo `publicidad`).
//
// La compra también la avisa el servidor (API de Conversiones, apps/api/src/meta-pixel): los dos usan el mismo
// `eventID` (`compra-<id del pedido>`) y Meta la cuenta una sola vez. Para eso el checkout manda las cookies del
// píxel (datosParaElCheckout).
//
// Como toda la analítica: NUNCA rompe nada. Todo va en try/catch.

import { esPreview } from '@/lib/storefront/previewBridge'
import { EVENTO_CAMBIO, publicidadPermitida } from '@/lib/cookies/consentimiento'

/** Avisa que se supo si la tienda tiene píxel (el aviso de cookies muestra o no la fila "Publicidad"). */
export const EVENTO_PIXEL_TIENDA = 'orbita:pixel-tienda'

export type EventoTienda = 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase'
export type DatosEvento = {
  content_ids?: string[]
  content_type?: 'product'
  content_name?: string
  contents?: { id: string; quantity: number; item_price?: number }[]
  value?: number
  currency?: 'ARS'
  num_items?: number
}

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue: unknown[][]
  push: Fbq
  loaded: boolean
  version: string
}

const HOSTS_ORBITA = new Set(['orbita.site', 'www.orbita.site'])

// undefined = todavía no se sabe (la config no llegó); null = esta tienda no tiene píxel.
let pixel: string | null | undefined
let iniciado = false
let revocado = false
let escuchando = false
// Lo que pasó antes de saber si hay píxel (una visita, un producto visto): se manda apenas se sepa.
let pendientes: (() => void)[] = []

function fbq(): Fbq | undefined {
  return (window as unknown as { fbq?: Fbq }).fbq
}

/** Lo que no depende de la tienda: el navegador, el sitio y la vista previa. */
function entornoPermite(): boolean {
  if (typeof window === 'undefined') return false
  if (window.navigator.doNotTrack === '1') return false
  if (HOSTS_ORBITA.has(window.location.hostname.toLowerCase())) return false
  return !esPreview()
}

/** ¿La tienda tiene píxel y este visitante deja usarlo? */
export function pixelTiendaActivo(): boolean {
  return !!pixel && entornoPermite() && publicidadPermitida()
}

/** ¿Esta tienda tiene píxel? (sin mirar la elección del visitante: es lo que decide si el aviso de cookies pregunta). */
export function tiendaConPixel(): boolean {
  return !!pixel && entornoPermite()
}

function cargar(): void {
  const w = window as unknown as { fbq?: Fbq; _fbq?: Fbq }
  if (w.fbq) return
  // El mismo stub que trae el snippet oficial de Meta, pero desde el bundle (sin script inline, por la CSP).
  const f = function (...args: unknown[]) {
    if (f.callMethod) f.callMethod(...args)
    else f.queue.push(args)
  } as Fbq
  f.push = f
  f.loaded = true
  f.version = '2.0'
  f.queue = []
  w.fbq = f
  if (!w._fbq) w._fbq = f
  const s = document.createElement('script')
  s.async = true
  s.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(s)
}

function iniciar(): boolean {
  if (iniciado) return !revocado
  if (!pixel || !pixelTiendaActivo()) return false
  cargar()
  // Sin la captura automática de Meta (clics y datos de la página): solo salen los eventos de este archivo.
  fbq()!('set', 'autoConfig', false, pixel)
  fbq()!('init', pixel)
  iniciado = true
  return true
}

function alCambiarConsentimiento(): void {
  try {
    if (!pixel) return
    const permitido = publicidadPermitida()
    if (!iniciado) {
      if (permitido && iniciar()) fbq()!('trackSingle', pixel, 'PageView')
      return
    }
    if (permitido === !revocado) return
    revocado = !permitido
    fbq()?.('consent', permitido ? 'grant' : 'revoke')
  } catch {
    // Silencio deliberado.
  }
}

/** _app.tsx: el píxel de la tienda en la que está (null = no tiene, o no es una tienda). */
export function configurarPixelTienda(id: string | null): void {
  try {
    if (typeof window === 'undefined' || pixel === id) return
    // Ya arrancó con otro píxel (en local, al pasar de una tienda a otra sin recargar): no se mezclan.
    if (iniciado && id !== pixel) {
      pixel = null
      pendientes = []
      return
    }
    pixel = id && /^\d{10,20}$/.test(id) ? id : null
    window.dispatchEvent(new CustomEvent(EVENTO_PIXEL_TIENDA, { detail: { conPixel: tiendaConPixel() } }))
    if (!escuchando) {
      escuchando = true
      window.addEventListener(EVENTO_CAMBIO, alCambiarConsentimiento)
    }
    const cola = pendientes
    pendientes = []
    if (pixel) cola.forEach(f => f())
  } catch {
    // idem
  }
}

function cuandoSeSepa(f: () => void): void {
  if (pixel === undefined) {
    if (pendientes.length < 20) pendientes.push(f)
    return
  }
  if (pixel) f()
}

/** Una página vista de la tienda: _app.tsx lo llama al entrar y en cada navegación. */
export function tiendaPageView(): void {
  try {
    if (!entornoPermite()) return
    cuandoSeSepa(() => {
      if (iniciar()) fbq()!('trackSingle', pixel, 'PageView')
    })
  } catch {
    // idem
  }
}

/** Un evento de compra (o camino a la compra). `eventId` evita que Meta cuente dos veces lo que también avisa el servidor. */
export function tiendaEvento(evento: EventoTienda, datos: DatosEvento, eventId?: string): void {
  try {
    if (!entornoPermite()) return
    cuandoSeSepa(() => {
      if (!iniciar()) return
      fbq()!('trackSingle', pixel, evento, { currency: 'ARS', ...datos }, eventId ? { eventID: eventId } : undefined)
    })
  } catch {
    // idem
  }
}

function cookie(nombre: string): string | undefined {
  const m = document.cookie.match(new RegExp(`(?:^|; )${nombre}=([^;]*)`))
  return m ? decodeURIComponent(m[1]) : undefined
}

/**
 * Lo que el checkout le pasa a la API para que el servidor avise la compra a Meta: las cookies del píxel y la página,
 * y si el comprador deja usar publicidad. undefined si la tienda no tiene píxel (no se manda nada).
 */
export function datosParaElCheckout(): { publicidad: boolean; fbp?: string; fbc?: string; url?: string } | undefined {
  try {
    if (!tiendaConPixel()) return undefined
    if (!publicidadPermitida()) return { publicidad: false }
    return { publicidad: true, fbp: cookie('_fbp'), fbc: cookie('_fbc'), url: window.location.href.split('#')[0].slice(0, 1000) }
  } catch {
    return undefined
  }
}

/** El mismo id que usa el servidor (apps/api/src/meta-pixel/meta-pixel.util.ts → eventIdDeCompra). */
export const eventIdDeCompra = (pedidoId: string) => `compra-${pedidoId}`

/** Solo para las pruebas. */
export function _reiniciarPixelTienda(): void {
  pixel = undefined
  iniciado = false
  revocado = false
  pendientes = []
}
