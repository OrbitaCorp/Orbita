// Dónde vive el sitio de Gimnasio y cómo se arman sus links.
//
// El armazón del sitio (Sitio.tsx: cabecera, pie, botón fijo del celular) sirve
// a dos lugares:
// - la demo: /gimnasio-demo/negocio, /reserva y /mis-clases, con el rubro en ?rubro=;
// - el sitio de un negocio real: /tienda/<slug>, /tienda/<slug>/reserva y el
//   enlace personal /tienda/<slug>/mi-clase/<token> (en <slug>.orbita.site el
//   middleware reescribe /, /reserva y /mi-clase a esas rutas, como con la
//   tienda: ahí los links van sin /tienda/<slug>, para que la barra de
//   direcciones muestre lo mismo que se compartiría).
//
// El armazón le pide al contexto su `ruta`. Sin proveedor es la demo: así
// /gimnasio-demo no cambia. El sitio real monta <SitioProvider> con lo suyo
// (SitioReal.tsx).
import { createContext, createElement, useContext, type ReactElement, type ReactNode } from 'react'

/** 'mi-clase' es el enlace personal de un lugar (MiClase.tsx): no está en el menú, no marca ningún link como actual. */
export type PaginaSitio = 'inicio' | 'reserva' | 'mis-clases' | 'mi-clase'

export type Ruta = (p: PaginaSitio, rubro: string, q?: Record<string, string>, hash?: string) => string

const RUTAS_DEMO: Record<PaginaSitio, string> = { inicio: '/gimnasio-demo/negocio', reserva: '/gimnasio-demo/reserva', 'mis-clases': '/gimnasio-demo/mis-clases', 'mi-clase': '/gimnasio-demo/mis-clases' }

/** Link a una página de la demo, conservando el rubro. */
export const rutaDemo: Ruta = (p, rubro, q = {}, hash = '') => {
  const s = new URLSearchParams({ rubro, ...q }).toString()
  return `${RUTAS_DEMO[p]}?${s}${hash}`
}

/**
 * Los links del sitio de un negocio real. El rubro no viaja: es el del negocio.
 * "Mis clases" todavía no existe ahí (llega con la sesión del alumno): ese
 * destino cae en la portada. `base` es '' en el subdominio del negocio
 * (storefrontBase) y /tienda/<slug> si se entró por el camino largo (el panel,
 * localhost): por defecto, el largo, que anda en los dos.
 */
export function rutaDelNegocio(slug: string, base = `/tienda/${encodeURIComponent(slug)}`): Ruta {
  return (p, _rubro, q = {}, hash = '') => {
    const s = new URLSearchParams(q).toString()
    return `${p === 'reserva' ? `${base}/reserva` : base || '/'}${s ? `?${s}` : ''}${hash}`
  }
}

/**
 * El enlace personal de un lugar: el mismo de los emails. El de un lugar en la lista de espera lleva ?espera=1
 * (así la página lo busca primero ahí); sin eso también lo encuentra.
 */
export function miClaseDelNegocio(slug: string, base = `/tienda/${encodeURIComponent(slug)}`): (token: string, o?: { espera?: boolean }) => string {
  return (token, o = {}) => `${base}/mi-clase/${encodeURIComponent(token)}${o.espera ? '?espera=1' : ''}`
}

export interface ContextoSitio {
  /** true en el sitio de un negocio real: reserva contra la API y no muestra nada de la demo. */
  real: boolean
  ruta: Ruta
  /** Solo en el sitio real: el enlace personal de un lugar reservado (la demo no tiene). */
  miClase?: (token: string, o?: { espera?: boolean }) => string
}

const DEMO: ContextoSitio = { real: false, ruta: rutaDemo }

const Contexto = createContext<ContextoSitio>(DEMO)

export function SitioProvider({ valor, children }: { valor: ContextoSitio; children: ReactNode }): ReactElement {
  return createElement(Contexto.Provider, { value: valor }, children)
}

export const useSitio = (): ContextoSitio => useContext(Contexto)
