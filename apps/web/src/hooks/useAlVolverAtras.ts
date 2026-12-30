// Quien toca «Atrás» después de que lo mandamos a otra página vuelve a esta tal como quedó: el navegador la guarda viva,
// con el «Ingresando…» puesto y todo bloqueado. Acá se apaga lo que había quedado prendido.
import { useEffect, useRef } from 'react'

export function useAlVolverAtras(alVolver: () => void) {
  const actual = useRef(alVolver)
  useEffect(() => { actual.current = alVolver })
  useEffect(() => {
    const volvio = (e: PageTransitionEvent) => { if (e.persisted) actual.current() }
    window.addEventListener('pageshow', volvio)
    return () => window.removeEventListener('pageshow', volvio)
  }, [])
}
