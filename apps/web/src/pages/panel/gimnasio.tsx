// El panel de un negocio de Gimnasio: <slug>.orbita.site/panel/gimnasio.
//
// Es la misma pantalla de /gimnasio-demo/panel?origen=api, montada con el
// origen de la API de reservas (modules/gimnasio/datos/origen/api.ts) y la
// sesión del dueño, sin la barra de la demo. Va bajo /panel por lo mismo que
// Turnos y Alquileres: ahí el subdominio usa la sesión del dueño y no la de un
// cliente (lib/tenant.ts, authChannel). Se llega desde /panel, que manda acá a
// los negocios de Gimnasio (lib/reservas/destinoPanel.ts), y desde la app.
//
// Quién entra: un miembro con sesión de un negocio de Gimnasio (industry
// "gimnasio" y uno de sus rubros en subrubros, como lo deja el alta). Cualquier
// otro negocio vuelve a /panel, que lo lleva a su panel de siempre.
//
// En local, con el negocio de prueba de dev (apps/api/scripts/gimnasio-de-prueba.ts):
// entrar como su dueño en <su subdominio>.orbita.local:3001/panel.
import { useEffect } from 'react'
import Head from 'next/head'
import type { GetServerSideProps } from 'next'
import { useAuth } from '@/hooks/useAuth'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { esDeGimnasio } from '@/lib/reservas/destinoPanel'
import { PageLoader } from '@/components/PageLoader'
import Panel from '@/modules/gimnasio/admin/Panel'
import { OrigenGimnasioProvider } from '@/modules/gimnasio/datos/origen'
import { origenApi } from '@/modules/gimnasio/datos/origen/api'

// Desde el servidor (no estática): así ?vista= y ?tab= llegan en el primer pintado.
export const getServerSideProps: GetServerSideProps = async () => ({ props: {} })

function SoloGimnasio() {
  const { user } = useAuth()
  const negocio = user?.type === 'member' ? user.business : null
  const deGimnasio = negocio ? esDeGimnasio(negocio.industry, negocio.subrubros) : false
  useEffect(() => {
    // Un negocio que no es de Gimnasio no tiene nada que hacer acá: a su panel.
    if (negocio && !deGimnasio) window.location.replace('/panel')
  }, [negocio, deGimnasio])
  if (!deGimnasio) return <PageLoader visible message="Entrando al panel…" />
  return (
    <OrigenGimnasioProvider origen={origenApi}>
      <Panel />
    </OrigenGimnasioProvider>
  )
}

export default function Page() {
  return (
    <RequireAuth type="member">
      <Head>
        <title>Panel · Gimnasio</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <SoloGimnasio />
    </RequireAuth>
  )
}
