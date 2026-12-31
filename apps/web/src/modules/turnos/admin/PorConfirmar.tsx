// Los turnos que todavía hay que confirmar, de hoy en adelante, arriba de la
// Agenda: uno para dentro de dos semanas no se ve mirando el día de hoy.
import { useState } from 'react'
import { horaTxt, type Recurso } from '@/modules/turnos/datos'
import { cuandoTxt, type TurnoAgenda } from '../datos/agenda'
import { CSS_ESPERA } from './ListaEspera'

/** Cuántos se ven sin pedir más. */
const A_LA_VISTA = 3

const CSS = `
  .tu-pc-ver { padding: 0; border: none; background: none; font: inherit; text-align: left; cursor: pointer; border-radius: 6px; }
  .tu-pc-ver:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
`

export default function PorConfirmar({ turnos, recursos, nombreDe, puedeConfirmar, onAbrir, onConfirmar }: {
  turnos: TurnoAgenda[]
  recursos: Recurso[]
  nombreDe: (clienteId: string) => string
  puedeConfirmar: (t: TurnoAgenda) => boolean
  onAbrir: (t: TurnoAgenda) => void
  onConfirmar: (t: TurnoAgenda) => Promise<void>
}) {
  const [todos, setTodos] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const confirmar = async (t: TurnoAgenda) => {
    setOcupado(t.id)
    try { await onConfirmar(t) } finally { setOcupado(null) }
  }
  return (
    <section className="rv-card tu-esp" aria-labelledby="tu-pc-titulo">
      <style>{CSS_ESPERA}{CSS}</style>
      <div className="tu-esp-cab">
        <h2 id="tu-pc-titulo">Por confirmar</h2>
        <span className="rv-num" style={{ fontSize: 13, color: 'var(--color-muted)' }}>{turnos.length}</span>
      </div>
      <ul className="tu-esp-lista">
        {(todos ? turnos : turnos.slice(0, A_LA_VISTA)).map(t => (
          <li key={t.id} className="tu-esp-fila">
            <button type="button" className="tu-esp-quien tu-pc-ver" onClick={() => onAbrir(t)}>
              <b>{nombreDe(t.clienteId)}</b>
              <span className="rv-num">{cuandoTxt(t.dia ?? 0)} · {horaTxt(t.inicio)}{recursos.length > 1 ? ` · ${recursos.find(r => r.id === t.recursoId)?.nombre ?? ''}` : ''}</span>
            </button>
            {puedeConfirmar(t) && (
              <div className="tu-esp-acciones">
                <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado === t.id} onClick={() => void confirmar(t)} aria-label={`Confirmar el turno de ${nombreDe(t.clienteId)}`}>Confirmar</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!todos && turnos.length > A_LA_VISTA && <button type="button" className="tuc-link" onClick={() => setTodos(true)}>Ver los {turnos.length}</button>}
    </section>
  )
}
