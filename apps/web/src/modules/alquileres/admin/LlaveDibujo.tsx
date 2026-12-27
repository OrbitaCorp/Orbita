// La llave de cada unidad, dibujada: el gancho del tablero, la llave y su
// llavero. Cada unidad tiene un llavero de otra forma y otro color, así se la
// reconoce sin leer. Llena: está acá. Solo el contorno: la tiene el huésped.
import type { CSSProperties } from 'react'

/** Las formas de los llaveros, en una caja de 64 × 64. */
const FORMAS = [
  'M32 2a30 30 0 1 1 0 60a30 30 0 1 1 0-60z',
  'M32 1L60 17V47L32 63L4 47V17z',
  'M32 1C44 16 58 26 58 41A26 22 0 0 1 6 41C6 26 20 16 32 1z',
  'M12 4H52A8 8 0 0 1 60 12V52A8 8 0 0 1 52 60H12A8 8 0 0 1 4 52V12A8 8 0 0 1 12 4z',
  'M32 0L64 32L32 64L0 32z',
  'M6 6H58V34C58 50 44 58 32 63C20 58 6 50 6 34z',
  'M4 4H34A28 28 0 0 1 60 32V60H30A28 28 0 0 1 4 32z',
  'M18 3H46L62 32L46 61H18L2 32z',
]
const forma = (i: number) => FORMAS[i % FORMAS.length]
/** Los colores: claros, con la sigla en azul noche encima. Sin ámbar, que en esta pantalla es la plata. */
const COLORES = ['#8FE8C6', '#FFB0C8', '#9FD0FF', '#DDF56F', '#D6C2FF', '#F4F6FF', '#7FE3EC', '#FFC2B3']
export const colorDeLlave = (i: number) => COLORES[i % COLORES.length]

/** Va una vez en el panel (EstiloPanelAlquileres): el llavero aparece en casi todas las pantallas. */
export const CSS_LLAVERO = `
  .alh-llavero { display: block; flex-shrink: 0; }
  /* Sobre blanco, un color claro necesita borde para que la forma se lea. */
  .alh-llavero path { fill: var(--fob); stroke: #12275A; stroke-width: 3; }
  .alh-llavero text { fill: #12275A; font-weight: 800; letter-spacing: -0.03em; }
  .alh-llavero[data-lleno='false'] path { fill: transparent; stroke-dasharray: 7 6; }
  .dark .alh-llavero path { stroke: var(--fob); }
  .dark .alh-llavero[data-lleno='false'] text { fill: var(--fob); }
`

/** El llavero solo, para las listas. `lleno` = la llave está acá (o es una llegada, en la semana). */
export function Llavero({ i, sigla, lleno = true, size = 40 }: { i: number; sigla: string; lleno?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-2 -2 68 68" aria-hidden className="alh-llavero" data-lleno={lleno} style={{ '--fob': colorDeLlave(i) } as CSSProperties}>
      <path d={forma(i)} />
      {size >= 28 && <text x="32" y="34" textAnchor="middle" dominantBaseline="middle" fontSize={sigla.length > 2 ? 18 : 23}>{sigla}</text>}
    </svg>
  )
}

/** La llave en su gancho. Afuera, queda el gancho vacío con la silueta de lo que falta. */
export function LlaveColgada({ i, sigla, esta }: { i: number; sigla: string; esta: boolean }) {
  return (
    <svg viewBox="0 0 128 128" aria-hidden className="alh-llave" data-esta={esta} style={{ '--fob': colorDeLlave(i) } as CSSProperties}>
      <g className="alh-cuelga">
        <circle cx="64" cy="27" r="14" className="alh-aro" />
        {/* La llave y el llavero cuelgan del mismo aro, uno para cada lado. */}
        <g className="alh-metal" transform="rotate(-34 64 38)"><circle cx="64" cy="51" r="11" /><path d="M64 62V116M64 101H76M64 113H73" /></g>
        <g transform="translate(10 46) rotate(7 40 0)"><path d={forma(i)} className="alh-fob" transform="scale(1.08)" /><text x="34.5" y="37" textAnchor="middle" dominantBaseline="middle" fontSize={sigla.length > 2 ? 21 : 28}>{sigla}</text></g>
      </g>
      <path d="M64 2V12A7 7 0 1 0 71 19" className="alh-gancho" />
    </svg>
  )
}
