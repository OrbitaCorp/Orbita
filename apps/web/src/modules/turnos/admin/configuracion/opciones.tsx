// Cómo se elige un valor en Reglas de reserva y en Recordatorios y mensajes: las opciones a la vista, una al lado
// de la otra, y (si es un número) un campo para escribir cualquier otro.
import { useState, type ReactNode } from 'react'
import { unidadDe, valorEscrito } from './estilosReglas'

export const CSS_OPCIONES = `
  .tur-ajuste > b { display: block; margin-bottom: 10px; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tur-ajuste > p { margin: 10px 0 0; max-width: 68ch; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tur-ops { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .tur-op { min-height: 44px; min-width: 44px; padding: 0 16px; border: 1px solid transparent; border-radius: 12px; background: var(--tuf-dentro); color: var(--color-body); font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; transition: background 160ms ease, border-color 160ms ease, color 160ms ease; }
  .tur-op[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 600; }
  /* Escribir un valor propio: el campo y su unidad, en una sola caja a la altura de los valores. */
  .tur-otro { display: inline-flex; align-items: center; min-height: 44px; border: 1px solid var(--color-border-strong); border-radius: 12px; background: var(--color-bg); color: var(--color-body); font-size: 14px; }
  .tur-otro:focus-within { border-color: var(--color-primary); box-shadow: 0 0 0 1px var(--color-primary); }
  .tur-otro[data-usado='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .tur-otro input { width: 72px; height: 42px; padding: 0 4px 0 14px; border: none; outline: none; background: none; font: inherit; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--color-text); }
  .tur-otro input::placeholder { font-weight: 500; color: var(--color-muted); opacity: 1; }
  .tur-otro span { padding-right: 14px; }
  .tur-otro select { height: 42px; padding: 0 10px 0 4px; border: none; outline: none; background: none; font: inherit; color: var(--color-body); cursor: pointer; }
  .tur-otro option { background: var(--color-bg); color: var(--color-text); }
  .tur-op:disabled { color: var(--color-muted); cursor: not-allowed; }
  .tur-op:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { .tur-op:not([aria-pressed='true']):not(:disabled):hover { color: var(--color-text); } }
  @media (max-width: 768px) { .tur-otro input, .tur-otro select { font-size: 16px; } }
  @media (prefers-reduced-motion: reduce) { .tur-op { transition: none; } }
`

export type Opcion<T> = { id: T; label: string; /** Se ve, pero todavía no se puede elegir. */ apagada?: boolean }
export const con = (valores: number[], txt: (n: number) => string): Opcion<number>[] => valores.map(id => ({ id, label: txt(id) }))

export function Ajuste({ nombre, ayuda, children }: { nombre: string; ayuda?: ReactNode; children: ReactNode }) {
  return <div className="tur-ajuste" role="group" aria-label={nombre}><b>{nombre}</b>{children}{ayuda && <p>{ayuda}</p>}</div>
}
function Ops<T extends string | number>({ valor, opciones, onChange, children }: { valor: T; opciones: Opcion<T>[]; onChange: (v: T) => void; children?: ReactNode }) {
  return (
    <div className="tur-ops">
      {opciones.map(o => <button key={String(o.id)} type="button" className="tur-op" aria-pressed={o.id === valor} disabled={o.apagada} onClick={() => onChange(o.id)}>{o.label}</button>)}
      {children}
    </div>
  )
}
/** Un puñado de opciones cerradas. */
export function Elegir<T extends string | number>({ nombre, ayuda, ...ops }: { nombre: string; ayuda?: ReactNode; valor: T; opciones: Opcion<T>[]; onChange: (v: T) => void }) {
  return <Ajuste nombre={nombre} ayuda={ayuda}><Ops {...ops} /></Ajuste>
}
export const SiNo = ({ nombre, ayuda, on, onChange, si = 'Sí', no = 'No' }: { nombre: string; ayuda?: ReactNode; on: boolean; onChange: (v: boolean) => void; si?: string; no?: string }) =>
  <Elegir nombre={nombre} ayuda={ayuda} valor={on ? 'si' : 'no'} opciones={[{ id: 'si', label: si }, { id: 'no', label: no }]} onChange={x => onChange(x === 'si')} />

/** Los valores más usados y un campo para escribir cualquier otro, dentro de lo que acepta la API. */
export function Valor({ nombre, ayuda, valor, opciones, unidades, min, max, onChange }: {
  nombre: string; ayuda?: ReactNode; valor: number; opciones: Opcion<number>[]
  /** Cuánto vale cada unidad en la de la regla: { id: 60, label: 'horas' } si se guarda en minutos. */
  unidades: Opcion<number>[]; min: number; max: number; onChange: (v: number) => void
}) {
  const propio = !opciones.some(o => o.id === valor)
  // Lo que se está escribiendo, sin acomodar: al salir del campo queda el valor guardado.
  const [texto, setTexto] = useState<string | null>(null)
  const [elegida, setElegida] = useState<number | null>(null)
  const unidad = elegida ?? unidadDe(propio ? valor : 0, unidades.map(u => u.id))
  const escribir = (t: string, u: number) => { const n = valorEscrito(t, u, min, max); if (n !== null) onChange(n) }
  const visto = texto ?? (propio ? String(Math.round(valor / unidad)) : '')
  return (
    <Ajuste nombre={nombre} ayuda={ayuda}>
      <Ops valor={valor} opciones={opciones} onChange={x => { setTexto(null); setElegida(null); onChange(x) }}>
        <span className="tur-otro" data-usado={propio}>
          <input inputMode="numeric" autoComplete="off" aria-label={`${nombre}: otro valor`} placeholder="Otro" maxLength={5} value={visto}
            onChange={e => { const t = e.target.value.replace(/\D/g, ''); setTexto(t); setElegida(unidad); escribir(t, unidad) }} onBlur={() => { setTexto(null); setElegida(null) }} />
          {unidades.length === 1 ? <span>{unidades[0].label}</span> : (
            <select aria-label={`${nombre}: en qué se mide`} value={unidad} onChange={e => { const u = Number(e.target.value); setElegida(u); if (visto) escribir(visto, u) }}>
              {unidades.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          )}
        </span>
      </Ops>
    </Ajuste>
  )
}

