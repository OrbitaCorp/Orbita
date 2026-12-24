// El plan de Turnos en el último paso del alta (pages/onboarding/plan.tsx): dos
// decisiones y un solo precio.
//
//   1. Cuántos atienden. Llega marcado con lo que contestó en el paso de
//      servicios (`declarado`) y se puede cambiar. Debajo, qué gana con ese
//      tamaño y, si elige uno más chico que el que dijo, qué deja afuera.
//   2. Si suma el Avanzado. En Centro ya viene y no se pregunta.
//
// Nada de esto se cobra ahora: es lo que va a pagar cuando termine la prueba, y
// lo cambia cuando quiera en Configuración → Suscripción (SuscripcionTurnos.tsx).
import { Check } from 'lucide-react'
import type { RubroTurnos } from '@/modules/turnos/datos'
import {
  AGENDAS_POR_PLAN, NOMBRE_PLAN, PLANES_TURNOS, avanzadoIncluido, avisoDeTamano, grupoDeFamilia, montoTurnos, preciosDelAvanzado, preguntaTamano,
  tamanoTxt, unidadTxt, ventajasDelTamano, type PlanTurnos, type PreciosTurnos,
} from '@/modules/turnos/datos/planes'

const fmt = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

const CSS = `
  .pda { color: var(--color-text); }
  .pda h2 { margin: 0; font-size: 16px; font-weight: 700; }
  .pda-tamanos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
  .pda-op { position: relative; display: flex; cursor: pointer; border: 1.5px solid var(--color-border); border-radius: 14px; background: var(--color-bg); transition: border-color 160ms ease, background 160ms ease; }
  .pda-op > input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .pda-op:has(input:checked) { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .pda-op:has(input:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .pda-tamanos .pda-op { flex-direction: column; justify-content: space-between; gap: 8px; min-height: 84px; padding: 12px; }
  .pda-op b { display: block; font-size: 14px; font-weight: 700; line-height: 1.3; }
  .pda-op small { display: block; font-size: 12.5px; line-height: 1.45; color: var(--color-body); }
  .pda-num { font-variant-numeric: tabular-nums; }
  .pda-ventajas { list-style: none; margin: 14px 0 0; padding: 0; display: grid; gap: 7px; }
  .pda-ventajas li { display: flex; gap: 8px; font-size: 13px; line-height: 1.45; color: var(--color-body); }
  .pda-ventajas svg { flex-shrink: 0; margin-top: 3px; color: #10B981; }
  .pda-nota { margin: 12px 0 0; font-size: 13px; line-height: 1.5; color: var(--color-body); }
  .pda-nota--aviso { padding: 11px 13px; border-radius: 12px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
  .pda-avanzado { align-items: flex-start; gap: 12px; margin-top: 18px; padding: 14px; }
  .pda-avanzado > span:last-child { flex: 1; min-width: 0; }
  .pda-avanzado--fijo { cursor: default; }
  .pda-fila { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 2px 12px; }
  .pda-tilde { display: grid; place-items: center; width: 20px; height: 20px; flex-shrink: 0; border-radius: 6px; border: 1.5px solid var(--color-border-strong, var(--color-border)); color: transparent; }
  .pda-op:has(input:checked) .pda-tilde { border-color: var(--color-primary); background: var(--color-primary); color: #fff; }
  .pda-total { margin: 18px 0; padding-top: 16px; border-top: 1px solid var(--color-border); }
  .pda-total strong { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
  @media (max-width: 400px) { .pda-tamanos { gap: 6px; } .pda-tamanos .pda-op { padding: 10px 9px; } .pda-op b { font-size: 13px; } }
  @media (prefers-reduced-motion: reduce) { .pda-op { transition: none; } }
`

export function PlanDelAlta({ rubro, precios, plan, onPlan, declarado, avanzado, onAvanzado, dias }: {
  rubro: RubroTurnos
  precios: PreciosTurnos
  plan: PlanTurnos
  onPlan: (p: PlanTurnos) => void
  /** Lo que contestó en el paso de servicios. null si no lo contestó (un alta empezada antes de que se preguntara). */
  declarado: PlanTurnos | null
  avanzado: boolean
  onAvanzado: (v: boolean) => void
  /** Los días de la prueba gratis. */
  dias: number
}) {
  const delGrupo = precios[grupoDeFamilia(rubro.familia)]
  const delAvanzado = preciosDelAvanzado(precios)
  const incluido = avanzadoIncluido(plan)
  const cupo = AGENDAS_POR_PLAN[plan]
  const aviso = avisoDeTamano(rubro, declarado, plan)
  const clientes = rubro.familia === 'salud' ? 'pacientes' : 'clientes'
  const queHace = `Orbi contesta tu WhatsApp y saca turnos, aunque estés atendiendo. Y les avisa a tus ${clientes} cuando les toca volver.`
  return (
    <div className="pda">
      <style>{CSS}</style>
      <h2 id="pda-tamano">{preguntaTamano(rubro)}</h2>
      <div className="pda-tamanos" role="radiogroup" aria-labelledby="pda-tamano">
        {PLANES_TURNOS.map(p => (
          <label key={p} className="pda-op">
            <input type="radio" name="pda-tamano" value={p} checked={p === plan} onChange={() => onPlan(p)} />
            <b>{tamanoTxt(rubro, p)}</b>
            <span><b className="pda-num">{fmt(delGrupo[p])}</b><small>por mes</small></span>
          </label>
        ))}
      </div>

      <div aria-live="polite">
        <ul className="pda-ventajas">
          {ventajasDelTamano(rubro, plan).map(v => <li key={v}><Check size={14} strokeWidth={2.5} aria-hidden /> {v}</li>)}
        </ul>
        {aviso
          ? <p className="pda-nota pda-nota--aviso">{aviso} La diferencia es de <b className="pda-num">{fmt(delGrupo[declarado!] - delGrupo[plan])}</b> por mes.</p>
          : cupo > 1 && <p className="pda-nota">Si usás los {cupo} lugares, sale <b className="pda-num">{fmt(Math.round(delGrupo[plan] / cupo))}</b> por {unidadTxt(rubro)} al mes.</p>}
      </div>

      {incluido ? (
        <div className="pda-op pda-avanzado pda-avanzado--fijo">
          <span>
            <span className="pda-fila"><b>Avanzado</b><small>Ya incluido</small></span>
            <small>{queHace}</small>
          </span>
        </div>
      ) : (
        <label className="pda-op pda-avanzado">
          <input type="checkbox" checked={avanzado} onChange={e => onAvanzado(e.target.checked)} />
          <span className="pda-tilde" aria-hidden><Check size={13} strokeWidth={3} /></span>
          <span>
            <span className="pda-fila"><b>Sumar el Avanzado</b><small className="pda-num">+ {fmt(delAvanzado[plan])} por mes</small></span>
            <small>{queHace}</small>
          </span>
        </label>
      )}

      <div className="pda-total">
        <div className="pda-fila" aria-live="polite">
          <span>
            <b style={{ fontSize: 14 }}>Después de los {dias} días</b>
            <small style={{ display: 'block', fontSize: 12.5, color: 'var(--color-body)' }}>Plan {NOMBRE_PLAN[plan]}{avanzado && !incluido ? ' + Avanzado' : ''}</small>
          </span>
          <span><strong className="pda-num">{fmt(montoTurnos(delGrupo, delAvanzado, plan, avanzado))}</strong><small style={{ fontSize: 12.5, color: 'var(--color-body)' }}> por mes</small></span>
        </div>
        <p className="pda-nota">Hoy no pagás nada y probás todo, elijas lo que elijas. Te avisamos por mail antes de que termine: si no seguís, tu página queda en pausa y no se borra nada. Sin permanencia.</p>
      </div>
    </div>
  )
}
