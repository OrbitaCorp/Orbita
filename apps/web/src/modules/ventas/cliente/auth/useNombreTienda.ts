import { useEffect, useState } from 'react'
import { getStorefrontConfig, toTiendaConfig } from '@/lib/storefront/api'

/**
 * Nombre real de la tienda para las pantallas de auth de clientes: usa el valor
 * resuelto por SSR (`__storeMeta.nombre`) y, si faltara, consulta el config
 * público por `slug` para nunca caer al nombre del mock.
 */
export function useNombreTienda(slug: string, nombreSSR?: string | null): string {
  const [nombre, setNombre] = useState(nombreSSR ?? '')
  useEffect(() => {
    if (nombreSSR) { setNombre(nombreSSR); return }
    if (!slug) return
    let cancelado = false
    getStorefrontConfig(slug)
      .then(cfg => { if (!cancelado) setNombre(toTiendaConfig(cfg).nombre) })
      .catch(() => {})
    return () => { cancelado = true }
  }, [slug, nombreSSR])
  return nombre
}
