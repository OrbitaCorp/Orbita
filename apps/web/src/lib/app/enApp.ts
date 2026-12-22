// ─── ¿Esta página se está viendo dentro de la app de Órbita? ────────────────
//
// La app de iOS y Android (apps/mobile) es un armazón nativo que muestra este
// mismo panel web adentro. Para que la web lo sepa, la app agrega al final del
// User-Agent `OrbitaApp/<versión> (<plataforma>)`, por ejemplo:
//
//   Mozilla/5.0 (iPhone; …) AppleWebKit/605.1.15 (KHTML, like Gecko) OrbitaApp/1.0.0 (ios)
//
// Se eligió el User-Agent y no una variable global inyectada porque viaja
// desde el primer byte del primer pedido: sirve en el servidor (middleware,
// getServerSideProps) y en el cliente antes de que corra ningún script. La
// global que inyecta la app (`window.ReactNativeWebView`) en Android llega un
// instante después del arranque de la página, así que no se puede usar para
// decidir qué dibujar.
//
// Para qué se usa: las tiendas de apps (App Store y Google Play) no permiten
// vender ni cobrar un servicio digital adentro de una app por fuera de su
// propio sistema de pagos. Por eso, dentro de la app no se ofrece contratar el
// plan, el paquete Avanzado ni comprar un dominio; ver Suscripcion.tsx y
// Dominios.tsx. El contrato completo entre la web y la app está en
// apps/mobile/README.md.

import { useSyncExternalStore } from 'react'

export const MARCA_APP = 'OrbitaApp'

const PATRON = /\bOrbitaApp\/(\d+(?:\.\d+){0,3})(?:\s*\((ios|android)\))?/i

export interface DatosDeApp {
  version: string
  plataforma: 'ios' | 'android' | null
}

/** Los datos de la app a partir de un User-Agent, o null si no es la app. Sirve en el servidor y en tests. */
export function appDesdeUserAgent(userAgent: string | null | undefined): DatosDeApp | null {
  if (!userAgent) return null
  const m = PATRON.exec(userAgent)
  if (!m) return null
  const plataforma = m[2]?.toLowerCase()
  return { version: m[1], plataforma: plataforma === 'ios' || plataforma === 'android' ? plataforma : null }
}

/** Los datos de la app en el navegador actual. En el servidor devuelve null. */
export function datosDeApp(): DatosDeApp | null {
  if (typeof navigator === 'undefined') return null
  return appDesdeUserAgent(navigator.userAgent)
}

/** true si la página corre dentro de la app. En el servidor devuelve false. */
export function enApp(): boolean {
  return datosDeApp() !== null
}

const sinCambios = () => () => {}
const userAgentDelNavegador = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)
const userAgentEnElServidor = () => ''

/**
 * Los datos de la app, para usar al dibujar. En el servidor y en la
 * hidratación vale null (el HTML estático no sabe quién lo va a abrir) y pasa
 * al valor real apenas React termina de hidratar, sin aviso de diferencia
 * entre servidor y cliente.
 */
export function useDatosDeApp(): DatosDeApp | null {
  // El User-Agent es un string: sirve de foto estable para useSyncExternalStore
  // (un objeto nuevo en cada lectura lo haría redibujar sin fin).
  const userAgent = useSyncExternalStore(sinCambios, userAgentDelNavegador, userAgentEnElServidor)
  return appDesdeUserAgent(userAgent)
}

/** Lo mismo que enApp(), para usar al dibujar. Ver useDatosDeApp. */
export function useEnApp(): boolean {
  return useDatosDeApp() !== null
}
