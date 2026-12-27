// Las piezas de las pantallas que se leen de un vistazo (Huéspedes,
// Estadísticas, Ingresos y los módulos): la conclusión en una frase grande, las
// opciones a la vista en vez de adentro de un "Filtros", y las partes de un
// total con su barra. Sin tarjetas de indicadores ni párrafos que expliquen.
import type { CSSProperties, ReactNode } from 'react'

export const CSS_RESUMEN = `
  .res { max-width: 980px; }
  .res-titular { margin: 0 0 6px; font-size: clamp(30px, 7.6vw, 42px); line-height: 1.02; font-weight: 700; letter-spacing: -0.035em; color: var(--color-text); text-wrap: balance; }
  .res-sub { margin: 0 0 18px; font-size: 16px; line-height: 1.4; color: var(--color-body); text-wrap: pretty; }
  .res-sub b { color: var(--color-text); }
  .res h2 { margin: 28px 0 10px; font-size: 20px; line-height: 1.15; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
  .res-opciones { display: flex; gap: 8px; margin: 0 0 18px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .res-opciones::-webkit-scrollbar { display: none; }
  .res-opciones button { appearance: none; flex-shrink: 0; min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; background: var(--color-bg); color: var(--color-body); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; }
  .res-opciones button[aria-pressed='true'] { background: #12275A; color: #FFFFFF; }
  .dark .res-opciones button[aria-pressed='true'] { background: #DCE8FF; color: #12275A; }
  .res-opciones button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .res-opciones em { font-style: normal; font-weight: 500; opacity: 0.75; margin-left: 5px; font-variant-numeric: tabular-nums; }
  .res-lista { list-style: none; margin: 0; padding: 0; border-radius: 18px; background: var(--color-bg); overflow: hidden; }
  .res-lista > li + li { border-top: 1px solid var(--color-border); }
  .res-parte { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; padding: 13px 16px; }
  .res-parte b { font-size: 16px; color: var(--color-text); overflow-wrap: anywhere; }
  .res-parte strong { font-size: 17px; letter-spacing: -0.02em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .res-parte small { grid-column: 2 / -1; font-size: 14px; line-height: 1.35; color: var(--color-body); }
  .res-parte > i { grid-column: 2 / -1; height: 9px; border-radius: 5px; background: var(--color-surface-alt); overflow: hidden; }
  .res-parte > i::before { content: ''; display: block; height: 100%; width: var(--parte); border-radius: 5px; background: var(--tinta, var(--color-primary)); }
  .res-parte[data-sin-dibujo='true'] { grid-template-columns: minmax(0, 1fr) auto; }
  .res-parte[data-sin-dibujo='true'] :is(small, i) { grid-column: 1 / -1; }
  .ing-debe { appearance: none; width: 100%; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 13px 16px; color: var(--color-body); }
  .ing-debe b { display: block; font-size: 16px; color: var(--color-text); } .ing-debe small { font-size: 14px; line-height: 1.35; } .ing-debe strong { font-size: 17px; letter-spacing: -0.02em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .ing-debe:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -3px; border-radius: 16px; }
  .res-datos { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 18px 14px; margin: 26px 0 0; padding: 0; }
  .res-datos dt { font-size: 14.5px; line-height: 1.3; color: var(--color-body); }
  .res-datos dd { margin: 2px 0 0; font-size: 24px; font-weight: 700; letter-spacing: -0.03em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .res-dos { display: grid; gap: 0 28px; } @media (min-width: 900px) { .res-dos { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
`

/** "22% más"; pasado el triple, el porcentaje no le dice nada a nadie. */
export const cuantoMas = (cambio: number) => (cambio > 200 ? 'mucho más' : `${Math.abs(Math.round(cambio))}% ${cambio > 0 ? 'más' : 'menos'}`)

export function Titular({ children, bajada }: { children: ReactNode; bajada?: ReactNode }) {
  return <><h1 className="res-titular">{children}</h1>{bajada && <p className="res-sub">{bajada}</p>}</>
}

export function Opciones<T extends string>({ label, valor, onChange, opciones }: { label: string; valor: T; onChange: (v: T) => void; opciones: { id: T; label: string; cuantos?: number }[] }) {
  return <div className="res-opciones" role="group" aria-label={label}>{opciones.map(o => <button key={o.id} type="button" aria-pressed={valor === o.id} onClick={() => onChange(o.id)}>{o.label}{o.cuantos !== undefined && <em>{o.cuantos}</em>}</button>)}</div>
}

/** Una parte del total: su nombre, cuánto, y una barra contra la mayor. */
export function Parte({ dibujo, nombre, valor, detalle, parte, tinta }: { dibujo?: ReactNode; nombre: string; valor: ReactNode; detalle?: ReactNode; /** 0 a 1. */ parte: number; tinta?: string }) {
  return <li className="res-parte" data-sin-dibujo={!dibujo}>{dibujo}<b>{nombre}</b><strong>{valor}</strong><i aria-hidden style={{ '--parte': `${Math.round(Math.max(0, Math.min(1, parte)) * 100)}%`, ...(tinta ? { '--tinta': tinta } : {}) } as CSSProperties} />{detalle && <small>{detalle}</small>}</li>
}
