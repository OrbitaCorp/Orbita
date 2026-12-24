// La factura de un turno, adentro de su detalle (ARCA). Aparece cuando el turno ya se atendió, o si tiene algo
// emitido; no dibuja nada si el negocio no activó Facturas o el rol de quien mira no cobra (la API le dice que no).
// Emitir y anular se confirman acá mismo, sin otra ventana encima del detalle.
import { useState } from 'react'
import { Download, Receipt } from 'lucide-react'
import { arcaTurnos } from '@/lib/api'
import { CONDICIONES, leerComprobantes, nombreDe, useFactura, useReceptor, type FacturaActiva } from '@/modules/ventas/panel/facturacion/useFactura'
import { pesos, type EstadoTurno } from '../datos'
import { Campo, Dos, Selector } from './configuracion/ui'

const CSS = `
  .tu-fac { display: grid; gap: 10px; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tu-fac p { margin: 0; }
  .tu-fac-error { color: var(--color-error); }
  .tu-fac-acciones { display: flex; flex-wrap: wrap; gap: 8px; }
`

type Paso = 'ver' | 'emitir' | 'anular'

export default function FacturaTurno({ id, estado }: { id: string; estado: EstadoTurno }) {
  const factura = useFactura(arcaTurnos, id)
  return factura.datos ? <VistaFactura estado={estado} {...factura} datos={factura.datos} id={id} /> : null
}

/** Lo que se ve. Sin pedidos a la API al dibujarse: se prueba dibujándola. */
export function VistaFactura({ id, estado, datos, trabajando, error, hacer, pdf, pasoInicial = 'ver' }: Omit<ReturnType<typeof useFactura>, 'datos'> & {
  id: string; estado: EstadoTurno; datos: FacturaActiva; pasoInicial?: Paso
}) {
  const [paso, setPaso] = useState<Paso>(pasoInicial)
  const { factura, notaPendiente, pendientes, historial, rechazo } = leerComprobantes(datos.comprobantes)
  const seFactura = estado === 'completado' && datos.total > 0
  if (!seFactura && !datos.comprobantes.length) return null
  const yVolver = (accion: () => Promise<unknown>) => void hacer(accion).then(() => setPaso('ver'))
  const emitida = factura?.estado === 'AUTORIZADA' ? factura : null

  return (
    <section className="rv-card tu-det-sec" aria-label="Factura del turno">
      <style>{CSS}</style>
      <div className="rv-rotulo" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}><Receipt size={13} aria-hidden /> Factura</div>
      <div className="tu-fac">
        {emitida && (
          <>
            <p>
              <b style={{ color: 'var(--color-text)' }}>{nombreDe(emitida)} <span className="rv-num">{emitida.numero}</span></b>
              <br />CAE <span className="rv-num">{emitida.cae}</span>
              {emitida.dePrueba && <><br /><span className="tu-fac-error">De prueba, sin validez fiscal</span></>}
            </p>
            {estado === 'cancelado' && <p className="tu-fac-error">El turno está cancelado y la factura sigue vigente: anulala.</p>}
            {paso === 'anular' ? (
              <>
                <p>Se emite una nota de crédito ante ARCA por el total. No se puede deshacer.</p>
                <div className="tu-fac-acciones">
                  <button type="button" className="rv-btn rv-btn--sm" disabled={trabajando} onClick={() => setPaso('ver')}>Volver</button>
                  <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" disabled={trabajando} onClick={() => yVolver(() => arcaTurnos.anular(emitida.id))}>{trabajando ? 'Emitiendo…' : 'Emitir nota de crédito'}</button>
                </div>
              </>
            ) : (
              <div className="tu-fac-acciones">
                <button type="button" className="rv-btn rv-btn--sm" onClick={() => pdf(emitida)}><Download size={14} aria-hidden /> Descargar PDF</button>
                {!notaPendiente && <button type="button" className="rv-btn rv-btn--sm rv-btn--fantasma" onClick={() => setPaso('anular')}>Anular con nota de crédito</button>}
              </div>
            )}
          </>
        )}

        {pendientes.map(c => (
          <div key={c.id} style={{ display: 'grid', gap: 8 }}>
            <p>{nombreDe(c)} pendiente. {c.mensaje}</p>
            <button type="button" className="rv-btn rv-btn--sm" style={{ justifySelf: 'start' }} disabled={trabajando} onClick={() => void hacer(() => arcaTurnos.reintentar(c.id))}>{trabajando ? 'Probando…' : 'Reintentar'}</button>
          </div>
        ))}

        {!factura && rechazo && <p role="alert" className="tu-fac-error">{rechazo}</p>}
        {!factura && seFactura && (!datos.habilitada
          ? <p>Falta que habilitemos tu CUIT para facturar.</p>
          : paso === 'emitir'
            ? <Emitir datos={datos} trabajando={trabajando} onVolver={() => setPaso('ver')} onEmitir={r => yVolver(() => arcaTurnos.facturar(id, r))} />
            : <button type="button" className="rv-btn rv-btn--sm" style={{ justifySelf: 'start' }} disabled={trabajando} onClick={() => setPaso('emitir')}>Facturar</button>)}

        {historial.map(c => (
          <button key={c.id} type="button" className="rv-link" style={{ justifySelf: 'start', fontSize: 12.5 }} onClick={() => pdf(c)}>{nombreDe(c)} {c.numero}{c.anulada ? ' (anulada)' : ''}</button>
        ))}
        {error && <p role="alert" className="tu-fac-error">{error}</p>}
      </div>
    </section>
  )
}

function Emitir({ datos, trabajando, onVolver, onEmitir }: { datos: FacturaActiva; trabajando: boolean; onVolver: () => void; onEmitir: (r: Parameters<typeof arcaTurnos.facturar>[1]) => void }) {
  const r = useReceptor(datos)
  return (
    <div>
      <Selector label="¿A nombre de quién?" valor={r.comprador} opciones={r.compradores} onChange={r.setComprador} />
      {r.comprador !== 'final' && (
        <Dos>
          <Campo label="Nombre o razón social" value={r.nombre} onChange={r.setNombre} maxLength={120} />
          <Campo label={r.comprador === 'dni' ? 'DNI' : 'CUIT'} value={r.doc} onChange={r.setDoc} maxLength={15} mono />
        </Dos>
      )}
      {r.comprador === 'cuit' && <Selector label="Condición frente al IVA" valor={r.condicion} opciones={CONDICIONES} onChange={r.setCondicion} />}
      <div className="tu-fac-acciones">
        <button type="button" className="rv-btn rv-btn--sm" disabled={trabajando} onClick={onVolver}>Volver</button>
        <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" disabled={trabajando || !r.listo} onClick={() => onEmitir(r.receptor())}>{trabajando ? 'Emitiendo…' : <>Emitir factura por <span className="rv-num">{pesos(datos.total)}</span></>}</button>
      </div>
    </div>
  )
}
