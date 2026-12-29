import Head from 'next/head'
import { ORIGEN_DE_LA_API } from '@/lib/platform/api'
import { BusinessDetailPage } from '@/modules/superadmin/BusinessDetailPage'

// orbita.site/superadmin/negocios/:id — pantalla completa de detalle de
// negocio para el super admin (antes era un drawer lateral dentro de
// pages/superadmin/index.tsx).
export default function NegocioDetallePage() {
  return (
    <>
      <Head><link rel="preconnect" href={ORIGEN_DE_LA_API} crossOrigin="anonymous" /></Head>
      <BusinessDetailPage />
    </>
  )
}
