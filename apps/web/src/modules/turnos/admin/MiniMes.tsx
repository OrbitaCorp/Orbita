// El mes en chico, al costado de la Agenda en un monitor ancho: para saltar a un
// día sin pasar de a uno con las flechas. El puntito dice que ese día ya tiene
// turnos. Mirar otro mes no cambia el día: recién cambia al tocarlo.
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DIAS_CORTOS } from '@/modules/turnos/datos'
import { fechaDe, fechaLarga, grillaDelMes, lunesDe, mesTxt, mismoMes, moverMes } from '../datos/agenda'

const CSS = `
  .tu-ag-mini { padding: 14px 16px 16px; }
  .tu-ag-mini-cab { display: flex; align-items: center; gap: 2px; margin-bottom: 6px; }
  .tu-ag-mini-cab > b { flex: 1; padding-left: 4px; font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tu-ag-mini-cab > button { width: 32px; height: 32px; display: grid; place-items: center; border: none; border-radius: 8px; background: none; color: var(--color-body); cursor: pointer; }
  .tu-ag-mini-dias { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 2px; }
  .tu-ag-mini-dias > span { padding: 4px 0; text-align: center; font-size: 11.5px; color: var(--color-muted); }
  .tu-ag-mini-dias > button { position: relative; height: 34px; border: none; border-radius: 8px; background: none; font: inherit; font-size: 13px; font-variant-numeric: tabular-nums; color: var(--color-text); cursor: pointer; }
  .tu-ag-mini-dias > button[data-fuera='true'] { color: var(--color-muted); }
  .tu-ag-mini-dias > button[data-semana='true'] { background: var(--color-surface-alt); border-radius: 0; }
  .tu-ag-mini-dias > button[data-hoy='true'] { color: var(--chip-primary-fg); font-weight: 700; }
  .tu-ag-mini-dias > button[aria-pressed='true'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 700; border-radius: 8px; box-shadow: inset 0 0 0 1.5px var(--color-primary); }
  .tu-ag-mini-dias > button > i { position: absolute; left: 50%; bottom: 4px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: var(--color-muted); }
  .tu-ag-mini button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 1px; z-index: 1; }
  @media (hover: hover) { .tu-ag-mini button:not([aria-pressed='true']):hover { background: var(--color-surface-alt); } }
`

export function MiniMes({ dia, semana, conTurnos, onElegir }: {
  /** El día que se mira, contado desde hoy. */
  dia: number
  /** Se mira la semana entera: se marca su renglón. */
  semana: boolean
  conTurnos: (dia: number) => boolean
  onElegir: (dia: number) => void
}) {
  const [mes, setMes] = useState(dia)
  // Si el día cambió por otro lado (las flechas, "Hoy"), el mes lo sigue.
  const [ultimo, setUltimo] = useState(dia)
  if (ultimo !== dia) { setUltimo(dia); setMes(dia) }
  return (
    <section className="tu-ag-mini" aria-label="Ir a un día">
      <style>{CSS}</style>
      <div className="tu-ag-mini-cab">
        <b aria-live="polite">{mesTxt(mes)}</b>
        <button type="button" onClick={() => setMes(m => moverMes(m, -1))} aria-label="Ver el mes anterior"><ChevronLeft size={16} /></button>
        <button type="button" onClick={() => setMes(m => moverMes(m, 1))} aria-label="Ver el mes siguiente"><ChevronRight size={16} /></button>
      </div>
      <div className="tu-ag-mini-dias">
        {DIAS_CORTOS.map(d => <span key={d} aria-hidden>{d.slice(0, 2)}</span>)}
        {grillaDelMes(mes).map(d => (
          <button key={d} type="button" onClick={() => onElegir(d)} aria-pressed={d === dia} aria-label={fechaLarga(d)}
            data-fuera={!mismoMes(d, mes)} data-hoy={d === 0} data-semana={semana && lunesDe(d) === lunesDe(dia)}>
            {fechaDe(d).getDate()}
            {conTurnos(d) && <i aria-hidden />}
          </button>
        ))}
      </div>
    </section>
  )
}
