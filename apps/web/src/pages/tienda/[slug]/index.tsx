// La portada del sitio de un negocio (<slug>.orbita.site). Para casi todos es
// la tienda (Inicio), como siempre. Si el rubro del negocio es Alquileres,
// Gimnasio o Turnos, es su sitio de reservas. El rubro lo resuelve el servidor junto con
// la config de la tienda (lib/storefront/forceSSR.ts → __industry y
// __subrubros); si no llegó (la API arrancando), se muestra la tienda, como
// siempre, y el navegador lo averigua: si es de reservas, cambia a su sitio.
//
// Los sitios de reservas se cargan aparte (dynamic): la tienda no suma su código.
import dynamic from 'next/dynamic'
import type { ComponentProps } from 'react'
import Inicio from '@/modules/ventas/cliente/inicio/Inicio'
import { rubroDeTurnos, sitioDelNegocio } from '@/lib/reservas/destinoPanel'
import { PortadaTraslados } from '@/modules/turismo/storefront/PortadaTraslados'
import type { DatosPortada } from '@/modules/turismo/cargarPortada'
import { useSitioDelNavegador } from '@/lib/storefront/sitioDelNavegador'

const SitioAlquileres = dynamic(() => import('@/modules/alquileres/storefront/SitioReal'))
const SitioGimnasio = dynamic(() => import('@/modules/gimnasio/storefront/SitioReal'))
const SitioTurnos = dynamic(() => import('@/modules/turnos/storefront/SitioReal'))
const SinSitio = dynamic(() => import('@/modules/pos/SinSitio'))

type Props = ComponentProps<typeof Inicio> & { __industry?: string | null; __subrubros?: string[] | null; __slug?: string | null; __storeMeta?: unknown; __portada?: DatosPortada | null }

export default function Page(props: Props) {
  // __storeMeta solo viene si la config llegó al servidor: sin ella, el rubro no se sabe todavía.
  const delNavegador = useSitioDelNavegador(props.__slug, !props.__storeMeta)
  const delServidor = sitioDelNegocio(props.__industry, props.__subrubros)
  const sitio = delServidor !== 'tienda' ? delServidor : delNavegador?.sitio ?? 'tienda'
  if (sitio === 'alquileres' && props.__slug) return <SitioAlquileres slug={props.__slug} pagina="inicio" />
  if (sitio === 'gimnasio' && props.__slug) return <SitioGimnasio slug={props.__slug} pagina="inicio" />
  const turnos = rubroDeTurnos(props.__industry, props.__subrubros) ?? delNavegador?.turnos ?? null
  if (sitio === 'turnos' && turnos && props.__slug) return <SitioTurnos slug={props.__slug} rubro={turnos} pagina="inicio" />
  // Un mostrador (kiosco, almacén) vende en el local: no tiene sitio, y una tienda vacía confundiría.
  if (sitio === 'pos') return <SinSitio nombre={(props.__storeMeta as { nombre?: string | null } | null | undefined)?.nombre} />
  if (props.__portada && props.__slug) return <PortadaTraslados slug={props.__slug} datos={props.__portada} />
  return <Inicio {...props} />
}

export { getServerSidePropsInicio as getServerSideProps } from '@/lib/storefront/forceSSR'
