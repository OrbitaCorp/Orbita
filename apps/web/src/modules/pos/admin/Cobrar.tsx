import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Modal, Nota } from '@/design-system/reservas/piezas'
import { SIN_COBRAR, cobrar, falta, quitarPago, type Cobro, type MedioDeCobro } from '../datos/cobro'
import { nuevoId, pendientes } from '../datos/motor'
import { textoDelPapel, vueltoDe } from '../datos/papel'
import { MEDIOS, billetes, leerImporte, nombreMedio, paraCampo, pesos, sumar } from '../datos/plata'
import { VACIO, paraGuardar, totalVendido } from '../datos/ticket'
import type { MedioCobro } from '../datos/api'
import type { Metodo, OpVenta, Proveedor } from '../datos/tipos'
import { ElegirCliente } from './Clientes'
import { EsperarCobro, PROVEEDORES, PagosSueltos } from './EsperarCobro'
import { FacturaVenta } from './Facturas'
import { Importe } from './Importe'
import { Papel, type PapelRef } from './Papel'
import { usePos } from './usePos'

/** Las cuotas más usadas. Payway las pide antes de pasar la tarjeta; los demás posnet las preguntan ellos. */
const CUOTAS = [1, 3, 6, 12]
/** Con quién puede cobrar esta caja sola, según el medio. Vacío: se anota a mano. */
export function quienesCobran(medio: MedioDeCobro, qr: boolean, posnets: Proveedor[]): Proveedor[] {
  if (medio === 'QR') return [...(qr ? ['MERCADOPAGO' as const] : []), ...posnets.filter(p => p === 'PAYWAY')]
  return medio === 'DEBIT_CARD' || medio === 'CREDIT_CARD' ? posnets : []
}
const rotulo = (m: MedioDeCobro) => (m === 'FIADO' ? 'Fiado' : nombreMedio(m))

export function Cobrar({ onCerrar, onListo }: { onCerrar: () => void; onListo: (v: OpVenta, aFavor: number) => void }) {
  const { base, estado, tiene, mostrador, setTicket, hacer, cuentaDe } = usePos()
  const { ticket } = mostrador
  // Fija mientras se cobra: si justo cambia una promoción (o el día), no se mueve el total con un pago ya anotado.
  const [{ aCobrar: total, descuento, cupon, promos, porRenglon, sena, cambio, aFavor }] = useState(() => cuentaDe(ticket))
  const [cobro, setCobro] = useState<Cobro>(SIN_COBRAR)
  const [medio, setMedio] = useState<MedioDeCobro>('CASH')
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [eligiendo, setEligiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Lo que ya se pagó en esta venta con el QR o el posnet de la caja. Esa plata entró: no se quita, y si se cierra sin terminar la venta
  // vuelve a aparecer en el próximo cobro.
  const [hechosAca, setHechosAca] = useState<{ id: string; medio: Metodo }[]>([])
  const [pidiendo, setPidiendo] = useState<{ monto: number; medio: MedioCobro; proveedor: Proveedor; cuotas?: number } | null>(null)
  const [cuotas, setCuotas] = useState(1)
  const [elegido, setElegido] = useState<Proveedor | null>(null)
  const [aMano, setAMano] = useState(false)
  const [dudoso, setDudoso] = useState(false)
  // Pagar una parte así y el resto con otra cosa: el importe se escribe recién ahí. En efectivo va siempre, por el vuelto.
  const [porParte, setPorParte] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  const resta = falta(total, cobro)
  const cliente = base.clientes.find(c => c.id === ticket.clienteId) ?? null
  const escrito = texto.trim() ? leerImporte(texto) : null
  const parcial = escrito !== null && escrito < resta
  const vuelto = medio === 'CASH' && escrito !== null && escrito > resta ? sumar(escrito, -resta) : 0
  const quedaria = cliente && medio === 'FIADO' ? sumar(cliente.saldo, cobro.fiado, escrito ?? resta) : 0
  const pasaLimite = cliente?.limite != null && quedaria > cliente.limite

  const conectada = estado.conexion === 'conectada'
  const posnets = base.posnets ?? []
  const quienes = conectada ? quienesCobran(medio, !!base.qr, posnets) : []
  const quien = quienes.find(p => p === elegido) ?? quienes[0]
  // Lo que en esta caja se cobra solo; lo demás se anota a mano.
  const solo: { medio: MedioCobro; proveedor: Proveedor } | null = quien && !aMano ? { medio: medio as MedioCobro, proveedor: quien } : null
  const enPantalla = solo?.medio === 'QR' && solo.proveedor === 'MERCADOPAGO'
  const pideCuotas = solo?.proveedor === 'PAYWAY' && solo.medio !== 'DEBIT_CARD'

  const elegir = (m: MedioDeCobro) => { setMedio(m); setAMano(false); setCuotas(1); setTexto(''); setError(''); setPorParte(false); campo.current?.focus() }

  const confirmar = async () => {
    if (guardando) return
    if (texto.trim() && escrito === null) { setError('Escribí el importe en números. Por ejemplo: 1500.'); return }
    if (medio === 'FIADO' && !ticket.clienteId) { setEligiendo(true); return }
    // Con descuento del 100% no hay nada que cobrar.
    const r = resta === 0 ? { cobro } : cobrar(total, cobro, medio, escrito)
    if (!r.cobro) { setError(r.error); return }
    if (resta > 0 && solo) { setError(''); setDudoso(false); setPidiendo({ monto: escrito ?? resta, ...solo, ...(pideCuotas && { cuotas }) }); return }
    await avanzar(r.cobro, medio, hechosAca)
  }
  /** Se pagó con el QR o el posnet: se suma con lo que usó de verdad, y si con eso alcanza la venta se cierra sola. */
  const pagado = (c: { id: string; monto: number; medio: MedioCobro }) => {
    setPidiendo(null)
    const r = cobrar(total, cobro, c.medio, c.monto)
    if (!r.cobro) { setError(r.error); return }
    const van = [...hechosAca, { id: c.id, medio: c.medio }]
    setHechosAca(van)
    void avanzar(r.cobro, c.medio, van)
  }
  const avanzar = async (nuevo: Cobro, con: MedioDeCobro, mp: typeof hechosAca) => {
    setCobro(nuevo)
    if (falta(total, nuevo) > 0) { setTexto(''); setError(''); setPorParte(false); setMedio(con === 'CASH' ? 'TRANSFER' : 'CASH'); campo.current?.focus(); return }
    setGuardando(true)
    const op = await hacer({
      tipo: 'venta', id: nuevoId(), cajaId: base.caja?.id ?? null, clienteId: ticket.clienteId,
      renglones: paraGuardar(ticket.renglones, porRenglon),
      promos, ...(cupon && { cupon }), descuento, pagos: nuevo.pagos, fiado: nuevo.fiado, recibido: nuevo.recibido, ...(mp.length && { cobros: mp.map(c => c.id) }),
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
  // Los que ya están en una venta que todavía no se mandó: para la API siguen sueltos.
  const enCamino = pendientes(estado.cola).flatMap(x => (x.op.tipo === 'venta' ? x.op.cobros ?? [] : []))
  const sinRed = estado.conexion !== 'conectada' && (medio === 'QR' || medio === 'DEBIT_CARD' || medio === 'CREDIT_CARD' || medio === 'TRANSFER')

  return (
    <>
      <Modal titulo="Cobrar" onCerrar={onCerrar} onEnviar={() => void confirmar()} ancho={560} foco={campo}
        pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--ancho pos-cobrar" disabled={guardando}>
          {resta === 0 ? 'Confirmar' : medio === 'FIADO' && !ticket.clienteId ? 'Elegir a quién se le fía' : solo ? `${enPantalla ? 'Mostrar el QR de' : 'Mandar al posnet'} ${pesos(parcial ? escrito : resta)}` : parcial ? `Sumar ${pesos(escrito)} y seguir` : medio === 'FIADO' ? `Fiar ${pesos(resta)}` : `Cobrar ${pesos(resta)}`}
        </button>}>
        <div className="pos-pila">
          <div>
            <div className="rv-muted" style={{ fontSize: 14 }}>{hechos.length ? `Falta cobrar, de ${pesos(total)}` : 'A cobrar'}</div>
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
                    {!hechosAca.some(c => c.medio === h.medio) && <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Quitar ${rotulo(h.medio)}`} onClick={() => setCobro(c => quitarPago(c, h.medio))}><X size={16} /></button>}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="pos-opciones pos-medios" role="group" aria-label="Medio de pago">
            {MEDIOS.map(m => <button key={m.id} type="button" className="rv-btn" aria-pressed={medio === m.id} onClick={() => elegir(m.id)}>{m.nombre}</button>)}
            {tiene('fiado') && <button type="button" className="rv-btn" aria-pressed={medio === 'FIADO'} onClick={() => elegir('FIADO')}>Fiado</button>}
          </div>
          {(medio === 'CASH' || porParte) && <Importe ref={campo} label={medio === 'CASH' ? '¿Con cuánto paga?' : medio === 'FIADO' ? '¿Cuánto queda fiado?' : '¿Cuánto paga así?'} value={texto} onChange={v => { setTexto(v); setError('') }}
            placeholder={paraCampo(resta)} error={error} ayuda={medio === 'CASH' ? 'Vacío es justo. Si pone menos, después elegís cómo paga el resto.' : 'Después elegís cómo paga el resto.'} />}
          {medio === 'CASH' && billetes(resta).length > 0 && (
            <div className="pos-opciones pos-atajos" role="group" aria-label="Billetes">
              {billetes(resta).map(b => <button key={b} type="button" className="rv-btn pos-n" onClick={() => { setTexto(paraCampo(b)); setError(''); campo.current?.focus() }}>{pesos(b)}</button>)}
            </div>
          )}
          {vuelto > 0 && <div className="pos-vuelto" role="status"><span>Vuelto</span><strong className="pos-n">{pesos(vuelto)}</strong></div>}
          {medio === 'FIADO' && cliente && (
            <div className="pos-vuelto" data-tono={pasaLimite ? 'aviso' : undefined}>
              <span>{cliente.nombre} queda debiendo{pasaLimite ? `, y su límite es ${pesos(cliente.limite!)}` : ''}</span><strong className="pos-n">{pesos(quedaria)}</strong>
            </div>
          )}
          {(base.qr || posnets.length > 0) && conectada && resta > 0 && <PagosSueltos resta={resta} usados={[...hechosAca.map(c => c.id), ...enCamino]} onUsar={pagado} />}
          {solo && quienes.length > 1 && (
            <div className="pos-opciones" role="group" aria-label="Dónde se cobra">
              {quienes.map(p => <button key={p} type="button" className="rv-btn" aria-pressed={quien === p} onClick={() => setElegido(p)}>{medio === 'QR' && p === 'MERCADOPAGO' ? 'QR en esta pantalla' : `Posnet de ${PROVEEDORES[p]}`}</button>)}
            </div>
          )}
          {pideCuotas && (
            <div className="pos-opciones" role="group" aria-label="Cuotas">
              {CUOTAS.map(c => <button key={c} type="button" className="rv-btn pos-n" aria-pressed={cuotas === c} onClick={() => setCuotas(c)}>{c === 1 ? 'Un pago' : `${c} cuotas`}</button>)}
            </div>
          )}
          {resta > 0 && (solo || (medio !== 'CASH' && !porParte)) && <div className="pos-enlaces">
            {solo && <button type="button" className="pos-enlace" onClick={() => setAMano(true)}>{medio === 'QR' ? 'Ya pagó con otro QR' : 'Ya pagó en otro posnet'}</button>}
            {medio !== 'CASH' && !porParte && <button type="button" className="pos-enlace" onClick={() => { setPorParte(true); setTimeout(() => campo.current?.focus(), 0) }}>Pagar una parte con otro medio</button>}
          </div>}
          {dudoso && <Nota tono="aviso">No pudimos confirmar que ese cobro quedó cancelado. Antes de cobrar de otra forma, fijate que no lo hayan pagado.</Nota>}
          {sinRed && <Nota tono="aviso">No hay internet en este dispositivo. Antes de entregar, fijate que el pago haya llegado.</Nota>}
          </>}
        </div>
      </Modal>
      {pidiendo && <EsperarCobro {...pidiendo} onPagado={pagado} onCerrar={d => { setPidiendo(null); setDudoso(d) }} />}
      {eligiendo && <ElegirCliente encima onCerrar={() => setEligiendo(false)} onElegir={id => { setTicket(t => ({ ...t, clienteId: id })); setEligiendo(false) }} soloConNombre />}
    </>
  )
}

/** La venta ya hecha: el vuelto, bien grande, y el ticket. Con Enter se sigue con la próxima. */
export function VentaHecha({ venta, aFavor = 0, onCerrar }: { venta: OpVenta; aFavor?: number; onCerrar: () => void }) {
  const { base, estado, quien, gestiona, puede } = usePos()
  const papel = useRef<PapelRef>(null)
  const seguir = useRef<HTMLButtonElement>(null)
  const total = totalVendido(venta)
  const vuelto = sumar(vueltoDe(venta), aFavor)
  const cobrado = sumar(...venta.pagos.map(p => p.monto))
  const cliente = base.clientes.find(c => c.id === venta.clienteId) ?? null
  const numero = estado.numeros[venta.id] ?? null
  const datos = { ...venta, numero, total, vendedor: quien.nombre, cliente: cliente?.nombre ?? null, saldo: venta.fiado > 0 ? cliente?.saldo ?? null : null }
  return (
    <Modal titulo="Venta hecha" bajada={numero ? `Nº ${numero}` : estado.conexion === 'conectada' ? undefined : 'Quedó en este dispositivo. Se manda y se numera sola cuando vuelva internet.'} onCerrar={onCerrar} foco={seguir} ancho={480}
      pie={<button ref={seguir} type="button" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" onClick={onCerrar}>Nueva venta</button>}>
      <div className="pos-pila">
        {vuelto > 0
          ? <div className="pos-dale" role="status"><span>{aFavor > 0 ? 'Devolvele' : 'Dale de vuelto'}</span><strong className="pos-n">{pesos(vuelto)}</strong></div>
          : <div className="pos-dale" role="status"><span>{venta.fiado > 0 ? 'Quedó fiado' : 'Cobrado'}</span><strong className="pos-n">{pesos(venta.fiado > 0 ? venta.fiado : cobrado)}</strong></div>}
        <div className="pos-opciones">
          <button type="button" className="rv-btn" onClick={() => papel.current?.imprimir()}>Imprimir ticket</button>
          <a className="rv-btn" href={`https://wa.me/?text=${encodeURIComponent(textoDelPapel(datos, base.negocio))}`} target="_blank" rel="noopener noreferrer">Mandar por WhatsApp</a>
        </div>
        {numero !== null && estado.conexion === 'conectada' && <FacturaVenta id={venta.id} anulada={false} gestiona={gestiona} devuelve={puede('devoluciones')} conDevolucion={false} />}
        <div className="pos-fuera" aria-hidden><Papel ref={papel} datos={datos} /></div>
      </div>
    </Modal>
  )
}
