// La factura de un pedido, dentro de su detalle. No dibuja nada si el negocio no activó Facturación.
import { useState, type CSSProperties } from 'react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Input } from '@/design-system/components/Input'
import { Modal } from '@/design-system/components/Modal'
import { useAuth } from '@/hooks/useAuth'
import { fmtMoney } from '@/lib/utils'
import { arcaPedidos, type ArcaReceptorInput } from '@/lib/api'
import { CONDICIONES, leerComprobantes, nombreDe, useFactura, useReceptor, type Comprador, type CondicionIva, type FacturaActiva } from '@/lib/facturacion/useFactura'

const texto: CSSProperties = { fontSize: 13, lineHeight: 1.55, color: 'var(--color-body)' }
const select: CSSProperties = {
  width: '100%', height: 40, padding: '0 10px', borderRadius: 8, fontSize: 14, fontFamily: 'inherit',
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
}

function ModalFacturar({ datos, onCerrar, onEmitir, emitiendo }: {
  datos: FacturaActiva
  onCerrar: () => void
  onEmitir: (r: ArcaReceptorInput) => void
  emitiendo: boolean
}) {
  const { comprador, setComprador, compradores, nombre, setNombre, doc, setDoc, condicion, setCondicion, listo, receptor } = useReceptor(datos)

  return (
    <Modal
      isOpen
      onClose={onCerrar}
      title={`Facturar ${fmtMoney(datos.total)}`}
      maxWidth={420}
      dismissable={false}
      footer={
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onCerrar} disabled={emitiendo}>Cancelar</Button>
          <Button variant="primary" onClick={() => onEmitir(receptor())} disabled={emitiendo || !listo}>
            {emitiendo ? 'Emitiendo…' : 'Emitir factura'}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={texto}>
          ¿A nombre de quién?
          <select style={{ ...select, marginTop: 6 }} value={comprador} onChange={(e) => setComprador(e.target.value as Comprador)}>
            {compradores.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        {comprador !== 'final' && (
          <>
            <Input label="Nombre o razón social" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Input label={comprador === 'dni' ? 'DNI' : 'CUIT'} value={doc} onChange={(e) => setDoc(e.target.value)} inputMode="numeric" mono />
          </>
        )}
        {comprador === 'cuit' && (
          <label style={texto}>
            Condición frente al IVA
            <select style={{ ...select, marginTop: 6 }} value={condicion} onChange={(e) => setCondicion(Number(e.target.value) as CondicionIva)}>
              {CONDICIONES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        )}
      </div>
    </Modal>
  )
}

export function FacturaPedido({ orderId, cancelado, className }: { orderId: string; cancelado: boolean; className?: string }) {
  const { user } = useAuth()
  const puedeEmitir = user?.type === 'member' && (user.role === 'owner' || user.permissions.includes('orders.manage'))
  const [modal, setModal] = useState<null | 'facturar' | 'anular'>(null)
  const { datos, trabajando, error, hacer, pdf } = useFactura(arcaPedidos, orderId)
  if (!datos) return null
  const { factura, notaPendiente, pendientes, historial, rechazo } = leerComprobantes(datos.comprobantes)
  const yCerrar = (accion: () => Promise<unknown>) => void hacer(accion).then(() => setModal(null))

  return (
    <Card className={className}>
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', marginBottom: 10 }}>Factura</div>

      {factura?.estado === 'AUTORIZADA' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={texto}>
            <strong>{nombreDe(factura)} {factura.numero}</strong>
            <br />CAE {factura.cae}
            {factura.dePrueba && <><br /><span style={{ color: 'var(--color-error)' }}>De prueba, sin validez fiscal</span></>}
          </div>
          {cancelado && <div style={{ ...texto, color: 'var(--color-error)' }}>El pedido está cancelado y la factura sigue vigente: anulala.</div>}
          <Button variant="outline" size="sm" onClick={() => pdf(factura)} style={{ justifyContent: 'center' }}>Descargar PDF</Button>
          {puedeEmitir && !notaPendiente && (
            <Button variant="secondary" size="sm" onClick={() => setModal('anular')} style={{ justifyContent: 'center' }}>Anular con nota de crédito</Button>
          )}
        </div>
      )}

      {pendientes.map((c) => (
        <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          <div style={texto}>{nombreDe(c)} pendiente. {c.mensaje}</div>
          {puedeEmitir && (
            <Button variant="primary" size="sm" disabled={trabajando} onClick={() => void hacer(() => arcaPedidos.reintentar(c.id))} style={{ justifyContent: 'center' }}>
              {trabajando ? 'Probando…' : 'Reintentar'}
            </Button>
          )}
        </div>
      ))}

      {!factura && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rechazo && <div role="alert" style={{ ...texto, color: 'var(--color-error)' }}>{rechazo}</div>}
          {!datos.habilitada ? (
            <div style={texto}>Falta que habilitemos tu CUIT para facturar.</div>
          ) : cancelado ? (
            <div style={texto}>Un pedido cancelado no se factura.</div>
          ) : puedeEmitir ? (
            <Button variant="primary" size="sm" disabled={trabajando} onClick={() => setModal('facturar')} style={{ justifyContent: 'center' }}>Facturar</Button>
          ) : (
            <div style={texto}>Sin facturar.</div>
          )}
        </div>
      )}

      {historial.map((c) => (
        <button key={c.id} type="button" className="ds-link" onClick={() => pdf(c)} style={{ display: 'block', marginTop: 10, background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 12.5, color: 'var(--color-muted)', textDecoration: 'underline' }}>
          {nombreDe(c)} {c.numero}{c.anulada ? ' (anulada)' : ''}
        </button>
      ))}

      {error && <div role="alert" style={{ ...texto, color: 'var(--color-error)', marginTop: 10 }}>{error}</div>}

      {modal === 'facturar' && (
        <ModalFacturar datos={datos} emitiendo={trabajando} onCerrar={() => setModal(null)} onEmitir={(r) => yCerrar(() => arcaPedidos.facturar(orderId, r))} />
      )}
      {modal === 'anular' && factura && (
        <Modal
          isOpen
          onClose={() => setModal(null)}
          title={`¿Anular la ${nombreDe(factura)} ${factura.numero}?`}
          maxWidth={420}
          footer={
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => setModal(null)} disabled={trabajando}>Volver</Button>
              <Button variant="primary" disabled={trabajando} onClick={() => yCerrar(() => arcaPedidos.anular(factura.id))}>
                {trabajando ? 'Emitiendo…' : 'Emitir nota de crédito'}
              </Button>
            </div>
          }
        >
          <div style={texto}>Se emite una nota de crédito ante ARCA por el total. No se puede deshacer.</div>
        </Modal>
      )}
    </Card>
  )
}
