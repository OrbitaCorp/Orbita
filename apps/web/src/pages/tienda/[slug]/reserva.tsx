// Reservar en el sitio de un negocio que reserva: <slug>.orbita.site/reserva.
// En Alquileres, una estadía; en Gimnasio, un lugar en una clase; en Turnos, un turno. En una tienda
// esta página no existe (404): lo decide getServerSidePropsReserva con el rubro
// que trae la config de la tienda.
//
// Los de Gimnasio y Turnos se cargan aparte (dynamic): cada sitio baja solo su código.
// Si la config no llegó al servidor a tiempo (la API arrancando), el rubro lo
// averigua el navegador antes de elegir: antes caía siempre en Alquileres.
import dynamic from 'next/dynamic'
import SitioReal from '@/modules/alquileres/storefront/SitioReal'
import { rubroDeTurnos, sitioDelNegocio } from '@/lib/reservas/destinoPanel'
import { useSitioDelNavegador } from '@/lib/storefront/sitioDelNavegador'

const SitioGimnasio = dynamic(() => import('@/modules/gimnasio/storefront/SitioReal'))
const SitioTurnos = dynamic(() => import('@/modules/turnos/storefront/SitioReal'))

export default function Page({ __slug, __industry, __subrubros, __storeMeta }: { __slug?: string | null; __industry?: string | null; __subrubros?: string[] | null; __storeMeta?: unknown }) {
  const delNavegador = useSitioDelNavegador(__slug, !__storeMeta)
  if (!__slug) return null
  const sitio = __storeMeta ? sitioDelNegocio(__industry, __subrubros) : delNavegador?.sitio ?? null
  // Averiguando (un instante, solo con la API en frío): todavía no se sabe cuál de los sitios es.
  if (sitio === null) return null
  if (sitio === 'gimnasio') return <SitioGimnasio slug={__slug} pagina="reserva" />
  const turnos = rubroDeTurnos(__industry, __subrubros) ?? delNavegador?.turnos ?? null
  if (sitio === 'turnos' && turnos) return <SitioTurnos slug={__slug} rubro={turnos} pagina="reserva" />
  return <SitioReal slug={__slug} pagina="reserva" />
}

export { getServerSidePropsReserva as getServerSideProps } from '@/lib/storefront/forceSSR'
