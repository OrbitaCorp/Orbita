// Los datos de una página del sitio llegan del servidor. Si la API tardó de más, se piden desde el navegador con esto.
import { useEffect, useState } from 'react'
import { Loader } from '@/design-system/components/Loader'
import { useTraductor } from './IdiomaDelSitio'

/** `cargar` devuelve null cuando no hay nada que mostrar y ya mandó a otra dirección. `clave` cambia con la página. */
export function useCargaDelSitio<T>(delServidor: T | null, clave: string, cargar: () => Promise<T | null>) {
  const [propio, setPropio] = useState<{ clave: string; datos: T } | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const hayDatos = !!delServidor

  useEffect(() => {
    if (hayDatos || !clave) return
    let cancelado = false
    cargar()
      .then((datos) => { if (!cancelado && datos) setPropio({ clave, datos }) })
      .catch(() => { if (!cancelado) setFallo(true) })
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cargar` es otra función en cada render; la identifica `clave`
  }, [hayDatos, clave, intento])

  return {
    datos: delServidor ?? (propio?.clave === clave ? propio.datos : null),
    fallo,
    reintentar: () => { setFallo(false); setIntento((n) => n + 1) },
  }
}

export function SinDatos({ fallo, reintentar }: { fallo: boolean; reintentar: () => void }) {
  const { t } = useTraductor()
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
      {fallo ? (
        <div>
          <p style={{ margin: '0 0 14px', fontSize: 17 }}>{t('No pudimos cargar esta página.')}</p>
          <button type="button" onClick={reintentar} style={{ minHeight: 48, padding: '0 20px', borderRadius: 12, border: '1px solid currentColor', background: 'none', color: 'inherit', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>
            {t('Probar de nuevo')}
          </button>
        </div>
      ) : <Loader />}
    </div>
  )
}
