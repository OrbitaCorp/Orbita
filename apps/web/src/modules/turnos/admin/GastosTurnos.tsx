// Ganancias → Gastos: lo que no sale de un turno. El dueño anota los gastos del negocio y los adelantos que le dio a
// alguien (se descuentan solos de su próxima liquidación) y ve cuánto le queda de verdad. Quien entra con "Mis
// ganancias" anota lo que gasta de su bolsillo, que no ve nadie más, y mira los adelantos que le dieron.
import { Cargando } from '@/design-system/reservas/Cargando'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Modal, Vacio } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import type { FormaDe } from './formas'
import { diasEntre, fechaNumerica } from '@/lib/reservas/fechas'
import { Campo, Dos, Rotulo, Segmentado, Selector } from './configuracion/ui'
import { DatoFila, ErrorCampo } from './piezasPanel'
import { hoyISO, plata, type Persona } from '../datos/equipo'
import { CONCEPTOS, movimientosEntre, sumaDe, type Movimiento, type MovimientoNuevo, type TipoMovimiento } from '../datos/movimientos'

const CSS = `
  .tu-gas-cols { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 16px; align-items: start; }
  .tu-gas-fila { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto auto; gap: 12px; align-items: center; min-height: 48px; padding: 6px 0; border-top: 1px solid var(--color-border); font-size: 13.5px; }
  .tu-gas-fila:first-child { border-top: none; }
  .tu-gas-fila b { display: block; font-weight: 500; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-gas-fila small { display: block; font-size: 12px; color: var(--color-muted); }
  .tu-gas-fila .rv-link { min-height: 32px; }
  .tu-gas-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: -8px 0 16px; }
  @media (max-width: 1000px) { .tu-gas-cols { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 768px) { .tu-gas-fila .rv-link { min-height: 44px; } .tu-gas-fila { grid-template-columns: 44px minmax(0, 1fr) auto; } .tu-gas-fila > .tu-gas-accion { grid-column: 2 / -1; justify-self: end; margin-top: -10px; } }
`

const A_LA_VISTA = 12

interface Props {
  forma?: FormaDe<'ganancias'>
  propio: boolean
  /** Atiende solo: sin adelantos. */
  solo: boolean
  /** A quiénes se les puede dar un adelanto. */
  personas: Persona[]
  /** null mientras llegan. */
  movimientos: Movimiento[] | null
  error: string | null
  onReintentar: () => void
  rango: [number, number]
  /** De dónde se parte: lo que le corresponde (quien atiende), lo facturado (solo) o lo que queda para el negocio. */
  base: { label: string; valor: number }
  /** Los adelantos que ya se descontaron en un pago: esos no se borran. */
  descontados: Set<string>
  puedeAnotar: boolean
  onCrear: (m: MovimientoNuevo) => Promise<boolean>
  onBorrar: (m: Movimiento) => void
  /** Se llegó desde el "+" del celular: entra con el formulario abierto. */
  alta?: boolean
}

export default function GastosTurnos({ forma = 'renglones', propio, solo, personas, movimientos, error, onReintentar, rango: [desde, hasta], base, descontados, puedeAnotar, onCrear, onBorrar, alta = false }: Props) {
  const [nuevo, setNuevo] = useState(alta && puedeAnotar)
  const [todos, setTodos] = useState(false)
  const [aBorrar, setABorrar] = useState<string | null>(null)
  if (!movimientos) {
    return error
      ? <div className="rv-nota rv-nota--aviso" role="alert"><span><b>No pudimos traer los gastos.</b> {error} <button type="button" className="rv-link" onClick={onReintentar}>Reintentar</button></span></div>
      : <Cargando texto="Cargando los gastos…" />
  }
  const gastos = movimientosEntre(movimientos, propio ? 'GASTO_PROPIO' : 'GASTO_NEGOCIO', desde, hasta)
  const adelantos = movimientosEntre(movimientos, 'ADELANTO', desde, hasta)
  const lista = [...gastos, ...adelantos].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const gastado = sumaDe(gastos)
  const queda = base.valor - gastado
  const porConcepto = [...gastos.reduce((m, g) => m.set(g.concepto, (m.get(g.concepto) ?? 0) + g.monto), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const nombre = (id: string | null) => personas.find(p => p.id === id)?.nombre ?? 'alguien del equipo'
  const boton = puedeAnotar && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}><Plus size={16} /> {propio || solo ? 'Anotar un gasto' : 'Anotar gasto o adelanto'}</button>

  const hoja = forma === 'libreta' ? 'tuf-hoja' : 'rv-card rv-card--pad'

  return (
    <>
    <style>{CSS}</style>
    <div className={forma === 'libreta' ? 'tuf-libreta' : `tu-gas-cols${forma === 'tablero' ? ' tuf-tablero' : ''}`}>
      <section className={hoja} aria-label="Lo que queda">
        <h2 className="rv-h2" style={{ marginBottom: 10 }}>{propio || solo ? 'Lo que te queda' : 'Lo que queda de verdad'}</h2>
        <DatoFila label={base.label}><span className="rv-num">{plata(base.valor)}</span></DatoFila>
        <DatoFila label={propio ? 'Tus gastos' : solo ? 'Gastos' : 'Gastos del negocio'}><span className="rv-num">{plata(-gastado)}</span></DatoFila>
        <DatoFila label={propio || solo ? 'Te queda limpio' : 'Resultado'}><b className="rv-num" style={{ fontSize: 17, color: queda < 0 ? 'var(--chip-error-fg)' : 'var(--color-text)' }}>{plata(queda)}</b></DatoFila>
        {porConcepto.length > 1 && <>
          <div className="rv-rotulo" style={{ margin: '18px 0 2px' }}>En qué se fue</div>
          {porConcepto.map(([c, n]) => <DatoFila key={c} label={c}><span className="rv-num">{plata(n)}</span></DatoFila>)}
        </>}
        {propio ? <p className="rv-ayuda" style={{ margin: '14px 0 0' }}>Tus gastos los ves solo vos.</p>
          : adelantos.length > 0 && <p className="rv-ayuda" style={{ margin: '14px 0 0' }}>Los adelantos no se restan acá: ya están en lo que le toca a cada uno.</p>}
      </section>

      <section className={hoja} aria-label="Movimientos">
        <div className="rv-entre" style={{ marginBottom: 8 }}>
          <h2 className="rv-h2">{propio ? 'Tus gastos y adelantos' : solo ? 'Gastos' : 'Gastos y adelantos'}</h2>
          {lista.length > 0 && boton}
        </div>
        {lista.length === 0
          ? <Vacio titulo="Nada anotado en este período" texto={propio ? 'Anotá lo que gastás y vas a saber cuánto te queda limpio.' : 'Anotá el alquiler, los insumos y la luz para saber cuánto queda.'} accion={boton || undefined} />
          : (todos ? lista : lista.slice(0, A_LA_VISTA)).map(m => {
            const adelanto = m.tipo === 'ADELANTO'
            const borrable = puedeAnotar && !(propio && adelanto) && !descontados.has(m.id)
            return (
              <div key={m.id} className="tu-gas-fila">
                <span className="rv-num" style={{ color: 'var(--color-muted)' }}>{fechaNumerica(m.fecha)}</span>
                <span style={{ minWidth: 0 }}>
                  <b>{m.concepto}</b>
                  {adelanto && <small>{propio ? 'Te lo dio el negocio' : `Para ${nombre(m.personaId)}`} · {descontados.has(m.id) ? 'ya descontado' : 'se descuenta del próximo pago'}</small>}
                </span>
                <span className="rv-num" style={{ color: 'var(--color-text)', fontWeight: 600 }}>{plata(m.monto)}</span>
                <span className="tu-gas-accion">
                  {borrable && (aBorrar === m.id
                    ? <button type="button" className="rv-link" style={{ color: 'var(--chip-error-fg)' }} onClick={() => { setABorrar(null); onBorrar(m) }}>Sí, borrar</button>
                    : <button type="button" className="rv-link" onClick={() => setABorrar(m.id)} aria-label={`Borrar ${m.concepto} de ${plata(m.monto)}`}>Borrar</button>)}
                </span>
              </div>
            )
          })}
        {lista.length > A_LA_VISTA && <button type="button" className="rv-btn rv-btn--sm rv-btn--fantasma" aria-expanded={todos} onClick={() => setTodos(t => !t)}>{todos ? 'Ver menos' : `Ver los ${lista.length}`}</button>}
      </section>
    </div>
    {nuevo && <NuevoMovimiento propio={propio} conAdelantos={!propio && !solo} personas={personas} onCerrar={() => setNuevo(false)} onCrear={onCrear} />}
    </>
  )
}

function NuevoMovimiento({ propio, conAdelantos, personas, onCerrar, onCrear }: {
  propio: boolean; conAdelantos: boolean; personas: Persona[]; onCerrar: () => void; onCrear: (m: MovimientoNuevo) => Promise<boolean>
}) {
  const [tipo, setTipo] = useState<TipoMovimiento>(propio ? 'GASTO_PROPIO' : 'GASTO_NEGOCIO')
  const [personaId, setPersonaId] = useState(personas[0]?.id ?? '')
  const [concepto, setConcepto] = useState('')
  const [monto, setMonto] = useState('')
  const [fecha, setFecha] = useState(hoyISO())
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const adelanto = tipo === 'ADELANTO'

  const guardar = async () => {
    const n = Math.round(Number(monto.replace(',', '.')) * 100) / 100
    if (!(n >= 1)) { setError('Poné el monto.'); return }
    if (!adelanto && concepto.trim().length < 2) { setError('Contá en qué se fue: por ejemplo, «Navajas».'); return }
    if (!fecha || diasEntre(hoyISO(), fecha) > 0) { setError('La fecha no puede ser de un día que todavía no llegó.'); return }
    setError(null)
    setGuardando(true)
    const ok = await onCrear({ tipo, personaId: adelanto ? personaId : null, fecha, concepto: concepto.trim() || 'Adelanto', monto: n })
    if (ok) onCerrar()
    else setGuardando(false)
  }

  return (
    <Modal
      ancho={520} titulo={adelanto ? 'Anotar un adelanto' : 'Anotar un gasto'}
      bajada={propio ? 'Lo ves solo vos.' : adelanto ? 'Se descuenta solo de su próximo pago.' : undefined}
      accion={<VerTutorial clave="ganancias/gasto" />}
      onCerrar={onCerrar} onEnviar={() => { if (!guardando) void guardar() }}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" disabled={guardando} className="rv-btn rv-btn--primario">{guardando ? 'Guardando…' : 'Guardar'}</button>
      </>}
    >
      {conAdelantos && personas.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Rotulo>Qué es</Rotulo>
          <Segmentado lleno label="Qué es" valor={tipo} onChange={setTipo} opciones={[{ id: 'GASTO_NEGOCIO', label: 'Gasto del negocio' }, { id: 'ADELANTO', label: 'Adelanto' }]} />
        </div>
      )}
      {adelanto && <Selector label="A quién" valor={personaId} onChange={setPersonaId} opciones={personas.map(p => ({ id: p.id, label: p.nombre }))} />}
      <Dos>
        <Campo label="Monto" type="number" mono prefijo="$" value={monto} onChange={setMonto} placeholder="0" />
        <Campo label="Fecha" type="date" value={fecha} onChange={setFecha} />
      </Dos>
      <Campo label={adelanto ? 'Detalle (opcional)' : 'En qué'} value={concepto} onChange={setConcepto} maxLength={120} placeholder={adelanto ? 'Adelanto' : propio ? 'Navajas, viajes, un curso…' : 'Alquiler, insumos, luz…'} />
      {!adelanto && <div className="tu-gas-chips" role="group" aria-label="Gastos habituales">{CONCEPTOS[tipo].map(c => <button key={c} type="button" className="rv-chip rv-chip--borde" aria-pressed={concepto === c} onClick={() => setConcepto(c)}>{c}</button>)}</div>}
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </Modal>
  )
}
