import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Modal, Nota } from '@/design-system/reservas/piezas'
import { SIN_COBRAR, cobrar, falta, quitarPago, type Cobro, type MedioDeCobro } from '../datos/cobro'
import { nuevoId } from '../datos/motor'
import { vueltoDe } from '../datos/papel'
import { MEDIOS, billetes, leerImporte, nombreMedio, paraCampo, pesos, sumar } from '../datos/plata'
import { VACIO, paraGuardar, totalVendido } from '../datos/ticket'
import type { OpVenta } from '../datos/tipos'
import { ElegirCliente } from './Clientes'
import { Importe } from './Importe'
import { Papel, type PapelRef } from './Papel'
import { usePos } from './usePos'

const rotulo = (m: MedioDeCobro) => (m === 'FIADO' ? 'Fiado' : nombreMedio(m))

export function Cobrar({ onCerrar, onListo }: { onCerrar: () => void; onListo: (v: OpVenta, aFavor: number) => void }) {
  const { base, estado, tiene, mostrador, setTicket, hacer, cuentaDe } = usePos()
  const { ticket } = mostrador
  // Fija mientras se cobra: si justo cambia una promoción (o el día), no se mueve el total con un pago ya anotado.
  const [{ aCobrar: total, descuento, promos, porRenglon, sena, cambio, aFavor }] = useState(() => cuentaDe(ticket))
  const [cobro, setCobro] = useState<Cobro>(SIN_COBRAR)
  const [medio, setMedio] = useState<MedioDeCobro>('CASH')
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [eligiendo, setEligiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  const resta = falta(total, cobro)
  const cliente = base.clientes.find(c => c.id === ticket.clienteId) ?? null
  const escrito = texto.trim() ? leerImporte(texto) : null
  const parcial = escrito !== null && escrito < resta
  const vuelto = medio === 'CASH' && escrito !== null && escrito > resta ? sumar(escrito, -resta) : 0
  const quedaria = cliente && medio === 'FIADO' ? sumar(cliente.saldo, cobro.fiado, escrito ?? resta) : 0
  const pasaLimite = cliente?.limite != null && quedaria > cliente.limite

  const elegir = (m: MedioDeCobro) => { setMedio(m); setTexto(''); setError(''); campo.current?.focus() }

  const confirmar = async () => {
    if (guardando) return
    if (texto.trim() && escrito === null) { setError('Escribí el importe en números. Por ejemplo: 1500.'); return }
    if (medio === 'FIADO' && !ticket.clienteId) { setEligiendo(true); return }
    // Con descuento del 100% no hay nada que cobrar.
    const r = resta === 0 ? { cobro } : cobrar(total, cobro, medio, escrito)
    if (!r.cobro) { setError(r.error); return }
    if (falta(total, r.cobro) > 0) { setCobro(r.cobro); setTexto(''); setError(''); setMedio(medio === 'CASH' ? 'TRANSFER' : 'CASH'); campo.current?.focus(); return }
    setGuardando(true)
    const op = await hacer({
      tipo: 'venta', id: nuevoId(), cajaId: base.caja?.id ?? null, clienteId: ticket.clienteId,
      renglones: paraGuardar(ticket.renglones, porRenglon),
      promos, descuento, pagos: r.cobro.pagos, fiado: r.cobro.fiado, recibido: r.cobro.recibido,
      ...(ticket.documento && { documentoId: ticket.documento.id, sena }),
      ...(ticket.devueltos?.length && { cambio, devueltos: ticket.devueltos.map(({ varianteId, nombre, detalle, cantidad, precio }) => ({ varianteId, nombre, detalle, cantidad, precio })) }),
    })
    // Trajo algo de más valor (o ya había pagado de más): la diferencia sale del cajón.
    if (op && aFavor > 0) await hacer({ tipo: 'movimiento', id: nuevoId(), cajaId: base.caja?.id ?? null, clase: 'RETIRO', monto: aFavor, concepto: ticket.devueltos?.length ? 'Diferencia de un cambio' : 'Diferencia de una seña' })
    setGuardando(false)
    if (!op) return
    setTicket(() => VACIO)
    onListo(op as OpVenta, aFavor)
  }

  const hechos: { medio: MedioDeCobro; monto: number }[] = [...cobro.pagos.map(p => ({ medio: p.metodo as MedioDeCobro, monto: p.monto })), ...(cobro.fiado ? [{ medio: 'FIADO' as const, monto: cobro.fiado }] : [])]
  const sinRed = estado.conexion !== 'conectada' && (medio === 'QR' || medio === 'DEBIT_CARD' || medio === 'CREDIT_CARD' || medio === 'TRANSFER')

  return (
    <>
      <Modal titulo="Cobrar" onCerrar={onCerrar} onEnviar={() => void confirmar()} ancho={540} foco={campo}
        pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--ancho pos-cobrar" disabled={guardando}>
          {resta === 0 ? 'Confirmar' : medio === 'FIADO' && !ticket.clienteId ? 'Elegir a quién se le fía' : parcial ? `Sumar ${pesos(escrito)} y seguir` : medio === 'FIADO' ? `Fiar ${pesos(resta)}` : `Cobrar ${pesos(resta)}`}
        </button>}>
        <div className="pos-pila">
          <div>
            <div className="rv-muted" style={{ fontSize: 14 }}>{hechos.length ? `Falta cobrar, de ${pesos(total)}` : 'Total'}</div>
            <div className="pos-grande pos-n">{pesos(resta)}</div>
          </div>
          {aFavor > 0 && <div className="pos-vuelto" data-tono="aviso" role="status"><span>Devolvele en efectivo</span><strong className="pos-n">{pesos(aFavor)}</strong></div>}
          {total > 0 && <>
          {hechos.length > 0 && (
            <div className="rv-lista">
              {hechos.map(h => (
                <div key={h.medio} className="rv-entre" style={{ minHeight: 48 }}>
                  <span>{rotulo(h.medio)}</span>
                  <span className="rv-fila"><b className="pos-n">{pesos(h.monto)}</b>
                    <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Quitar ${rotulo(h.medio)}`} onClick={() => setCobro(c => quitarPago(c, h.medio))}><X size={16} /></button>
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="pos-opciones" role="group" aria-label="Medio de pago">
            {MEDIOS.map(m => <button key={m.id} type="button" className="rv-btn" aria-pressed={medio === m.id} onClick={() => elegir(m.id)}>{m.nombre}</button>)}
            {tiene('fiado') && <button type="button" className="rv-btn" aria-pressed={medio === 'FIADO'} onClick={() => elegir('FIADO')}>Fiado</button>}
          </div>
          <Importe ref={campo} label={medio === 'CASH' ? '¿Con cuánto paga?' : medio === 'FIADO' ? '¿Cuánto queda fiado?' : '¿Cuánto paga así?'} value={texto} onChange={v => { setTexto(v); setError('') }}
            placeholder={paraCampo(resta)} error={error} ayuda={medio === 'CASH' ? 'Vacío es justo. Si pone menos, después elegís cómo paga el resto.' : 'Vacío es todo lo que falta.'} />
          {medio === 'CASH' && billetes(resta).length > 0 && (
            <div className="pos-opciones" role="group" aria-label="Billetes">
              {billetes(resta).map(b => <button key={b} type="button" className="rv-btn pos-n" onClick={() => { setTexto(paraCampo(b)); setError(''); campo.current?.focus() }}>{pesos(b)}</button>)}
            </div>
          )}
          {vuelto > 0 && <div className="pos-vuelto" role="status"><span>Vuelto</span><strong className="pos-n">{pesos(vuelto)}</strong></div>}
          {medio === 'FIADO' && cliente && (
            <div className="pos-vuelto" data-tono={pasaLimite ? 'aviso' : undefined}>
              <span>{cliente.nombre} queda debiendo{pasaLimite ? `, y su límite es ${pesos(cliente.limite!)}` : ''}</span><strong className="pos-n">{pesos(quedaria)}</strong>
            </div>
          )}
          {sinRed && <Nota tono="aviso">No hay internet en este dispositivo. Antes de entregar, fijate que el pago haya llegado.</Nota>}
          </>}
        </div>
      </Modal>
      {eligiendo && <ElegirCliente encima onCerrar={() => setEligiendo(false)} onElegir={id => { setTicket(t => ({ ...t, clienteId: id })); setEligiendo(false) }} soloConNombre />}
    </>
  )
}

/** La venta ya hecha: el vuelto, bien grande, y el ticket. Con Enter se sigue con la próxima. */
export function VentaHecha({ venta, aFavor = 0, onCerrar }: { venta: OpVenta; aFavor?: number; onCerrar: () => void }) {
  const { base, estado, quien } = usePos()
  const papel = useRef<PapelRef>(null)
  const seguir = useRef<HTMLButtonElement>(null)
  const total = totalVendido(venta)
  const vuelto = sumar(vueltoDe(venta), aFavor)
  const cobrado = sumar(...venta.pagos.map(p => p.monto))
  const cliente = base.clientes.find(c => c.id === venta.clienteId) ?? null
  const numero = estado.numeros[venta.id] ?? null
  return (
    <Modal titulo="Venta guardada" bajada={numero ? `Nº ${numero}` : estado.conexion === 'conectada' ? undefined : 'Quedó en este dispositivo. Se manda y se numera sola cuando vuelva internet.'} onCerrar={onCerrar} foco={seguir} ancho={440}
      pie={<>
        <button type="button" className="rv-btn rv-btn--lg" onClick={() => papel.current?.imprimir()}>Imprimir ticket</button>
        <button ref={seguir} type="button" className="rv-btn rv-btn--primario rv-btn--lg" onClick={onCerrar}>Nueva venta</button>
      </>}>
      <div className="pos-pila">
        {vuelto > 0
          ? <div className="pos-vuelto" role="status"><span>{aFavor > 0 ? 'Devolvele' : 'Dale de vuelto'}</span><strong className="pos-n" style={{ fontSize: 34 }}>{pesos(vuelto)}</strong></div>
          : <div className="pos-vuelto" role="status"><span>{venta.fiado > 0 ? 'Quedó fiado' : 'Cobrado'}</span><strong className="pos-n">{pesos(venta.fiado > 0 ? venta.fiado : cobrado)}</strong></div>}
        <Papel ref={papel} datos={{ ...venta, numero, total, vendedor: quien.nombre, cliente: cliente?.nombre ?? null, saldo: venta.fiado > 0 ? cliente?.saldo ?? null : null }} />
      </div>
    </Modal>
  )
}
