// Volver a la pantalla del panel que se había abierto (pedido de Mateo, 24/12/2026): quien abre un link directo sin sesión
// (el de Apariencia que manda Orbi por WhatsApp, el de un aviso por email) pasa por el login y cae en ESA pantalla, no en el
// inicio. El login vive en otro host, así que la pantalla viaja en su URL: /login?ir=<ruta>&de=<negocio>.
//
// Nunca lleva a otro sitio: solo se aceptan rutas del panel, y se abren en el subdominio del negocio al que se ENTRÓ. Si es
// otro que el del link (la cuenta tiene varios espacios, o entró con otra), va al inicio de su panel, como siempre.
import { apexUrl, currentSlug } from '@/lib/tenant'
import { rutaInterna } from './rutaInterna'

export interface Vuelta {
  ruta: string
  slug: string
}

/** El inicio del panel no hace falta recordarlo: es a donde lleva el login. */
const INICIO = /^\/(panel|admin|admin\/ventas\/dashboard)\/?$/

export function leerVuelta(ir: unknown, de: unknown): Vuelta | null {
  const ruta = rutaInterna(ir)
  if (!/^\/(admin|panel)([/?#]|$)/.test(ruta) || INICIO.test(ruta)) return null
  return typeof de === 'string' && /^[a-z0-9-]{1,63}$/.test(de) ? { ruta, slug: de } : null
}

const enLaUrl = (search: string): Vuelta | null => {
  const q = new URLSearchParams(search)
  return leerVuelta(q.get('ir'), q.get('de'))
}

let cerroSesion = false
/** Cerró sesión a propósito: al volver a entrar arranca de cero, no en la pantalla donde estaba. */
export const marcarCierreDeSesion = (): void => {
  cerroSesion = true
}

/** El login del panel, con la pantalla actual para volver. */
export function urlDelLoginDelPanel(): string {
  const { pathname, search, hash } = window.location
  const vuelta = cerroSesion ? null : leerVuelta(`${pathname}${search}${hash}`, currentSlug())
  return apexUrl(vuelta ? `/login?${new URLSearchParams({ ir: vuelta.ruta, de: vuelta.slug })}` : '/login')
}

/** La vuelta que trae el login en su URL. */
export const vueltaDelLogin = (): Vuelta | null => enLaUrl(window.location.search)

// Con Google se sale del sitio y se vuelve a /auth/google/callback, en el mismo host y la misma pestaña: ahí espera.
const CLAVE = 'orbita:volver-al-panel'
export function guardarVuelta(v: Vuelta | null): void {
  try {
    if (v) sessionStorage.setItem(CLAVE, JSON.stringify(v))
    else sessionStorage.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento se entra al inicio del panel.
  }
}
export function tomarVuelta(): Vuelta | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Partial<Vuelta> | null
    sessionStorage.removeItem(CLAVE)
    return leerVuelta(v?.ruta, v?.slug)
  } catch {
    return null
  }
}
