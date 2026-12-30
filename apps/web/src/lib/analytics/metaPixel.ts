// Píxel de Meta de orbita.site: mide qué trae cada anuncio de Instagram/Facebook
// (visitas, quién termina "Tu cuenta", quién sale a pagar y quién completa el
// alta) para que Meta optimice las campañas hacia gente que se registra.
//
// Dónde corre y dónde NO:
//  - Solo en el dominio de producción de la plataforma (orbita.site / www) y
//    solo en la landing, la demo y el alta (RUTAS_CON_PIXEL). Nunca en el panel,
//    en el superadmin ni en las tiendas de los clientes: los compradores de una
//    tienda no son público de los anuncios de Órbita, y medirlos sería meterse
//    con datos de otro negocio.
//  - Ni en dev ni en staging (otro dominio), así las pruebas no ensucian las
//    métricas del píxel real.
//
// Consentimiento: corre sin esperar a que el visitante acepte (decisión de
// producto, 2026-12-11) y se apaga si elige "Solo necesarias" en el aviso de
// cookies (lib/cookies/consentimiento.ts, campo `publicidad`). Si cambia de
// idea después, se le avisa a Meta con fbq('consent', 'revoke' | 'grant').
// Respeta Do Not Track, igual que wizardTracker.ts.
//
// CSP: no hay script inline (el stub de fbq vive en el bundle) y fbevents.js
// sale de connect.facebook.net, que ya está en script-src (lib/csp.ts).
//
// Como toda la analítica del alta: NUNCA rompe nada. Todo va en try/catch.

import { EVENTO_CAMBIO, publicidadPermitida } from '@/lib/cookies/consentimiento'

// Píxel web "Órbita web" del Administrador de eventos de Meta. Ojo: NO es el ID de
// la app de Meta (1634368494718041, WhatsApp), que aparece en la misma lista como
// "Orbita" pero no recibe eventos de la web. No es un
// secreto: viaja en cada request del píxel. Se puede pisar por env.
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || '1148642221498820'

const HOSTS_PRODUCCION = new Set(['orbita.site', 'www.orbita.site'])

const RUTAS_EXACTAS = new Set(['/', '/nosotros', '/planes', '/traslados', '/tiendas', '/demo', '/turnos-demo', '/alquileres-demo', '/gimnasio-demo'])
const PREFIJOS = ['/onboarding/']

/** Eventos estándar de Meta que usa Órbita. */
export type EventoPixel = 'Lead' | 'InitiateCheckout' | 'CompleteRegistration' | 'Contact'

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue: unknown[][]
  push: Fbq
  loaded: boolean
  version: string
}

declare global {
  interface Window {
    fbq?: Fbq
    _fbq?: Fbq
  }
}

let iniciado = false
let revocado = false
let escuchando = false

export function rutaConPixel(pathname: string): boolean {
  return RUTAS_EXACTAS.has(pathname) || PREFIJOS.some(p => pathname.startsWith(p))
}

function hostConPixel(): boolean {
  return HOSTS_PRODUCCION.has(window.location.hostname.toLowerCase())
}

function habilitado(): boolean {
  if (typeof window === 'undefined' || !META_PIXEL_ID) return false
  if (window.navigator.doNotTrack === '1') return false
  return hostConPixel() && rutaConPixel(window.location.pathname)
}

function cargar(): void {
  if (window.fbq) return
  // El mismo stub que trae el snippet oficial de Meta, pero desde el bundle:
  // encola las llamadas hasta que fbevents.js termina de cargar.
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args)
    else fbq.queue.push(args)
  } as Fbq
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  fbq.queue = []
  window.fbq = fbq
  if (!window._fbq) window._fbq = fbq

  const s = document.createElement('script')
  s.async = true
  s.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(s)
}

/**
 * Arranca el píxel (una sola vez) y cuenta la página actual. Llamarlo en cada
 * cambio de ruta: si la ruta nueva no lleva píxel, no hace nada.
 */
export function pixelPageView(): void {
  try {
    if (!habilitado()) return
    if (!escuchando) {
      escuchando = true
      window.addEventListener(EVENTO_CAMBIO, alCambiarConsentimiento)
    }
    if (!iniciado) {
      if (!publicidadPermitida()) return
      cargar()
      // Sin la captura automática de Meta (clics en botones y datos de la página):
      // solo salen los eventos de este archivo, como promete la Política de cookies.
      window.fbq!('set', 'autoConfig', false, META_PIXEL_ID)
      window.fbq!('init', META_PIXEL_ID)
      iniciado = true
    }
    if (revocado) return
    window.fbq!('track', 'PageView')
  } catch {
    // Silencio deliberado.
  }
}

/**
 * Evento de conversión. `eventId` sirve para que Meta no lo cuente dos veces
 * si algún día se manda también desde el servidor (API de conversiones).
 */
export function pixelEvento(evento: EventoPixel, eventId?: string): void {
  try {
    if (!habilitado()) return
    if (!iniciado) pixelPageView()
    if (!iniciado || revocado) return
    window.fbq!('track', evento, {}, eventId ? { eventID: eventId } : undefined)
  } catch {
    // idem
  }
}

function alCambiarConsentimiento(): void {
  try {
    const permitido = publicidadPermitida()
    // Había elegido "Solo necesarias" antes de que el píxel arrancara y ahora
    // lo habilita: arranca recién acá, con la página en la que está.
    if (!iniciado) {
      if (permitido) pixelPageView()
      return
    }
    if (permitido === !revocado) return
    revocado = !permitido
    window.fbq?.('consent', permitido ? 'grant' : 'revoke')
  } catch {
    // idem
  }
}
