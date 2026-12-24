// Los puntos de una persona, en su ficha (Clientes): el saldo, los premios que
// puede llevarse, sumar o restar a mano y los movimientos. Solo aparece si el
// negocio usa puntos (Avanzado → Tarjeta de fidelidad) y la persona tiene
// ficha: si la API dice null, no hay permiso o es una versión anterior, no se
// muestra nada. Quien manda es la API: acá se pide y se muestra cómo quedó.
import { useEffect, useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { ReservasApiError, claveDeIntento } from '@/lib/reservasApi/cliente'
import type { PremioConPuntos, PuntosDeCliente } from '@/lib/reservasApi/tipos'
import { useOrigenTurnos } from '../datos/origen'
import { LIMITES_PUNTOS, puntosTxt, venceTxt } from '../datos/puntos'
import { Campo, Segmentado } from './configuracion/ui'
import { ErrorCampo } from './piezasPanel'

const mensaje = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: '2-digit' })
/** Cuántos movimientos se ven antes de "Ver todos". */
const A_LA_VISTA = 5

export function PuntosCliente({ clave, nombre }: { clave: string; nombre: string }) {
  const { avanzado } = useOrigenTurnos()
  const [p, setP] = useState<PuntosDeCliente | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)
  const [canje, setCanje] = useState<{ premio: PremioConPuntos; intento: string } | null>(null)
  const [ajuste, setAjuste] = useState<string | null>(null)
  const [listo, setListo] = useState<string | null>(null)
  const [verMovs, setVerMovs] = useState(false)
  const [todos, setTodos] = useState(false)

  useEffect(() => {
    if (!avanzado) return
    let vivo = true
    avanzado.puntos(clave).then(
      x => { if (vivo) { setP(x); setError(null) } },
      e => { if (vivo && !(e instanceof ReservasApiError && (e.status === 403 || e.status === 404))) setError(mensaje(e)) },
    )
    return () => { vivo = false }
  }, [avanzado, clave, vuelta])

  if (error) return <p role="alert" className="rv-ayuda" style={{ margin: '0 0 18px', fontSize: 13 }}>No pudimos traer sus puntos. <button type="button" className="rv-link" onClick={() => setVuelta(v => v + 1)}>Reintentar</button></p>
  if (!p || !avanzado) return null

  const quedo = (nuevo: Omit<PuntosDeCliente, 'puedeCanjear' | 'puedeAjustar'>, texto: string) => { setP({ ...p, ...nuevo }); setListo(texto) }
  const movs = todos ? p.movimientos : p.movimientos.slice(0, A_LA_VISTA)

  return (
    <section aria-label="Puntos" style={{ marginBottom: 20 }}>
      <div className="rv-entre" style={{ marginBottom: 4 }}>
        <span className="rv-rotulo">Puntos</span>
        {p.puedeAjustar && <button type="button" className="rv-link" onClick={() => { setListo(null); setAjuste(claveDeIntento()) }}>Sumar o restar</button>}
      </div>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--color-muted)' }}>
        <b className="rv-num" style={{ fontSize: 22, fontWeight: 600, color: 'var(--color-text)', marginRight: 8 }}>{p.saldo.toLocaleString('es-AR')}</b>
        {p.porVencer ? venceTxt(p.porVencer) : p.saldo === 0 ? 'Suma con cada turno atendido' : null}
      </p>
      <p role="status" className="rv-ayuda" style={{ margin: listo ? '6px 0 0' : 0, fontSize: 13, color: 'var(--color-text)' }}>{listo}</p>

      <div style={{ marginTop: 8 }}>
        {p.premios.map(x => (
          <div key={x.id} className="tu-cli-unida">
            <span><b>{x.nombre}</b><small className="rv-num">{puntosTxt(x.puntos)}</small></span>
            {p.saldo < x.puntos ? <span className="rv-num" style={{ flexShrink: 0, fontSize: 12.5, color: 'var(--color-muted)' }}>Le faltan {(x.puntos - p.saldo).toLocaleString('es-AR')}</span>
              : p.puedeCanjear ? <button type="button" className="rv-btn rv-btn--sm" onClick={() => { setListo(null); setCanje({ premio: x, intento: claveDeIntento() }) }} aria-label={`Canjear ${x.nombre}`}>Canjear</button>
                : <span style={{ flexShrink: 0, fontSize: 12.5, color: 'var(--color-text)' }}>Le alcanza</span>}
          </div>
        ))}
      </div>

      {p.movimientos.length > 0 && (
        <button type="button" className="rv-link" aria-expanded={verMovs} onClick={() => setVerMovs(v => !v)} style={{ marginTop: 6 }}>{verMovs ? 'Ocultar movimientos' : 'Ver movimientos'}</button>
      )}
      {verMovs && movs.map(m => (
        <div key={m.id} className="tu-cli-hist">
          <span className="tu-cli-hist-cuando rv-num">{fecha(m.en)}</span>
          <span className="tu-cli-hist-que">{m.tipo === 'VENCIMIENTO' ? 'Vencieron' : m.concepto}{m.tipo === 'CANJE' && <small>Canje</small>}{m.tipo === 'AJUSTE' && <small>A mano</small>}</span>
          <span className="rv-num" style={{ flexShrink: 0, fontWeight: 600, color: m.puntos > 0 ? 'var(--color-text)' : 'var(--color-muted)' }}>{m.puntos > 0 ? '+' : '−'}{Math.abs(m.puntos).toLocaleString('es-AR')}</span>
        </div>
      ))}
      {verMovs && p.movimientos.length > A_LA_VISTA && <button type="button" className="rv-link" aria-expanded={todos} onClick={() => setTodos(v => !v)}>{todos ? 'Ver menos' : 'Ver todos'}</button>}

      {canje && (
        <Canjear premio={canje.premio} saldo={p.saldo} nombre={nombre}
          hacer={() => avanzado.canjear(clave, canje.premio, canje.intento)}
          onCerrar={recargar => { setCanje(null); if (recargar) setVuelta(v => v + 1) }}
          onListo={x => { setCanje(null); quedo(x, `Listo: ${canje.premio.nombre} para ${nombre}.`) }} />
      )}
      {ajuste && (
        <Ajustar saldo={p.saldo} nombre={nombre}
          hacer={(n, motivo) => avanzado.ajustarPuntos(clave, n, motivo, ajuste)}
          onCerrar={() => setAjuste(null)}
          onListo={(x, n) => { setAjuste(null); quedo(x, n > 0 ? `Le sumaste ${puntosTxt(n)}.` : `Le restaste ${puntosTxt(-n)}.`) }} />
      )}
    </section>
  )
}

type Quedo = Omit<PuntosDeCliente, 'puedeCanjear' | 'puedeAjustar'>

function Canjear({ premio, saldo, nombre, hacer, onCerrar, onListo }: {
  premio: PremioConPuntos; saldo: number; nombre: string; hacer: () => Promise<Quedo>
  /** true si hubo un error: el saldo o el precio pueden haber cambiado y conviene traerlos de nuevo. */
  onCerrar: (recargar: boolean) => void; onListo: (x: Quedo) => void
}) {
  const [haciendo, setHaciendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canjear = async () => {
    setHaciendo(true); setError(null)
    try { onListo(await hacer()) } catch (e) { setError(mensaje(e)); setHaciendo(false) }
  }
  return (
    <Modal encima ancho={440} titulo={`¿Canjear ${premio.nombre}?`}
      bajada={`Se descuentan ${puntosTxt(premio.puntos)} y a ${nombre} le quedan ${(saldo - premio.puntos).toLocaleString('es-AR')}. Entregale el premio en el momento.`}
      onCerrar={() => onCerrar(!!error)}
      pie={<>
        <button type="button" className="rv-btn" onClick={() => onCerrar(!!error)}>Volver</button>
        <button type="button" className="rv-btn rv-btn--primario" disabled={haciendo} onClick={() => void canjear()}>{haciendo ? 'Canjeando…' : 'Canjear'}</button>
      </>}>
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </Modal>
  )
}

function Ajustar({ saldo, nombre, hacer, onCerrar, onListo }: {
  saldo: number; nombre: string; hacer: (puntos: number, motivo: string) => Promise<Quedo>; onCerrar: () => void; onListo: (x: Quedo, puntos: number) => void
}) {
  const [signo, setSigno] = useState<'sumar' | 'restar'>('sumar')
  const [puntos, setPuntos] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [haciendo, setHaciendo] = useState(false)
  const guardar = async () => {
    const n = Number(puntos)
    if (!Number.isInteger(n) || n < 1 || n > LIMITES_PUNTOS.ajuste[1]) return setError('Decí cuántos puntos.')
    if (signo === 'restar' && n > saldo) return setError(`Tiene ${puntosTxt(saldo)}: no se pueden restar más.`)
    if (motivo.trim().length < 3) return setError('Escribí el motivo: queda en sus movimientos.')
    setHaciendo(true); setError(null)
    const conSigno = signo === 'sumar' ? n : -n
    try { onListo(await hacer(conSigno, motivo.trim()), conSigno) } catch (e) { setError(mensaje(e)); setHaciendo(false) }
  }
  return (
    <Modal encima ancho={440} titulo={`Puntos de ${nombre}`} bajada="Para corregir un error o hacerle un regalo." onCerrar={onCerrar} onEnviar={() => { if (!haciendo) void guardar() }}
      pie={<>
        <button type="button" className="rv-btn" onClick={onCerrar}>Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario" disabled={haciendo}>{haciendo ? 'Guardando…' : 'Guardar'}</button>
      </>}>
      <div style={{ marginBottom: 16 }}>
        <Segmentado label="Sumar o restar" valor={signo} onChange={setSigno} opciones={[{ id: 'sumar', label: 'Sumar' }, { id: 'restar', label: 'Restar' }]} />
      </div>
      <Campo label="Cuántos puntos" value={puntos} onChange={v => { setPuntos(v.replace(/\D/g, '').slice(0, 7)); setError(null) }} mono placeholder="100" />
      <Campo label="Motivo" value={motivo} onChange={v => { setMotivo(v); setError(null) }} maxLength={120} placeholder="Ej.: trajo a un amigo" />
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </Modal>
  )
}
