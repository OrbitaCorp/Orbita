// Piezas compartidas por las pantallas del Avanzado de Turnos. Cada función se lee igual: a la izquierda, en
// grande, lo que ve el cliente (dibujos.tsx); a la derecha, una pregunta por bloque con las respuestas a la vista
// (configuracion/opciones.tsx); arriba, si está encendida. En el celular, el dibujo va primero.
//
// Pinta con el kit de reservas (rv-) y con los bloques llenos del panel (tuf-, VerComo.tsx); lo propio es tua-.
import { type CSSProperties, type ReactNode, type Ref } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Check } from 'lucide-react'
import { Encabezado } from '@/design-system/reservas/piezas'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { pluralCliente } from '../Clientes'
import { Volver } from '../piezasPanel'
import { Boton, Rotulo, Vacio } from '../configuracion/ui'
import { CSS_REGLAS } from '../configuracion/reglas'
import { CSS_DIBUJOS } from './dibujos'
import type { Funcion } from './datosAvanzado'

export { Boton, Vacio }

export const CSS_AVANZADO = CSS_REGLAS + CSS_DIBUJOS + `
  /* ── La entrada: una vidriera por función ── */
  .tua-vidrieras { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 18px; }
  .tua-vidriera { display: flex; flex-direction: column; min-width: 0; padding: 10px; border: 2px solid transparent; border-radius: 22px; background: var(--tuf-pieza); color: var(--color-body); font: inherit; text-align: left; cursor: pointer; transition: border-color 200ms ease; }
  .tua-vidriera:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
  @media (hover: hover) { .tua-vidriera:hover { border-color: var(--color-border-strong); } }
  .tua-escena { flex: 1; display: grid; place-items: center; width: 100%; min-height: 250px; box-sizing: border-box; padding: 20px; border-radius: 14px; background: var(--tuf-dentro); }
  .tua-pie { display: flex; flex-direction: column; gap: 6px; width: 100%; box-sizing: border-box; padding: 18px 16px 14px; }
  .tua-pie > span:first-child { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; }
  .tua-pie b { font-size: 20px; font-weight: 600; line-height: 1.25; color: var(--color-text); }
  .tua-dato { font-size: 15px; line-height: 1.4; }
  .tua-dato[data-on='true'] { font-size: 16px; font-weight: 600; color: var(--chip-primary-fg); }

  .tua-tilde { flex: none; width: 22px; height: 22px; box-sizing: border-box; display: grid; place-items: center; border: 2px solid var(--color-border-strong); border-radius: 50%; color: transparent; transition: background 200ms ease, border-color 200ms ease; }
  :is([data-on='true'], [aria-pressed='true']) > .tua-tilde { border-color: var(--tuf-lleno); background: var(--tuf-lleno); color: var(--color-on-primary); }
  .tua-estado { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; white-space: nowrap; color: var(--color-body); }
  .tua-estado[data-on='true'] { color: var(--color-text); }
  .rv-cab .tua-estado { color: var(--rv-tinta-fondo, var(--color-text)); }

  /* ── Una función: lo que ve el cliente y las preguntas ── */
  .tua-prender { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
  .tua-cols { display: grid; gap: 20px; align-items: start; }
  .tua-cols > * { min-width: 0; }
  .tua-lado { display: grid; gap: 14px; }
  .tua-vista { display: flex; flex-direction: column; gap: 24px; padding: 32px; border: 1px solid var(--color-border); border-radius: 24px; background: var(--tuf-dentro); }
  .tua-vista > div:first-child { display: grid; gap: 6px; font-size: 14px; line-height: 1.45; color: var(--color-body); }
  .tua-vista h2 { margin: 0; font-size: 25px; font-weight: 650; line-height: 1.2; letter-spacing: -0.01em; color: var(--color-text); text-wrap: balance; }
  .tua-vista .tua-dib { font-size: 15px; }
  .tua-vista .tua-boton { padding: 14px; font-size: 15px; }
  .tua-vista--chica { gap: 14px; padding: 22px 24px; }
  .tua-vista--chica h2 { font-size: 17px; font-weight: 600; letter-spacing: 0; }
  .tua-nota { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--rv-tinta-fondo, var(--color-body)); }

  .tua-bloque { display: flex; flex-direction: column; gap: 16px; padding: 22px 24px; scroll-margin: 20px; }
  .tua-bloque-cab { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 14px; min-height: 28px; }
  .tua-bloque h2, .tua-bloque > .tur-ajuste:first-child > b, .tua-suelto h2 { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.3; color: var(--color-text); }
  .tua-bloque > .tur-ajuste:first-child > b { margin-bottom: 16px; }
  .tua-suelto { display: grid; gap: 14px; }
  .tua-suelto h2 { color: var(--rv-tinta-fondo, var(--color-text)); }
  .tua-bloque p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tua-guardar { display: flex; }
  .tua-guardar > .rv-btn { min-height: 48px; padding: 0 26px; }

  .tua-pastillas { display: flex; flex-wrap: wrap; gap: 8px; }
  .tua-pastilla { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 16px 6px 11px; border: 1px solid transparent; border-radius: 22px; background: var(--tuf-dentro); color: var(--color-body); font: inherit; font-size: 14px; font-weight: 500; text-align: left; cursor: pointer; transition: background 160ms ease, border-color 160ms ease; }
  .tua-pastilla[aria-pressed='true'] { border-color: color-mix(in srgb, var(--color-primary) 55%, transparent); background: var(--color-primary-bg); color: var(--color-text); }
  .tua-pastilla:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

  /* ── Los renglones de una lista (un producto, un premio, una persona): un bloque adentro del bloque ── */
  .tua-lista { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .tua-item { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; width: 100%; min-height: 60px; box-sizing: border-box; padding: 9px 10px 9px 16px; border: 2px solid transparent; border-radius: 14px; background: var(--tuf-dentro); color: var(--color-body); font: inherit; font-size: 13.5px; line-height: 1.4; text-align: left; transition: border-color 200ms ease; }
  .tua-item b { display: block; font-size: 15px; font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; }
  .tua-item > .tua-crece { flex: 1 1 150px; min-width: 0; }
  .tua-item > .rv-num { padding-right: 6px; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tua-item > :is(img, svg:not(.lucide)) { width: 42px; height: 42px; margin-left: -6px; border-radius: 9px; object-fit: cover; }
  button.tua-item { cursor: pointer; }
  .tua-item[aria-pressed='true'], .tua-item[data-sel='true'] { border-color: var(--color-primary); }
  .tua-item:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { button.tua-item:not([aria-pressed='true']):hover { border-color: var(--color-border-strong); } }
  .tua-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .tua-acciones { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }

  /* El mapa de ocupación: un solo tono, que nunca pasa del 55 % para que el número se siga leyendo. */
  .tua-mapa { border-collapse: separate; border-spacing: 3px; width: 100%; min-width: 300px; font-size: 12px; }
  .tua-mapa th { padding: 0 0 4px; font-weight: 500; color: var(--color-body); }
  .tua-mapa th[scope='row'] { text-align: left; padding: 0 6px 0 0; }
  .tua-mapa td { height: 34px; border-radius: 7px; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--color-text); background: color-mix(in srgb, var(--color-primary) var(--p, 0%), var(--tuf-dentro)); }

  @media (min-width: 1080px) {
    .tua-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tua-lado { position: sticky; top: 16px; }
  }
  @media (max-width: 768px) {
    .tua-vidrieras { gap: 12px; }
    .tua-escena { min-height: 210px; padding: 18px 14px; }
    .tua-prender { width: 100%; }
    .tua-vista { gap: 20px; padding: 24px 18px 20px; border-radius: 20px; }
    .tua-vista h2 { font-size: 21px; }
    .tua-bloque { padding: 18px 16px; }
    .tua-guardar > .rv-btn { width: 100%; }
  }
  @media (max-width: 480px) { .tua-2 { grid-template-columns: minmax(0, 1fr); } }
  @media (prefers-reduced-motion: reduce) { .tua-vidriera, .tua-tilde, .tua-pastilla, .tua-item { transition: none; } }
`

// ─── Controles ────────────────────────────────────────────────────────────────

/** Rótulo + lo que se pase + ayuda: para un campo armado a mano con rv-input. */
export function CampoLibre({ label, htmlFor, ayuda, children, style }: { label: string; htmlFor?: string; ayuda?: ReactNode; children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ minWidth: 0, ...style }}>
      <Rotulo htmlFor={htmlFor}>{label}</Rotulo>
      {children}
      {ayuda && <div className="tuc-ayuda" style={{ marginTop: 7 }}>{ayuda}</div>}
    </div>
  )
}

/** Botón de solo ícono (borrar). Siempre con `label`. */
export function BotonIcono({ Icon, label, onClick, disabled, peligro, style }: { Icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean; peligro?: boolean; style?: CSSProperties }) {
  return (
    <button type="button" className={`tuc-icono${peligro ? ' tuc-icono--peligro' : ''}`} aria-label={label} title={label} disabled={disabled} onClick={onClick} style={style}>
      <Icon size={16} aria-hidden />
    </button>
  )
}

const Tilde = () => <span className="tua-tilde" aria-hidden><Check size={13} strokeWidth={3} /></span>

export const Estado = ({ on }: { on: boolean }) => <span className="tua-estado" data-on={on}><Tilde />{on ? 'Encendida' : 'Apagada'}</span>

/** Varias a la vez: cada una se prende o se apaga tocándola. */
export function Pastillas({ nombre, opciones, elegidas, onTocar }: { nombre: string; opciones: { id: string; label: string }[]; elegidas: (id: string) => boolean; onTocar: (id: string) => void }) {
  return (
    <div className="tua-pastillas" role="group" aria-label={nombre}>
      {opciones.map(o => <button key={o.id} type="button" className="tua-pastilla" aria-pressed={elegidas(o.id)} onClick={() => onTocar(o.id)}><Tilde />{o.label}</button>)}
    </div>
  )
}

/** Una pregunta o una lista. Sin `titulo`, el título es el nombre del primer control (Elegir, Valor, SiNo). */
export function Bloque({ titulo, accion, children, ref, ...ayuda }: { titulo?: string; accion?: ReactNode; children: ReactNode; ref?: Ref<HTMLElement>; 'data-ayuda'?: string }) {
  return (
    <section ref={ref} className="tuf-pieza tua-bloque" aria-label={titulo} {...ayuda}>
      {titulo && <div className="tua-bloque-cab"><h2>{titulo}</h2>{accion}</div>}
      {children}
    </section>
  )
}

// ─── Armazón de cada función ──────────────────────────────────────────────────

interface ShellProps {
  funcion: Funcion
  activo: boolean
  /** Encender guarda también lo que está en pantalla; apagar, solo apaga. */
  onActivo: (v: boolean) => void
  onVolver: () => void
  avisar?: (titulo: string, descripcion?: string) => void
  children: ReactNode
  preview: ReactNode
  /** Sin esto, "Guardar" solo avisa que es la demo. */
  onGuardar?: () => Promise<unknown> | void
  guardando?: boolean
}

export function ShellFuncion({ funcion, activo, onActivo, onVolver, avisar, children, preview, onGuardar, guardando }: ShellProps) {
  return (
    <div className="rv-pagina">
      <style>{CSS_AVANZADO}</style>
      <Volver a="Avanzado" onClick={onVolver} />
      <Encabezado titulo={funcion.label} acciones={
        <span className="tua-prender" data-ayuda="turnos-prender">
          <span role="status"><Estado on={activo} /></span>
          <Boton variant={activo ? 'secondary' : 'primary'} disabled={guardando} onClick={() => onActivo(!activo)} aria-label={`${activo ? 'Apagar' : 'Encender'}: ${funcion.label}`}>{activo ? 'Apagar' : 'Encender'}</Boton>
        </span>
      } />
      <div className="tua-cols">
        <aside className="tua-lado" aria-label="Vista previa" data-ayuda="avanzado-vista">{preview}</aside>
        <div className="tua-lado" style={{ position: 'static' }}>
          {children}
          <div className="tua-guardar">
            <Boton disabled={guardando} onClick={() => void (onGuardar ? onGuardar() : avisar?.('Cambios guardados', 'Es una demo: quedan solo en esta pantalla.'))}>
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </Boton>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Lo que ve el cliente, en grande y con los colores del panel: el nombre del negocio, lo que lee y el dibujo. */
export function VistaCliente({ rubro, titulo, bajada, nota, chica, children }: { rubro: RubroTurnos; titulo?: ReactNode; bajada?: ReactNode; /** De qué es, abajo. null: nada. */ nota?: ReactNode; chica?: boolean; children?: ReactNode }) {
  return <>
    <div className={`tua-vista${chica ? ' tua-vista--chica' : ''}`}>
      <div>{!chica && <span>{temaDe(rubro).nombre}</span>}{titulo && <h2>{titulo}</h2>}{bajada && <span>{bajada}</span>}</div>
      {children && <span className="tua-dib">{children}</span>}
    </div>
    {nota !== null && <p className="tua-nota">{nota ?? `Así lo ven tus ${pluralCliente(rubro).toLowerCase()}.`}</p>}
  </>
}
