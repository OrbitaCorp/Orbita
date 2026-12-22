// Piezas del panel de Gimnasio que comparten sus pantallas: las muestras de
// color del equipo, el punto de color de cada profe, las filas de una lista
// editable y la hoja de estilos del panel (prefijo gip-). Pintan con los tokens
// del design system y las clases rv- del kit de reservas; el indicador con
// ícono y variación, el borrador y la barra de guardar son del kit
// (design-system/reservas/piezas.tsx). Nada de acá sabe de clases ni de socios.
import { useId, type CSSProperties } from 'react'
import { Check } from 'lucide-react'
import type { NegocioGym } from '../datos'

/**
 * Lo que recibe cada pantalla de configuración: el negocio y cómo guardar un cambio (con el aviso que se muestra).
 * Guardar contesta si salió bien: quien abre un formulario encima (Días sin clases) no lo cierra hasta saberlo.
 */
export interface PropsConfig { negocio: NegocioGym; onGuardar: (cambio: Partial<NegocioGym>, aviso?: string, detalle?: string) => Promise<boolean> }

export const CSS_PANEL = `
  /* ── Muestras de color (radios de verdad: Tab entra una vez, las flechas eligen) ── */
  .gip-swatches { display: flex; gap: 10px; flex-wrap: wrap; }
  .gip-swatch { position: relative; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--c); color: #fff; }
  .gip-swatch > input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; border-radius: 50%; }
  .gip-swatch:has(> input:checked) { box-shadow: 0 0 0 2px var(--color-bg), 0 0 0 4px var(--c); }
  .gip-swatch:has(> input:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 4px; }
  @media (max-width: 768px) { .gip-swatch { width: 44px; height: 44px; } }

  /* ── El punto de color de cada profe, al lado de su nombre ── */
  .gip-punto { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--c, var(--color-border-strong)); flex-shrink: 0; vertical-align: 1px; margin-right: 5px; }

  /* ── La franja de abajo del header cuando el panel es el de un negocio real (con la API) ── */
  .gip-franja { display: flex; align-items: center; gap: 10px; flex-shrink: 0; padding: 8px 16px; font-size: 13px; line-height: 1.45; color: var(--chip-primary-fg); background: var(--color-primary-bg); border-bottom: 1px solid var(--color-border); }
  .gip-franja > svg { flex-shrink: 0; }
  .gip-franja > span { flex: 1; min-width: 0; }
  .gip-franja b { font-weight: 600; }
  /* La última lectura falló: en el tono de aviso, con el botón de actualizar al lado (abajo, a lo ancho, en celular). */
  .gip-franja[data-tono='aviso'] { color: var(--chip-warning-fg); background: var(--color-warning-bg); flex-wrap: wrap; }
  .gip-franja[data-tono='aviso'] > .rv-btn { flex-shrink: 0; }
  @media (max-width: 560px) { .gip-franja[data-tono='aviso'] > span { flex-basis: calc(100% - 26px); } .gip-franja[data-tono='aviso'] > .rv-btn { flex: 1 1 100%; min-height: 44px; } }

  /* ── Guardando en la API: sin clics hasta que llega lo nuevo; se atenúa recién si tarda (una lectura rápida no parpadea) ── */
  .gip-seccion[data-ocupado] { pointer-events: none; cursor: progress; }
  .gip-seccion .rv-pagina, .gip-seccion .rv-modal { transition: opacity 120ms ease; }
  .gip-seccion[data-ocupado] .rv-pagina, .gip-seccion[data-ocupado] .rv-modal { opacity: 0.72; transition-delay: 250ms; }
  @media (prefers-reduced-motion: reduce) { .gip-seccion .rv-pagina, .gip-seccion .rv-modal { transition: none; } }

  /* ── Filas de una lista editable (una actividad, una sala, un plan) ── */
  .gip-filas { display: flex; flex-direction: column; }
  .gip-fila { display: grid; gap: 8px 10px; align-items: end; padding: 12px 0; border-top: 1px solid var(--color-border); }
  .gip-fila:first-child { border-top: none; padding-top: 0; }
  .gip-fila:last-child { padding-bottom: 0; }
`

/**
 * Muestras de color para elegir una: un grupo de radios, con el tilde en la elegida. `nombres` dice cómo se llama cada
 * color para el lector de pantalla (sin eso, "Color 1", "Color 2"…: el código del color no le dice nada a nadie).
 */
export function Swatches({ label, colores, nombres = {}, valor, onChange }: { label: string; colores: string[]; nombres?: Record<string, string>; valor: string; onChange: (c: string) => void }) {
  const nombre = useId()
  return (
    <div className="rv-campo">
      <span>{label}</span>
      <div className="gip-swatches" role="radiogroup" aria-label={label}>
        {colores.map((c, i) => (
          <span key={c} className="gip-swatch" style={{ ['--c' as string]: c } as CSSProperties}>
            <input type="radio" name={nombre} value={c} checked={valor === c} onChange={() => onChange(c)} aria-label={nombres[c] ?? `Color ${i + 1}`} />
            {valor === c && <Check size={16} strokeWidth={3} aria-hidden />}
          </span>
        ))}
      </div>
    </div>
  )
}

/** El punto de color de un profe (o gris si la clase quedó sin profe). */
export const Punto = ({ color }: { color?: string }) => <i className="gip-punto" style={color ? ({ ['--c' as string]: color } as CSSProperties) : undefined} aria-hidden />

/** Un número escrito a mano: solo dígitos, nunca negativo. */
export const num = (s: string) => Math.max(0, Math.round(Number(s.replace(/\D/g, '')) || 0))

/**
 * Un número escrito a mano con tope (el de la API: un cupo hasta 1000, un pack hasta 500 clases). 0 es el campo vacío:
 * así se puede borrar y escribir otro (con un mínimo de 1, borrar dejaba "1" y escribir "8" daba "18"). Quien lo usa
 * muestra '' para el 0 (ver `campoNum`) y avisa que falta.
 */
export const numHasta = (s: string, max: number) => Math.min(max, num(s.slice(0, String(max).length + 1)))
/** Lo que muestra un campo de número que puede quedar vacío: nada para el 0. */
export const campoNum = (n: number) => (n ? String(n) : '')

/** Los topes de la API para lo que se escribe en el panel (apps/api: catalogo.dto.ts y gimnasio.dto.ts). */
export const TOPES = { cupo: 1000, clasesDePack: 500, precio: 100_000_000 } as const

/** Las opciones de un selector más el valor que ya tiene, si no es uno de los de siempre (así el selector lo muestra). */
export const conLaSuya = (opciones: number[], valor: number) => [...new Set([...opciones, valor])].sort((a, b) => a - b)
