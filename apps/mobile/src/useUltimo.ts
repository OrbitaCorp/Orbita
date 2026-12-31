import { useEffect, useRef } from 'react'

/** El último valor de algo, para leerlo desde funciones que no se vuelven a crear. */
export function useUltimo<T>(valor: T) {
  const ref = useRef(valor)
  useEffect(() => {
    ref.current = valor
  }, [valor])
  return ref
}
