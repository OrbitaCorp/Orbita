// Las tres formas de ver las reglas de reserva: en palabras (se leen de corrido y se toca lo que
// se quiere cambiar), en renglones (una por fila, se abre ahí mismo) y en tablero (una tarjeta por
// regla, con lo elegido en grande). Qué dice y con qué se cambia cada una, en reglas.tsx.
import { Fragment, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Modal } from '@/design-system/reservas/piezas'
import type { FormaDe } from '../formas'
import type { GrupoReglas, Regla } from './reglas'

export const CSS_REGLAS = `
  .tur { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .tur h2 { margin: 0; font-size: 16px; font-weight: 600; color: var(--color-text); }

  /* Las opciones de una regla. */
  .tur-ops { display: flex; flex-wrap: wrap; gap: 8px; }
  .tur-ops > button { min-height: 44px; padding: 0 16px; border: 1px solid var(--color-border-strong); border-radius: 10px; background: var(--color-bg); font: inherit; font-size: 14px; font-weight: 500; color: var(--color-body); cursor: pointer; }
  .tur-ops > button[aria-checked='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 600; }
  .tur-ops > button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { .tur-ops > button:not([aria-checked='true']):hover { background: var(--color-surface-alt); } }

  /* En palabras: una sola hoja, los grupos separados por una línea. */
  .tur-hoja { padding: 6px 30px; }
  .tur-hoja > section { padding: 24px 0 26px; }
  .tur-hoja > section + section { border-top: 1px solid var(--color-border-strong); }
  .tur-hoja p { margin: 10px 0 0; font-size: 19px; line-height: 1.85; color: var(--color-body); text-wrap: pretty; }
  .tur-valor { display: inline; padding: 2px 0; border: none; background: none; font: inherit; font-weight: 600; color: var(--chip-primary-fg); text-align: left; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 5px; text-decoration-color: color-mix(in srgb, var(--chip-primary-fg) 45%, transparent); cursor: pointer; }
  .tur-valor:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
  @media (hover: hover) { .tur-valor:hover { text-decoration-color: currentColor; } }

  /* En renglones: el título del grupo a la izquierda y sus reglas a la derecha. */
  .tur-bloque { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 0 28px; padding: 10px 26px; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-bg); }
  .tur-bloque > h2 { padding-top: 18px; }
  .tur-regla + .tur-regla { border-top: 1px solid var(--color-border); }
  .tur-regla > button { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 56px; padding: 6px 4px; border: none; background: none; font: inherit; font-size: 14.5px; color: var(--color-body); text-align: left; cursor: pointer; }
  .tur-regla > button > span { flex: 1; min-width: 0; }
  .tur-regla > button > b { font-weight: 600; color: var(--color-text); text-align: right; }
  .tur-regla > button > svg { flex-shrink: 0; color: var(--color-muted); transition: transform 160ms ease; }
  .tur-regla > button[aria-expanded='true'] > svg { transform: rotate(180deg); }
  .tur-regla > button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 8px; }
  .tur-regla > div { padding: 4px 4px 22px; }
  @media (prefers-reduced-motion: reduce) { .tur-regla > button > svg { transition: none; } }

  /* En tablero. El título va sobre el fondo del panel, no sobre una tarjeta. */
  .tur-grupo + .tur-grupo { margin-top: 14px; }
  .tur-grupo > h2 { margin-bottom: 12px; color: var(--rv-tinta-fondo, var(--color-text)); }
  .tur-carta { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-height: 124px; }
  .tur-carta > span:first-child { font-size: 14px; color: var(--color-body); }
  .tur-carta > b { font-size: 22px; line-height: 1.2; font-weight: 650; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; }
  .tur-carta > span:last-child { font-size: 13.5px; font-weight: 600; color: var(--chip-primary-fg); }

  @media (max-width: 768px) {
    .tur-hoja { padding: 2px 18px; }
    .tur-hoja p { font-size: 17px; line-height: 2; }
  }
  @media (max-width: 900px) { .tur-bloque { grid-template-columns: minmax(0, 1fr); padding: 6px 18px; } .tur-bloque > h2 { padding-bottom: 6px; } }
`

export function ReglasFormas({ forma, grupos }: { forma: FormaDe<'reglas'>; grupos: GrupoReglas[] }) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const cerrar = () => setAbierta(null)
  const regla = abierta ? grupos.flatMap(g => g.reglas).find(r => r.id === abierta) ?? null : null
  // En renglones la regla se abre en su lugar; en las otras dos, en un modal.
  const modal = regla && forma !== 'renglones' && (
    <Modal titulo={regla.label} onCerrar={cerrar} pie={<button type="button" className="rv-btn rv-btn--primario" onClick={cerrar}>Listo</button>}>
      {regla.editor(cerrar)}
    </Modal>
  )

  if (forma === 'palabras') {
    return (
      <>
        <div className="tuf-pieza tur tur-hoja" style={{ gap: 0 }}>
          {grupos.map(g => (
            <section key={g.id} {...g.marca} aria-label={g.titulo}>
              <h2>{g.titulo}</h2>
              <p>{g.texto.map((x, i) => typeof x === 'string' ? <Fragment key={i}>{x}</Fragment> : <EnFrase key={i} regla={x} onAbrir={setAbierta} />)}</p>
            </section>
          ))}
        </div>
        {modal}
      </>
    )
  }

  if (forma === 'renglones') {
    return (
      <div className="tur">
        {grupos.map(g => (
          <section key={g.id} {...g.marca} aria-label={g.titulo} className="tur-bloque">
            <h2>{g.titulo}</h2>
            <div>
              {g.reglas.map(r => {
                const si = r.id === abierta
                return (
                  <div key={r.id} className="tur-regla">
                    <button type="button" aria-expanded={si} onClick={() => setAbierta(si ? null : r.id)}><span>{r.label}</span><b className="rv-num">{r.valor}</b><ChevronDown size={17} aria-hidden /></button>
                    {si && <div>{r.editor(cerrar)}</div>}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    )
  }

  return (
    <>
      <div className="tur">
        {grupos.map(g => (
          <section key={g.id} {...g.marca} aria-label={g.titulo} className="tur-grupo">
            <h2>{g.titulo}</h2>
            <div className="tuf-grilla">
              {g.reglas.map(r => (
                <button key={r.id} type="button" className="tuf-pieza tur-carta" onClick={() => setAbierta(r.id)}>
                  <span>{r.label}</span><b className="rv-num">{r.valor}</b><span>Cambiar</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {modal}
    </>
  )
}

const EnFrase = ({ regla: r, onAbrir }: { regla: Regla; onAbrir: (id: string) => void }) =>
  <button type="button" className="tur-valor" onClick={() => onAbrir(r.id)} aria-label={`${r.label}: ${r.frase}. Cambiar`}>{r.frase}</button>
