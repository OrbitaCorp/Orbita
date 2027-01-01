// El tablero y la libreta de la Agenda cuando se mira una semana o un mes entero (los de un día
// están en AgendaFormas.tsx; "Por estado" es el mismo para los tres). La semana muestra los
// turnos de cada día, y se arrastran de uno a otro; el mes, cuántos hay: tocar un día lo abre.
import { useState, type ReactNode } from 'react'
import type { Recurso, RubroTurnos } from '../datos'
import { AHORA } from '../horario'
import { DIAS, horaTxt } from '../datos'
import { fechaDe, indiceDia, type NuevoTurnoPre, type TurnoAgenda } from '../datos/agenda'
import { diaTxt, enOrden, enOrdenDeDias, mitades, nombreCorto, nombresTxt, porSemana } from '../datos/dia'
import { Juntos, LineaTurno, Paso, turnosTxt, type OnEstado, type OnVarios, type Tomar } from './AgendaFormas'

/** Cuántos turnos por confirmar se ven sin tocar nada, y cuántos de un día: en su tarjeta entran más. */
const A_LA_VISTA = 6
const DEL_DIA = 10

export const CSS_AGENDA_PERIODO = `
  .tu-pe { display: flex; flex-direction: column; gap: 14px; }
  .tu-pe-dias { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 14px; }
  /* Las tarjetas llegan hasta abajo, y la semana entra en un solo renglón si hay ancho. */
  .tu-pe > .tu-pe-dias { flex: 1 0 auto; grid-auto-rows: 1fr; }
  .tu-pe-dias[data-de='dias'] { grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); }
  .tu-pe-dias[data-de='semanas'] > section { display: flex; flex-direction: column; }
  .tu-pe-dias[data-de='semanas'] > section > .tuf-linea { flex: 1 0 auto; max-height: 96px; }
  .tu-pe-dia { display: flex; flex-direction: column; padding: 14px 16px 12px; }
  .tu-pe-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; width: 100%; min-height: 44px; padding: 8px 6px; border: none; border-radius: 8px; background: none; font: inherit; font-size: 13.5px; color: var(--color-muted); text-align: left; cursor: pointer; }
  .tu-pe-cab > b { font-size: 16px; font-weight: 600; color: var(--color-text); }
  .tu-pe-cab:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { .tu-pe-cab:hover > b { text-decoration: underline; text-underline-offset: 3px; } }
  .tu-pe-dia > .tuf-sumar { margin-top: auto; }
  .tu-pe .tuf-linea { font-size: 14px; min-height: 46px; }
  .tu-pe-barra { flex: 1; min-width: 0; height: 8px; border-radius: 4px; background: var(--tuf-dentro); overflow: hidden; }
  .tu-pe-barra > i { display: block; height: 100%; border-radius: 4px; background: color-mix(in srgb, var(--color-primary) 55%, var(--color-bg)); }
  .tu-pe-que { flex: 0 0 58px; font-weight: 600; color: var(--color-text); white-space: nowrap; }
  .tu-pe-cuantos { flex: 0 0 auto; min-width: 24px; text-align: right; color: var(--color-text); white-space: nowrap; }
  .tu-pe-bloque + .tu-pe-bloque { margin-top: 18px; }
  /* El día sobre el que se está por soltar un turno. */
  :is(.tu-pe-dia, .tu-pe-bloque)[data-cae] { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .tu-pe-bloque[data-cae] { outline-offset: 8px; border-radius: 6px; }
  :is(.tu-pe-dia, .tu-pe-bloque)[data-cae='no'] { outline: 1.5px dashed var(--color-error); }
`

export interface PropsPeriodo {
  rubro: RubroTurnos
  /** Los días que se miran: los que abre el negocio, y los cerrados que igual tengan un turno. */
  dias: number[]
  turnosDe: (dia: number) => TurnoAgenda[]
  /** Si ese día atiende quien se está mirando. */
  atiende: (dia: number) => boolean
  recursos: Recurso[]
  /** Se miran varias agendas juntas: cada turno dice con quién es. */
  conQuien: boolean
  nombreCliente: (id: string) => string
  puedeAgendar: boolean
  editables: string[]
  onAbrir: (t: TurnoAgenda) => void
  onNuevo: (pre: NuevoTurnoPre) => void
  onEstado: OnEstado
  onVarios: OnVarios
  /** Lo que hace que un turno se pueda arrastrar a otro día. */
  tomar: Tomar
  caeEn: (dia: number) => 'si' | 'no' | undefined
  onVerDia: (dia: number) => void
}

const vivos = (lista: TurnoAgenda[]) => lista.filter(t => t.estado !== 'cancelado')

function Pendientes({ dias, turnosDe, nombreCliente, editables, onAbrir, onEstado, onVarios }: PropsPeriodo) {
  const [todos, setTodos] = useState(false)
  const lista = enOrdenDeDias(dias.flatMap(turnosDe).filter(t => t.estado === 'pendiente'))
  if (lista.length === 0) return null
  return (
    <section className="tuf-pieza">
      <div className="tu-junto"><h2>Falta confirmar</h2><Juntos turnos={lista} editables={editables} hacer="confirmar" onVarios={onVarios} /></div>
      {(todos ? lista : lista.slice(0, A_LA_VISTA)).map(t => {
        const nombre = nombreCliente(t.clienteId)
        return (
          <div key={t.id} className="tu-tb-renglon">
            <b className="rv-num">{diaTxt(t.dia ?? 0)} · {horaTxt(t.inicio)}</b>
            <span className="tuf-crece">{nombre}</span>
            {editables.includes(t.recursoId)
              ? <Paso turno={t} className="rv-btn rv-btn--sm" nombre={nombre} onEstado={onEstado} />
              : <button type="button" className="rv-btn rv-btn--sm" onClick={() => onAbrir(t)}>Ver</button>}
          </div>
        )
      })}
      {lista.length > A_LA_VISTA && <button type="button" className="tuf-sumar" aria-expanded={todos} onClick={() => setTodos(x => !x)}>{todos ? 'Ver menos' : `Ver los ${lista.length}`}</button>}
    </section>
  )
}

/** La semana: una tarjeta por día. Hoy empieza por lo que falta, no por lo que ya pasó. */
export function TableroSemana(p: PropsPeriodo) {
  const { rubro, dias, turnosDe, atiende, recursos, conQuien, nombreCliente, puedeAgendar, onAbrir, onNuevo, onVerDia, tomar, caeEn } = p
  return (
    <div className="tu-pe">
      <div className="tu-pe-dias" data-de="dias">
        {dias.map(d => {
          const lista = enOrden(vivos(turnosDe(d)))
          const quedan = d === 0 ? lista.filter(t => t.inicio + t.duracion > AHORA) : lista
          const muestra = quedan.slice(0, DEL_DIA)
          return (
            <section key={d} className="tuf-pieza tu-pe-dia" data-dia={d} data-cae={caeEn(d)} aria-label={diaTxt(d)}>
              <button type="button" className="tu-pe-cab" onClick={() => onVerDia(d)} aria-label={`Ver el día: ${diaTxt(d)}, ${turnosTxt(lista.length)}`}>
                <b>{diaTxt(d)}</b><span className="rv-num">{turnosTxt(lista.length)}</span>
              </button>
              {muestra.map(t => <LineaTurno key={t.id} turno={t} rubro={rubro} nombre={nombreCliente(t.clienteId)} con={conQuien ? recursos.find(r => r.id === t.recursoId)?.nombre : undefined} onAbrir={onAbrir} compacta mano={tomar(t)} />)}
              {muestra.length === 0 && <p className="tuf-vacio">{lista.length > 0 ? 'Ya pasaron todos.' : atiende(d) ? 'Sin turnos.' : 'No atiende.'}</p>}
              {lista.length > muestra.length
                ? <button type="button" className="tuf-sumar" onClick={() => onVerDia(d)}>Ver los {lista.length}</button>
                : lista.length === 0 && puedeAgendar && d >= 0 && atiende(d) && <button type="button" className="tuf-sumar" onClick={() => onNuevo({ dia: d })}>Dar un turno</button>}
            </section>
          )
        })}
      </div>
      <Pendientes {...p} />
    </div>
  )
}

/** El mes: una tarjeta por semana, con lo cargado que viene cada día. */
export function TableroMes(p: PropsPeriodo) {
  const { dias, turnosDe, onVerDia } = p
  const cuantos = new Map(dias.map(d => [d, vivos(turnosDe(d)).length]))
  const tope = Math.max(1, ...cuantos.values())
  return (
    <div className="tu-pe">
      <div className="tu-pe-dias" data-de="semanas">
        {porSemana(dias).map(sem => {
          const a = fechaDe(sem[0]).getDate(), b = fechaDe(sem[sem.length - 1]).getDate()
          return (
            <section key={sem[0]} className="tuf-pieza">
              <div className="tu-est-cab"><h2>{a === b ? `El ${a}` : `Del ${a} al ${b}`}</h2><span className="rv-num">{turnosTxt(sem.reduce((n, d) => n + (cuantos.get(d) ?? 0), 0))}</span></div>
              {sem.map(d => {
                const n = cuantos.get(d) ?? 0
                return (
                  <button key={d} type="button" className="tuf-linea" onClick={() => onVerDia(d)} aria-label={`Ver el día: ${diaTxt(d)}, ${turnosTxt(n)}`}>
                    <span className="tu-pe-que rv-num">{diaTxt(d)}</span>
                    <span aria-hidden className="tu-pe-barra"><i style={{ width: `${(n / tope) * 100}%` }} /></span>
                    <span className={`tu-pe-cuantos rv-num${n ? '' : ' tuf-apagado'}`}>{n}</span>
                  </button>
                )
              })}
            </section>
          )
        })}
      </div>
      <Pendientes {...p} />
    </div>
  )
}

function Hojas({ dias, children }: { dias: number[]; children: (dia: number) => ReactNode }) {
  return (
    <div className="tuf-libreta">
      {mitades(dias).map(hoja => <section key={hoja[0]} className="tuf-hoja" aria-label={`${diaTxt(hoja[0])} a ${diaTxt(hoja[hoja.length - 1])}`}>{hoja.map(children)}</section>)}
    </div>
  )
}

/** La semana escrita día por día, media en cada hoja. */
export function LibretaSemana({ rubro, dias, turnosDe, atiende, recursos, conQuien, nombreCliente, puedeAgendar, editables, onAbrir, onNuevo, onEstado, tomar, caeEn }: PropsPeriodo) {
  return (
    <Hojas dias={dias}>
      {d => {
        const lista = enOrden(turnosDe(d))
        return (
          <div key={d} className="tu-pe-bloque tuf-hoja-dia" data-dia={d} data-cae={caeEn(d)}>
            <h2>{d === 0 ? 'Hoy' : `${DIAS[indiceDia(d)]} ${fechaDe(d).getDate()}`}</h2>
            {lista.length === 0 && <p className="tuf-vacio">{atiende(d) ? 'Sin turnos.' : 'No atiende.'}</p>}
            {lista.map(t => <LineaTurno key={t.id} turno={t} rubro={rubro} nombre={nombreCliente(t.clienteId)} con={conQuien ? recursos.find(r => r.id === t.recursoId)?.nombre : undefined} onAbrir={onAbrir} mano={tomar(t)} onEstado={editables.includes(t.recursoId) ? onEstado : undefined} />)}
            {puedeAgendar && d >= 0 && atiende(d) && <button type="button" className="tuf-sumar" onClick={() => onNuevo({ dia: d })}>Anotar otro turno</button>}
          </div>
        )
      }}
    </Hojas>
  )
}

/** El mes en dos hojas, un renglón por día: quiénes vienen y cuántos son. */
export function LibretaMes({ dias, turnosDe, atiende, nombreCliente, onVerDia }: PropsPeriodo) {
  return (
    <Hojas dias={dias}>
      {d => {
        const lista = enOrden(vivos(turnosDe(d)))
        return (
          <button key={d} type="button" className="tuf-linea" onClick={() => onVerDia(d)} aria-label={`Ver el día: ${diaTxt(d)}, ${turnosTxt(lista.length)}`}>
            <span className="tu-pe-que rv-num">{diaTxt(d)}</span>
            <span className={`tuf-crece${lista.length ? '' : ' tuf-apagado'}`} style={{ fontWeight: 400 }}>{lista.length ? nombresTxt(lista.map(t => nombreCorto(nombreCliente(t.clienteId), true))) : atiende(d) ? 'Sin turnos' : 'No atiende'}</span>
            {lista.length > 0 && <span className="tu-pe-cuantos rv-num">{lista.length}</span>}
          </button>
        )
      }}
    </Hojas>
  )
}
