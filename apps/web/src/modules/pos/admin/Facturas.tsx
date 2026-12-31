// Factura electrónica de ARCA. Es la misma de Tienda y de Turnos (components/facturacion) con las rutas del
// punto de venta: acá se activa y se ve lo emitido; una venta se factura al terminar de cobrarla o desde Ventas.
import { useState } from 'react'
import { arcaPos } from '@/lib/api'
import { Campo, Nota, Selector } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { PantallaFacturas } from '@/components/facturacion/PantallaFacturas'
import { CONDICIONES, leerComprobantes, nombreDe, useFactura, useReceptor, type FacturaActiva } from '@/lib/facturacion/useFactura'
import { pesos } from '../datos/plata'
import { Encabezado } from './Cabeza'

export default function Facturas() {
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Facturas" bajada="Factura electrónica de ARCA con tu CUIT. Es opcional." />
      <div className="rv-pila">
        <PantallaFacturas api={arcaPos} puedeConfigurar puedeAnular cargando={<Cargando forma="pagina" texto="Abriendo tus facturas…" />}
          palabras={{ desde: 'cada venta', como: 'en Ventas, abrí una y tocá «Facturar».', negocio: 'el negocio' }}
          venta={c => (c.orderNumber ? <span style={{ color: 'var(--color-body)' }}>Venta Nº {c.orderNumber}</span> : null)} />
      </div>
    </div>
  )
}

/** La factura de una venta, adentro de su detalle. No dibuja nada si el negocio no activó Facturas (o si no hay internet). */
/** `devuelve`: puede anular la factura. Con una parte devuelta ya no se factura: el total no sería el que quedó. */
export function FacturaVenta({ id, anulada, gestiona, devuelve = gestiona, conDevolucion }: { id: string; anulada: boolean; gestiona: boolean; devuelve?: boolean; conDevolucion?: boolean }) {
  const f = useFactura(arcaPos, id)
  return f.datos ? <VistaFactura {...f} datos={f.datos} id={id} anulada={anulada} gestiona={gestiona} devuelve={devuelve} conDevolucion={conDevolucion} /> : null
}

type Paso = 'ver' | 'emitir' | 'anular'
export function VistaFactura({ id, anulada, gestiona, devuelve = gestiona, conDevolucion, datos, trabajando, error, hacer, pdf, pasoInicial = 'ver' }: Omit<ReturnType<typeof useFactura>, 'datos'> & { id: string; anulada: boolean; gestiona: boolean; devuelve?: boolean; conDevolucion?: boolean; datos: FacturaActiva; pasoInicial?: Paso }) {
  const [paso, setPaso] = useState<Paso>(pasoInicial)
  const { factura, notaPendiente, pendientes, historial, rechazo } = leerComprobantes(datos.comprobantes)
  const seFactura = !anulada && !conDevolucion && datos.total > 0
  if (!seFactura && !datos.comprobantes.length) return null
  const yVolver = (accion: () => Promise<unknown>) => void hacer(accion).then(() => setPaso('ver'))
  const emitida = factura?.estado === 'AUTORIZADA' ? factura : null
  return (
    <section className="pos-pila" aria-label="Factura de la venta" style={{ fontSize: 14 }}>
      {emitida && <>
        <p style={{ margin: 0 }}><b>{nombreDe(emitida)} <span className="pos-n">{emitida.numero}</span></b><br />CAE <span className="pos-n">{emitida.cae}</span>{emitida.dePrueba && <><br /><span style={{ color: 'var(--color-error)' }}>De prueba, sin validez fiscal</span></>}</p>
        {anulada && !notaPendiente && <Nota tono="aviso">La venta está anulada y la factura sigue vigente: anulala también.</Nota>}
        {paso === 'anular' ? <>
          <p style={{ margin: 0 }}>Se emite una nota de crédito ante ARCA por el total. No se puede deshacer.</p>
          <div className="pos-dos">
            <button type="button" className="rv-btn" disabled={trabajando} onClick={() => setPaso('ver')}>Volver</button>
            <button type="button" className="rv-btn rv-btn--primario" disabled={trabajando} onClick={() => yVolver(() => arcaPos.anular(emitida.id))}>{trabajando ? 'Emitiendo…' : 'Emitir nota de crédito'}</button>
          </div>
        </> : <div className="pos-dos">
          <button type="button" className="rv-btn" onClick={() => pdf(emitida)}>Descargar factura</button>
          {devuelve && !notaPendiente && <button type="button" className="rv-btn" onClick={() => setPaso('anular')}>Anular factura</button>}
        </div>}
      </>}
      {pendientes.map(c => (
        <div key={c.id} className="pos-pila">
          <p style={{ margin: 0 }}>{nombreDe(c)} pendiente. {c.mensaje}</p>
          <button type="button" className="rv-btn" disabled={trabajando} onClick={() => void hacer(() => arcaPos.reintentar(c.id))}>{trabajando ? 'Probando…' : 'Reintentar'}</button>
        </div>
      ))}
      {!factura && rechazo && <p role="alert" className="rv-error" style={{ margin: 0 }}>{rechazo}</p>}
      {!factura && seFactura && (!datos.habilitada ? <p className="rv-bajada" style={{ margin: 0 }}>Para facturar falta que quede habilitado tu CUIT. Lo ves en Facturas.</p>
        : paso === 'emitir' ? <Emitir datos={datos} trabajando={trabajando} onVolver={() => setPaso('ver')} onEmitir={r => yVolver(() => arcaPos.facturar(id, r))} />
          : <button type="button" className="rv-btn" disabled={trabajando} onClick={() => setPaso('emitir')}>Hacer factura</button>)}
      {historial.map(c => <button key={c.id} type="button" className="rv-link" style={{ justifySelf: 'start' }} onClick={() => pdf(c)}>{nombreDe(c)} {c.numero}{c.anulada ? ' (anulada)' : ''}</button>)}
      {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
    </section>
  )
}

function Emitir({ datos, trabajando, onVolver, onEmitir }: { datos: FacturaActiva; trabajando: boolean; onVolver: () => void; onEmitir: (r: Parameters<typeof arcaPos.facturar>[1]) => void }) {
  const r = useReceptor(datos)
  return (
    <div className="pos-pila">
      <Selector label="¿A nombre de quién?" valor={r.comprador} opciones={r.compradores} onChange={r.setComprador} />
      {r.comprador !== 'final' && <div className="pos-form">
        <Campo label="Nombre o razón social" value={r.nombre} onChange={r.setNombre} maxLength={120} />
        <Campo label={r.comprador === 'dni' ? 'DNI' : 'CUIT'} value={r.doc} onChange={r.setDoc} maxLength={15} inputMode="numeric" />
      </div>}
      {r.comprador === 'cuit' && <Selector label="Condición frente al IVA" valor={r.condicion} opciones={CONDICIONES} onChange={r.setCondicion} />}
      <div className="pos-dos">
        <button type="button" className="rv-btn" disabled={trabajando} onClick={onVolver}>Volver</button>
        <button type="button" className="rv-btn rv-btn--primario" disabled={trabajando || !r.listo} onClick={() => onEmitir(r.receptor())}>{trabajando ? 'Emitiendo…' : `Emitir por ${pesos(datos.total)}`}</button>
      </div>
    </div>
  )
}
