// Quiénes tienen membresía, dentro de Clientes: primero a quienes hay que cobrarles (vencidas y por vencer) y después el
// resto. Cada uno abre su ficha, que es donde se anota el pago (MembresiaCliente.tsx).
import { ChevronRight } from 'lucide-react'
import type { Membresia } from '@/lib/reservasApi/turnos'
import type { Forma } from './formas'
import { SITUACION_TXT, diaCorto, pideCobro, porUrgencia } from '../datos/membresias'

const CSS = `
  .tu-mem-grupo { margin: 0 0 10px; font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tu-mem-grupo > span { margin-left: 6px; font-weight: 500; color: var(--color-body); }
  .tu-mem-lista { display: grid; gap: 8px; margin-bottom: 26px; }
  .tu-mem-fila { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 64px; padding: 12px 16px; border: none; border-radius: var(--rv-r); background: var(--color-surface-alt); font: inherit; color: inherit; text-align: left; cursor: pointer; transition: background .18s ease; }
  .tu-mem-fila:hover { background: var(--color-primary-bg); }
  .tu-mem-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tu-mem-fila > span { flex: 1; min-width: 0; font-size: 13px; color: var(--color-body); }
  .tu-mem-fila b { display: block; font-size: 15px; font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; }
  .tu-mem-fila > .tu-mem-estado { flex: 0 1 auto; text-align: right; }
  .tu-mem-estado[data-cobrar='true'] { color: var(--chip-warning-fg); font-weight: 600; }
  .tu-mem-estado small { display: block; margin-top: 1px; font-size: 12.5px; font-weight: 400; color: var(--color-body); }
  .tu-mem-lista[data-forma='tablero'] { grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 12px; }
  .tu-mem-lista[data-forma='tablero'] .tu-mem-fila { flex-direction: column; align-items: stretch; gap: 12px; padding: 16px; }
  .tu-mem-lista[data-forma='tablero'] .tu-mem-estado { text-align: left; }
  .tu-mem-lista[data-forma='tablero'] svg { display: none; }
  .tu-mem-lista[data-forma='libreta'] { gap: 0; border-radius: var(--rv-r); overflow: hidden; background: var(--color-surface-alt); }
  .tu-mem-lista[data-forma='libreta'] .tu-mem-fila { min-height: 52px; padding: 8px 16px; border-radius: 0; background: none; }
  .tu-mem-lista[data-forma='libreta'] .tu-mem-fila:hover { background: var(--color-primary-bg); }
  .tu-mem-lista[data-forma='libreta'] .tu-mem-fila:focus-visible { outline-offset: -2px; }
  @media (prefers-reduced-motion: reduce) { .tu-mem-fila { transition: none; } }
`

const vence = (m: Membresia) => !m.hasta || m.situacion === 'PAUSADA' ? '' : `${m.situacion === 'VENCIDA' || m.situacion === 'EN_GRACIA' ? 'Era hasta el' : 'Hasta el'} ${diaCorto(m.hasta)}`

export function ListaMembresias({ membresias, forma, onAbrir }: { membresias: Membresia[]; forma: Forma; onAbrir: (m: Membresia) => void }) {
  const orden = porUrgencia(membresias)
  const grupos = [
    { titulo: 'Para cobrar', lista: orden.filter(m => pideCobro(m.situacion)) },
    { titulo: 'Al día', lista: orden.filter(m => m.situacion === 'AL_DIA') },
    { titulo: 'En pausa', lista: orden.filter(m => m.situacion === 'PAUSADA') },
  ].filter(g => g.lista.length > 0)
  return (
    <div>
      <style>{CSS}</style>
      {grupos.map(g => (
        <section key={g.titulo} aria-label={g.titulo}>
          <h2 className="tu-mem-grupo">{g.titulo}<span className="rv-num">{g.lista.length}</span></h2>
          <div className="tu-mem-lista" data-forma={forma}>
            {g.lista.map(m => (
              <button key={m.id} type="button" className="tu-mem-fila" onClick={() => onAbrir(m)}>
                <span><b>{m.cliente.nombre}</b>{m.plan.nombre}</span>
                <span className="tu-mem-estado rv-num" data-cobrar={pideCobro(m.situacion)}>{SITUACION_TXT[m.situacion]}<small>{vence(m)}</small></span>
                <ChevronRight size={16} color="var(--color-subtle)" aria-hidden />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
