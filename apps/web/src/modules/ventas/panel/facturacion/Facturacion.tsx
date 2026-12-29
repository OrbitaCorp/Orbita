// Las facturas de la tienda: la pantalla común (components/facturacion) con las rutas de los pedidos.
import { useRouter } from 'next/router'
import { PantallaFacturas } from '@/components/facturacion/PantallaFacturas'
import { Card } from '@/design-system/components/Card'
import { Skeleton } from '@/design-system/components/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { arcaPedidos } from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'

export default function Facturacion() {
  const router = useRouter()
  const { user } = useAuth()
  const puede = (permiso: string) => user?.type === 'member' && (user.role === 'owner' || user.permissions.includes(permiso))
  const verPedido = (orderId: string) => {
    const negocioId = currentSlug() ?? (router.query.negocioId as string)
    void router.push({ pathname: adminPath(negocioId, 'ventas', 'pedidos'), query: { vista: 'detalle', id: orderId } })
  }
  return (
    <div className="panel-page panel-page--form" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Facturas</h1>
      <PantallaFacturas
        api={arcaPedidos}
        puedeConfigurar={puede('config.edit')}
        puedeAnular={puede('orders.manage')}
        palabras={{ desde: 'cada pedido', como: 'abrí un pedido y tocá «Facturar».', negocio: 'la tienda' }}
        cargando={<Card><Skeleton height={120} /></Card>}
        venta={(c) => c.orderId && (
          <button type="button" className="ds-link" onClick={() => verPedido(c.orderId!)} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--color-primary)', font: 'inherit' }}>
            Pedido #{c.orderNumber}
          </button>
        )}
      />
    </div>
  )
}
