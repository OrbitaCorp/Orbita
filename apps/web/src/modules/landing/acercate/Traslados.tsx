// El recorrido visto desde arriba: el aeropuerto, la ruta y los destinos, con la van yendo y viniendo. Mide 320 × 196.
import type { Encuadre } from './camara'
import { DESTINOS, urge, type Destino } from './datos'
import { Aviso, Toca, type PropsDibujo } from './piezas'

const AN = 78, AL = 50
const RUTA = 'M66 78 C104 78 104 92 150 92 S196 96 226 108'
const DESVIO = 'M150 92 C168 92 168 84 168 74 M132 92 C120 100 146 118 144 132'
export const encuadresTraslados = {
    adentro: { x: -6, y: -8, w: 332, h: 212 } as Encuadre,
    detalle: (i: number): Encuadre => ({ x: DESTINOS[i].x - 7, y: DESTINOS[i].y - 9, w: AN + 14, h: AL + 18 }),
}

function Foto({ de }: { de: Destino['dibujo'] }) {
    if (de === 'hotel') return (
        <g><rect width={AN} height={AL} fill="#17336f" /><circle cx={62} cy={11} r={4.6} fill="#dbeafe" /><rect x={22} y={13} width={34} height={31} fill="#2f5fd0" stroke="#dbeafe" strokeWidth={0.8} />{[0, 1, 2].map(a => [0, 1, 2].map(b => <rect key={`${a}${b}`} x={26 + a * 10} y={17 + b * 8} width={5.6} height={4.6} fill={(a + b) % 3 ? '#fff' : '#14306f'} />))}<path d={`M0 44 h${AN}`} stroke="#93c5fd" strokeWidth={1} />{[10, 66].map(x => <g key={x}><path d={`M${x} 44 v-11`} stroke="#93c5fd" strokeWidth={1.3} /><path d={`M${x} 33 q-8 -4 -9 3 M${x} 33 q8 -4 9 3 M${x} 33 q-3 -8 -8 -6 M${x} 33 q3 -8 8 -6`} stroke="#bfdbfe" strokeWidth={1.3} fill="none" strokeLinecap="round" /></g>)}</g>
    )
    if (de === 'cataratas') return (
        <g><rect width={AN} height={AL} fill="#2563eb" />
            {/* La selva arriba, el paredón en herradura y el agua que cae */}
            {[2, 10, 19, 29, 50, 60, 69, 77].map((x, k) => <circle key={x} cx={x} cy={k > 2 && k < 5 ? 15 : 12} r={6.6} fill="#0f2256" />)}
            <path d="M0 14 H24 Q30 20 39 20 T54 14 H78 V50 H0 z" fill="#0f2256" />
            <path d="M4 14 H22 Q29 21 39 21 T56 14 H74 V44 Q62 40 54 45 H24 Q16 40 4 44 z" fill="#eff6ff" />
            <path className="ac-cae" d="M9 15 V42 M15 15 V41 M21 15 V43 M27 19 V45 M33 21 V45 M39 21.4 V45 M45 21 V45 M51 18 V45 M57 15 V43 M63 15 V41 M69 15 V42" stroke="#93c5fd" strokeWidth={0.6} strokeDasharray="15 3" strokeOpacity=".9" />
            <path d="M24 14 l3 12 -5 -4 z M55 14 l-3 11 5 -4 z" fill="#0f2256" />
            <rect y={43} width={AN} height={7} fill="#60a5fa" />{[6, 18, 30, 42, 54, 66, 76].map((x, k) => <circle key={x} cx={x} cy={44} r={k % 2 ? 6.4 : 4.6} fill="#fff" fillOpacity=".8" />)}</g>
    )
    return (
        <g><rect width={AN} height={AL} fill="#2563eb" /><circle cx={39} cy={27} r={11} fill="#fff" /><circle cx={39} cy={27} r={18} fill="#fff" fillOpacity=".18" /><path d="M0 27 q14 -8 26 -1 v24 h-26 z M78 25 q-16 -7 -27 2 v23 h27 z" fill="#0f2256" /><rect x={0} y={33} width={AN} height={17} fill="#1e40af" />{[36, 40, 44].map((y, i) => <path key={y} d={`M${31 - i * 3} ${y} h${16 + i * 6}`} stroke="#fff" strokeWidth={1} strokeLinecap="round" />)}<path d="M4 50 v-10 h20 v10 M4 44 h20 M10 40 v10 M17 40 v10" stroke="#dbeafe" strokeWidth={1} fill="none" /></g>
    )
}

export function Traslados(p: PropsDibujo) {
    return (
        <g>
            <rect width={320} height={196} rx={8} fill="#0a1839" stroke="#2f5fd0" strokeWidth={1} />
            {[[24, 128], [44, 150], [70, 120], [214, 40], [232, 26], [252, 48], [276, 34], [300, 60], [206, 156], [224, 172], [20, 172], [296, 176], [60, 178], [214, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 5 : 7} fill="#12295f" stroke="#2f5fd0" strokeWidth={0.6} />)}
            {/* El aeropuerto */}
            <g transform="translate(16 14)">
                <rect width={92} height={13} rx={2} fill="#17336f" stroke="#5b8def" strokeWidth={0.7} transform="rotate(8)" /><path d="M8 7.6 L84 18" stroke="#fff" strokeWidth={1.2} strokeDasharray="8 6" />
                <g className="ac-avion"><path d="M0 -9 q2 0 2 5 l10 7 v3 l-10 -3 v6 l3.4 2.6 v2 l-5.4 -1.4 -5.4 1.4 v-2 l3.4 -2.6 v-6 l-10 3 v-3 l10 -7 q0 -5 2 -5 z" fill="#fff" transform="translate(58 13) rotate(98)" /></g>
                <rect x={4} y={36} width={54} height={18} rx={3} fill="#2f5fd0" stroke="#dbeafe" strokeWidth={0.8} />{[0, 1, 2, 3, 4].map(k => <rect key={k} x={8 + k * 9.6} y={41} width={6} height={6} rx={1} fill="#dbeafe" />)}
                <text x={4} y={64} className="ac-num">Aeropuerto</text>
            </g>
            {/* La ruta */}
            <path d={`${RUTA} ${DESVIO}`} fill="none" stroke="#1e3a8a" strokeWidth={9} strokeLinecap="round" /><path d={`${RUTA} ${DESVIO}`} fill="none" stroke="#bfdbfe" strokeWidth={0.9} strokeDasharray="5 4" />
            <g className="ac-van" style={{ offsetPath: `path('${RUTA}')` }}><rect x={-9} y={-5} width={18} height={10} rx={2.6} fill="#fff" /><rect x={3} y={-3.8} width={3.4} height={7.6} rx={1} fill="#1d4ed8" /><path d="M-6 -3.8 h6 M-6 3.8 h6" stroke="#93c5fd" strokeWidth={1.2} /></g>
            <g aria-hidden={!p.abierto}>
                {(p.datos as Destino[]).map((d, i) => (
                    <Toca key={d.titulo} i={i} etiqueta={`${d.titulo}: ${d.estado}`} x={d.x} y={d.y} {...p}>
                        <clipPath id={`ac-foto-${i}`}><rect width={AN} height={AL} rx={4} /></clipPath>
                        <g clipPath={`url(#ac-foto-${i})`}><Foto de={d.dibujo} /></g>
                        <rect className="ac-borde" width={AN} height={AL} rx={4} fill="none" stroke="#93c5fd" strokeWidth={0.9} />
                        <text x={0} y={-3.4} className="ac-num">{d.corto}</text>
                        {urge(d) ? <Aviso x={AN - 8} y={8} r={4.4} /> : <g transform={`translate(${AN - 34} ${AL - 13})`}><rect width={31} height={10} rx={2} fill="#050a1c" fillOpacity=".86" /><text x={15.5} y={7} textAnchor="middle" className="ac-estado">{d.estado}</text></g>}
                    </Toca>
                ))}
            </g>
        </g>
    )
}
