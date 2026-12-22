// ─── Avisos de la web a la app ──────────────────────────────────────────────
//
// Dentro de la app (apps/mobile), la página puede mandarle avisos al armazón
// nativo con `window.ReactNativeWebView.postMessage`. Son pocos y opcionales:
// si no llegan, la app igual funciona (decide sola con la carga de la página y
// un tope de tiempo). Fuera de la app, `avisarALaApp` no hace nada.
//
// El formato lo lee apps/mobile/src/puente/mensajes.ts. Si se suma un aviso
// acá, se suma allá; la app ignora los que no conoce, así que una web más
// nueva que la app instalada no rompe nada.

export type AvisoALaApp =
  // La pantalla de entrada (/app) ya sabe qué hay: el formulario para entrar,
  // o una sesión viva y se está yendo al panel.
  | { tipo: 'entrada'; estado: 'formulario' | 'redirigiendo' }
  // Las notificaciones del teléfono (lib/app/telefono.ts): pedir cómo están,
  // pedir el permiso del sistema, o abrir los ajustes del teléfono si se negó.
  | { tipo: 'notificaciones'; accion: 'estado' | 'pedir' | 'ajustes' }
  // De quién es la sesión (lib/app/cuenta.ts): del equipo de Órbita o de un
  // negocio. Con una del equipo, la app pide la huella, la cara o el patrón del
  // teléfono antes de mostrar nada. `recien`: acaba de entrar con su contraseña
  // (solo lo dice la entrada de la app), y entonces no se le pide además.
  | { tipo: 'cuenta'; de: 'equipo' | 'negocio'; recien?: boolean }

/**
 * Lo que la app le cuenta a la página de las notificaciones del teléfono. Llega
 * por `window.__orbitaApp.recibir` (el guion de la app, apps/mobile/src/puente/guion.ts),
 * que lo deja en `window.__orbitaApp.notificaciones` y lo avisa con el evento
 * `orbitaapp:notificaciones`.
 */
export interface EstadoDelTelefono {
  /** Esta app puede recibir notificaciones (una versión vieja, o sin configurar, no). */
  disponible: boolean
  permiso: 'concedido' | 'denegado' | 'sin-preguntar'
  /** Si el sistema todavía puede mostrar su pedido de permiso; si no, solo queda ir a los ajustes. */
  puedePreguntar: boolean
  /** El token de Expo de este teléfono, cuando hay permiso. */
  token: string | null
}

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (datos: string) => void }
    __orbitaApp?: { puente?: number; version?: string; plataforma?: string; notificaciones?: EstadoDelTelefono }
  }
}

/** Versión del formato de avisos. Sube solo si un cambio deja de ser compatible. */
export const VERSION_DEL_PUENTE = 1

export function avisarALaApp(aviso: AvisoALaApp): void {
  if (typeof window === 'undefined') return
  try {
    window.ReactNativeWebView?.postMessage(JSON.stringify({ orbita: VERSION_DEL_PUENTE, ...aviso }))
  } catch {
    // Un aviso que no sale no puede romper la pantalla: la app tiene su propio tope de tiempo.
  }
}
