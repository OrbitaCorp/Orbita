import { useCallback, useEffect, useState } from 'react'

/** Algo que se le pide a la API al entrar a una pantalla y no se guarda para usar sin internet. */
export function useTraer<T>(pedir: () => Promise<T>, clave = ''): { datos: T | null; error: string | null; recargar: () => void } {
  const [vuelta, setVuelta] = useState(0)
  const [r, setR] = useState<{ de: string; datos: T | null; error: string | null }>({ de: '', datos: null, error: null })
  const de = `${clave}:${vuelta}`
  useEffect(() => {
    let vigente = true
    pedir().then(datos => { if (vigente) setR({ de, datos, error: null }) }, (e: Error) => { if (vigente) setR(a => ({ de, datos: a.datos, error: e.message || 'No pudimos traerlo.' })) })
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se vuelve a pedir cuando cambia la clave, no la función
  }, [de])
  return { datos: r.datos, error: r.de === de ? r.error : null, recargar: useCallback(() => setVuelta(v => v + 1), []) }
}
