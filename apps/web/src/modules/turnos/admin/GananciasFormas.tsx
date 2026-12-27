// Ganancias en tablero (lo facturado en grande, lo que queda y una tarjeta por persona) y en
// libreta (de un lado lo que entró, del otro lo que es del equipo). Los números son los mismos
// que en los renglones: los calcula Ganancias.tsx. Quien ve solo lo suyo, o atiende solo, no
// tiene equipo: en su lugar va su cuenta o lo que atendió (`detalle`).
import type { ReactNode } from 'react'
import { ColumnChart } from '@/design-system/components/Chart'
import { plata, type Entrada } from '../datos/equipo'

export const CSS_GANANCIAS_FORMAS = `
  .tu-gf { display: flex; flex-direction: column; gap: 14px; }
  .tu-gf-arriba { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: 14px; }
  .tu-gf-rotulo { display: block; font-size: 14.5px; color: var(--color-body); }
  .tu-gf-grande { display: block; margin-top: 2px; font-size: clamp(34px, 3.6vw, 48px); line-height: 1.15; font-weight: 650; letter-spacing: -0.03em; color: var(--color-text); overflow-wrap: anywhere; }
  .tu-gf-nota { display: block; margin-top: 6px; font-size: 14px; color: var(--color-muted); }
  .tu-gf-lleno { display: flex; flex-direction: column; justify-content: flex-end; min-height: 180px; background: var(--tuf-lleno); }
  .tu-gf-lleno > * { color: var(--color-on-primary); }
  .tu-gf-persona { display: flex; flex-direction: column; gap: 14px; }
  .tu-gf-persona > span:first-child { font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tu-gf-persona > b { font-size: 26px; line-height: 1.15; font-weight: 650; letter-spacing: -0.02em; color: var(--color-text); }
  .tu-gf-persona > span:last-child { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: 13.5px; color: var(--color-muted); }
  .tu-gf-persona strong { font-weight: 600; color: var(--chip-primary-fg); }
  /* Lo que ya venía en tarjetas con borde toma la superficie del tablero. */
  .tu-gf .rv-card { border: none; border-radius: 18px; background: var(--tuf-pieza); }
  .tu-gf-total { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; padding: 16px 6px 0; font-size: 14.5px; color: var(--color-body); }
  .tu-gf-total > b { font-size: 23px; font-weight: 650; letter-spacing: -0.015em; color: var(--color-text); }
  .tu-gf-hoja { display: flex; flex-direction: column; }
  .tu-gf-queda { margin-top: auto; padding: 36px 6px 0; }
  .tuf-linea > .tu-gf-valor { font-weight: 500; color: var(--color-text); white-space: nowrap; }
  .tuf-linea > .tu-gf-de { font-weight: 400; color: var(--color-body); }
  @media (max-width: 1000px) { .tu-gf-arriba { grid-template-columns: minmax(0, 1fr); } .tu-gf-lleno { min-height: 0; } }
`

export interface PersonaForma { id: string; nombre: string; como: string; monto: string; estado: string; /** Hay algo para pagarle o cobrarle, y quien mira puede registrarlo. */ paga: boolean }

interface Props {
  forma: 'tablero' | 'libreta'
  entradas: Entrada[]
  facturado: number
  turnos: number
  /** Lo cobrado, con su rótulo. Solo con la API. */
  cobrado: ReactNode
  /** El número que importa: lo que queda, o lo que le toca a quien mira. */
  queda: { label: string; valor: string; nota?: string }
  /** El equipo. null: quien mira no reparte con nadie, y va `detalle`. */
  equipo: { personas: PersonaForma[]; total: number } | null
  /** Tablero: lo que va debajo cuando no hay equipo. Libreta: el contenido de la hoja derecha. */
  detalle: ReactNode
  tituloDetalle: string
  onAbrir: (id: string) => void
}

export function GananciasFormas({ forma, entradas, facturado, turnos, cobrado, queda, equipo, detalle, tituloDetalle, onAbrir }: Props) {
  const atendidos = `${turnos} turno${turnos === 1 ? '' : 's'} atendido${turnos === 1 ? '' : 's'}`

  if (forma === 'libreta') {
    return (
      <div className="tuf-libreta">
        <section className="tuf-hoja">
          <h2>Lo que entró</h2>
          {entradas.map(e => (
            <div key={e.desde} className="tuf-linea">
              <span className="tuf-crece tu-gf-de">{e.label}</span>
              <span className={`rv-num${e.valor ? ' tu-gf-valor' : ' tuf-apagado'}`}>{e.valor ? plata(e.valor) : 'Nada'}</span>
            </div>
          ))}
          <div className="tu-gf-total"><span>{atendidos}</span><b className="rv-num">{plata(facturado)}</b></div>
          {cobrado && <span className="tu-gf-nota" style={{ padding: '0 6px' }}>{cobrado}</span>}
        </section>
        <section className="tuf-hoja tu-gf-hoja">
          <h2>{equipo ? 'Lo que es del equipo' : tituloDetalle}</h2>
          {equipo ? <>
            {equipo.personas.map(p => (
              <button key={p.id} type="button" className="tuf-linea" onClick={() => onAbrir(p.id)} aria-label={`Ver la liquidación de ${p.nombre}`}>
                <span className="tuf-crece">{p.nombre}</span>
                <span className="tuf-est">{p.estado}</span>
                <span className="rv-num tu-gf-valor">{p.monto}</span>
              </button>
            ))}
            <div className="tu-gf-total"><span>Total</span><b className="rv-num">{plata(equipo.total)}</b></div>
          </> : detalle}
          <div className="tu-gf-queda">
            <span className="tu-gf-rotulo">{queda.label}</span>
            <b className="tu-gf-grande rv-num">{queda.valor}</b>
            {queda.nota && <span className="tu-gf-nota rv-num">{queda.nota}</span>}
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="tu-gf">
      <div className="tu-gf-arriba">
        <section className="tuf-pieza" aria-label="Facturado">
          <span className="tu-gf-rotulo">Facturado</span>
          <b className="tu-gf-grande rv-num">{plata(facturado)}</b>
          <span className="tu-gf-nota rv-num">{atendidos}{cobrado && <> · {cobrado}</>}</span>
          {entradas.length > 1 && facturado > 0 && (
            <div style={{ marginTop: 18 }}><ColumnChart values={entradas.map(e => e.valor)} labels={entradas.map(e => e.corto)} height={120} formatValue={plata} valueName="Facturado" maxLabels={8} /></div>
          )}
        </section>
        <section className="tuf-pieza tu-gf-lleno" aria-label={queda.label}>
          <span className="tu-gf-rotulo">{queda.label}</span>
          <b className="tu-gf-grande rv-num">{queda.valor}</b>
          {queda.nota && <span className="tu-gf-nota rv-num">{queda.nota}</span>}
        </section>
      </div>
      {equipo ? (
        <div className="tuf-grilla">
          {equipo.personas.map(p => (
            <button key={p.id} type="button" className="tuf-pieza tu-gf-persona" onClick={() => onAbrir(p.id)}>
              <span>{p.nombre}</span>
              <b className="rv-num">{p.monto}</b>
              <span className="rv-num">{p.estado || p.como}<strong>{p.paga ? 'Ver y pagar' : 'Ver detalle'}</strong></span>
            </button>
          ))}
        </div>
      ) : detalle}
    </div>
  )
}
