// "Ver como": el selector con el que cada persona elige en qué forma ve un módulo. Va siempre en
// el mismo lugar, debajo del título. Qué formas tiene cada uno y cómo se guardan, en formas.ts.
import { createContext, useContext, useState, type ReactNode } from 'react'
import { BookOpen, Columns3, Kanban, LayoutGrid, Rows3, type LucideIcon } from 'lucide-react'
import { useAnchoDesde } from './useAncho'
import { FORMAS_DE, NOMBRE_FORMA, claveDeFormas, guardarForma, leerFormas, type Forma, type FormaDe, type Modulo } from './formas'

const ICONO: Record<Forma, LucideIcon> = { columnas: Columns3, tablero: LayoutGrid, libreta: BookOpen, estados: Kanban, renglones: Rows3 }

// Las piezas que comparten las formas de todos los módulos. Las monta PanelTurnos, una vez.
export const CSS_FORMAS = `
  .rvp { --tuf-pieza: var(--color-bg); --tuf-dentro: var(--color-surface); --tuf-lleno: var(--color-primary-h); }
  .dark .rvp { --tuf-pieza: color-mix(in srgb, var(--color-surface-alt) 60%, var(--color-bg)); --tuf-dentro: var(--color-bg); --tuf-lleno: var(--color-primary); }

  .tuf-ver { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 18px; }
  .tuf-ver > span { font-size: 13.5px; color: var(--rv-tinta-fondo, var(--color-muted)); }
  .tuf-ver > .rv-seg > button { display: inline-flex; align-items: center; gap: 7px; min-height: 36px; }
  .tuf-ver > .rv-seg > button > svg { flex-shrink: 0; }

  /* Una pieza: el bloque relleno y sin borde a la vista (transparente, porque el tutorial reconoce una tarjeta por su borde) del que están hechos el tablero, la libreta y las columnas por estado. */
  .tuf-pieza { min-width: 0; padding: 20px 22px; border: 1px solid transparent; border-radius: 18px; background: var(--tuf-pieza); color: var(--color-body); font: inherit; text-align: left; }
  button.tuf-pieza { cursor: pointer; }
  button.tuf-pieza:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { button.tuf-pieza:hover { box-shadow: inset 0 0 0 1px var(--color-border-strong); } }
  .tuf-pieza > h2, .tuf-hoja > h2, .tuf-hoja-dia > h2 { margin: 0 0 8px; font-size: 16px; font-weight: 600; color: var(--color-text); }
  .tuf-grilla { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 14px; }
  /* Lo que ya venía en tarjetas con borde, en el tablero, toma la superficie de las piezas. */
  .tuf-tablero .rv-card { border-color: transparent; border-radius: 18px; background: var(--tuf-pieza); }
  .tuf-apagado { color: var(--color-muted); }

  /* La libreta: dos hojas en una sola superficie, con la línea del medio. */
  .tuf-libreta { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); border-radius: 18px; background: var(--tuf-pieza); overflow: hidden; }
  .tuf-hoja { min-width: 0; padding: 24px 28px 20px; }
  .tuf-hoja + .tuf-hoja { border-left: 1px solid var(--color-border-strong); }
  .tuf-hoja > h2, .tuf-hoja-dia > h2 { font-size: 18px; }
  .tuf-linea { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 52px; padding: 4px 6px; border: none; border-bottom: 1px solid var(--color-border); background: none; font: inherit; font-size: 14.5px; color: var(--color-body); text-align: left; }
  button.tuf-linea { cursor: pointer; }
  button.tuf-linea:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 8px; }
  @media (hover: hover) { button.tuf-linea:hover { background: color-mix(in srgb, var(--color-text) 4%, transparent); } }
  /* Un renglón que además tiene su botón: la línea de abajo va en el conjunto. */
  .tuf-renglon { display: flex; align-items: center; gap: 4px; border-bottom: 1px solid var(--color-border); }
  .tuf-renglon > .tuf-linea { flex: 1; min-width: 0; border-bottom: none; }
  .tuf-crece { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tuf-linea b, .tuf-linea > .tuf-crece { color: var(--color-text); font-weight: 600; }
  .tuf-est { font-size: 13px; color: var(--color-muted); white-space: nowrap; }
  .tuf-vacio { margin: 0; padding: 14px 6px; font-size: 14px; color: var(--color-muted); }
  .tuf-sumar { width: 100%; min-height: 48px; padding: 0 6px; border: none; border-radius: 8px; background: none; font: inherit; font-size: 14px; font-weight: 600; color: var(--chip-primary-fg); text-align: left; cursor: pointer; }
  .tuf-sumar:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { .tuf-sumar:hover { text-decoration: underline; text-underline-offset: 3px; } }
  @media (max-width: 1000px) {
    .tuf-libreta { grid-template-columns: minmax(0, 1fr); }
    .tuf-hoja + .tuf-hoja { border-left: none; border-top: 1px solid var(--color-border-strong); }
  }
`

/** Dónde se guarda lo que elige quien está mirando. Lo pone PanelTurnos. */
export const ClaveFormas = createContext(claveDeFormas())

/** Cómo se llama una forma en una pantalla puntual, si ahí no va su nombre de siempre. */
type Rotulos<M extends Modulo> = Partial<Record<FormaDe<M>, { nombre: string; Icono: LucideIcon }>>

/** La forma en que esta persona ve el módulo, y el selector para cambiarla (null en el celular: ahí no se elige). */
export function useForma<M extends Modulo>(modulo: M, { rotulos, alCambiar }: { rotulos?: Rotulos<M>; /** Lo que esa pantalla tiene que cerrar al pasar a otra forma. */ alCambiar?: () => void } = {}): { forma: FormaDe<M>; verComo: ReactNode } {
  const clave = useContext(ClaveFormas)
  const elige = useAnchoDesde(769)
  const [guardada, setGuardada] = useState(() => ({ clave, forma: typeof window === 'undefined' ? undefined : leerFormas(clave)[modulo] }))
  // Si cambia quién mira (se entró a otro espacio), se lee lo de esa persona.
  if (guardada.clave !== clave) setGuardada({ clave, forma: leerFormas(clave)[modulo] })
  const deFabrica = FORMAS_DE[modulo][0] as FormaDe<M>
  const forma = elige ? (guardada.forma as FormaDe<M> | undefined) ?? deFabrica : deFabrica
  const elegir = (f: FormaDe<M>) => { setGuardada({ clave, forma: f }); guardarForma(clave, modulo, f); if (f !== forma) alCambiar?.() }
  return { forma, verComo: elige ? <VerComo modulo={modulo} forma={forma} elegir={elegir} rotulos={rotulos} /> : null }
}

function VerComo<M extends Modulo>({ modulo, forma, elegir, rotulos }: { modulo: M; forma: FormaDe<M>; elegir: (f: FormaDe<M>) => void; rotulos?: Rotulos<M> }) {
  return (
    <div className="tuf-ver" data-ayuda="turnos-ver-como">
      <span id="tuf-ver-como">Ver como</span>
      <div className="rv-seg" role="group" aria-labelledby="tuf-ver-como">
        {(FORMAS_DE[modulo] as readonly FormaDe<M>[]).map(f => {
          const Icono: LucideIcon = rotulos?.[f]?.Icono ?? ICONO[f]
          return <button key={f} type="button" aria-pressed={f === forma} title={rotulos?.[f]?.nombre ?? NOMBRE_FORMA[f]} onClick={() => elegir(f)}><Icono size={16} strokeWidth={1.8} aria-hidden /><span>{rotulos?.[f]?.nombre ?? NOMBRE_FORMA[f]}</span></button>
        })}
      </div>
    </div>
  )
}
