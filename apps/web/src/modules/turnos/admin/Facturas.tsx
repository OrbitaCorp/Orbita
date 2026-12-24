// Facturas: activar la factura electrónica de ARCA con el CUIT del negocio y ver lo emitido. Es la pantalla de Tienda
// (PantallaFacturas) con las rutas de Turnos. Un turno se factura desde su detalle (FacturaTurno), ya atendido.
import { arcaTurnos } from '@/lib/api'
import { Encabezado } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { PantallaFacturas } from '@/modules/ventas/panel/facturacion/Facturacion'

const dia = (iso: string) => iso.split('-').reverse().join('/')

export default function Facturas({ puedeAnular }: { puedeAnular: boolean }) {
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado rotulo="Negocio" titulo="Facturas" bajada="Factura electrónica de ARCA con tu CUIT. Es opcional." />
      <div className="rv-pila">
        <PantallaFacturas
          api={arcaTurnos}
          puedeConfigurar
          puedeAnular={puedeAnular}
          servicios
          palabras={{ desde: 'cada turno atendido', como: 'abrí un turno atendido y tocá «Facturar».', negocio: 'el negocio' }}
          cargando={<Cargando forma="pagina" texto="Abriendo tus facturas…" />}
          venta={c => c.turno && <span style={{ color: 'var(--color-body)' }}>{c.turno.cliente} · {c.turno.servicio} del <span className="rv-num">{dia(c.turno.fecha)}</span></span>}
        />
      </div>
    </div>
  )
}
