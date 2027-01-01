// Agenda por día, por semana o por mes.
//
// Día: una columna por profesional o espacio (en celular, uno a la vez, elegido
// con la tira de chips del estándar .ds-tira). Semana: los días que abre el
// negocio para quien se elija en esa misma tira. Mes: el calendario con los
// primeros turnos de cada día a la vista; tocar un día lo elige y al lado se ven
// todos sus turnos (doble clic o "Ver el día" abre la grilla de ese día).
//
// La grilla sigue el horario del negocio: va de la primera apertura al último
// cierre, y lo que queda fuera de la atención (antes de abrir, el corte del
// mediodía, el día que alguien no viene) se ve rayado y no se puede agendar ahí.
//
// La hora actual es una línea del color del acento con su hora en una etiqueta.
// Lo que ya pasó queda apenas velado, así el ojo cae solo en lo que falta del día.
//
// En la compu la agenda ocupa toda la pantalla, a lo ancho y a lo alto, en cualquiera de las
// formas de verla: arriba va solo la barra (el período, la vista, "Ver como" y "Nuevo turno").
// Si el horario es corto, las horas se estiran para llenarla. Lo que espera una respuesta (los
// turnos por confirmar, la lista de espera) es un botón con su número en la barra y se abre al
// costado: arriba de la grilla le sacaba la mitad del alto (31/12).
//
// El día, la semana y el mes se pueden ver de otras tres formas (AgendaFormas.tsx y
// AgendaPeriodo.tsx), que cada persona elige en "Ver como" y quedan guardadas: la misma vale
// para los tres. En el celular va siempre la grilla.
//
// Las flechas mueven de a un día, una semana o un mes, y "Hoy" vuelve al día de
// la demo. Tocar un espacio libre de una columna (del día o de la semana) abre
// "Nuevo turno" con ese día, esa hora y esa agenda ya elegidos; con el mouse, el
// hueco dice la hora antes de tocarlo.
//
// Un turno se arrastra para moverlo: a otra hora y a otra agenda en el día, a
// otra hora y a otro día en la semana, a otro día en el mes. Al soltarlo se
// confirma (ConfirmarMover.tsx): mover le avisa al cliente.
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Lock, Plus } from 'lucide-react'
import { Modal, Sigla } from '@/design-system/reservas/piezas'
import { ESTADO_TURNO, DIAS, DIAS_CORTOS, horaTxt, type Cliente, type EstadoTurno, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import { AgendaLibreta, AgendaPorEstado, AgendaTablero, CSS_AGENDA_FORMAS, type OnVarios, type Tomar } from './AgendaFormas'
import { CSS_AGENDA_PERIODO, LibretaMes, LibretaSemana, TableroMes, TableroSemana } from './AgendaPeriodo'
import { useForma } from './VerComo'
import { AHORA, diasAbiertos, extremos, tramosDelDia, type Semana, type Tramo } from '@/modules/turnos/horario'
import { IconoRecurso } from './piezasPanel'
import { fechaCorta, fechaDe, fechaLarga, grillaDelMes, indiceDia, lunesDe, mesTxt, mismoMes, moverMes, rangoSemana, sinTapados, type NuevoTurnoPre, type TurnoAgenda } from '../datos/agenda'
import { dondeCae, dondeCaeEnElDia, huecoEn, mismoLugar, sePuedeMover, type Destino } from '../datos/arrastre'
import { useArrastre } from './useArrastre'
import { ConfirmarMover } from './ConfirmarMover'

/** Lo mínimo que mide una hora en la grilla; con lugar de sobra se estira, hasta PX_HORA_MAX. */
const PX_HORA_MIN = 92
const PX_HORA_MAX = 160
/** Lo que ocupan las cabeceras de las columnas. */
const ALTO_CAB = 56
type Vista = 'dia' | 'semana' | 'mes'
const VISTAS: [Vista, string][] = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']]

const CSS = `
  .tu-ag-barra { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
  .tu-ag-nav { display: flex; gap: 6px; }
  /* El período que se mira y cuántos turnos tiene, sueltos sobre el fondo de la página. */
  .tu-ag-fecha { display: inline-flex; align-items: baseline; gap: 8px; margin-left: 6px; font-size: 13px; color: var(--rv-tinta-fondo, var(--color-muted)); }
  .tu-ag-fecha > b { font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tu-ag-tira { display: flex; gap: 8px; margin-bottom: 12px; overflow-x: auto; scrollbar-width: none; }
  .tu-ag-tira > .rv-chip > i { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .tu-ag-movil { display: none; }
  .rv-pagina.tu-ag { max-width: none; }
  /* Lo que espera una respuesta: cuántos son, a la vista, y la lista al tocarlo. */
  .tu-ag-avisos { display: flex; gap: 8px; }
  .tu-ag-avisos > .rv-btn > span { min-width: 22px; padding: 2px 6px; border-radius: 999px; font-size: 12px; font-weight: 600; text-align: center; color: var(--chip-primary-fg); background: var(--color-primary-bg); }
  /* La agenda y lo que la acompaña, en una sola superficie partida por una línea. */
  .tu-ag-cuerpo { display: flex; flex-direction: column; overflow: hidden; }
  .tu-ag-marco { overflow: auto; max-height: calc(100vh - 300px); min-height: 440px; min-width: 0; }
  .tu-ag-lado { display: flex; flex-direction: column; min-width: 0; border-top: 1px solid var(--color-border); }
  @media (min-width: 769px) {
    /* La agenda ocupa el alto que haya, en todas sus formas; lo que no entra se corre adentro. */
    .rvp-vista:has(> .tu-ag) { height: 100%; display: flex; flex-direction: column; }
    .rv-pagina.tu-ag { flex: 1 1 0; min-height: 560px; display: flex; flex-direction: column; padding: 14px 20px 16px; }
    .tu-ag > .tu-esp, .tu-ag-barra, .tu-ag-tira { flex-shrink: 0; }
    .tu-ag-barra { gap: 8px 10px; margin-bottom: 12px; }
    .tu-ag-barra > .tu-ag-fecha { order: 1; margin-left: 0; }
    .tu-ag-barra > .tu-ag-nav { order: 2; margin-right: auto; }
    .tu-ag-barra > .tu-ag-avisos { order: 3; }
    .tu-ag-barra > .rv-seg { order: 4; }
    .tu-ag-barra > .tuf-ver { order: 5; margin: 0; }
    .tu-ag-barra > .rv-btn { order: 6; }
    .tu-ag-fecha > b { font-size: 20px; font-weight: 650; letter-spacing: -0.015em; }
    .tu-ag-cuerpo { flex: 1; min-height: 0; }
    .tu-ag-marco { flex: 1; min-height: 0; max-height: none; }
    /* Las otras formas: el mismo lugar que la grilla. Los 2 px son para el borde del foco. */
    .tu-ag-forma { flex: 1; min-height: 0; overflow: auto; margin: -2px; padding: 2px; display: flex; flex-direction: column; }
    .tu-ag-forma > * { flex: 1 0 auto; }
    /* Las listas que se abren desde la barra van al costado: el calendario sigue a la vista. */
    .tu-ag .rv-velo[data-lateral] { justify-content: flex-end; align-items: stretch; padding: 0; background: rgba(15, 23, 42, 0.28); }
    .tu-ag .rv-velo[data-lateral] > .rv-modal { height: 100%; max-height: 100%; border-width: 0 0 0 1px; border-radius: 0; }
  }
  @media (min-width: 769px) and (max-width: 1899px) {
    /* Para que la barra entre en un renglón, de "Ver como" se escribe solo la forma elegida; las demás, su ícono (con su nombre al pasar el mouse). */
    .tu-ag-barra > .tuf-ver > #tuf-ver-como, .tu-ag-barra > .tuf-ver button[aria-pressed='false'] > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .tu-ag-barra > .tuf-ver > .rv-seg > button { position: relative; }
  }
  .tu-ag-grid { display: grid; grid-template-columns: 60px repeat(var(--tu-cols), minmax(160px, 1fr)); min-width: min-content; }
  .tu-ag-cab { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 10px; padding: 12px 14px; background: var(--color-bg); border-bottom: 1px solid var(--color-border); border-right: 1px solid var(--color-border); }
  .tu-ag-cab[data-hoy='true'] { background: var(--color-primary-bg); }
  .tu-ag-cab > div { min-width: 0; flex: 1; }
  .tu-ag-cab b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* Sobre primary-bg (la columna de hoy) el acento puro y el gris no llegan a AA: chip-primary-fg y body. */
  .tu-ag-cab[data-hoy='true'] b { color: var(--chip-primary-fg); }
  .tu-ag-cab small { display: block; font-size: 11.5px; color: var(--color-muted); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-ag-cab[data-hoy='true'] small { color: var(--color-body); }
  .tu-ag-horas { position: sticky; left: 0; z-index: 4; background: var(--color-bg); border-right: 1px solid var(--color-border); }
  .tu-ag-hora-rot { font-size: 11.5px; color: var(--color-muted); text-align: right; padding: 5px 10px 0 0; }
  .tu-ag-hora-rot[data-actual='true'] { color: var(--chip-primary-fg); font-weight: 600; }
  /* La etiqueta de "ahora": tinta del acento sobre el fondo, con borde (el blanco sobre el acento no llega a AA a 10,5 px). */
  .tu-ag-ahora-etq { position: absolute; right: 4px; height: 20px; padding: 0 6px; border-radius: 6px; display: grid; place-items: center; font-size: 10.5px; font-weight: 600; color: var(--chip-primary-fg); background: var(--color-bg); border: 1px solid var(--color-primary); }
  .tu-ag-col { position: relative; border-right: 1px solid var(--color-border); }
  .tu-ag-col[data-libre="true"] { cursor: pointer; }
  .tu-ag-col > [aria-hidden] { pointer-events: none; }
  /* El hueco bajo el mouse: qué hora se daría al tocar ahí. */
  .tu-ag-hueco { position: absolute; left: 6px; right: 6px; z-index: 1; display: flex; align-items: center; gap: 6px; padding: 0 10px; border-radius: var(--rv-r-sm); font-size: 12px; font-weight: 600; color: var(--chip-primary-fg); background: var(--color-primary-bg); border: 1px dashed var(--color-primary); }
  /* Arrastrar un turno: el suyo queda apagado y se ve dónde caería. */
  .tu-ag[data-arrastrando='true'] { cursor: grabbing; user-select: none; -webkit-user-select: none; }
  .tu-ag[data-arrastrando='true'] * { cursor: grabbing !important; }
  .tu-ag [data-movible='true'] { cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .tu-ag [data-va='true'] { opacity: 0.4 !important; }
  .tu-ag-cae { position: absolute; left: 6px; right: 6px; z-index: 4; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 0 10px; overflow: hidden; white-space: nowrap; border-radius: var(--rv-r-sm); font-size: 12px; font-weight: 600; color: var(--color-text); background: color-mix(in srgb, var(--c) 24%, var(--color-bg)); border: 2px solid var(--c); box-shadow: 0 6px 18px rgba(0,0,0,0.16); }
  .tu-ag-cae > span { font-weight: 500; overflow: hidden; text-overflow: ellipsis; }
  .tu-ag-cae[data-libre='false'] { color: var(--chip-error-fg); background: var(--color-error-bg); border: 1.5px dashed var(--color-error); box-shadow: none; }
  .tu-ag-flota { position: fixed; left: 0; top: 0; transform: translate(-999px, 0); z-index: 50; pointer-events: none; padding: 6px 10px; border-radius: var(--rv-r-sm); font-size: 12px; font-weight: 600; white-space: nowrap; color: var(--color-text); background: var(--color-bg); border: 1px solid var(--color-border-strong); box-shadow: 0 6px 18px rgba(0,0,0,0.18); }
  /* Fuera de la atención: rayado, con su motivo si hay lugar para leerlo. */
  .tu-ag-banda { position: absolute; left: 0; right: 0; display: grid; place-items: center; overflow: hidden; cursor: default; background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-border-strong) 42%, transparent) 0 1px, transparent 1px 9px), color-mix(in srgb, var(--color-surface-alt) 50%, var(--color-bg)); }
  .tu-ag-banda > span { max-width: calc(100% - 12px); padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 500; color: var(--color-muted); background: var(--color-bg); border: 1px solid var(--color-border); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-ag-pasado { position: absolute; left: 0; right: 0; top: 0; background: color-mix(in srgb, var(--color-surface-alt) 38%, transparent); pointer-events: none; }
  .tu-ag-ahora { position: absolute; left: 0; right: 0; height: 2px; background: var(--color-primary); z-index: 1; }
  .tu-ag-ahora > i { position: absolute; left: -5px; top: -4px; width: 10px; height: 10px; border-radius: 50%; background: var(--color-primary); }
  /* Un turno en la grilla: su color a la izquierda, la hora arriba y el nombre. */
  .tu-ag-bloque { position: absolute; left: 6px; right: 6px; overflow: hidden; z-index: 2; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 6px 10px 6px 12px; text-align: left; border-radius: var(--rv-r-sm); cursor: pointer; font: inherit; border: 1px solid color-mix(in srgb, var(--c) 30%, transparent); background: color-mix(in srgb, var(--c) 14%, var(--color-bg)); }
  .tu-ag-bloque[data-corto='true'] { flex-direction: row; align-items: center; gap: 7px; padding: 0 10px 0 12px; }
  .tu-ag-bloque[data-apagado='true'] { opacity: 0.62; border-color: color-mix(in srgb, var(--c) 14%, transparent); background: color-mix(in srgb, var(--c) 6%, var(--color-bg)); }
  .tu-ag-bloque[data-pendiente='true'] { border: 1.5px dashed var(--color-warning); }
  .tu-ag-bloque[data-en-curso='true'] { box-shadow: 0 0 0 1.5px var(--c); }
  .tu-ag-bloque::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--c); }
  .tu-ag-bloque:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 1px; z-index: 3; }
  @media (hover: hover) { .tu-ag-bloque:hover { border-color: color-mix(in srgb, var(--c) 60%, transparent); z-index: 3; } }
  .tu-ag-hora { display: flex; align-items: center; gap: 6px; width: 100%; flex-shrink: 0; font-size: 11px; color: var(--color-muted); }
  .tu-ag-bloque[data-corto='true'] .tu-ag-hora { width: auto; }
  .tu-ag-punto { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; margin-left: auto; }
  .tu-ag-nombre { font-size: 13px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; min-width: 0; }
  .tu-ag-bloque[data-corto='true'] .tu-ag-nombre { flex: 1; }
  .tu-ag-serv { font-size: 11.5px; color: var(--color-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; display: flex; align-items: center; gap: 4px; }

  /* Mes: el calendario a la izquierda y, a la derecha, el día elegido con sus turnos. */
  .tu-ag-cal { min-width: 0; }
  .tu-ag-mes-cab, .tu-ag-mes { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .tu-ag-mes-cab { border-bottom: 1px solid var(--color-border); }
  .tu-ag-mes-cab > span { padding: 12px 12px 10px; text-align: right; }
  .tu-ag-mes { gap: 1px; background: var(--color-border); }
  .tu-ag-celda { position: relative; min-height: 128px; min-width: 0; padding: 8px 8px 12px; display: flex; flex-direction: column; align-items: stretch; gap: 3px; text-align: left; border: none; background: var(--color-bg); font: inherit; color: inherit; cursor: pointer; }
  .tu-ag-celda[data-fuera='true'] { background: var(--color-surface); }
  .tu-ag-celda[data-fuera='true'] > * { opacity: 0.45; }
  .tu-ag-celda[data-cerrado='true'] { background: color-mix(in srgb, var(--color-surface-alt) 55%, var(--color-bg)); }
  .tu-ag-celda[data-pasado='true'] .tu-ag-pill { opacity: 0.6; }
  .tu-ag-celda-cab { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
  .tu-ag-celda-num { min-width: 26px; height: 26px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center; font-family: var(--rv-mono); font-size: 13px; font-weight: 600; color: var(--color-text); font-variant-numeric: tabular-nums; margin-left: auto; order: 2; }
  /* Hoy va tintado y con anillo, no lleno: el número en blanco sobre el acento no llega a AA a 13 px. */
  .tu-ag-celda[data-hoy='true'] .tu-ag-celda-num { background: var(--color-primary-bg); color: var(--chip-primary-fg); box-shadow: inset 0 0 0 1.5px var(--color-primary); }
  .tu-ag-celda[data-sel='true'] { box-shadow: inset 0 0 0 2px var(--color-primary); background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg)); z-index: 1; }
  .tu-ag-celda[data-cae='si'] { box-shadow: inset 0 0 0 2px var(--color-primary); background: var(--color-primary-bg); z-index: 1; }
  .tu-ag-celda[data-cae='no'] { box-shadow: inset 0 0 0 1.5px var(--color-error); background: var(--color-error-bg); z-index: 1; }
  .tu-ag-pill { display: flex; align-items: center; gap: 5px; min-width: 0; height: 21px; padding: 0 6px 0 0; border-radius: 6px; overflow: hidden; font-size: 11.5px; color: var(--color-text); background: color-mix(in srgb, var(--c) 13%, var(--color-bg)); }
  .tu-ag-pill::before { content: ''; align-self: stretch; width: 3px; flex-shrink: 0; background: var(--c); }
  .tu-ag-pill > b { font-family: var(--rv-mono); font-size: 10.5px; font-weight: 500; color: var(--color-body); font-variant-numeric: tabular-nums; flex-shrink: 0; }
  .tu-ag-pill > span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
  .tu-ag-pill[data-pendiente='true'] { background: transparent; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, var(--color-border)); }
  .tu-ag-celda-mas { font-size: 11px; font-weight: 600; color: var(--chip-primary-fg); padding-left: 8px; }
  .tu-ag-celda-nota { font-size: 11.5px; color: var(--color-body); }
  .tu-ag-celda-puntos { display: none; }
  @media (hover: hover) { .tu-ag-celda:not([data-sel='true']):hover { background: color-mix(in srgb, var(--color-primary) 4%, var(--color-bg)); } }
  .tu-ag-celda:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; z-index: 2; }

  /* El día elegido */
  .tu-ag-diasel { display: flex; flex-direction: column; min-height: 0; }
  .tu-ag-diasel-cab { padding: 16px 16px 14px; border-bottom: 1px solid var(--color-border); }
  .tu-ag-diasel-sub { margin-top: 3px; font-size: 12.5px; color: var(--color-muted); }
  .tu-ag-diasel-acc { display: flex; gap: 8px; margin-top: 12px; }
  .tu-ag-diasel-acc > .rv-btn { flex: 1; }
  .tu-ag-diasel-lista { list-style: none; margin: 0; padding: 8px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
  .tu-ag-fila { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 7px 10px 7px 0; border: none; border-radius: var(--rv-r-sm); background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; overflow: hidden; }
  .tu-ag-fila::before { content: ''; align-self: stretch; width: 3px; border-radius: 3px; flex-shrink: 0; background: var(--c); }
  .tu-ag-fila-hora { width: 44px; flex-shrink: 0; font-size: 12.5px; font-weight: 600; color: var(--color-text); }
  .tu-ag-fila-txt { flex: 1; min-width: 0; }
  .tu-ag-fila-txt > b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-ag-fila-txt > span { display: block; font-size: 12px; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-ag-fila-est { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .tu-ag-fila[data-apagado='true'] { opacity: 0.55; }
  .tu-ag-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .tu-ag-diasel-vacio { padding: 30px 20px; text-align: center; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
  @media (min-width: 769px) and (max-width: 1180px) {
    /* Sin lugar al lado, el día elegido va abajo del calendario y scrollea la pantalla entera. */
    .rvp-vista:has(> .tu-ag .tu-ag-cal) { height: auto; }
    .rv-pagina.tu-ag:has(.tu-ag-cal) { flex: none; }
  }
  @media (min-width: 1181px) {
    .tu-ag-cuerpo[data-vista='mes'] { flex-direction: row; }
    .tu-ag-cuerpo[data-vista='mes'] > .tu-ag-lado { width: 328px; flex-shrink: 0; border-top: none; border-left: 1px solid var(--color-border); overflow-y: auto; }
    /* Las semanas se reparten el alto que haya. */
    .tu-ag-cal { flex: 1; display: flex; flex-direction: column; overflow-y: auto; }
    .tu-ag-mes { flex: 1 0 auto; grid-auto-rows: minmax(104px, 1fr); }
    .tu-ag-celda { min-height: 0; }
    .tu-ag-diasel { flex: 1 0 auto; }
  }

  @media (max-width: 768px) {
    /* La grilla llega justo hasta la barra de abajo, en cualquier alto de teléfono. */
    .tu-ag-marco { max-height: calc(100dvh - 300px - var(--rv-pie, 0px)); min-height: 340px; }
    .tu-ag:has(.tu-ag-avisos) .tu-ag-marco { max-height: calc(100dvh - 352px - var(--rv-pie, 0px)); }
    .tu-ag-barra > .tu-ag-avisos { flex: 1 1 100%; }
    .tu-ag-avisos > .rv-btn { flex: 1; min-height: 44px; }
    .tu-ag-movil { display: flex; }
    .tu-ag-fecha { flex: 1 1 auto; margin-left: 2px; }
    /* La tira de agendas sigue el .ds-tira-chip de Tienda, pero con 44 px de alto y la activa tintada
       (primary-bg + tinta del acento + borde) en vez de llena: el blanco sobre el acento a 13 px da 3,7:1. */
    .tu-ag-tira > .ds-tira-chip { min-height: 44px !important; }
    .tu-ag-tira > .ds-tira-chip[data-activa='true'] { background: var(--color-primary-bg) !important; border-color: var(--color-primary) !important; color: var(--chip-primary-fg) !important; }
    /* Día / Semana / Mes ocupa su propio renglón: compartiéndolo con las flechas quedaba recortado a 390. */
    .tu-ag-barra > .rv-seg { display: flex; flex: 1 1 100%; }
    .tu-ag-barra > .rv-seg > button { flex: 1; }
    /* Un turno corto (20 min) mide menos que un dedo: en celular cada bloque tiene al menos 44 px.
       Los turnos arrancan en punto o y media, así que el que sigue nunca queda tapado. */
    .tu-ag-bloque { min-height: 44px; }
    /* La semana en el celular tiene columnas de ~96 px: el nombre no entra. Ahí cada turno muestra
       la hora y su estado; el resto está en el detalle (y en el nombre accesible del botón). */
    .tu-ag-grid[data-vista="semana"] .tu-ag-bloque { flex-direction: row; align-items: center; padding: 0 8px 0 10px; }
    .tu-ag-grid[data-vista="semana"] .tu-ag-nombre, .tu-ag-grid[data-vista="semana"] .tu-ag-serv, .tu-ag-grid[data-vista="semana"] .tu-ag-fin { display: none; }
    .tu-ag-grid[data-vista="semana"] .tu-ag-hora { flex: 1 1 auto; width: auto; }
    .tu-ag-grid[data-vista="dia"] { grid-template-columns: 50px 1fr; }
    .tu-ag-grid[data-vista="dia"] [data-recurso]:not([data-visible="true"]) { display: none; }
    .tu-ag-grid[data-vista="semana"] { grid-template-columns: 44px repeat(var(--tu-cols), minmax(96px, 1fr)); }
    .tu-ag-mes-cab > span { padding: 8px 0; text-align: center; font-size: 9.5px; }
    .tu-ag-celda { min-height: 62px; padding: 6px 2px 9px; align-items: center; gap: 4px; }
    .tu-ag-celda-cab { margin: 0; }
    .tu-ag-celda-num { margin: 0; }
    .tu-ag-pill, .tu-ag-celda-mas, .tu-ag-celda-nota { display: none; }
    .tu-ag-celda-puntos { display: flex; gap: 3px; justify-content: center; flex-wrap: wrap; max-width: 34px; }
    .tu-ag-celda-puntos > i { width: 6px; height: 6px; border-radius: 50%; }
  }
`

/** Algo de la agenda que espera una respuesta: un botón en la barra, con su lista. */
export interface AvisoAgenda {
  id: string
  titulo: string
  cuantos: number
  /** `cerrar`: para lo que abre otra pantalla encima, como el detalle de un turno. */
  lista: (cerrar: () => void) => ReactNode
}

interface Props {
  rubro: RubroTurnos
  /** El horario del negocio: de acá salen el rango de la grilla y los días que abre. */
  semana: Semana
  recursos: Recurso[]
  /** Turnos de un día, contado desde hoy (0 = hoy, 1 = mañana, -1 = ayer). */
  turnosDelDia: (dia: number) => TurnoAgenda[]
  /** En qué tramos atiende una agenda un día (contado desde hoy). [] = ese día no atiende. */
  jornada: (recursoId: string, dia: number) => Tramo[]
  clientes: Cliente[]
  /** Quien mira puede dar turnos. */
  puedeAgendar: boolean
  /** Las agendas que puede cambiar quien mira: ahí da turnos y los mueve. */
  editables: string[]
  /** Mover un turno ya confirmado: el día (contado desde hoy), la hora y la agenda. Avisa si no se pudo. */
  onMover: (t: TurnoAgenda, dia: number, inicio: number, recursoId: string) => Promise<void>
  onAbrir: (t: TurnoAgenda) => void
  /** Confirmar un turno o marcarlo atendido sin abrirlo (en el tablero y por estado). */
  onEstado: (t: TurnoAgenda, estado: EstadoTurno) => Promise<void>
  /** El mismo cambio para varios juntos. */
  onVarios: OnVarios
  /** Los turnos por confirmar y la lista de espera. */
  avisos?: AvisoAgenda[]
  /** Lo que no puede esperar a que lo abran: quien está en el mostrador. */
  arriba?: ReactNode
  onNuevo: (pre?: NuevoTurnoPre) => void
  /** Cerrar un rato la agenda que se mira. Sin él, no se ofrece. */
  onCerrarRato?: (pre: { dia: number; recursoId?: string }) => void
  /** Qué día y qué agenda se están mirando: el "+" del celular da el turno ahí. */
  onMirar?: (pre: NuevoTurnoPre) => void
}

/** Lo que queda fuera de la atención entre `desde` y `hasta`: antes de abrir, el corte del mediodía y después de cerrar. */
function bandasCerradas(tramos: Tramo[], desde: number, hasta: number): { a: number; b: number; corte: boolean }[] {
  if (tramos.length === 0) return [{ a: desde, b: hasta, corte: false }]
  const out: { a: number; b: number; corte: boolean }[] = []
  let libre = desde
  tramos.forEach(([x, y], i) => {
    if (x > libre) out.push({ a: libre, b: x, corte: i > 0 })
    libre = Math.max(libre, y)
  })
  if (libre < hasta) out.push({ a: libre, b: hasta, corte: false })
  return out
}

export default function Agenda({ rubro, semana, recursos, turnosDelDia, jornada, clientes, puedeAgendar, editables, onMover, onAbrir, onNuevo, onMirar, onEstado, onVarios, onCerrarRato, avisos = [], arriba }: Props) {
  const [vista, setVista] = useState<Vista>('dia')
  // La lista abierta al costado. Si se resolvió el último, ya no está y se cierra sola.
  const [abierta, setAbierta] = useState<string | null>(null)
  const lista = avisos.find(a => a.id === abierta)
  // Lo que en el día y en la semana son columnas, en el mes es el calendario.
  const { forma, verComo } = useForma('agenda', vista === 'mes' ? { rotulos: { columnas: { nombre: 'Calendario', Icono: CalendarDays } } } : undefined)
  const [dia, setDia] = useState(0)
  const [elegido, setElegido] = useState(recursos[0]?.id)
  const [enMes, setEnMes] = useState('todos')
  const enForma = forma !== 'columnas'
  // La grilla de la semana es de una agenda por vez; en las demás formas (y en el mes) se pueden ver todas juntas.
  const conTodos = vista === 'mes' || (vista === 'semana' && enForma)
  const [pxHora, setPxHora] = useState(PX_HORA_MIN)
  // Si el elegido ya no está (se sacó del equipo), se muestra el primero.
  const recursoMovil = recursos.some(r => r.id === elegido) ? elegido : recursos[0]?.id
  useEffect(() => { onMirar?.({ dia: Math.max(0, dia), recursoId: recursoMovil }) }, [onMirar, dia, recursoMovil])
  const filtroMes = enMes !== 'todos' && recursos.some(r => r.id === enMes) ? enMes : 'todos'
  const nombreCliente = (id: string) => clientes.find(c => c.id === id)?.nombre ?? '—'
  const esPersona = rubro.modo === 'profesional'
  const abre = (d: number) => tramosDelDia(semana, indiceDia(d)).length > 0

  // Hoy (sábado) es el día real de la demo; los demás días los arma PanelTurnos.
  const lunes = lunesDe(dia)
  const abiertos = diasAbiertos(semana)
  const diasSemana = abiertos.length ? abiertos : [0, 1, 2, 3, 4, 5]
  const turnos = turnosDelDia(dia)
  const deLaSemana = diasSemana.map(i => turnosDelDia(lunes + i))
  const celdas = vista === 'mes' ? grillaDelMes(dia) : []
  const recursosMes = filtroMes === 'todos' ? recursos : recursos.filter(r => r.id === filtroMes)
  const delMes = (d: number) => turnosDelDia(d).filter(t => filtroMes === 'todos' || t.recursoId === filtroMes)
  const colorDe = (recursoId: string) => recursos.find(x => x.id === recursoId)?.color ?? '#3B82F6'
  // El día elegido en el mes, con sus turnos en orden: es lo que muestra el panel de al lado.
  const delDiaSel = vista === 'mes' ? delMes(dia).sort((a, b) => a.inicio - b.inicio) : []

  // En las otras formas, los días de la semana o del mes que se miran.
  const atiende = (d: number) => abre(d) && (filtroMes === 'todos' || jornada(filtroMes, d).length > 0)
  const turnosDe = (d: number) => delMes(d).map(t => (t.dia === undefined ? { ...t, dia: d } : t))
  const diasVista = !enForma || vista === 'dia' ? []
    : (vista === 'semana' ? [0, 1, 2, 3, 4, 5, 6].map(i => lunes + i) : celdas.filter(d => mismoMes(d, dia))).filter(d => abre(d) || delMes(d).length > 0)

  const cols = vista === 'dia'
    ? recursos.map(r => ({ key: r.id, titulo: r.nombre, sub: r.rol, color: r.color, lista: turnos.filter(t => t.recursoId === r.id), recursoId: r.id, dia, esDia: false, tramos: jornada(r.id, dia) }))
    : vista === 'semana'
      ? diasSemana.map((i, k) => ({ key: DIAS_CORTOS[i], titulo: DIAS_CORTOS[i], sub: fechaCorta(lunes + i), color: recursos.find(r => r.id === recursoMovil)?.color ?? '#3B82F6', lista: deLaSemana[k].filter(t => t.recursoId === recursoMovil), recursoId: recursoMovil, dia: lunes + i, esDia: true, tramos: recursoMovil ? jornada(recursoMovil, lunes + i) : [] }))
      : []

  const aLaVista = vista === 'dia' ? turnos
    : conTodos && vista === 'semana' ? diasVista.flatMap(turnosDe)
    : vista === 'semana' ? deLaSemana.flat().filter(t => t.recursoId === recursoMovil)
      : celdas.filter(d => mismoMes(d, dia)).flatMap(delMes)
  const activos = aLaVista.filter(t => t.estado !== 'cancelado')
  const hoyALaVista = vista === 'dia' ? dia === 0 : vista === 'semana' ? lunes <= 0 && lunes + 6 >= 0 : mismoMes(dia, 0)
  const cerradoHoy = vista === 'dia' && !abre(dia)

  // La grilla va de la primera apertura al último cierre de la semana (en horas
  // enteras). Si hay un turno fuera de eso, se estira para que se vea.
  const [abreSemana, cierraSemana] = extremos(semana)
  const enGrilla = vista === 'mes' ? [] : cols.flatMap(c => c.lista)
  const desde = Math.floor(Math.min(abreSemana, ...enGrilla.map(t => t.inicio)) / 60) * 60
  const hasta = Math.ceil(Math.max(cierraSemana, ...enGrilla.map(t => t.inicio + t.duracion)) / 60) * 60
  const y = (min: number) => ((min - desde) / 60) * pxHora
  const horas = Array.from({ length: (hasta - desde) / 60 }, (_, i) => desde + i * 60)

  // La grilla abre parada en "ahora" (con un poco de aire arriba), no en la apertura.
  const grilla = useRef<HTMLDivElement>(null)
  const otraForma = useRef<HTMLDivElement>(null)
  useEffect(() => { grilla.current?.scrollTo({ top: Math.max(0, ((AHORA - desde) / 60) * PX_HORA_MIN - 190) }) }, [vista, enForma, desde])
  // En la compu la grilla llega hasta abajo: si las horas no la llenan, se estiran.
  const cuantasHoras = (hasta - desde) / 60
  useEffect(() => {
    const marco = grilla.current
    if (!marco) return
    const medir = () => setPxHora(window.innerWidth <= 768 ? PX_HORA_MIN : Math.min(PX_HORA_MAX, Math.max(PX_HORA_MIN, Math.floor((marco.clientHeight - ALTO_CAB) / cuantasHoras))))
    const ojo = new ResizeObserver(medir)
    ojo.observe(marco)
    return () => ojo.disconnect()
  }, [vista, enForma, cuantasHoras])

  const mover = (sentido: 1 | -1) => setDia(d => (vista === 'mes' ? moverMes(d, sentido) : d + sentido * (vista === 'semana' ? 7 : 1)))
  const unidad = vista === 'dia' ? 'Día' : vista === 'semana' ? 'Semana' : 'Mes'

  // El fondo de una columna (no un turno ni una franja cerrada): qué horario libre hay ahí.
  const minutoEn = (columna: Element, clientY: number) => desde + ((clientY - columna.getBoundingClientRect().top) / pxHora) * 60
  const enDia = (recursoId: string, d: number) => ({ recursoId, dia: d, turnos: turnosDelDia(d), tramos: jornada(recursoId, d) })
  const libreEn = (e: { target: EventTarget; currentTarget: Element; clientY: number }, recursoId: string, d: number) =>
    (e.target === e.currentTarget ? huecoEn(enDia(recursoId, d), minutoEn(e.currentTarget, e.clientY)) : null)
  const [hueco, setHueco] = useState<{ col: string; inicio: number } | null>(null)
  const mirarHueco = (e: PointerEvent<HTMLDivElement>, col: string, recursoId: string, d: number) => {
    if (e.pointerType !== 'mouse') return
    const inicio = libreEn(e, recursoId, d)
    setHueco(h => (inicio === null ? null : h?.col === col && h.inicio === inicio ? h : { col, inicio }))
  }

  // ── Arrastrar un turno ──
  const raiz = useRef<HTMLDivElement>(null)
  const flotante = useRef<HTMLDivElement>(null)
  /** La línea del día, en el tablero. */
  const linea = useRef<HTMLElement>(null)
  // En el mes, y en el tablero y la libreta de la semana, se elige solo el día.
  const porDia = vista === 'mes' || (vista === 'semana' && enForma)
  // Lo que se soltó en otro lugar, hasta que se confirma.
  const [propuesta, setPropuesta] = useState<{ turno: TurnoAgenda; destino: Destino } | null>(null)
  const destinoEn = (t: TurnoAgenda, x: number, yPuntero: number, agarre: number, agarreX: number): Destino | null => {
    if (porDia) {
      const celda = document.elementFromPoint(x, yPuntero)?.closest<HTMLElement>('[data-dia]')
      return celda ? dondeCaeEnElDia(t, enDia(t.recursoId, Number(celda.dataset.dia))) : null
    }
    if (enForma) {
      for (const el of linea.current?.querySelectorAll<HTMLElement>('[data-fila]') ?? []) {
        const c = el.getBoundingClientRect()
        const id = el.dataset.fila
        if (!id || yPuntero < c.top || yPuntero > c.bottom || x < c.left || x > c.right) continue
        const cae = dondeCae(t, enDia(id, dia), desde + ((x - agarreX - c.left) / c.width) * (hasta - desde))
        return editables.includes(id) ? cae : { ...cae, libre: false }
      }
      return null
    }
    const marco = grilla.current
    const r = marco?.getBoundingClientRect()
    if (!marco || !r || x < r.left || x > r.right || yPuntero < r.top || yPuntero > r.bottom) return null
    for (const el of marco.querySelectorAll<HTMLElement>('[data-col]')) {
      const c = el.getBoundingClientRect()
      const col = cols[Number(el.dataset.col)]
      if (c.width === 0 || x < c.left || x >= c.right || !col?.recursoId) continue
      const cae = dondeCae(t, enDia(col.recursoId, col.dia), minutoEn(el, yPuntero - agarre))
      return editables.includes(col.recursoId) ? cae : { ...cae, libre: false }
    }
    return null
  }
  const { arrastre, agarrar, alClic } = useArrastre({
    raiz, marco: enForma ? otraForma : grilla, flotante, destinoEn, onTocar: onAbrir,
    onSoltar: (turno, destino) => { if (destino.libre && !mismoLugar(turno, destino)) setPropuesta({ turno, destino }) },
  })
  const enMano = arrastre ?? propuesta
  const movible = (t: TurnoAgenda) => sePuedeMover(t) && editables.includes(t.recursoId)
  const tomar: Tomar = t => (movible(t) ? { onPointerDown: e => agarrar(e, t), 'data-movible': true, 'data-va': enMano?.turno.id === t.id } : {})
  /** Cómo se marca un día mientras se arrastra un turno por encima. */
  const caeEn = (d: number) => {
    const a = enMano?.destino
    return !enMano || !a || a.dia !== d || d === (enMano.turno.dia ?? 0) ? undefined : a.libre ? 'si' as const : 'no' as const
  }

  const conQuien = recursos.length > 1 && (vista === 'dia' || filtroMes === 'todos')
  const dePeriodo = {
    rubro, dias: diasVista, turnosDe, atiende, recursos, conQuien, nombreCliente, puedeAgendar, editables, onAbrir, onEstado, onVarios, tomar, caeEn,
    onNuevo: (pre: NuevoTurnoPre) => onNuevo({ ...pre, recursoId: filtroMes !== 'todos' ? filtroMes : undefined }),
    onVerDia: (d: number) => { setDia(d); setVista('dia') },
  }
  const deForma = { rubro, dia, recursos, turnos, jornada: (id: string) => jornada(id, dia), nombreCliente, puedeAgendar, editables, onAbrir, onNuevo, onEstado, onVarios }

  const chip = (id: string, activo: boolean, contenido: ReactNode, onClick: () => void) => (
    <button key={id} type="button" onClick={onClick} aria-pressed={activo} className="rv-chip rv-chip--borde ds-tira-chip" data-activa={activo} style={{ flexShrink: 0 }}>
      {contenido}
    </button>
  )

  return (
    <div ref={raiz} className="rv-pagina tu-ag" data-arrastrando={!!arrastre} onClickCapture={alClic}>
      <style>{CSS}{CSS_AGENDA_FORMAS}{CSS_AGENDA_PERIODO}</style>

      <h1 className="rv-sr">Agenda</h1>

      {/* Vista, navegación y qué día se mira */}
      <div className="tu-ag-barra">
        <div className="rv-seg" role="group" aria-label="Vista de la agenda" data-ayuda="turnos-vistas">
          {VISTAS.map(([v, l]) => <button key={v} type="button" onClick={() => setVista(v)} aria-pressed={vista === v}>{l}</button>)}
        </div>
        <div className="tu-ag-nav">
          <button type="button" onClick={() => mover(-1)} aria-label={`${unidad} anterior`} className="rv-btn rv-btn--icono"><ChevronLeft size={16} /></button>
          <button type="button" onClick={() => setDia(0)} aria-pressed={hoyALaVista} className="rv-btn">Hoy</button>
          <button type="button" onClick={() => mover(1)} aria-label={`${unidad} siguiente`} className="rv-btn rv-btn--icono"><ChevronRight size={16} /></button>
        </div>
        <span role="status" className="tu-ag-fecha">
          <b>{vista === 'dia' ? fechaLarga(dia) : vista === 'semana' ? rangoSemana(lunes, diasSemana[diasSemana.length - 1]) : mesTxt(dia)}</b>
          <span className="rv-num">{cerradoHoy ? 'Cerrado' : `${activos.length} turno${activos.length === 1 ? '' : 's'}`}</span>
        </span>
        {avisos.length > 0 && (
          <div className="tu-ag-avisos">
            {avisos.map(a => <button key={a.id} type="button" className="rv-btn" aria-haspopup="dialog" onClick={() => setAbierta(a.id)}>{a.titulo} <span className="rv-num">{a.cuantos}</span></button>)}
          </div>
        )}
        {verComo}
        {onCerrarRato && <button type="button" className="rv-btn" onClick={() => onCerrarRato({ dia: Math.max(0, dia), recursoId: vista === 'semana' && !conTodos ? recursoMovil : undefined })}><Lock size={15} aria-hidden /> Cerrar un rato</button>}
        {puedeAgendar && <button type="button" onClick={() => onNuevo({ dia: Math.max(0, dia), recursoId: conTodos && enForma ? (filtroMes !== 'todos' ? filtroMes : undefined) : recursoMovil })} data-ayuda="turnos-nuevo" className="rv-btn rv-btn--primario rv-solo-compu"><Plus size={16} /> Nuevo turno</button>}
      </div>

      {arriba}

      {/* A quién se mira: en celular para el día, siempre para la semana; donde se puede, además, a todos juntos */}
      {recursos.length > 1 && (
        <div key={conTodos ? 'todos' : 'agenda'} className={`ds-tira tu-ag-tira${vista === 'dia' ? ' tu-ag-movil' : ''}`} role="group" aria-label={vista === 'mes' ? 'De quién se ve el mes' : conTodos ? 'De quién se ve la semana' : 'Qué agenda se ve'}>
          {conTodos && chip('todos', filtroMes === 'todos', 'Todos', () => setEnMes('todos'))}
          {recursos.map(r => {
            const activo = conTodos ? r.id === filtroMes : r.id === recursoMovil
            return chip(r.id, activo, <><i aria-hidden style={{ background: r.color }} />{r.nombre}</>, () => (conTodos ? setEnMes(r.id) : setElegido(r.id)))
          })}
        </div>
      )}

      {enForma && <div ref={otraForma} className="tu-ag-forma">
        {forma === 'estados' ? <AgendaPorEstado key={vista} {...deForma} turnos={vista === 'dia' ? turnos : diasVista.flatMap(turnosDe)} conHoy={hoyALaVista} variosDias={vista !== 'dia'} conQuien={conQuien} />
          : vista === 'dia' ? (forma === 'tablero' ? <AgendaTablero {...deForma} desde={desde} hasta={hasta} tomar={tomar} enMano={enMano} linea={linea} /> : <AgendaLibreta {...deForma} />)
          : diasVista.length === 0 ? <div className="tuf-pieza"><p className="tuf-vacio">No hay días de atención en este período.</p></div>
          : forma === 'tablero' ? (vista === 'semana' ? <TableroSemana {...dePeriodo} /> : <TableroMes {...dePeriodo} />)
          : vista === 'semana' ? <LibretaSemana {...dePeriodo} /> : <LibretaMes {...dePeriodo} />}
      </div>}

      {!enForma && <div className="rv-card tu-ag-cuerpo" data-vista={vista}>
        {vista === 'mes' ? (
          <div className="tu-ag-cal">
            <div className="tu-ag-mes-cab rv-rotulo" aria-hidden>
              {DIAS_CORTOS.map(d => <span key={d}>{d}</span>)}
            </div>
            <div className="tu-ag-mes">
              {celdas.map(d => {
                const abierto = abre(d)
                const noAtiende = abierto && filtroMes !== 'todos' && jornada(filtroMes, d).length === 0
                const lista = delMes(d).filter(t => t.estado !== 'cancelado').sort((x, z) => x.inicio - z.inicio)
                const motivo = !abierto ? 'Cerrado' : noAtiende ? 'No atiende' : ''
                const muestra = lista.length > 3 ? lista.slice(0, 2) : lista
                return (
                  <button key={d} type="button" className="tu-ag-celda" data-dia={d} data-cae={enMano?.destino?.dia === d && d !== (enMano.turno.dia ?? 0) ? (enMano.destino.libre ? 'si' : 'no') : undefined} data-hoy={d === 0} data-sel={d === dia} data-fuera={!mismoMes(d, dia)} data-cerrado={!abierto || noAtiende} data-pasado={d < 0}
                    aria-pressed={d === dia} onClick={() => setDia(d)} onDoubleClick={() => { setDia(d); setVista('dia') }}
                    aria-label={`${fechaLarga(d)}: ${motivo || `${lista.length} turno${lista.length === 1 ? '' : 's'}`}`}>
                    <span className="tu-ag-celda-cab">
                      <span className="tu-ag-celda-num">{fechaDe(d).getDate()}</span>
                    </span>
                    {lista.length === 0 && motivo && <span className="tu-ag-celda-nota">{motivo}</span>}
                    {muestra.map(t => (
                      <span key={t.id} className="tu-ag-pill" data-movible={movible(t)} data-va={enMano?.turno.id === t.id} onPointerDown={movible(t) ? e => agarrar(e, t) : undefined} data-pendiente={t.estado === 'pendiente'} style={{ ['--c' as string]: colorDe(t.recursoId) }}>
                        <b>{horaTxt(t.inicio)}</b><span>{nombreCliente(t.clienteId).split(' ')[0]}</span>
                      </span>
                    ))}
                    {lista.length > muestra.length && <span className="tu-ag-celda-mas">+{lista.length - muestra.length} más</span>}
                    <span className="tu-ag-celda-puntos" aria-hidden>
                      {lista.slice(0, 4).map(t => <i key={t.id} style={{ background: colorDe(t.recursoId) }} />)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
        <div ref={grilla} className="tu-ag-marco">
          <div className="tu-ag-grid" data-vista={vista} style={{ ['--tu-cols' as string]: cols.length }}>
            {/* Cabeceras */}
            <div style={{ position: 'sticky', top: 0, left: 0, zIndex: 6, background: 'var(--color-bg)', borderBottom: '1px solid var(--color-border)', borderRight: '1px solid var(--color-border)' }} />
            {cols.map(c => {
              const destacada = c.esDia && c.dia === 0
              return (
                <div key={c.key} data-recurso data-visible={vista === 'semana' || c.recursoId === recursoMovil} className="tu-ag-cab" data-hoy={destacada}>
                  {!c.esDia && (esPersona ? <Sigla nombre={c.titulo} color={c.color} size={28} /> : <IconoRecurso color={c.color} Icon={rubro.Icon} size={28} />)}
                  <div>
                    <b>{c.titulo}{destacada ? ' · hoy' : ''}</b>
                    {c.esDia && <small>{c.sub}</small>}
                  </div>
                </div>
              )
            })}

            {/* Columna de horas */}
            <div className="tu-ag-horas" style={{ height: y(hasta) }}>
              {horas.map(hh => {
                const actual = hoyALaVista && hh <= AHORA && hh + 60 > AHORA
                return <div key={hh} className="rv-num tu-ag-hora-rot" data-actual={actual} style={{ height: pxHora }}>{horaTxt(hh)}</div>
              })}
              {hoyALaVista && AHORA >= desde && AHORA <= hasta && <span className="rv-num tu-ag-ahora-etq" aria-hidden style={{ top: y(AHORA) - 10 }}>{horaTxt(AHORA)}</span>}
            </div>

            {/* Columnas */}
            {cols.map((c, ci) => {
              const hoy = c.dia === 0
              const recursoId = c.recursoId
              const libre = puedeAgendar && !!recursoId && editables.includes(recursoId) && c.dia >= 0 && c.tramos.length > 0
              const cae = enMano?.destino && enMano.destino.dia === c.dia && enMano.destino.recursoId === recursoId ? enMano.destino : null
              const cerrado = c.tramos.length === 0
              return (
              <div key={c.key} className="tu-ag-col" data-col={ci} data-recurso data-visible={vista === 'semana' || c.recursoId === recursoMovil} data-libre={libre}
                onClick={libre ? e => { const inicio = libreEn(e, recursoId, c.dia); if (inicio !== null) onNuevo({ recursoId, inicio, dia: c.dia }) } : undefined}
                onPointerMove={libre ? e => mirarHueco(e, c.key, recursoId, c.dia) : undefined} onPointerLeave={libre ? () => setHueco(null) : undefined} style={{
                height: y(hasta),
                backgroundImage: `linear-gradient(to bottom, var(--color-border) 0, var(--color-border) 1px, transparent 1px), linear-gradient(to bottom, transparent ${pxHora / 2}px, color-mix(in srgb, var(--color-border) 45%, transparent) ${pxHora / 2}px, color-mix(in srgb, var(--color-border) 45%, transparent) ${pxHora / 2 + 1}px, transparent ${pxHora / 2 + 1}px)`,
                backgroundSize: `100% ${pxHora}px`,
              }}>
                {/* Cuando no se atiende: antes de abrir, el corte del mediodía, después de cerrar, o el día entero */}
                {bandasCerradas(c.tramos, desde, hasta).map(b => (
                  <div key={b.a} className="tu-ag-banda" style={{ top: y(b.a), height: y(b.b) - y(b.a), alignItems: cerrado ? 'start' : undefined, paddingTop: cerrado ? 18 : undefined }}>
                    {cerrado ? <span>{!abre(c.dia) ? 'Cerrado' : esPersona ? 'No atiende este día' : 'No se usa este día'}</span>
                      : b.corte && y(b.b) - y(b.a) >= 34 ? <span>Cerrado de {horaTxt(b.a)} a {horaTxt(b.b)}</span> : null}
                  </div>
                ))}
                {/* Lo que ya pasó del día */}
                {c.dia <= 0 && <div aria-hidden className="tu-ag-pasado" style={{ height: hoy ? Math.max(0, y(AHORA)) : '100%' }} />}
                {hoy && AHORA >= desde && AHORA <= hasta && (
                  <div aria-hidden className="tu-ag-ahora" style={{ top: y(AHORA) - 1 }}>
                    {(ci === 0 || c.esDia) && <i />}
                  </div>
                )}
                {libre && hueco?.col === c.key && !enMano && (
                  <div aria-hidden className="tu-ag-hueco" style={{ top: y(hueco.inicio) + 2, height: pxHora / 2 - 4 }}><Plus size={13} /><span className="rv-num">{horaTxt(hueco.inicio)}</span></div>
                )}
                {cae && enMano && !mismoLugar(enMano.turno, cae) && (
                  <div aria-hidden className="tu-ag-cae" data-libre={cae.libre} style={{ ['--c' as string]: c.color, top: y(cae.inicio) + 2, height: Math.max(24, (enMano.turno.duracion / 60) * pxHora - 4) }}>
                    {cae.libre
                      ? <><b className="rv-num">{horaTxt(cae.inicio)}</b>{enMano.turno.duracion >= 30 && <span>{nombreCliente(enMano.turno.clienteId)}</span>}</>
                      : 'No hay lugar'}
                  </div>
                )}
                {sinTapados(c.lista).map(t => {
                  const est = ESTADO_TURNO[t.estado]
                  // El estado se dice con palabras y solo cuando no es el normal: así no hace falta una leyenda de colores.
                  const avisa = t.estado !== 'confirmado' && t.estado !== 'completado'
                  const apagado = t.estado === 'cancelado' || t.estado === 'completado'
                  const alto = Math.max(24, (t.duracion / 60) * pxHora - 4)
                  // Turnos cortos (< ~30 min): hora y nombre en una sola línea para que no se corten.
                  const corto = alto < 50
                  return (
                    <button key={t.id} type="button" onClick={e => { e.stopPropagation(); onAbrir(t) }} className="tu-ag-bloque" onPointerDown={movible(t) ? e => agarrar(e, t) : undefined} data-movible={movible(t)} data-va={enMano?.turno.id === t.id} data-corto={corto} data-apagado={apagado} data-pendiente={t.estado === 'pendiente'} data-en-curso={t.estado === 'en-curso'}
                      title={`${horaTxt(t.inicio)} · ${nombreCliente(t.clienteId)} · ${t.servicio} · ${est.label}`} aria-label={`${horaTxt(t.inicio)}, ${nombreCliente(t.clienteId)}, ${t.servicio}, ${est.label}`}
                      style={{ ['--c' as string]: c.color, top: y(t.inicio) + 2, height: alto }}>
                      <span className="rv-num tu-ag-hora">
                        {horaTxt(t.inicio)}{!corto && <span className="tu-ag-fin">{` – ${horaTxt(t.inicio + t.duracion)}`}</span>}
                        {!corto && avisa && <span aria-hidden className="tu-ag-punto" style={{ background: est.dot }} />}
                      </span>
                      <span className="tu-ag-nombre" style={{ textDecoration: t.estado === 'cancelado' ? 'line-through' : undefined }}>{nombreCliente(t.clienteId)}</span>
                      {corto && avisa && <span aria-hidden className="tu-ag-punto" style={{ background: est.dot, marginLeft: 0 }} />}
                      {alto > 58 && (
                        <span className="tu-ag-serv">
                          {t.servicio}{avisa ? ` · ${est.label.toLowerCase()}` : ''}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
              )
            })}
          </div>
        </div>
        )}

        {vista === 'mes' && <aside className="tu-ag-lado">
          <section className="tu-ag-diasel" aria-label={`Turnos del ${fechaLarga(dia)}`}>
            <div className="tu-ag-diasel-cab">
              <div className="rv-h2">{fechaLarga(dia)}{dia === 0 ? ' · hoy' : ''}</div>
              <div className="tu-ag-diasel-sub">
                {!abre(dia) ? 'El negocio está cerrado' : `${delDiaSel.length} turno${delDiaSel.length === 1 ? '' : 's'}${filtroMes !== 'todos' ? ` de ${recursosMes[0]?.nombre ?? ''}` : ''}`}
              </div>
              <div className="tu-ag-diasel-acc">
                <button type="button" className="rv-btn rv-btn--sm" onClick={() => setVista('dia')}>Ver el día</button>
                {puedeAgendar && dia >= 0 && abre(dia) && <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => onNuevo({ dia, recursoId: filtroMes !== 'todos' ? filtroMes : undefined })}>Nuevo turno</button>}
              </div>
            </div>
            {delDiaSel.length === 0 ? (
              <div className="tu-ag-diasel-vacio">
                {!abre(dia) ? `Los ${DIAS[indiceDia(dia)].toLowerCase()} no se atiende.` : dia < 0 ? 'Ese día no hubo turnos.' : 'Todavía no hay turnos para este día.'}
              </div>
            ) : (
              <ul className="tu-ag-diasel-lista">
                {delDiaSel.map(t => (
                  <li key={t.id}>
                    <button type="button" className="ds-hover tu-ag-fila" data-movible={movible(t)} data-va={enMano?.turno.id === t.id} onPointerDown={movible(t) ? e => agarrar(e, t, true) : undefined} data-apagado={t.estado === 'cancelado' || t.estado === 'completado'} style={{ ['--c' as string]: colorDe(t.recursoId) }} onClick={() => onAbrir(t)}>
                      <span className="tu-ag-fila-hora rv-num">{horaTxt(t.inicio)}</span>
                      <span className="tu-ag-fila-txt">
                        <b style={{ textDecoration: t.estado === 'cancelado' ? 'line-through' : undefined }}>{nombreCliente(t.clienteId)}</b>
                        <span>{t.servicio}{recursos.length > 1 && filtroMes === 'todos' ? ` · ${recursos.find(x => x.id === t.recursoId)?.nombre.split(' ')[0] ?? ''}` : ''}</span>
                      </span>
                      <span className="tu-ag-fila-est" title={ESTADO_TURNO[t.estado].label} aria-label={ESTADO_TURNO[t.estado].label} role="img" style={{ background: ESTADO_TURNO[t.estado].dot }} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>}
      </div>}

      {/* Donde se elige solo el día, el turno va con el puntero y dice a qué hora quedaría */}
      {arrastre && porDia && (
        <div ref={flotante} aria-hidden className="tu-ag-flota" style={{ visibility: arrastre.destino ? undefined : 'hidden' }}>
          {arrastre.destino?.libre === false ? 'No hay lugar ese día' : <><span className="rv-num">{horaTxt(arrastre.destino?.inicio ?? arrastre.turno.inicio)}</span> {nombreCliente(arrastre.turno.clienteId).split(' ')[0]}</>}
        </div>
      )}
      {lista && (
        <Modal titulo={lista.titulo} ancho={440} lateral onCerrar={() => setAbierta(null)}>{lista.lista(() => setAbierta(null))}</Modal>
      )}
      {propuesta && (
        <ConfirmarMover
          turno={propuesta.turno} destino={propuesta.destino} cliente={nombreCliente(propuesta.turno.clienteId)} esPersona={esPersona}
          recurso={propuesta.destino.recursoId !== propuesta.turno.recursoId ? recursos.find(r => r.id === propuesta.destino.recursoId) : undefined}
          onCerrar={() => setPropuesta(null)}
          onMover={() => onMover(propuesta.turno, propuesta.destino.dia, propuesta.destino.inicio, propuesta.destino.recursoId)}
        />
      )}
    </div>
  )
}
