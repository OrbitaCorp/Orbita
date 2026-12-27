// Si la ventana mide al menos `px`: para lo que cambia de lugar en un monitor ancho y no alcanza con CSS
// (una ficha que pasa de ventana a columna). En el servidor y en el primer dibujo, no.
import { useSyncExternalStore } from 'react'

export function useAnchoDesde(px: number): boolean {
  const consulta = `(min-width: ${px}px)`
  return useSyncExternalStore(
    avisar => {
      const m = window.matchMedia(consulta)
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => window.matchMedia(consulta).matches,
    () => false,
  )
}
