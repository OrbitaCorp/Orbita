// Si la pantalla cumple una consulta de ancho. En el servidor, no: primero se arma lo del celular, que es por donde entra casi todo el mundo.
import { useCallback, useSyncExternalStore } from 'react'

export function useAncho(consulta: string) {
    const suscribir = useCallback((f: () => void) => { const m = window.matchMedia(consulta); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [consulta])
    return useSyncExternalStore(suscribir, () => window.matchMedia(consulta).matches, () => false)
}
