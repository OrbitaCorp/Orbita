// La página del QR del mostrador de un negocio de Turnos:
// <slug>.orbita.site/mostrador. En cualquier otro negocio, 404. Qué se
// puede hacer lo decide lo que el negocio prendió en Avanzado
// (modules/turnos/storefront/mostrador/MostradorReal.tsx).
import SitioReal from '@/modules/turnos/storefront/SitioReal'
import { rubroDeTurnos } from '@/lib/reservas/destinoPanel'

export default function Page({ __slug, __industry, __subrubros }: { __slug?: string | null; __industry?: string | null; __subrubros?: string[] | null }) {
  const rubro = rubroDeTurnos(__industry, __subrubros)
  return __slug && rubro ? <SitioReal slug={__slug} rubro={rubro} pagina="mostrador" /> : null
}

export { getServerSidePropsTurnos as getServerSideProps } from '@/lib/storefront/forceSSR'
