import { BusinessDetailPage } from '@/modules/superadmin/BusinessDetailPage'
import { BusinessDetailPage as DetalleAnterior } from '@/modules/superadmin/anterior/BusinessDetailPage'
import { SegunElEquipo } from '@/modules/superadmin/SegunElEquipo'

// orbita.site/superadmin/negocios/:id — pantalla completa de detalle de
// negocio para el super admin (antes era un drawer lateral dentro de
// pages/superadmin/index.tsx).
export default function NegocioDetallePage() {
  return <SegunElEquipo nuevo={<BusinessDetailPage />} anterior={<DetalleAnterior />} />
}
