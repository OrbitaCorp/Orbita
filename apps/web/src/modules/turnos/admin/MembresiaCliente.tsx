// La membresía de una persona, en su ficha (Clientes): qué plan tiene, hasta cuándo, qué le queda este mes, sus pagos y
// lo que se puede hacer (anotar un pago, pausarla, darla de baja). Solo aparece si el negocio las usa (Avanzado →
// Membresías) o si la persona tuvo una. Como en los puntos, manda la API: acá se pide y se muestra cómo quedó.
import { useEffect, useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { ReservasApiError } from '@/lib/reservasApi/cliente'
import type { MembresiaDeCliente, PagoMembresia as Pago } from '@/lib/reservasApi/turnos'
import { useOrigenTurnos } from '../datos/origen'
import { SITUACION_TXT, deQueEs, diaCorto, medioTxt, pideCobro, quedanTxt, type PlanMembresia } from '../datos/membresias'
import { pesos } from '@/modules/turnos/datos'
import { PagoMembresia } from './PagoMembresia'
import { ErrorCampo } from './piezasPanel'

const mensaje = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
/** Cuántos pagos se ven antes de "Ver todos". */
const A_LA_VISTA = 3

type Confirmar = { que: 'pausar' } | { que: 'baja' } | { que: 'deshacer'; pago: Pago }

export function MembresiaCliente({ clave, nombre, servicios, onCambio }: { clave: string; nombre: string; servicios: { id: string; nombre: string }[]; onCambio?: () => void }) {
  const { avanzado } = useOrigenTurnos()
  const [m, setM] = useState<MembresiaDeCliente | null>(null)
  const [planes, setPlanes] = useState<PlanMembresia[]>([])
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)
  const [pagando, setPagando] = useState(false)
  const [confirmar, setConfirmar] = useState<Confirmar | null>(null)
  const [listo, setListo] = useState<string | null>(null)
  const [todos, setTodos] = useState(false)
  const [haciendo, setHaciendo] = useState(false)

  useEffect(() => {
    if (!avanzado) return
    let vivo = true
    Promise.all([avanzado.membresiaDe(clave), avanzado.leer()]).then(
      ([x, c]) => { if (vivo) { setM(x); setPlanes(c.membresias.activa ? c.membresias.planes : []); setError(null) } },
      e => { if (vivo && !(e instanceof ReservasApiError && (e.status === 403 || e.status === 404))) setError(mensaje(e)) },
    )
    return () => { vivo = false }
  }, [avanzado, clave, vuelta])

  if (error) return <p role="alert" className="rv-ayuda" style={{ margin: '0 0 18px', fontSize: 13 }}>No pudimos traer su membresía. <button type="button" className="rv-link" onClick={() => setVuelta(v => v + 1)}>Reintentar</button></p>
  if (!m || !avanzado) return null
  const x = m.membresia
  const deOferta = planes.filter(p => p.activo)
  // El que ya tiene va primero, aunque ya no se ofrezca: renovarlo es lo más común.
  const opciones = x ? [planes.find(p => p.id === x.plan.id) ?? x.plan, ...deOferta.filter(p => p.id !== x.plan.id)] : deOferta
  if (!x && !m.pagos.length && (!deOferta.length || !m.puedeCobrar)) return null

  const quedo = (nuevo: MembresiaDeCliente | null, texto: string) => { setM(nuevo); setListo(texto); setPagando(false); setConfirmar(null); onCambio?.() }
  const retomar = async () => {
    if (!x || haciendo) return
    setHaciendo(true); setListo(null)
    try { quedo(await avanzado.cambiarMembresia(x.id, 'retomar'), 'La retomó: le sumamos los días que estuvo en pausa.') } catch (e) { setListo(mensaje(e)) }
    setHaciendo(false)
  }
  const pagos = todos ? m.pagos : m.pagos.slice(0, A_LA_VISTA)
  const cuando = !x ? null : x.situacion === 'PAUSADA' ? 'En pausa' : !x.hasta ? SITUACION_TXT[x.situacion]
    : `${x.situacion === 'VENCIDA' ? 'Venció el' : x.situacion === 'EN_GRACIA' ? 'Venció, le vale igual. Era hasta el' : 'Hasta el'} ${diaCorto(x.hasta)}`

  return (
    <section aria-label="Membresía" style={{ marginBottom: 20 }}>
      <div className="rv-entre" style={{ marginBottom: 6 }}>
        <span className="rv-rotulo">Membresía</span>
        {m.puedeCobrar && opciones.length > 0 && x?.situacion !== 'PAUSADA' && (
          <button type="button" className={x && pideCobro(x.situacion) ? 'rv-btn rv-btn--sm rv-btn--primario' : 'rv-btn rv-btn--sm'} onClick={() => { setListo(null); setPagando(true) }}>{x ? 'Registrar pago' : 'Darle una'}</button>
        )}
        {x?.situacion === 'PAUSADA' && m.puedeCambiar && <button type="button" className="rv-btn rv-btn--sm" disabled={haciendo} onClick={() => void retomar()}>Retomar</button>}
      </div>

      {x ? <>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-muted)' }}>
          <b style={{ display: 'block', fontSize: 17, fontWeight: 600, color: 'var(--color-text)', overflowWrap: 'anywhere' }}>{x.plan.nombre}</b>
          <span className="rv-num" style={pideCobro(x.situacion) ? { color: 'var(--chip-warning-fg)' } : undefined}>{cuando}</span>
        </p>
        {x.uso?.renglones.map(u => (
          <div key={u.renglon} className="tu-cli-unida">
            <span><b>{deQueEs(u.servicios, servicios)}</b></span>
            <span className="rv-num" style={{ flexShrink: 0, fontSize: 13, color: 'var(--color-text)' }}>{quedanTxt(u, 'Le')}</span>
          </div>
        ))}
      </> : <p className="rv-ayuda" style={{ margin: 0, fontSize: 13 }}>Hoy no tiene ninguna.</p>}
      <p role="status" className="rv-ayuda" style={{ margin: listo ? '6px 0 0' : 0, fontSize: 13, color: 'var(--color-text)' }}>{listo}</p>

      {pagos.length > 0 && <div style={{ marginTop: 10 }}>
        <span className="rv-ayuda" style={{ fontSize: 12.5 }}>Pagos</span>
        {pagos.map(p => (
          <div key={p.id} className="tu-cli-hist">
            <span className="tu-cli-hist-cuando rv-num">{diaCorto(p.fecha)}</span>
            <span className="tu-cli-hist-que">{medioTxt(p.medio)}<small>{[p.plan, p.meses > 1 ? `${p.meses} meses` : '', p.nota ?? ''].filter(Boolean).join(' · ')}</small></span>
            {p.ultimo && m.puedeCambiar && <button type="button" className="rv-link" onClick={() => { setListo(null); setConfirmar({ que: 'deshacer', pago: p }) }} aria-label={`Deshacer el pago del ${diaCorto(p.fecha)}`}>Deshacer</button>}
            <span className="rv-num" style={{ flexShrink: 0, fontWeight: 600, color: 'var(--color-text)' }}>{pesos(p.monto)}</span>
          </div>
        ))}
        {m.pagos.length > A_LA_VISTA && <button type="button" className="rv-link" aria-expanded={todos} onClick={() => setTodos(v => !v)}>{todos ? 'Ver menos' : `Ver los ${m.pagos.length} pagos`}</button>}
      </div>}

      {x && m.puedeCambiar && (
        <div style={{ display: 'flex', gap: 18, marginTop: 8 }}>
          {x.situacion !== 'PAUSADA' && x.situacion !== 'SIN_PAGAR' && x.situacion !== 'VENCIDA' && <button type="button" className="rv-link" onClick={() => { setListo(null); setConfirmar({ que: 'pausar' }) }}>Pausar</button>}
          <button type="button" className="rv-link" onClick={() => { setListo(null); setConfirmar({ que: 'baja' }) }}>Dar de baja</button>
        </div>
      )}

      {pagando && (
        <PagoMembresia nombre={nombre} planes={opciones} planId={x?.plan.id} renueva={!!x}
          pagar={d => avanzado.pagarMembresia({ clave, ...d })} dar={x ? undefined : id => avanzado.darMembresia(clave, id)}
          onCerrar={() => setPagando(false)} onListo={quedo} />
      )}
      {x && confirmar && (
        <Seguro {...TEXTOS(confirmar, nombre)} onCerrar={() => setConfirmar(null)}
          hacer={async () => quedo(confirmar.que === 'deshacer' ? await avanzado.deshacerPago(x.id, confirmar.pago.id) : await avanzado.cambiarMembresia(x.id, confirmar.que),
            confirmar.que === 'deshacer' ? 'Se sacó ese pago.' : confirmar.que === 'pausar' ? 'Quedó en pausa.' : 'Ya no tiene membresía.')} />
      )}
    </section>
  )
}

const TEXTOS = (c: Confirmar, nombre: string) => c.que === 'pausar'
  ? { titulo: '¿Pausarla?', texto: `Mientras esté en pausa, ${nombre} paga sus turnos como siempre. Al retomarla recupera los días que le quedaban.`, boton: 'Pausar' }
  : c.que === 'baja'
    ? { titulo: '¿Darla de baja?', texto: `Los próximos turnos de ${nombre} vuelven a su precio. Los pagos quedan guardados.`, boton: 'Dar de baja' }
    : { titulo: '¿Deshacer ese pago?', texto: `Se borran los ${pesos(c.pago.monto)} del ${diaCorto(c.pago.fecha)} y la membresía vuelve a como estaba antes.`, boton: 'Deshacer' }

function Seguro({ titulo, texto, boton, hacer, onCerrar }: { titulo: string; texto: string; boton: string; hacer: () => Promise<void>; onCerrar: () => void }) {
  const [haciendo, setHaciendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const si = async () => {
    setHaciendo(true); setError(null)
    try { await hacer() } catch (e) { setError(mensaje(e)); setHaciendo(false) }
  }
  return (
    <Modal encima ancho={440} titulo={titulo} bajada={texto} onCerrar={onCerrar}
      pie={<><button type="button" className="rv-btn" onClick={onCerrar}>Volver</button><button type="button" className="rv-btn rv-btn--primario" disabled={haciendo} onClick={() => void si()}>{boton}</button></>}>
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </Modal>
  )
}
