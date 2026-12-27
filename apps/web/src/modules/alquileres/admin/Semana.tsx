// Siete días para elegir uno, con un punto lleno en los que hay lugar. Lo usan
// Qué hay libre y la carga de un turno.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DIAS_CORTOS, diaSemana, diasEntre, fechaLarga, mesTxt, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { HOY, capital } from '../datos'

const CSS = `
  .car-semana { margin-bottom: 16px; }
  .car-semana > div:first-of-type { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; font-size: 16px; font-weight: 700; color: var(--color-text); }
  .car-semana > div:first-of-type .rv-btn { width: 46px; min-height: 44px; padding: 0; }
  .car-siete { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
  .car-siete button { appearance: none; border: 2px solid transparent; background: var(--color-bg); color: var(--color-body); border-radius: 12px; font: inherit; font-size: 13px; line-height: 1.2; min-height: 70px; padding: 6px 0; cursor: pointer; }
  .rv-modal .car-siete button { background: var(--color-surface-alt); }
  .car-siete b { display: block; font-size: 20px; line-height: 1.15; color: var(--color-text); }
  .car-siete i { display: block; width: 8px; height: 8px; border-radius: 50%; margin: 4px auto 0; background: #15935D; }
  .car-siete i[data-hay='false'] { background: none; box-shadow: inset 0 0 0 2px var(--color-subtle); }
  .car-siete button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .car-siete button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .car-horas { display: grid; grid-template-columns: repeat(auto-fill, minmax(66px, 1fr)); gap: 6px; margin-bottom: 16px; }
  .car-horas button { appearance: none; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); border-radius: 12px; font: inherit; font-size: 16px; line-height: 1.15; font-weight: 700; min-height: 52px; padding: 5px 2px; cursor: pointer; font-variant-numeric: tabular-nums; }
  .car-horas small { display: block; font-size: 12.5px; font-weight: 500; color: var(--color-body); }
  .car-horas button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .car-horas button:disabled { border-style: dashed; background: transparent; color: var(--color-muted); cursor: not-allowed; }
  .car-horas button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
`

export function Semana({ dia, onDia, hay }: { dia: ISO; onDia: (f: ISO) => void; hay: (f: ISO) => boolean }) {
  const desde = sumarDias(HOY, Math.floor(diasEntre(HOY, dia) / 7) * 7)
  return (
    <div className="car-semana">
      <style>{CSS}</style>
      <div>
        <button type="button" className="rv-btn" disabled={desde <= HOY} onClick={() => onDia(sumarDias(desde, -7))} aria-label="Semana anterior"><ChevronLeft size={18} aria-hidden /></button>
        <span>{capital(mesTxt(dia))}</span>
        <button type="button" className="rv-btn" onClick={() => onDia(sumarDias(desde, 7))} aria-label="Semana siguiente"><ChevronRight size={18} aria-hidden /></button>
      </div>
      <div className="car-siete" role="group" aria-label="Qué día">
        {Array.from({ length: 7 }, (_, i) => sumarDias(desde, i)).map(f => { const si = hay(f); return <button key={f} type="button" aria-pressed={f === dia} onClick={() => onDia(f)} aria-label={`${fechaLarga(f)}, ${si ? 'hay lugar' : 'sin lugar'}`}>{f === HOY ? 'Hoy' : DIAS_CORTOS[diaSemana(f)]}<b>{partes(f).dia}</b><i data-hay={si} aria-hidden /></button> })}
      </div>
    </div>
  )
}
