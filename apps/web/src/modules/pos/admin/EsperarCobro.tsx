// Cobrar sin escribir el importe dos veces: el QR en la pantalla, o el importe mandado al posnet. En los dos la caja se entera sola
// cuando se paga. El contrato: apps/api/src/pos-cobros/pos-cobros.service.ts. Se deja listo en ConfigurarMp, ConfigurarPayway, ConfigurarNave y ConfigurarClover.
import { useEffect, useRef, useState } from 'react'
import { Modal, Nota } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { PosApiError, posApi, type CobroDeCaja, type MedioCobro, type PagoSuelto } from '../datos/api'
import { nuevoId } from '../datos/motor'
import { nombreMedio, pesos } from '../datos/plata'
import type { Metodo, Proveedor } from '../datos/tipos'
import { claveDeCaja } from '../datos/motor'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

const CADA_MS = 2_000
/** Payway pide que no se le pregunte más seguido. */
const CADA_PAYWAY_MS = 5_000
const SIN_RED_MS = 4_000
/** Lo que se espera a que el posnet confirme que lo canceló antes de dejar salir igual. */
const PACIENCIA_MS = 8_000

export const PROVEEDORES: Record<Proveedor, string> = { MERCADOPAGO: 'Mercado Pago', PAYWAY: 'Payway', NAVE: 'Nave', CLOVER: 'Clover' }
/** "con QR", "con tarjeta de débito". */
export const conQue = (m: Metodo) => (m === 'QR' ? 'con QR' : m === 'DEBIT_CARD' || m === 'CREDIT_CARD' ? `con tarjeta de ${nombreMedio(m).toLowerCase()}` : `con ${nombreMedio(m).toLowerCase()}`)

/** Pide el cobro y espera el pago. `onPagado` se llama una sola vez; `onCerrar(true)` si no se pudo confirmar que quedó cancelado. */
export function EsperarCobro({ monto, medio, proveedor, cuotas, onPagado, onCerrar }: { monto: number; medio: MedioCobro; proveedor: Proveedor; cuotas?: number; onPagado: (c: CobroDeCaja) => void; onCerrar: (dudoso: boolean) => void }) {
  const { estado } = usePos()
  const puesto = claveDeCaja(estado)
  // El QR de Payway lo muestra el aparato; el de Mercado Pago, esta pantalla.
  const conQr = medio === 'QR'
  const posnet = !conQr || proveedor !== 'MERCADOPAGO'
  // `vuelta` pide de nuevo el mismo cobro: si se cortó la respuesta, la API sigue el que ya había mandado.
  const [intento, setIntento] = useState(() => ({ id: nuevoId(), vuelta: 0 }))
  const [cobro, setCobro] = useState<CobroDeCaja | null>(null)
  const [falla, setFalla] = useState<{ texto: string; pasajera: boolean } | null>(null)
  const [sinRed, setSinRed] = useState(false)
  const [cancelando, setCancelando] = useState<'no' | 'si' | 'tarda'>('no')
  const avisos = useRef({ onPagado, onCerrar })
  const cancela = useRef(false)
  const terminado = useRef(false)
  useEffect(() => { avisos.current = { onPagado, onCerrar } })

  useEffect(() => {
    let vigente = true
    let reloj: ReturnType<typeof setTimeout> | undefined
    const seguir = (c: CobroDeCaja) => {
      if (!vigente || terminado.current) return
      setSinRed(false)
      setCobro(c)
      if (c.estado === 'PAGADO') { terminado.current = true; avisos.current.onPagado(c) }
      else if (c.estado === 'PENDIENTE') reloj = setTimeout(mirar, proveedor === 'PAYWAY' ? CADA_PAYWAY_MS : CADA_MS)
      else if (cancela.current) { terminado.current = true; avisos.current.onCerrar(false) }
    }
    const mirar = () => { posApi.verCobro(intento.id).then(seguir, () => { if (vigente) { setSinRed(true); reloj = setTimeout(mirar, SIN_RED_MS) } }) }
    posApi.crearCobro({ id: intento.id, monto, medio, proveedor, puesto, cuotas }).then(c => {
      // Se tocó cancelar antes de que existiera.
      if (cancela.current && c.estado === 'PENDIENTE') posApi.cancelarCobro(intento.id).catch(() => {})
      seguir(c)
    }, (e: Error) => { if (vigente) setFalla({ texto: e.message, pasajera: e instanceof PosApiError && e.pasajero }) })
    return () => { vigente = false; clearTimeout(reloj) }
  }, [intento, monto, medio, proveedor, puesto, cuotas])

  useEffect(() => {
    if (cancelando !== 'si') return
    const reloj = setTimeout(() => setCancelando('tarda'), PACIENCIA_MS)
    return () => clearTimeout(reloj)
  }, [cancelando])

  const otro = () => { setCobro(null); setSinRed(false); setIntento(a => (falla?.pasajera ? { ...a, vuelta: a.vuelta + 1 } : { id: nuevoId(), vuelta: 0 })); setFalla(null) }
  const cerrar = () => {
    if (terminado.current) return
    // Sin respuesta al pedirlo: al posnet le pudo haber llegado. Se intenta sacarlo igual.
    if (falla) { if (falla.pasajera) posApi.cancelarCobro(intento.id).catch(() => {}); onCerrar(falla.pasajera && posnet); return }
    if (cobro && cobro.estado !== 'PENDIENTE') { onCerrar(false); return }
    // No se sabe si llegó al posnet: no hay qué cancelar desde acá.
    if (cancelando === 'tarda' || cobro?.dudoso) { terminado.current = true; onCerrar(true); return }
    if (cancelando === 'si') return
    cancela.current = true
    setCancelando('si')
    // Lo que quede de esto lo cuenta la consulta de cada dos segundos: cancelado, o pagado justo antes.
    posApi.cancelarCobro(intento.id).catch(() => {})
  }
  const caido = !!cobro && cobro.estado !== 'PENDIENTE' && cobro.estado !== 'PAGADO' && cancelando === 'no'
  const espera = sinRed ? 'Se cortó internet. Apenas vuelva, vemos si se pagó.'
    : cobro?.dudoso ? `Se cortó la conexión y no sabemos si llegó al posnet. Si el importe aparece ahí, ${conQr ? 'que escaneen el QR' : 'pasá la tarjeta'}. Si no, tocá «Cobrar de otra forma» y mandalo de nuevo.`
    : cobro?.aprobado ? 'La tarjeta ya pasó. Confirmando el pago…'
    : cancelando === 'tarda' ? posnet ? `El posnet no lo canceló. Cancelalo ahí${proveedor === 'CLOVER' ? '' : ', con el botón rojo'}.` : 'Mercado Pago tarda en confirmar que se canceló.'
      : cancelando === 'si' ? 'Cancelando…'
        : !posnet ? 'Esperando el pago. Se escanea con Mercado Pago.'
          : cobro?.enPosnet ? conQr ? 'El QR ya está en el posnet. Se escanea con el celular.' : 'Ya está en el posnet. Pasá, apoyá o insertá la tarjeta.' : proveedor === 'CLOVER' ? 'Mandándolo al Clover. Si no aparece, fijate que esté prendido y con la app Cloud Pay Display abierta.' : 'Mandándolo al posnet. Si no aparece, fijate que esté prendido y con internet, y tocá el botón verde.'
  return (
    <Modal titulo={posnet ? `Cobrar ${conQue(medio)}` : 'Cobrar con QR'} encima onCerrar={cerrar} ancho={420} pie={<>
      <button type="button" className="rv-btn" disabled={cancelando === 'si'} onClick={cerrar}>{cancelando === 'si' ? 'Cancelando…' : cancelando === 'tarda' ? 'Salir igual' : 'Cobrar de otra forma'}</button>
      {(falla || caido) && <button type="button" className="rv-btn rv-btn--primario" onClick={otro}>{posnet ? 'Probar de nuevo' : 'Mostrar otro QR'}</button>}
    </>}>
      <div className="pos-qr" data-posnet={posnet || undefined}>
        <div className="pos-grande pos-n">{pesos(monto)}</div>
        {falla ? <Nota tono="aviso">{falla.texto}</Nota>
          : caido ? <Nota tono="aviso">{cobro.motivo ?? (cobro.estado === 'VENCIDO' ? 'Pasó el tiempo y no se pagó.' : posnet ? 'No se pudo cobrar en el posnet.' : 'El QR ya no sirve.')}</Nota>
            : cobro && (posnet || cobro.imagen) ? <>
              {/* eslint-disable-next-line @next/next/no-img-element -- es una imagen armada en el momento, no un archivo */}
              {cobro.imagen && <img src={cobro.imagen} alt={`Código QR para pagar ${pesos(monto)}`} width={280} height={280} />}
              <p role="status">{espera}</p>
            </> : <Cargando texto={posnet ? 'Mandándolo al posnet…' : 'Armando el QR…'} />}
      </div>
    </Modal>
  )
}

/** Lo que se pagó con el QR o el posnet de la caja y no quedó en ninguna venta. `usados`: los que ya están en esta venta o esperando mandarse. */
export function PagosSueltos({ resta, usados, onUsar }: { resta: number; usados: string[]; onUsar: (c: PagoSuelto) => void }) {
  const { estado, puede, avisar } = usePos()
  const puesto = claveDeCaja(estado)
  const { datos, recargar } = useTraer(() => posApi.pagosSueltos(puesto), puesto)
  const [devolver, setDevolver] = useState<PagoSuelto | null>(null)
  const quedan = (datos ?? []).filter(c => !usados.includes(c.id))
  if (!quedan.length) return null
  return <>
    {quedan.map(c => (
      <Nota key={c.id} tono="aviso">
        Pagaron {pesos(c.monto)} {conQue(c.medio)}{c.pagadoEn ? ` a las ${new Date(c.pagadoEn).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}` : ''} y no quedó en ninguna venta.
        <span className="pos-opciones" style={{ marginTop: 8 }}>
          {c.monto <= resta && <button type="button" className="rv-btn" onClick={() => onUsar(c)}>Usarlo en esta venta</button>}
          {puede('devoluciones') && <button type="button" className="rv-btn" onClick={() => setDevolver(c)}>Devolverlo</button>}
        </span>
      </Nota>
    ))}
    {devolver && <DevolverCobro cobro={devolver} onCerrar={() => setDevolver(null)} onListo={() => { setDevolver(null); avisar('Plata devuelta'); recargar() }} />}
  </>
}

/** Devuelve la plata, con su confirmación. Con Payway se termina en el posnet: espera a que lo haga. `yaConfirmado`: arranca sola. */
export function DevolverCobro({ cobro, yaConfirmado, onCerrar, onListo }: { cobro: { id: string; monto: number; proveedor: Proveedor }; yaConfirmado?: boolean; onCerrar: () => void; onListo: () => void }) {
  const [paso, setPaso] = useState<'preguntar' | 'pidiendo' | 'posnet'>(yaConfirmado ? 'pidiendo' : 'preguntar')
  const [enPosnet, setEnPosnet] = useState(false)
  const [error, setError] = useState('')
  const listo = useRef(onListo)
  useEffect(() => { listo.current = onListo })

  useEffect(() => {
    if (paso === 'preguntar') return
    let vigente = true
    let reloj: ReturnType<typeof setTimeout> | undefined
    const seguir = (c: CobroDeCaja) => {
      if (!vigente) return
      if (c.estado === 'DEVUELTO') { listo.current(); return }
      if (!c.devolviendo) { setError(c.motivo ?? 'No se llegó a devolver. Probá de nuevo.'); setPaso('preguntar'); return }
      setEnPosnet(c.enPosnet)
      if (paso === 'pidiendo') setPaso('posnet'); else reloj = setTimeout(mirar, CADA_MS)
    }
    const mirar = () => { posApi.verCobro(cobro.id).then(seguir, () => { if (vigente) reloj = setTimeout(mirar, SIN_RED_MS) }) }
    if (paso === 'pidiendo') posApi.devolverCobro(cobro.id).then(seguir, (e: Error) => { if (vigente) { setError(e.message); setPaso('preguntar') } })
    else reloj = setTimeout(mirar, CADA_MS)
    return () => { vigente = false; clearTimeout(reloj) }
  }, [paso, cobro.id])

  const espera = paso !== 'preguntar'
  return (
    <Modal titulo={espera ? `Devolver ${pesos(cobro.monto)}` : `¿Devolver ${pesos(cobro.monto)}?`} encima onCerrar={onCerrar} ancho={420} pie={<>
      <button type="button" className="rv-btn" onClick={onCerrar}>{espera ? 'Cerrar' : 'Volver'}</button>
      {!espera && <button type="button" className="rv-btn rv-btn--primario" onClick={() => { setError(''); setPaso('pidiendo') }}>Devolver la plata</button>}
    </>}>
      <div className="pos-pila">
        {error && <Nota tono="aviso">{error}</Nota>}
        {paso === 'pidiendo' ? <Cargando texto="Devolviendo…" />
          : <p className="rv-bajada" style={{ margin: 0 }} role={espera ? 'status' : undefined}>{paso === 'posnet'
            ? enPosnet ? 'Ya está en el posnet. Seguí los pasos ahí: puede pedir la tarjeta con la que se pagó.' : 'Mandándolo al posnet. Si no aparece, fijate que esté prendido y con internet.'
            : cobro.proveedor === 'PAYWAY' ? 'Se termina en el posnet de Payway, que puede pedir la tarjeta con la que se pagó. No se puede deshacer.' : `Sale de tu cuenta de ${PROVEEDORES[cobro.proveedor]} y le vuelve a quien pagó.${cobro.proveedor === 'CLOVER' ? ' El Clover tiene que estar prendido.' : ''} No se puede deshacer.`}</p>}
      </div>
    </Modal>
  )
}
