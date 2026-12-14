// La factura de un pedido, dentro de su detalle. No dibuja nada si el negocio no activó Facturación.
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Input } from '@/design-system/components/Input'
import { Modal } from '@/design-system/components/Modal'
import { useAuth } from '@/hooks/useAuth'
import { fmtMoney } from '@/lib/utils'
import {
  ApiError,
  panelArcaAnular,
  panelArcaDelPedido,
  panelArcaDescargarPdf,
  panelArcaFacturar,
  panelArcaReintentar,
  type ArcaComprobante,
  type ArcaDelPedido,
} from '@/lib/api'

type Activa = Extract<ArcaDelPedido, { activa: true }>
type Comprador = 'final' | 'dni' | 'cuit'

const texto: CSSProperties = { fontSize: 13, lineHeight: 1.55, color: 'var(--color-body)' }
const select: CSSProperties = {
  width: '100%', height: 40, padding: '0 10px', borderRadius: 8, fontSize: 14, fontFamily: 'inherit',
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
}
const mensajeDe = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Probá de nuevo.')
const nombreDe = (c: ArcaComprobante) => `${c.esNotaDeCredito ? 'Nota de crédito' : 'Factura'} ${c.letra}`

function ModalFacturar({ datos, onCerrar, onEmitir, emitiendo }: {
  datos: Activa
  onCerrar: () => void
  onEmitir: (r: Parameters<typeof panelArcaFacturar>[1]) => void
  emitiendo: boolean
}) {
  // Desde el tope de ARCA hay que identificar a quien compra.
  const obligatorio = datos.total >= datos.topeConsumidorFinal
  const [comprador, setComprador] = useState<Comprador>(obligatorio ? 'dni' : 'final')
  const [nombre, setNombre] = useState(datos.nombreSugerido)
  const [doc, setDoc] = useState('')
  const [condicion, setCondicion] = useState<1 | 4 | 5 | 6>(5)

  const emitir = () => {
    if (comprador === 'final') return onEmitir({})
    onEmitir({ docTipo: comprador === 'dni' ? 96 : 80, docNro: doc, nombre, condicion: comprador === 'cuit' ? condicion : 5 })
  }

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
          <Button variant="primary" onClick={emitir} disabled={emitiendo || (comprador !== 'final' && (!doc.trim() || !nombre.trim()))}>
            {emitiendo ? 'Emitiendo…' : 'Emitir factura'}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={texto}>
          ¿A nombre de quién?
          <select style={{ ...select, marginTop: 6 }} value={comprador} onChange={(e) => setComprador(e.target.value as Comprador)}>
            {!obligatorio && <option value="final">Consumidor final, sin identificar</option>}
            <option value="dni">Consumidor final con DNI</option>
            <option value="cuit">Con CUIT</option>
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
            <select style={{ ...select, marginTop: 6 }} value={condicion} onChange={(e) => setCondicion(Number(e.target.value) as 1 | 4 | 5 | 6)}>
              <option value={5}>Consumidor final</option>
              <option value={6}>Monotributo</option>
              <option value={1}>Responsable inscripto</option>
              <option value={4}>Exento</option>
            </select>
          </label>
        )}
      </div>
    </Modal>
  )
}

export function FacturaPedido({ orderId, cancelado }: { orderId: string; cancelado: boolean }) {
  const { user } = useAuth()
  const puedeEmitir = user?.type === 'member' && (user.role === 'owner' || user.permissions.includes('orders.manage'))
  const [datos, setDatos] = useState<ArcaDelPedido | null>(null)
  const [modal, setModal] = useState<null | 'facturar' | 'anular'>(null)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(
    () => panelArcaDelPedido(orderId).then(setDatos).catch(() => setDatos(null)),
    [orderId],
  )
  useEffect(() => { void cargar() }, [cargar])

  if (!datos?.activa) return null

  const todos = datos.comprobantes
  const factura = todos.find((c) => !c.asociadoId && c.estado !== 'RECHAZADA' && !c.anulada)
  const notaPendiente = todos.find((c) => c.asociadoId && c.estado === 'PENDIENTE')
  const historial = todos.filter((c) => c.estado === 'AUTORIZADA' && c.id !== factura?.id)
  const rechazo = !factura && todos[0]?.estado === 'RECHAZADA' ? todos[0].mensaje : null

  async function hacer(accion: () => Promise<unknown>) {
    setTrabajando(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setModal(null)
      await cargar()
      setTrabajando(false)
    }
  }

  const pdf = (c: ArcaComprobante) => () => void panelArcaDescargarPdf(c).catch((e) => setError(mensajeDe(e)))

  return (
    <Card>
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', marginBottom: 10 }}>Factura</div>

      {factura?.estado === 'AUTORIZADA' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={texto}>
            <strong>{nombreDe(factura)} {factura.numero}</strong>
            <br />CAE {factura.cae}
            {factura.dePrueba && <><br /><span style={{ color: 'var(--color-error)' }}>De prueba, sin validez fiscal</span></>}
          </div>
          {cancelado && <div style={{ ...texto, color: 'var(--color-error)' }}>El pedido está cancelado y la factura sigue vigente: anulala.</div>}
          <Button variant="outline" size="sm" onClick={pdf(factura)} style={{ justifyContent: 'center' }}>Descargar PDF</Button>
          {puedeEmitir && !notaPendiente && (
            <Button variant="secondary" size="sm" onClick={() => setModal('anular')} style={{ justifyContent: 'center' }}>Anular con nota de crédito</Button>
          )}
        </div>
      )}

      {[factura?.estado === 'PENDIENTE' ? factura : null, notaPendiente].map((c) => c && (
        <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          <div style={texto}>{nombreDe(c)} pendiente. {c.mensaje}</div>
          {puedeEmitir && (
            <Button variant="primary" size="sm" disabled={trabajando} onClick={() => void hacer(() => panelArcaReintentar(c.id))} style={{ justifyContent: 'center' }}>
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
        <button key={c.id} type="button" className="ds-link" onClick={pdf(c)} style={{ display: 'block', marginTop: 10, background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 12.5, color: 'var(--color-muted)', textDecoration: 'underline' }}>
          {nombreDe(c)} {c.numero}{c.anulada ? ' (anulada)' : ''}
        </button>
      ))}

      {error && <div role="alert" style={{ ...texto, color: 'var(--color-error)', marginTop: 10 }}>{error}</div>}

      {modal === 'facturar' && (
        <ModalFacturar datos={datos} emitiendo={trabajando} onCerrar={() => setModal(null)} onEmitir={(r) => void hacer(() => panelArcaFacturar(orderId, r))} />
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
              <Button variant="primary" disabled={trabajando} onClick={() => void hacer(() => panelArcaAnular(factura.id))}>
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
