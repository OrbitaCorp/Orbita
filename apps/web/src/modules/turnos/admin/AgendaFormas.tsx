// Las otras formas de ver la Agenda, además de las columnas (Agenda.tsx): el tablero
// (cómo está cada uno ahora y el día en una línea), la libreta (la mañana y la tarde, como en
// papel) y por estado (qué hay que confirmar, quién está y quién ya se fue). Son los mismos
// turnos, y tocar uno abre su detalle. Cada una tiene su atajo: en el tablero se arrastra por la
// línea a otra hora o a otra persona; en la libreta se confirma o se marca atendido en el renglón;
// por estado, se arrastra de una columna a otra. Acá están las de un día y "Por estado", que sirve también para la semana y el mes; el resto, en AgendaPeriodo.tsx.
import { Fragment, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { ESTADO_TURNO, horaTxt, type EstadoTurno, type Recurso, type RubroTurnos } from '../datos'
import { AHORA, type Tramo } from '../horario'
import { SLOT, horariosLibres, type NuevoTurnoPre, type TurnoAgenda } from '../datos/agenda'
import { huecoEn, mismoLugar, sePuedeMover, type Destino } from '../datos/arrastre'
import { alSoltarEn, paraAtender, paraConfirmar, type Caida, type Zona } from '../datos/atajos'
import { useArrastre } from './useArrastre'
import { ahoraYDespues, columnaDe, diaTxt, enCursoTxt, enOrden, enOrdenDeDias, nombreCorto, pasoSiguiente, ratosLibres, ratosTxt, type ColumnaEstado } from '../datos/dia'

/** Lo mínimo que mide una hora en la línea del tablero. */
const PX_HORA = 88
/** A partir de qué hora es la hoja de la tarde. */
const TARDE = 13 * 60

export const CSS_AGENDA_FORMAS = `
  .tu-tb { display: flex; flex-direction: column; gap: 14px; }
  .tu-tb-gente, .tu-tb-pie { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 14px; }
  .tu-tb-pie { grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); align-items: start; }
  .tu-tb-quien { display: flex; flex-direction: column; }
  .tu-tb-quien > button { flex: 1; padding: 0; border: none; border-radius: 8px; background: none; font: inherit; text-align: left; cursor: pointer; }
  .tu-tb-quien > button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
  .tu-tb-quien > .rv-btn { align-self: flex-start; margin-top: 14px; }
  .tu-tb-quien > :is(div, button) > span { display: flex; justify-content: space-between; gap: 10px; font-size: 13.5px; color: var(--color-muted); }
  .tu-tb-quien > :is(div, button) > b { display: block; margin-top: 6px; font-size: 23px; line-height: 1.2; font-weight: 650; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; }
  .tu-tb-quien > :is(div, button) > small { display: block; margin-top: 12px; font-size: 14px; color: var(--color-body); }
  .tu-tb-linea { overflow-x: auto; padding: 18px 20px 20px; }
  .tu-tb-dia { display: grid; grid-template-columns: 108px minmax(0, 1fr); row-gap: 10px; min-width: var(--tu-ancho); }
  .tu-tb-horas { position: relative; height: 22px; }
  .tu-tb-horas > span { position: absolute; top: 0; font-size: 12.5px; color: var(--color-muted); }
  .tu-tb-horas > b { position: absolute; top: -3px; z-index: 1; transform: translateX(-50%); padding: 2px 6px; border-radius: 6px; font-size: 12px; font-weight: 600; color: var(--color-bg); background: var(--color-text); }
  /* El nombre queda a la vista si la línea se corre de costado. */
  .tu-tb-nombre { position: sticky; left: -20px; z-index: 3; display: flex; align-items: center; padding: 0 10px 0 20px; margin-left: -20px; font-size: 14.5px; font-weight: 600; color: var(--color-text); background: var(--tuf-pieza); overflow: hidden; }
  .tu-tb-nombre > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-tb-fila { position: relative; height: 74px; border-radius: 12px; background: var(--tuf-dentro); overflow: hidden; }
  .tu-tb-fila[data-libre='true'] { cursor: pointer; }
  .tu-tb-cerrado { position: absolute; top: 0; bottom: 0; pointer-events: none; background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-border-strong) 45%, transparent) 0 1px, transparent 1px 9px); }
  .tu-tb-ahora { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--color-text); pointer-events: none; }
  .tu-tb-turno { position: absolute; top: 5px; bottom: 5px; z-index: 1; padding: 0 8px; border: 1px solid transparent; border-radius: 9px; overflow: hidden; font: inherit; text-align: left; color: var(--color-text); background: color-mix(in srgb, var(--color-primary) 22%, var(--color-bg)); cursor: pointer; }
  .tu-tb-turno > b { display: block; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-tb-turno > span { display: block; margin-top: 2px; font-size: 12px; white-space: nowrap; }
  .tu-tb-turno[data-corto='true'] { padding: 0 4px; }
  .tu-tb-turno[data-corto='true'] > b { font-size: 12px; }
  .tu-tb-turno[data-estado='falta'] { color: var(--chip-warning-fg); background: var(--color-bg); border: 1px dashed var(--color-warning); }
  .tu-tb-turno[data-estado='ahora'] { color: var(--color-on-primary); background: var(--tuf-lleno); }
  .tu-tb-turno[data-estado='listo'] { color: var(--color-body); background: var(--color-surface-alt); }
  .tu-tb-turno:focus-visible { outline: 2px solid var(--color-text); outline-offset: -2px; }
  .tu-tb-cae { position: absolute; top: 5px; bottom: 5px; z-index: 2; display: flex; align-items: center; padding: 0 8px; border: 2px solid var(--color-primary); border-radius: 9px; font-size: 12.5px; font-weight: 600; white-space: nowrap; color: var(--color-text); background: var(--color-primary-bg); pointer-events: none; }
  .tu-tb-cae[data-libre='false'] { border: 1.5px dashed var(--color-error); color: var(--chip-error-fg); background: var(--color-error-bg); }
  .tu-junto { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; }
  .tu-junto > h2 { margin: 0; font-size: 16px; font-weight: 600; color: var(--color-text); }
  .tu-tb-renglon { display: flex; align-items: center; gap: 14px; min-height: 52px; font-size: 14.5px; color: var(--color-body); }
  .tu-tb-renglon + .tu-tb-renglon { border-top: 1px solid var(--color-border); }
  .tu-tb-renglon > b { flex: 0 0 auto; min-width: 48px; max-width: 45%; font-weight: 600; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* El día en una línea es el calendario: se lleva el alto que haya y, con lugar, lo demás va al costado. */
  @media (min-width: 769px) {
    .tu-tb-linea { flex: 1 0 auto; display: flex; flex-direction: column; }
    .tu-tb-dia { flex: 1; grid-template-rows: 22px; grid-auto-rows: minmax(74px, 1fr); }
    .tu-tb-fila { height: auto; }
  }
  @media (min-width: 1360px) {
    .tu-tb[data-pie='true'] { display: grid; grid-template-columns: minmax(0, 1fr) 330px; grid-template-rows: auto minmax(0, 1fr); }
    .tu-tb[data-pie='true'] > .tu-tb-pie { grid-column: 2; grid-row: 1 / 3; grid-template-columns: minmax(0, 1fr); align-content: start; }
  }

  .tu-lib-hora { flex: 0 0 46px; font-weight: 600; }
  .tuf-linea[data-estado='listo'], .tuf-linea[data-estado='listo'] > .tuf-crece, .tuf-linea[data-estado='cancelado'], .tuf-linea[data-estado='cancelado'] > .tuf-crece { color: var(--color-muted); font-weight: 500; }
  .tuf-linea[data-estado='cancelado'] > .tuf-crece { text-decoration: line-through; }
  .tuf-linea[data-estado='falta'] > .tuf-est { color: var(--chip-warning-fg); }
  .tuf-linea[data-estado='ahora'] > .tuf-est { color: var(--chip-primary-fg); font-weight: 600; }
  .tu-lib-con { flex: 0 0 auto; max-width: 96px; font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; }

  .tu-est { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 14px; align-items: start; }
  .tu-est > section { padding: 16px 12px 12px; }
  @media (min-width: 769px) {
    /* Cada columna llega hasta abajo y se corre sola, con su título siempre a la vista. */
    .tu-ag-forma > .tu-est { flex: 1 1 0; min-height: 320px; align-items: stretch; grid-auto-rows: minmax(320px, 1fr); }
    .tu-est > section { overflow-y: auto; padding-top: 0; }
    .tu-est-cab { position: sticky; top: 0; z-index: 1; padding-top: 16px; background: var(--tuf-pieza); }
  }
  /* Dónde se puede soltar lo que se arrastra, y dónde no. */
  .tu-est[data-arrastrando='true'] { cursor: grabbing; user-select: none; -webkit-user-select: none; }
  .tu-est[data-arrastrando='true'] * { cursor: grabbing !important; }
  .tu-est > section[data-cae='si'] { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .tu-est > section[data-cae='no'] { opacity: 0.55; }
  .tu-est-zonas { position: fixed; left: 50%; bottom: 60px; z-index: 40; display: flex; gap: 10px; transform: translateX(-50%); }
  .tu-est-zonas > div { display: grid; place-items: center; min-width: 190px; min-height: 64px; padding: 0 20px; border: 1.5px dashed var(--color-border-strong); border-radius: 14px; font-size: 14px; font-weight: 600; color: var(--color-text); background: var(--color-bg); box-shadow: 0 8px 28px rgba(0, 0, 0, 0.28); }
  .tu-est-zonas > div[data-cae='si'] { border: 2px solid var(--color-primary); background: var(--color-primary-bg); }
  .tu-est-zonas > div[data-zona='cancelado'][data-cae='si'] { border-color: var(--color-error); color: var(--chip-error-fg); background: var(--color-error-bg); }
  .tu-est-zonas > div[data-cae='no'] { opacity: 0.6; }
  .tu-est h3 { margin: 8px 8px 0; font-size: 13px; font-weight: 600; color: var(--color-body); }
  .tu-est li + li > h3 { margin-top: 0; }
  .tu-est-dia { min-height: 0 !important; padding: 6px 8px 0 !important; background: none !important; }
  .tu-est-dia > h3 { margin: 0; }
  .tu-est-cab { display: flex; align-items: baseline; justify-content: space-between; padding: 0 8px 12px; font-size: 14.5px; color: var(--color-muted); }
  .tu-est-cab > h2 { margin: 0; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tu-est ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .tu-est li { display: flex; align-items: center; gap: 6px; min-height: 60px; padding: 6px 6px 6px 12px; border-radius: 11px; background: var(--tuf-dentro); }
  .tu-est li > button:first-child { flex: 1; min-width: 0; min-height: 44px; padding: 0; border: none; border-radius: 6px; background: none; font: inherit; text-align: left; cursor: pointer; }
  .tu-est li > button:first-child:focus-visible, .tu-est-paso:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tu-est li b { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-est li small { display: block; margin-top: 1px; font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-est-paso { flex-shrink: 0; min-height: 44px; padding: 0 10px; border: none; border-radius: 9px; background: none; font: inherit; font-size: 13.5px; font-weight: 600; color: var(--chip-primary-fg); cursor: pointer; }
  .tu-est-paso:disabled { opacity: 0.5; cursor: default; }
  @media (hover: hover) { .tu-est-paso:not(:disabled):hover { background: var(--color-primary-bg); } }
`

/** Lo que hace que un turno se pueda agarrar. Lo arma la Agenda, que es la que sabe adónde puede ir. */
export type Tomar = (t: TurnoAgenda) => { onPointerDown?: (e: PointerEvent<HTMLElement>) => void; 'data-movible'?: boolean; 'data-va'?: boolean }
export type OnVarios = (ts: TurnoAgenda[], estado: EstadoTurno) => Promise<void>

interface Props {
  rubro: RubroTurnos
  dia: number
  recursos: Recurso[]
  /** Los turnos de ese día. */
  turnos: TurnoAgenda[]
  jornada: (recursoId: string) => Tramo[]
  nombreCliente: (id: string) => string
  puedeAgendar: boolean
  editables: string[]
  onAbrir: (t: TurnoAgenda) => void
  onNuevo: (pre: NuevoTurnoPre) => void
  onEstado: (t: TurnoAgenda, estado: EstadoTurno) => Promise<void>
  /** El mismo cambio para varios juntos. */
  onVarios: OnVarios
}

export type OnEstado = Props['onEstado']
export const turnosTxt = (n: number) => `${n} turno${n === 1 ? '' : 's'}`

/** Un turno escrito en un renglón: la hora, quién, cómo viene (si no es lo normal) y con quién. */
export function LineaTurno({ turno: t, rubro, nombre, con, onAbrir, compacta = false, onEstado, mano }: { turno: TurnoAgenda; rubro: RubroTurnos; nombre: string; con?: string; onAbrir: (t: TurnoAgenda) => void; /** Si puede tocarlo: suma el botón del paso que sigue. */ onEstado?: OnEstado; mano?: ReturnType<Tomar>; /** Sin las palabras del estado: donde hay poco lugar. */ compacta?: boolean }) {
  const est = t.estado === 'en-curso' ? enCursoTxt(rubro) : t.estado === 'pendiente' ? 'Falta confirmar' : t.estado === 'confirmado' ? '' : ESTADO_TURNO[t.estado].label
  // Con el botón "Confirmar" al lado, decir además que falta confirmar sobra.
  const callado = compacta || (!!onEstado && t.estado === 'pendiente')
  return (
    <div className="tuf-renglon">
      <button type="button" className="tuf-linea" data-estado={columnaDe(t.estado) ?? 'cancelado'} onClick={() => onAbrir(t)} title={callado && est ? est : undefined} aria-label={callado ? `${horaTxt(t.inicio)}, ${nombre}${est ? `, ${est}` : ''}` : undefined} {...mano}>
        <span className="tu-lib-hora rv-num">{horaTxt(t.inicio)}</span>
        <span className="tuf-crece">{nombre}</span>
        {est && !callado && <span className="tuf-est">{est}</span>}
        {con && <span className="tu-lib-con">{nombreCorto(con, rubro.modo === 'profesional')}</span>}
      </button>
      {onEstado && <Paso turno={t} className="tu-est-paso" nombre={nombre} onEstado={onEstado} />}
    </div>
  )
}

/** El botón que pasa un turno al estado que sigue. Se apaga mientras se guarda. */
export function Paso({ turno, className, nombre, onEstado }: { turno: TurnoAgenda; className: string; nombre: string; onEstado: OnEstado }) {
  const [guardando, setGuardando] = useState(false)
  const paso = pasoSiguiente(turno)
  if (!paso) return null
  const hacer = async () => {
    setGuardando(true)
    try { await onEstado(turno, paso.estado) } finally { setGuardando(false) }
  }
  return <button type="button" className={className} disabled={guardando} onClick={hacer} aria-label={`${paso.label}: ${nombre}`}>{paso.label}</button>
}

/** Antes de algo que le escribe a mucha gente o que no se puede deshacer. */
export function Preguntar({ titulo, children, si, haciendo, peligro = false, no = 'Volver', onSi, onCerrar }: { titulo: string; children: ReactNode; si: string; haciendo: string; peligro?: boolean; no?: string; onSi: () => Promise<void>; onCerrar: () => void }) {
  const [ocupado, setOcupado] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const hacer = async () => { setOcupado(true); try { await onSi() } finally { onCerrar() } }
  return (
    <Modal ancho={440} titulo={titulo} foco={boton} onCerrar={ocupado ? () => {} : onCerrar}
      pie={<>
        <button type="button" className="rv-btn" disabled={ocupado} onClick={onCerrar}>{no}</button>
        <button ref={boton} type="button" className={`rv-btn ${peligro ? 'tu-borrar-si' : 'rv-btn--primario'}`} disabled={ocupado} onClick={hacer}>{ocupado ? haciendo : si}</button>
      </>}>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--color-body)' }}>{children}</p>
    </Modal>
  )
}

/** "Confirmar los 12" o "Marcar atendidos los 48": resolver juntos los que se pueden. Con uno solo no hace falta. */
export function Juntos({ turnos, editables, hacer, onVarios }: { turnos: TurnoAgenda[]; editables: string[]; hacer: 'confirmar' | 'atender'; onVarios: OnVarios }) {
  const [pregunta, setPregunta] = useState(false)
  const confirmar = hacer === 'confirmar'
  const lista = (confirmar ? paraConfirmar : paraAtender)(turnos.filter(t => editables.includes(t.recursoId)))
  if (lista.length < 2) return null
  const n = lista.length
  const sinEmail = lista.filter(t => t.conEmail === false).length
  return (
    <>
      <button type="button" className="tu-est-paso" onClick={() => setPregunta(true)}>{confirmar ? `Confirmar los ${n}` : `Marcar atendidos los ${n} que ya pasaron`}</button>
      {pregunta && (
        <Preguntar titulo={confirmar ? `¿Confirmar los ${n} turnos?` : `¿Marcar atendidos los ${n} turnos?`} si={confirmar ? 'Confirmar todos' : 'Marcar atendidos'} haciendo="Guardando…"
          onCerrar={() => setPregunta(false)} onSi={() => onVarios(lista, confirmar ? 'confirmado' : 'completado')}>
          {!confirmar ? 'Si alguien no vino, marcalo antes: de atendido no se vuelve atrás.'
            : sinEmail === n ? 'Ninguno dejó email: avisales vos.'
              : sinEmail > 0 ? `Les avisamos por email. ${sinEmail === 1 ? 'Uno no lo dejó: avisale vos.' : `${sinEmail} no lo dejaron: avisales vos.`}` : 'A cada uno le llega el aviso.'}
        </Preguntar>
      )}
    </>
  )
}

export function AgendaTablero({ rubro, dia, recursos, turnos, jornada, nombreCliente, puedeAgendar, editables, onAbrir, onNuevo, onEstado, onVarios, desde, hasta, tomar, enMano, linea }: Props & {
  /** De qué hora a qué hora va la línea. */ desde: number; hasta: number
  tomar?: Tomar; /** Lo que se está arrastrando por la línea. */ enMano?: { turno: TurnoAgenda; destino: Destino | null } | null; linea?: RefObject<HTMLElement | null>
}) {
  const esPersona = rubro.modo === 'profesional'
  const x = (min: number) => `${((min - desde) / (hasta - desde)) * 100}%`
  const ancho = (min: number) => `${(min / (hasta - desde)) * 100}%`
  const horas = Array.from({ length: Math.round((hasta - desde) / 60) }, (_, i) => desde + i * 60)
  const enLinea = turnos.filter(t => t.estado !== 'cancelado')
  const pendientes = enOrden(turnos.filter(t => t.estado === 'pendiente'))
  const conAhora = dia === 0 && AHORA >= desde && AHORA <= hasta
  const puedeDar = (id: string) => puedeAgendar && dia >= 0 && editables.includes(id)

  return (
    <div className="tu-tb" data-pie={pendientes.length > 0 || dia >= 0}>
      <div className="tu-tb-gente">
        {recursos.map(r => {
          const { ahora, sigue } = ahoraYDespues(turnos, r.id, dia)
          const corto = nombreCorto(r.nombre, esPersona)
          const suyos = enLinea.filter(t => t.recursoId === r.id).length
          const cierra = jornada(r.id).length === 0
          const abre = ahora ?? sigue
          const cuantos = turnosTxt(suyos)
          const dentro = (
            <>
              <span><span>{ahora && esPersona ? `${corto} está con` : corto}</span>{ahora && <span className="rv-num">hasta {horaTxt(ahora.inicio + ahora.duracion)}</span>}</span>
              <b>{ahora ? nombreCliente(ahora.clienteId) : cierra && suyos === 0 ? (esPersona ? 'No atiende' : 'No se usa') : dia === 0 ? 'Libre' : cuantos}</b>
              <small>{sigue ? <>{dia === 0 ? 'Sigue' : 'Empieza con'} {nombreCliente(sigue.clienteId)} a las <span className="rv-num">{horaTxt(sigue.inicio)}</span></>
                : dia === 0 && !cierra ? 'No le quedan turnos' : ' '}</small>
            </>
          )
          return (
            <section key={r.id} className="tuf-pieza tu-tb-quien" aria-label={r.nombre}>
              {abre ? <button type="button" onClick={() => onAbrir(abre)}>{dentro}</button> : <div>{dentro}</div>}
              {ahora && editables.includes(r.id) && <Paso turno={ahora} className="rv-btn rv-btn--sm" nombre={nombreCliente(ahora.clienteId)} onEstado={onEstado} />}
            </section>
          )
        })}
      </div>

      <section ref={linea} className="tuf-pieza tu-tb-linea" aria-label="El día en una línea">
        <div className="tu-tb-dia" style={{ ['--tu-ancho' as string]: `${horas.length * PX_HORA + 108}px` }}>
          <span />
          <div className="tu-tb-horas rv-num" aria-hidden>
            {/* La hora que tapa el "ahora" no se escribe. */}
            {horas.map(h => (conAhora && Math.abs(h - AHORA) < 25 ? null : <span key={h} style={{ left: x(h) }}>{horaTxt(h)}</span>))}
            {conAhora && <b style={{ left: x(AHORA) }}>{horaTxt(AHORA)}</b>}
          </div>
          {recursos.map(r => {
            const tramos = jornada(r.id)
            const libre = puedeDar(r.id) && tramos.length > 0
            const bordes = [desde, ...tramos.flat(), hasta]
            const cae = enMano?.destino?.recursoId === r.id && !mismoLugar(enMano.turno, enMano.destino) ? enMano.destino : null
            return (
              <Fragment key={r.id}>
                <div className="tu-tb-nombre"><span>{nombreCorto(r.nombre, esPersona)}</span></div>
                <div className="tu-tb-fila" data-fila={r.id} data-libre={libre} title={libre && !enMano ? 'Tocá un rato libre para dar un turno' : undefined}
                  onClick={libre ? e => {
                    if (e.target !== e.currentTarget) return
                    const caja = e.currentTarget.getBoundingClientRect()
                    const inicio = huecoEn({ dia, recursoId: r.id, turnos, tramos }, desde + ((e.clientX - caja.left) / caja.width) * (hasta - desde))
                    if (inicio !== null) onNuevo({ recursoId: r.id, inicio, dia })
                  } : undefined}>
                  {bordes.map((a, i) => (i % 2 === 0 && bordes[i + 1] > a ? <span key={a} aria-hidden className="tu-tb-cerrado" style={{ left: x(a), width: ancho(bordes[i + 1] - a) }} /> : null))}
                  {conAhora && <span aria-hidden className="tu-tb-ahora" style={{ left: x(AHORA) }} />}
                  {cae && enMano && <div aria-hidden className="tu-tb-cae rv-num" data-libre={cae.libre} style={{ left: x(cae.inicio), minWidth: ancho(enMano.turno.duracion) }}>{cae.libre ? horaTxt(cae.inicio) : 'No hay lugar'}</div>}
                  {enLinea.filter(t => t.recursoId === r.id).map(t => {
                    const nombre = nombreCliente(t.clienteId)
                    return (
                      <button key={t.id} type="button" className="tu-tb-turno" data-estado={columnaDe(t.estado)} data-corto={t.duracion < 45} onClick={() => onAbrir(t)}
                        title={`${horaTxt(t.inicio)} · ${nombre} · ${t.servicio}`} aria-label={`${horaTxt(t.inicio)}, ${nombre}, ${t.servicio}, ${ESTADO_TURNO[t.estado].label}`}
                        style={{ left: x(t.inicio), width: `calc(${ancho(t.duracion)} - 3px)` }} {...tomar?.(t)}>
                        <b>{nombre.split(' ')[0]}</b>
                        <span className="rv-num">{horaTxt(t.inicio)}</span>
                      </button>
                    )
                  })}
                </div>
              </Fragment>
            )
          })}
        </div>
      </section>

      {(pendientes.length > 0 || dia >= 0) && (
        <div className="tu-tb-pie">
          {pendientes.length > 0 && (
            <section className="tuf-pieza">
              <div className="tu-junto"><h2>Falta confirmar</h2><Juntos turnos={pendientes} editables={editables} hacer="confirmar" onVarios={onVarios} /></div>
              {pendientes.map(t => {
                const nombre = nombreCliente(t.clienteId)
                return (
                  <div key={t.id} className="tu-tb-renglon">
                    <b className="rv-num">{horaTxt(t.inicio)}</b>
                    <span className="tuf-crece">{nombre}</span>
                    {editables.includes(t.recursoId)
                      ? <Paso turno={t} className="rv-btn rv-btn--sm" nombre={nombre} onEstado={onEstado} />
                      : <button type="button" className="rv-btn rv-btn--sm" onClick={() => onAbrir(t)}>Ver</button>}
                  </div>
                )
              })}
            </section>
          )}
          {dia >= 0 && (
            <section className="tuf-pieza">
              <h2>{dia === 0 ? 'Lugar libre hoy' : 'Lugar libre'}</h2>
              {recursos.map(r => {
                const tramos = jornada(r.id)
                const ratos = ratosLibres(turnos, tramos, r.id, dia)
                const primero = horariosLibres(turnos, tramos, r.id, SLOT, dia)[0]
                return (
                  <div key={r.id} className="tu-tb-renglon">
                    <b>{nombreCorto(r.nombre, esPersona)}</b>
                    <span className="rv-num" style={{ flex: 1, minWidth: 0 }}>{tramos.length === 0 ? (esPersona ? 'No atiende' : 'No se usa') : ratos.length ? ratosTxt(ratos) : 'Completo'}</span>
                    {primero !== undefined && puedeDar(r.id) && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onNuevo({ recursoId: r.id, inicio: primero, dia })} aria-label={`Dar turno con ${r.nombre}`}>Dar turno</button>}
                  </div>
                )
              })}
            </section>
          )}
        </div>
      )}
    </div>
  )
}

export function AgendaLibreta({ rubro, dia, recursos, turnos, nombreCliente, puedeAgendar, editables, onAbrir, onNuevo, onEstado }: Props) {
  const orden = enOrden(turnos)
  const hojas = [
    { titulo: 'Mañana', lista: orden.filter(t => t.inicio < TARDE), quedaDia: dia > 0 || (dia === 0 && AHORA < TARDE) },
    { titulo: 'Tarde', lista: orden.filter(t => t.inicio >= TARDE), quedaDia: dia >= 0 },
  ]
  return (
    <div className="tuf-libreta">
      {hojas.map(h => (
        <section key={h.titulo} className="tuf-hoja">
          <h2>{h.titulo}</h2>
          {h.lista.length === 0 && <p className="tuf-vacio">Sin turnos.</p>}
          {h.lista.map(t => <LineaTurno key={t.id} turno={t} rubro={rubro} nombre={nombreCliente(t.clienteId)} con={recursos.length > 1 ? recursos.find(r => r.id === t.recursoId)?.nombre : undefined} onAbrir={onAbrir} onEstado={editables.includes(t.recursoId) ? onEstado : undefined} />)}
          {puedeAgendar && h.quedaDia && <button type="button" className="tuf-sumar" onClick={() => onNuevo({ dia })}>Anotar otro turno</button>}
        </section>
      ))}
    </div>
  )
}

/** Hasta cuántos turnos por columna se ven sin tocar nada: en un mes son cientos. */
const POR_COLUMNA = 12

/** Sirve para un día, una semana o un mes: `turnos` son los de todo lo que se mira. */
export function AgendaPorEstado({ rubro, conHoy, variosDias = false, conQuien, recursos, turnos, nombreCliente, editables, onAbrir, onEstado, onVarios }:
  Pick<Props, 'rubro' | 'recursos' | 'turnos' | 'nombreCliente' | 'editables' | 'onAbrir' | 'onEstado' | 'onVarios'> & { /** Hoy está entre los días que se miran. */ conHoy: boolean; /** Cada turno dice de qué día es. */ variosDias?: boolean; conQuien: boolean }) {
  const esPersona = rubro.modo === 'profesional'
  const [enteras, setEnteras] = useState<ColumnaEstado[]>([])
  const orden = enOrdenDeDias(turnos)
  const [aCancelar, setACancelar] = useState<TurnoAgenda | null>(null)
  // El que se soltó y todavía se está guardando.
  const [guardando, setGuardando] = useState<string | null>(null)
  const pasar = async (t: TurnoAgenda, estado: EstadoTurno) => {
    setGuardando(t.id)
    try { await onEstado(t, estado) } finally { setGuardando(null) }
  }
  const raiz = useRef<HTMLDivElement>(null)
  const flotante = useRef<HTMLDivElement>(null)
  const { arrastre, agarrar, alClic } = useArrastre<Caida>({
    raiz, flotante, onTocar: onAbrir,
    destinoEn: (t, x, y) => {
      const directa = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-zona]')
      // Debajo de una columna corta también vale: es la que está en ese ancho.
      const zona = directa ?? [...(raiz.current?.querySelectorAll<HTMLElement>(':scope > section') ?? [])].find(s => { const c = s.getBoundingClientRect(); return x >= c.left && x <= c.right && y >= c.top })
      return zona ? alSoltarEn(t, zona.dataset.zona as Zona) : null
    },
    onSoltar: (t, c) => { if (c.estado === 'cancelado') setACancelar(t); else if (c.estado) void pasar(t, c.estado) },
  })
  const cae = (z: Zona) => (arrastre && alSoltarEn(arrastre.turno, z).texto ? (alSoltarEn(arrastre.turno, z).estado === null ? 'no' : arrastre.destino?.zona === z ? 'si' : undefined) : undefined)
  const columnas: { id: ColumnaEstado; titulo: string }[] = [
    { id: 'falta', titulo: 'Falta confirmar' },
    { id: 'confirmado', titulo: 'Confirmados' },
    // Solo hoy hay alguien siendo atendido.
    ...(conHoy ? [{ id: 'ahora' as const, titulo: enCursoTxt(rubro) }] : []),
    { id: 'listo', titulo: 'Atendidos' },
  ]
  return (
    <div ref={raiz} className="tu-est" data-arrastrando={!!arrastre} onClickCapture={alClic}>
      {columnas.map(c => {
        const suyos = orden.filter(t => columnaDe(t.estado) === c.id)
        // De varios días, los últimos que se atendieron van primero.
        const lista = variosDias && c.id === 'listo' ? suyos.reverse() : suyos
        const entera = enteras.includes(c.id)
        return (
          <section key={c.id} className="tuf-pieza" data-zona={c.id} data-cae={cae(c.id)} aria-label={c.titulo}>
            <div className="tu-est-cab"><h2>{c.titulo}</h2><span className="rv-num">{lista.length}</span></div>
            {c.id === 'falta' && <Juntos turnos={lista} editables={editables} hacer="confirmar" onVarios={onVarios} />}
            {c.id === 'confirmado' && <Juntos turnos={lista} editables={editables} hacer="atender" onVarios={onVarios} />}
            {lista.length > 0 && (
              <ul>
                {(entera ? lista : lista.slice(0, POR_COLUMNA)).map((t, i, vistos) => {
                  const nombre = nombreCliente(t.clienteId)
                  const con = nombreCorto(recursos.find(r => r.id === t.recursoId)?.nombre ?? '', esPersona)
                  const movible = editables.includes(t.recursoId) && sePuedeMover(t)
                  // De varios días, el día se dice una vez, arriba de los suyos.
                  const abreDia = variosDias && (i === 0 || vistos[i - 1].dia !== t.dia)
                  return (
                    <Fragment key={t.id}>
                    {abreDia && <li className="tu-est-dia"><h3>{diaTxt(t.dia ?? 0)}</h3></li>}
                    <li data-movible={movible} data-va={arrastre?.turno.id === t.id || guardando === t.id}
                      onPointerDown={movible ? e => { if (!(e.target as Element).closest('.tu-est-paso')) agarrar(e, t) } : undefined}>
                      <button type="button" onClick={() => onAbrir(t)}>
                        <b>{nombre}</b>
                        <small><span className="rv-num">{horaTxt(t.inicio)}</span>{t.estado === 'ausente' ? ' · no vino' : conQuien ? ` ${esPersona ? 'con' : 'en'} ${con}` : ` · ${t.servicio}`}</small>
                      </button>
                      {editables.includes(t.recursoId) && <Paso turno={t} className="tu-est-paso" nombre={nombre} onEstado={onEstado} />}
                    </li>
                    </Fragment>
                  )
                })}
              </ul>
            )}
            {lista.length > POR_COLUMNA && <button type="button" className="tuf-sumar" aria-expanded={entera} onClick={() => setEnteras(e => (entera ? e.filter(x => x !== c.id) : [...e, c.id]))}>{entera ? 'Ver menos' : `Ver los ${lista.length}`}</button>}
          </section>
        )
      })}

      {arrastre && <>
        <div className="tu-est-zonas" aria-hidden>
          {([['ausente', 'No vino'], ['cancelado', 'Cancelar el turno']] as const).map(([z, l]) => <div key={z} data-zona={z} data-cae={cae(z)}>{l}</div>)}
        </div>
        <div ref={flotante} aria-hidden className="tu-ag-flota">
          {nombreCliente(arrastre.turno.clienteId).split(' ')[0]}{arrastre.destino?.texto ? ` · ${arrastre.destino.texto}` : ''}
        </div>
      </>}
      {aCancelar && (
        <Preguntar titulo={`¿Cancelar el turno de ${nombreCliente(aCancelar.clienteId)}?`} si="Sí, cancelar" haciendo="Cancelando…" peligro onCerrar={() => setACancelar(null)} onSi={() => pasar(aCancelar, 'cancelado')}>
          {diaTxt(aCancelar.dia ?? 0)}, <span className="rv-num">{horaTxt(aCancelar.inicio)}</span>. {aCancelar.conEmail === false ? 'No dejó email: avisale vos.' : aCancelar.conEmail ? 'Le avisamos por email.' : 'Le llega el aviso.'}
        </Preguntar>
      )}
    </div>
  )
}
