// Los dibujos del tutorial de la agenda: una agenda chiquita donde se ve hacer lo que explica cada paso (tocar un horario
// libre, abrir un turno, arrastrarlo, cambiar de vista). Son SVG con animaciones de CSS, en los colores del panel, así que
// andan igual en claro y en oscuro. Lo que dicen lo dice también el texto del paso: para el lector de pantalla no están.
//
// Cada escena está dibujada en su estado final y la animación la recorre: con "reducir movimiento" queda quieta y se
// entiende igual. Las palabras (Cabina, Consultorio, el servicio) son las del rubro.
import { useId, type ReactNode } from 'react'
import type { RubroTurnos } from '../datos'
import { unidadesTxt } from '../datos/planes'

export const ESCENAS_AGENDA = ['agenda/leer', 'agenda/tocar', 'agenda/abrir', 'agenda/ver', 'agenda/arrastrar', 'agenda/vistas'] as const
export type EscenaAgenda = (typeof ESCENAS_AGENDA)[number]

// ── La grilla: dos columnas y tres horas ──
const COL = 123
const HORA = 40
const X = [58, 58 + COL]
const Y = (h: number) => 38 + (h - 10) * HORA
const AZUL = 'var(--color-primary)'
const VERDE = '#14A38B'

function Bloque({ x, y, w = COL - 10, alto = 34, hora, nombre, color = AZUL, falta = false }: { x: number; y: number; w?: number; alto?: number; hora: ReactNode; nombre: string; color?: string; falta?: boolean }) {
  return (
    <g style={{ ['--c' as string]: color }}>
      <rect className={falta ? 'tu-dib-turno tu-dib-falta' : 'tu-dib-turno'} x={x + 5} y={y + 2} width={w} height={alto} rx={6} />
      <rect fill={color} x={x + 5} y={y + 8} width={3} height={alto - 12} rx={1.5} />
      <text className="tu-dib-hora" x={x + 15} y={y + 15}>{hora}</text>
      <text className="tu-dib-nombre" x={x + 15} y={y + 28}>{nombre}</text>
    </g>
  )
}

/** La mano que toca, con la punta del dedo en ese lugar. */
const Mano = ({ x, y, className }: { x: number; y: number; className: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle className={`tu-dib-onda ${className}-onda`} r={13} />
    <g className={className}>
      <path className="tu-dib-mano" transform="translate(-8.8 -2.2) scale(1.1)" d="M6 4a2 2 0 0 1 4 0v5.5a2 2 0 0 1 4-.5 2 2 0 0 1 4 1 2 2 0 0 1 4 1v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L6 14z" />
    </g>
  </g>
)

function Grilla({ columnas }: { columnas: [string, string] }) {
  return (
    <>
      <rect className="tu-dib-hoja" x={16} y={12} width={288} height={170} rx={12} />
      {columnas.map((c, i) => (
        <g key={c}>
          <circle cx={X[i] + 13} cy={25} r={3.5} fill={i ? VERDE : AZUL} />
          <text className="tu-dib-col" x={X[i] + 22} y={28.8}>{c}</text>
          <line className="tu-dib-linea" x1={X[i]} x2={X[i]} y1={12} y2={160} />
        </g>
      ))}
      {[10, 11, 12, 13].map(h => (
        <g key={h}>
          <line className="tu-dib-linea" x1={16} x2={304} y1={Y(h)} y2={Y(h)} />
          {h < 13 && <text className="tu-dib-hora" textAnchor="end" x={50} y={Y(h) + 13}>{h}:00</text>}
        </g>
      ))}
    </>
  )
}

/** Qué es cada cosa: aparecen de a una, con su nombre al lado. */
function Leer() {
  const rayas = useId()
  const cosas: [number, string, ReactNode][] = [
    [37, 'Un turno', <Bloque key="a" x={18} y={18} w={142} hora="10:00" nombre="Sofía" />],
    [77, 'Falta confirmar', <Bloque key="b" x={18} y={58} w={142} hora="11:00" nombre="Martín" color={VERDE} falta />],
    [107, 'La hora de ahora', <g key="c"><line x1={16} x2={170} y1={107} y2={107} stroke={AZUL} strokeWidth={2} /><circle cx={17} cy={107} r={4.5} fill={AZUL} /></g>],
    [138, 'No atendés', <g key="d"><rect className="tu-dib-cerrado" x={16.5} y={119} width={153} height={50} /><rect fill={`url(#${rayas})`} x={16.5} y={119} width={153} height={50} /></g>],
  ]
  return (
    <>
      <defs>
        <pattern id={rayas} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line className="tu-dib-raya" x1={0} x2={0} y1={0} y2={8} /></pattern>
      </defs>
      <rect className="tu-dib-hoja" x={16} y={12} width={154} height={170} rx={12} />
      {cosas.map(([y, nombre, dibujo], i) => (
        <g key={nombre} className="tu-dib-de-a-una" style={{ animationDelay: `${150 + i * 450}ms` }}>
          {dibujo}
          <line className="tu-dib-guia" x1={175} x2={189} y1={y} y2={y} />
          <text className="tu-dib-rotulo" x={195} y={y + 4}>{nombre}</text>
        </g>
      ))}
    </>
  )
}

const Tocar = ({ columnas }: { columnas: [string, string] }) => (
  <>
    <Grilla columnas={columnas} />
    <Bloque x={X[0]} y={Y(10)} hora="10:00" nombre="Sofía" />
    <Bloque x={X[1]} y={Y(10)} hora="10:00" nombre="Julia" color={VERDE} />
    <Bloque x={X[0]} y={Y(12)} hora="12:00" nombre="Martín" />
    <g className="tu-dib-hueco-g">
      <rect className="tu-dib-hueco" x={X[1] + 5} y={Y(11) + 2} width={COL - 10} height={34} rx={6} />
      <text className="tu-dib-hueco-txt" x={X[1] + 15} y={Y(11) + 23}>+ 11:00</text>
    </g>
    <g className="tu-dib-aparece"><Bloque x={X[1]} y={Y(11)} hora="11:00" nombre="Lucía" color={VERDE} /></g>
    <Mano x={X[1] + 84} y={Y(11) + 22} className="tu-dib-toca" />
  </>
)

const Abrir = ({ columnas, servicio, botones }: { columnas: [string, string]; servicio: string; botones: boolean }) => (
  <>
    <Grilla columnas={columnas} />
    <Bloque x={X[1]} y={Y(11)} hora="11:00" nombre="Julia" color={VERDE} />
    <Bloque x={X[0]} y={Y(10)} hora="10:00" nombre="Sofía" falta={botones} />
    <Mano x={X[0] + 84} y={Y(10) + 22} className="tu-dib-toca" />
    <g className="tu-dib-sube">
      <rect className="tu-dib-ficha" x={40} y={botones ? 84 : 98} width={240} height={110} rx={14} />
      <text className="tu-dib-titulo" x={56} y={botones ? 105 : 121}>10:00 – 10:45</text>
      <text className="tu-dib-sub" x={56} y={botones ? 120 : 138}>{`Sofía · ${servicio}`}</text>
      {botones && ([['Cancelar', 56, 60], ['Mover', 122, 56], ['Confirmar', 184, 80]] as const).map(([texto, x, w], i) => (
        <g key={texto}>
          <rect className={i === 2 ? 'tu-dib-boton tu-dib-boton-si' : 'tu-dib-boton'} x={x} y={129} width={w} height={23} rx={7} />
          <text className={i === 2 ? 'tu-dib-boton-txt tu-dib-boton-si-txt' : 'tu-dib-boton-txt'} textAnchor="middle" x={x + w / 2} y={144.5}>{texto}</text>
        </g>
      ))}
    </g>
  </>
)

const Arrastrar = ({ columnas }: { columnas: [string, string] }) => (
  <>
    <Grilla columnas={columnas} />
    <Bloque x={X[1]} y={Y(10)} hora="10:00" nombre="Julia" color={VERDE} />
    <rect className="tu-dib-estaba" x={X[0] + 5} y={Y(10) + 2} width={COL - 10} height={34} rx={6} />
    <g className="tu-dib-lleva">
      <rect className="tu-dib-sombra" x={X[1] + 5} y={Y(12) + 2} width={COL - 10} height={34} rx={6} />
      <Bloque x={X[1]} y={Y(12)} nombre="Sofía" hora={<><tspan className="tu-dib-hora-antes">10:00</tspan><tspan className="tu-dib-hora-despues" x={X[1] + 15}>12:00</tspan></>} />
    </g>
    <g className="tu-dib-lleva"><Mano x={X[1] + 84} y={Y(12) + 22} className="tu-dib-agarra" /></g>
    <g className="tu-dib-pregunta">
      <rect className="tu-dib-boton tu-dib-boton-si" x={X[0] + 14} y={Y(12) + 7} width={92} height={24} rx={8} />
      <text className="tu-dib-boton-txt tu-dib-boton-si-txt" textAnchor="middle" x={X[0] + 60} y={Y(12) + 23}>Mover turno</text>
    </g>
  </>
)

/** Los turnos de cada vista, a escala: [columna, fila, alto, verde]. */
const DIA: [number, number, number, boolean][] = [[0, 0, 26, false], [1, 1, 34, true], [0, 2, 34, false], [1, 0, 18, true]]
const SEMANA: [number, number, number, boolean][] = [[0, 0, 22, false], [1, 1, 30, false], [2, 0, 16, false], [2, 2, 22, false], [3, 1, 22, false], [4, 0, 30, false], [4, 2, 16, false], [5, 1, 16, false]]
const MES = [[1, 0, 2], [2, 0, 1], [4, 0, 3], [0, 1, 1], [3, 1, 2], [5, 1, 1], [1, 2, 3], [2, 2, 2], [4, 2, 1], [0, 3, 2], [3, 3, 1], [5, 3, 2]]
const Vistas = () => (
  <>
    <rect className="tu-dib-seg" x={70} y={13} width={180} height={28} rx={9} />
    <rect className="tu-dib-seg-on" x={73} y={16} width={58} height={22} rx={7} />
    {['Día', 'Semana', 'Mes'].map((v, i) => <text key={v} className="tu-dib-boton-txt" textAnchor="middle" x={102 + i * 58} y={31}>{v}</text>)}
    <rect className="tu-dib-hoja" x={40} y={52} width={240} height={130} rx={12} />
    <g className="tu-dib-v tu-dib-v1">
      <line className="tu-dib-linea" x1={160} x2={160} y1={52} y2={160} />
      {[84, 122].map(y => <line key={y} className="tu-dib-linea" x1={40} x2={280} y1={y} y2={y} />)}
      {DIA.map(([c, f, alto, verde], i) => <rect key={i} className="tu-dib-turno" style={{ ['--c' as string]: verde ? VERDE : AZUL }} x={47 + c * 120} y={58 + f * 36} width={106} height={alto} rx={6} />)}
    </g>
    <g className="tu-dib-v tu-dib-v2">
      {[1, 2, 3, 4, 5].map(c => <line key={c} className="tu-dib-linea" x1={40 + c * 40} x2={40 + c * 40} y1={52} y2={160} />)}
      {SEMANA.map(([c, f, alto], i) => <rect key={i} className="tu-dib-turno" style={{ ['--c' as string]: AZUL }} x={45 + c * 40} y={59 + f * 35} width={30} height={alto} rx={5} />)}
    </g>
    <g className="tu-dib-v tu-dib-v3">
      {[1, 2, 3, 4, 5].map(c => <line key={c} className="tu-dib-linea" x1={40 + c * 40} x2={40 + c * 40} y1={52} y2={160} />)}
      {[1, 2, 3].map(f => <line key={f} className="tu-dib-linea" x1={40} x2={280} y1={52 + f * 28} y2={52 + f * 28} />)}
      {MES.map(([c, f, n], i) => Array.from({ length: n }, (_, k) => <circle key={`${i}-${k}`} cx={60 + c * 40 + (k - (n - 1) / 2) * 8} cy={67 + f * 28} r={2.8} fill={k === 1 ? VERDE : AZUL} />))}
    </g>
  </>
)

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const corto = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t)

export function DibujoAgenda({ escena, rubro }: { escena: string; rubro: RubroTurnos }) {
  const [uno] = unidadesTxt(rubro)
  const columnas: [string, string] = rubro.modo === 'profesional' ? ['Caro', 'Nico'] : [`${corto(mayuscula(uno), 13)} 1`, `${corto(mayuscula(uno), 13)} 2`]
  const servicio = corto(rubro.servicios[0]?.nombre ?? 'Consulta', 26)
  const que = escena === 'agenda/leer' ? <Leer />
    : escena === 'agenda/tocar' ? <Tocar columnas={columnas} />
      : escena === 'agenda/abrir' ? <Abrir columnas={columnas} servicio={servicio} botones />
        : escena === 'agenda/ver' ? <Abrir columnas={columnas} servicio={servicio} botones={false} />
          : escena === 'agenda/arrastrar' ? <Arrastrar columnas={columnas} />
            : escena === 'agenda/vistas' ? <Vistas /> : null
  if (!que) return null
  return (
    <svg className="tu-dib" viewBox="0 0 320 160" aria-hidden="true" focusable="false">
      <style>{CSS}</style>
      {que}
    </svg>
  )
}

const CSS = `
.tu-dib { display: block; width: 100%; height: auto; user-select: none; -webkit-user-select: none; }
.tu-dib text { font-family: inherit; font-size: 10.5px; fill: var(--color-text); }
.tu-dib-hoja { fill: var(--color-bg); stroke: var(--color-border); }
.tu-dib-linea { stroke: var(--color-border); }
.tu-dib-col, .tu-dib-nombre, .tu-dib-boton-txt { font-weight: 600; }
.tu-dib .tu-dib-hora { font-size: 9.5px; fill: var(--color-body); font-variant-numeric: tabular-nums; }
.tu-dib-turno { fill: color-mix(in srgb, var(--c) 15%, var(--color-bg)); stroke: color-mix(in srgb, var(--c) 34%, transparent); }
.tu-dib-falta { stroke: var(--color-warning); stroke-width: 1.5; stroke-dasharray: 4 3; }
.tu-dib-cerrado { fill: var(--color-surface-alt); }
.tu-dib-raya { stroke: var(--color-border-strong); stroke-width: 1.2; }
.tu-dib-guia { stroke: var(--color-border-strong); }
.tu-dib .tu-dib-rotulo { font-size: 12.5px; font-weight: 600; }
.tu-dib-hueco { fill: var(--color-primary-bg); stroke: var(--color-primary); stroke-dasharray: 4 3; }
.tu-dib .tu-dib-hueco-txt { font-weight: 600; fill: var(--chip-primary-fg); }
.tu-dib-mano { fill: var(--color-bg); stroke: var(--color-text); stroke-width: 1.4; stroke-linejoin: round; }
.tu-dib-onda { fill: none; stroke: var(--color-primary); stroke-width: 2; opacity: 0; transform-box: fill-box; transform-origin: center; }
.tu-dib-ficha { fill: var(--color-bg); stroke: var(--color-border-strong); }
.tu-dib .tu-dib-titulo { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
.tu-dib .tu-dib-sub { fill: var(--color-body); }
.tu-dib-boton { fill: transparent; stroke: var(--color-border-strong); }
.tu-dib-boton-si { fill: var(--color-primary-bg); stroke: var(--color-primary); }
.tu-dib .tu-dib-boton-si-txt { fill: var(--chip-primary-fg); }
.tu-dib-estaba { fill: none; stroke: var(--color-border-strong); stroke-dasharray: 4 3; }
.tu-dib-sombra { fill: var(--color-text); opacity: 0.1; transform: translate(0, 4px); }
.tu-dib-seg { fill: var(--color-surface-alt); stroke: var(--color-border); }
.tu-dib-seg-on { fill: var(--color-bg); stroke: var(--color-border-strong); }

/* Quietas, las escenas muestran cómo queda. */
.tu-dib-hueco-g, .tu-dib-v2, .tu-dib-v3 { opacity: 0; }
.tu-dib-hora-antes { fill-opacity: 0; } /* a un tspan no le llega opacity */

@media (prefers-reduced-motion: no-preference) {
  .tu-dib-de-a-una { animation: tuDibUna 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
  .tu-dib-toca { animation: tuDibToca 5s ease-in-out infinite both; }
  .tu-dib-toca-onda { animation: tuDibOnda 5s ease-out infinite both; }
  .tu-dib-hueco-g { animation: tuDibHueco 5s ease infinite both; }
  .tu-dib-aparece { transform-box: fill-box; transform-origin: center; animation: tuDibAparece 5s cubic-bezier(0.2, 0.8, 0.2, 1) infinite both; }
  .tu-dib-sube { animation: tuDibSube 5s cubic-bezier(0.2, 0.8, 0.2, 1) infinite both; }
  .tu-dib-lleva { animation: tuDibLleva 6s cubic-bezier(0.45, 0, 0.2, 1) infinite both; }
  .tu-dib-agarra { animation: tuDibAgarra 6s ease infinite both; }
  .tu-dib-agarra-onda { animation: tuDibAgarraOnda 6s ease-out infinite both; }
  .tu-dib-estaba { animation: tuDibEstaba 6s ease infinite both; }
  .tu-dib-sombra { animation: tuDibSombra 6s ease infinite both; }
  .tu-dib-hora-antes { animation: tuDibAntes 6s step-end infinite both; }
  .tu-dib-hora-despues { animation: tuDibDespues 6s step-end infinite both; }
  .tu-dib-pregunta { animation: tuDibPregunta 6s ease infinite both; }
  .tu-dib-seg-on { animation: tuDibSeg 7.5s cubic-bezier(0.4, 0, 0.2, 1) infinite both; }
  .tu-dib-v { animation: tuDibV 7.5s ease infinite both; }
  .tu-dib-v1 { animation-name: tuDibV1; }
  .tu-dib-v2 { animation-name: tuDibV2; }
  .tu-dib-v3 { animation-name: tuDibV3; }
}
@keyframes tuDibUna { from { opacity: 0; transform: translate(0, 6px) } to { opacity: 1; transform: none } }
@keyframes tuDibToca {
  0% { opacity: 0; transform: translate(34px, 46px) } 10% { opacity: 1; transform: translate(34px, 46px) }
  32%, 38% { opacity: 1; transform: none } 42% { transform: translate(0, 2px) scale(0.9) } 46%, 54% { opacity: 1; transform: none }
  66%, 100% { opacity: 0; transform: translate(24px, 40px) }
}
@keyframes tuDibOnda { 0%, 41% { opacity: 0; transform: scale(0.3) } 43% { opacity: 0.7 } 56%, 100% { opacity: 0; transform: scale(1.5) } }
@keyframes tuDibHueco { 0%, 24% { opacity: 0 } 32%, 44% { opacity: 1 } 48%, 100% { opacity: 0 } }
@keyframes tuDibAparece { 0%, 44% { opacity: 0; transform: scale(0.92) } 54%, 92% { opacity: 1; transform: none } 98%, 100% { opacity: 0; transform: none } }
@keyframes tuDibSube { 0%, 44% { opacity: 0; transform: translate(0, 40px) } 56%, 92% { opacity: 1; transform: none } 98%, 100% { opacity: 0; transform: none } }
@keyframes tuDibLleva {
  0%, 22% { opacity: 1; transform: translate(-${COL}px, -${HORA * 2}px) } 52%, 92% { opacity: 1; transform: none }
  97% { opacity: 0; transform: none } 98% { opacity: 0; transform: translate(-${COL}px, -${HORA * 2}px) } 100% { opacity: 1; transform: translate(-${COL}px, -${HORA * 2}px) }
}
@keyframes tuDibAgarra { 0% { opacity: 0; transform: translate(20px, 30px) } 12% { opacity: 1; transform: none } 17%, 54% { opacity: 1; transform: scale(0.9) } 58% { opacity: 1; transform: none } 68%, 100% { opacity: 0; transform: translate(16px, 20px) } }
@keyframes tuDibAgarraOnda { 0%, 13% { opacity: 0; transform: scale(0.3) } 16% { opacity: 0.7 } 25%, 100% { opacity: 0; transform: scale(1.5) } }
@keyframes tuDibEstaba { 0%, 22% { opacity: 0 } 28%, 92% { opacity: 1 } 97%, 100% { opacity: 0 } }
@keyframes tuDibSombra { 0%, 14% { opacity: 0 } 20%, 52% { opacity: 0.16 } 60%, 100% { opacity: 0 } }
@keyframes tuDibAntes { 0% { fill-opacity: 1 } 40% { fill-opacity: 0 } 98% { fill-opacity: 1 } }
@keyframes tuDibDespues { 0% { fill-opacity: 0 } 40% { fill-opacity: 1 } 98% { fill-opacity: 0 } }
@keyframes tuDibPregunta { 0%, 56% { opacity: 0; transform: translate(0, 6px) } 64%, 92% { opacity: 1; transform: none } 97%, 100% { opacity: 0; transform: none } }
@keyframes tuDibSeg { 0%, 29% { transform: none } 34%, 62% { transform: translate(58px, 0) } 67%, 95% { transform: translate(116px, 0) } 100% { transform: none } }
@keyframes tuDibV1 { 0%, 29% { opacity: 1 } 34%, 95% { opacity: 0 } 100% { opacity: 1 } }
@keyframes tuDibV2 { 0%, 29% { opacity: 0 } 34%, 62% { opacity: 1 } 67%, 100% { opacity: 0 } }
@keyframes tuDibV3 { 0%, 62% { opacity: 0 } 67%, 95% { opacity: 1 } 100% { opacity: 0 } }
`
