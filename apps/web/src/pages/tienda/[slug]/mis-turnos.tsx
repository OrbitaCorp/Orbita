// "Mis turnos" del cliente en el sitio de un negocio de Turnos:
// <slug>.orbita.site/mis-turnos. En cualquier otro negocio, 404. La página
// decide qué mostrar según la sesión (modules/turnos/storefront/MisTurnosReal.tsx):
// sin cuenta no redirige, explica para qué sirve y ofrece ingresar.
import SitioReal from '@/modules/turnos/storefront/SitioReal'
import { rubroDeTurnos } from '@/lib/reservas/destinoPanel'

export default function Page({ __slug, __industry, __subrubros }: { __slug?: string | null; __industry?: string | null; __subrubros?: string[] | null }) {
  const rubro = rubroDeTurnos(__industry, __subrubros)
  return __slug && rubro ? <SitioReal slug={__slug} rubro={rubro} pagina="mis-turnos" /> : null
}

export { getServerSidePropsTurnos as getServerSideProps } from '@/lib/storefront/forceSSR'
