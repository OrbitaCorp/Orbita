// La espera adentro de los paneles de reservas: el logo de Órbita girando, con
// una línea que dice qué se está trayendo. Una sola pieza para todas, en lugar
// de un "Cargando…" suelto en cada pantalla.
//
//   pagina   ocupa el lugar de la pantalla que viene
//   bloque   adentro de una tarjeta o una lista (lo de siempre)
//   linea    en el renglón de un número, con texto chico
//
// Tarda un instante en aparecer: si los datos llegan enseguida, no parpadea.
// No va en el sitio de un negocio: ahí quien mira no tiene por qué ver a Órbita.
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'

const CSS = `
  .rv-cargando { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; font-size: 13.5px; color: var(--color-muted); animation: rvCargando 200ms ease-out 150ms both; }
  .rv-cargando[data-forma='pagina'] { min-height: min(52vh, 420px); gap: 20px; font-size: 14.5px; }
  .rv-cargando[data-forma='bloque'] { padding: 18px 0; }
  .rv-cargando[data-forma='linea'] { display: inline-flex; flex-direction: row; gap: 7px; font-size: inherit; vertical-align: middle; }
  @keyframes rvCargando { from { opacity: 0; } to { opacity: 1; } }
`
const TAM = { pagina: 64, bloque: 36, linea: 14 } as const

export function Cargando({ texto = 'Cargando…', forma = 'bloque' }: { texto?: string; forma?: keyof typeof TAM }) {
  return (
    <span role="status" aria-busy="true" className="rv-cargando" data-forma={forma}>
      <style>{CSS}</style>
      <OrbitaLogo size={TAM[forma]} />
      <span>{texto}</span>
    </span>
  )
}
