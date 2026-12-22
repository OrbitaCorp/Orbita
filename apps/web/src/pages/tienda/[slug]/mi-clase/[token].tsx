// "Mi clase": el enlace personal de un lugar en una clase de un gimnasio,
// <slug>.orbita.site/mi-clase/<token>. Es a donde apuntan los emails de la
// reserva (apps/api/src/reservas/reservas-avisos.service.ts, RUTA_MI_RESERVA) y
// el botón "Ver o cancelar tu lugar" del final de la reserva; también abre un
// lugar en la lista de espera. El token es la única llave: no hay cuenta ni
// búsqueda por código. En el sitio de un negocio que no es de Gimnasio, 404.
//
// Se carga aparte (dynamic): la tienda no suma su código.
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'

const MiClase = dynamic(() => import('@/modules/gimnasio/storefront/MiClase'))

export default function Page({ __slug, token }: { __slug?: string | null; token?: string | null }) {
  // ?espera=1: el enlace que da el sitio al anotarse en la lista (se busca primero ahí).
  const { query } = useRouter()
  return __slug && token ? <MiClase slug={__slug} token={token} espera={query.espera === '1'} /> : null
}

export { getServerSidePropsMiClase as getServerSideProps } from '@/lib/storefront/forceSSR'
