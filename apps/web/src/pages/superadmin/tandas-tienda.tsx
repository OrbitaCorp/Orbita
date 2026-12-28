import Head from 'next/head'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { TandasTiendaPage } from '@/modules/superadmin/TandasTiendaPage'
import { TandasTiendaPage as TandasAnterior } from '@/modules/superadmin/anterior/TandasTiendaPage'
import { SegunElEquipo } from '@/modules/superadmin/SegunElEquipo'

export default function TandasTiendaRoute() {
  return (
    <>
      <Head>
        <title>Tandas · Tiendas Online · Órbita</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <RequireAuth type="platform_admin">
        <SegunElEquipo nuevo={<TandasTiendaPage />} anterior={<TandasAnterior />} />
      </RequireAuth>
    </>
  )
}
