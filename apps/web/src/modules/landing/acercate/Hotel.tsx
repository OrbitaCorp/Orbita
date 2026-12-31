// La posada: de frente, con las ventanas prendidas donde hay gente; y abierta como una casa de muñecas, con lo que pasa en cada
// habitación. Mide 240 × 170 en sus propias unidades.
import { HABITACIONES, LUGARES, urge, type EstadoHab, type Habitacion } from './datos'
import type { Encuadre } from './camara'
import { Aviso, Letrero, Persona, Toca, type PropsDibujo } from './piezas'

const COL = 57, PISO = 50, AN = 53, AL = 46
const lugarDe = (h: { col: number; piso: number }) => ({ x: 8 + h.col * COL, y: 12 + h.piso * PISO })
/** Qué mira la cámara, en las unidades del hotel. */
export const encuadresHotel = {
    frente: { x: -46, y: -52, w: 332, h: 244 } as Encuadre,
    adentro: { x: -8, y: -36, w: 256, h: 212 } as Encuadre,
    detalle: (i: number): Encuadre => { const { x, y } = lugarDe(HABITACIONES[i]); return { x: x - 7, y: y - 7, w: AN + 14, h: AL + 14 } },
}

const FONDO: Record<EstadoHab, string> = { ocupada: '#17336f', llega: '#1d4ed8', seva: '#1e40af', limpiar: '#0f2352', libre: '#071130' }

function Cuarto({ h, i, ...p }: PropsDibujo & { h: Habitacion; i: number }) {
    const { x, y } = lugarDe(h)
    const prendida = h.como === 'ocupada' || h.como === 'llega' || h.como === 'seva'
    return (
        <Toca i={i} etiqueta={`${h.titulo}: ${h.estado.toLowerCase()}`} x={x} y={y} {...p}>
            <rect className="ac-borde" width={AN} height={AL} rx={1.5} fill={FONDO[h.como]} stroke={h.como === 'libre' ? '#3b5fae' : '#5b8def'} strokeWidth={0.6} strokeDasharray={h.como === 'libre' ? '2.4 1.8' : undefined} />
            {/* La ventana, con la noche afuera */}
            <rect x={35} y={8} width={12} height={14} rx={0.8} fill="#050a1c" stroke="#7fa8f5" strokeWidth={0.7} /><path d="M41 8 v14 M35 15 h12" stroke="#7fa8f5" strokeWidth={0.5} />
            {/* El velador */}
            {prendida && <circle cx={31} cy={25} r={10} fill="url(#ac-luz)" />}
            <path d="M31 28 v9 M29 37 h4" stroke="#93c5fd" strokeWidth={0.7} /><path d="M28.6 28 l1.2 -4.4 h2.4 l1.2 4.4 z" fill={prendida ? '#e0edff' : '#2b4687'} />
            {/* La cama */}
            <g transform="translate(5 0)">
                <path d="M0 27 v13 M22 34 v6" stroke="#93c5fd" strokeWidth={1.1} strokeLinecap="round" />
                <rect x={0} y={33} width={22} height={4.6} rx={1} fill="#bfdbfe" opacity={h.como === 'libre' ? 0.55 : 1} />
                <rect x={1} y={30} width={6} height={3.4} rx={1.4} fill="#fff" opacity={h.como === 'libre' ? 0.6 : 1} />
                {h.como === 'limpiar' ? <path d="M8 33 q3 -5 6 -1.5 t8 1.5 v3 h-14 z" fill="#5b8def" /> : <rect x={8} y={31.6} width={14} height={5.4} rx={1.2} fill={h.como === 'libre' ? '#28458c' : '#3b82f6'} />}
                {h.como === 'ocupada' && <><circle cx={5} cy={29.4} r={2.5} fill="#fff" /><path d="M8 33 q6 -5.4 13 -1.2 v2.4 h-13 z" fill="#3b82f6" /></>}
            </g>
            {h.como === 'llega' && <Persona x={39} y={40} valija />}
            {h.como === 'seva' && <Persona x={39} y={40} valija />}
            {h.como === 'limpiar' && <g stroke="#bfdbfe" strokeLinecap="round" fill="none"><path d="M41 20 L37 36" strokeWidth={0.9} /><path d="M34.6 36 h5 l1 4 h-7 z" fill="#bfdbfe" stroke="none" /></g>}
            <path d={`M0 40 h${AN}`} stroke="#5b8def" strokeWidth={0.5} />
            <text x={3.4} y={8.6} className="ac-num">{h.numero}</text>
            <text x={3.4} y={15} className="ac-estado">{h.estado}</text>
            {urge(h) && <Aviso x={30} y={6.4} />}
        </Toca>
    )
}

export function Hotel(p: PropsDibujo) {
    const { abierto } = p, habitaciones = p.datos as Habitacion[]
    return (
        <g>
            {/* El terreno */}
            <path d="M-300 164 h840" stroke="#5b8def" strokeWidth={1} />
            {[-30, -14, 258, 276].map((x, i) => <g key={x} transform={`translate(${x} 164)`}><path d="M0 0 v-18" stroke="#5b8def" strokeWidth={1.4} /><circle cy={-28} r={i % 2 ? 13 : 10} fill="#12295f" stroke="#2f5fd0" strokeWidth={0.8} /></g>)}
            <rect x={3} y={6} width={234} height={158} rx={2} fill="#050b20" stroke="#93c5fd" strokeWidth={1.4} />
            <g aria-hidden={!abierto}>
                {habitaciones.map((h, i) => <Cuarto key={h.numero} h={h} i={i} {...p} />)}
                {/* La recepción */}
                <g transform={`translate(8 ${12 + 2 * PISO})`}>
                    <rect width={AN + COL} height={AL} rx={1.5} fill="#132c66" stroke="#5b8def" strokeWidth={0.6} />
                    <circle cx={42} cy={16} r={16} fill="url(#ac-luz)" /><path d="M42 0 v8 M38 11 l1.6 -3 h4.8 l1.6 3 z" stroke="#93c5fd" strokeWidth={0.7} fill="#e0edff" />
                    <Persona x={36} y={34} /><rect x={24} y={26} width={30} height={14} rx={1.4} fill="#3b82f6" /><rect x={22} y={24.6} width={34} height={2.4} rx={1} fill="#bfdbfe" />
                    <g transform="translate(62 9)">{[0, 1, 2, 3, 4, 5, 6, 7].map(k => <g key={k} transform={`translate(${(k % 4) * 5.4} ${Math.floor(k / 4) * 8})`}><circle r={1} fill="none" stroke="#93c5fd" strokeWidth={0.5} />{k % 3 !== 1 && <path d="M0 1 v3.6 h1.2" stroke="#e0edff" strokeWidth={0.7} fill="none" />}</g>)}</g>
                    <rect x={90} y={12} width={15} height={28} fill="#050a1c" stroke="#7fa8f5" strokeWidth={0.8} /><circle cx={102} cy={27} r={0.8} fill="#bfdbfe" />
                    <path d={`M0 40 h${AN + COL}`} stroke="#5b8def" strokeWidth={0.5} /><text x={3.4} y={8.6} className="ac-num">Recepción</text>
                </g>
            </g>
            {/* La pared de adelante: se va cuando se entra */}
            <g className="ac-fachada" data-abierto={abierto}>
                <rect x={3} y={6} width={234} height={158} rx={2} fill="url(#ac-pared)" stroke="#93c5fd" strokeWidth={1.4} />
                <path d="M3 58 h234 M3 108 h234" stroke="#5b8def" strokeOpacity=".5" strokeWidth={0.8} />
                {habitaciones.map(h => {
                    const { x, y } = lugarDe(h), luz = h.como === 'ocupada' || h.como === 'llega' || h.como === 'seva'
                    return <g key={h.numero} transform={`translate(${x + 13} ${y + 9})`}><rect width={27} height={25} rx={1} fill={luz ? '#cfe2ff' : '#071130'} stroke="#7fa8f5" strokeWidth={0.8} /><path d="M13.5 0 v25" stroke="#7fa8f5" strokeWidth={0.7} />{luz && <path d="M0 0 h6 q1 14 -6 20 z M27 0 h-6 q-1 14 6 20 z" fill="#7fb0ff" />}<path d="M-3 27 h33" stroke="#93c5fd" strokeWidth={1} /></g>
                })}
                <rect x={42} y={122} width={34} height={42} fill="#cfe2ff" stroke="#93c5fd" strokeWidth={1} /><path d="M59 122 v42" stroke="#1e40af" strokeWidth={1} /><path d="M34 120 h50 l-5 -8 h-40 z" fill="#3b82f6" />
            </g>
            <Letrero ancho={240}>{LUGARES.hotel.cartel}</Letrero>
        </g>
    )
}
