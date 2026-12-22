// Cuando el servidor no supo de qué rubro es el negocio (la config de la tienda
// no llegó a tiempo: la API arrancando en frío), lo averigua el navegador. Sin
// esto, la portada de un gimnasio mostraba la tienda vacía y su /reserva, la de
// Alquileres (que no se recuperaba con "Probar de nuevo": seguía preguntando
// por alquileres). Solo se pide en ese caso: con la config del servidor, nada.
import { useEffect, useState } from 'react'
import { getStorefrontConfig } from '@/lib/storefront/api'
import { rubroDeTurnos, sitioDelNegocio } from '@/lib/reservas/destinoPanel'

export type SitioDelNegocio = ReturnType<typeof sitioDelNegocio>

/** Lo que averiguó el navegador: qué sitio es y, si es de Turnos, su rubro (barberia, psico…), que ese sitio necesita para dibujarse. */
export interface SitioAveriguado { sitio: SitioDelNegocio; turnos: string | null }

/** El sitio del negocio según su config, pedida desde el navegador; null mientras no se sabe (o si no hace falta). */
export function useSitioDelNavegador(slug: string | null | undefined, averiguar: boolean): SitioAveriguado | null {
  const [sitio, setSitio] = useState<SitioAveriguado | null>(null)
  useEffect(() => {
    if (!averiguar || !slug) return
    let vigente = true
    getStorefrontConfig(slug).then(
      c => { if (vigente) setSitio({ sitio: sitioDelNegocio(c.business.industry, c.business.subrubros), turnos: rubroDeTurnos(c.business.industry, c.business.subrubros) }) },
      // Sin config tampoco desde acá: lo de siempre, la tienda (que avisa si el negocio no existe o está caído).
      () => { if (vigente) setSitio({ sitio: 'tienda', turnos: null }) },
    )
    return () => { vigente = false }
  }, [slug, averiguar])
  return averiguar ? sitio : null
}
