// El complejo de canchas visto desde arriba, con las luces prendidas. Mide 300 × 190 en sus propias unidades.
import type { KeyboardEvent } from 'react'
import { CANCHAS, type Cancha } from './datos'
import type { Encuadre } from './camara'

export const ENCUADRES_CANCHAS = {
    adentro: { x: -6, y: -6, w: 312, h: 202 } as Encuadre,
    detalle: (i: number): Encuadre => { const c = CANCHAS[i]; const m = c.tipo === 'futbol' ? 12 : 9; return { x: c.x - m, y: c.y - m - 6, w: c.w + 2 * m, h: c.h + 2 * m + 6 } },
}
const PISO = { futbol: '#143a94', padel: '#1d4ed8', tenis: '#1e3a8a' }
// Dónde arranca cada jugador, en fracciones de la cancha, y qué recorrido hace.
const EQUIPO = [[0.12, 0.5], [0.3, 0.24], [0.34, 0.72], [0.52, 0.42], [0.62, 0.66], [0.88, 0.5], [0.7, 0.24], [0.66, 0.84], [0.46, 0.58], [0.4, 0.4]]

function Lineas({ c: { tipo, w, h } }: { c: Cancha }) {
    const raya = { fill: 'none', stroke: '#dbeafe', strokeWidth: 0.7 }
    if (tipo === 'futbol') return (
        <g {...raya}>
            {[0, 1, 2, 3, 4, 5].map(k => <rect key={k} x={k * w / 6} y={0} width={w / 12} height={h} fill="#fff" fillOpacity=".035" stroke="none" />)}
            <rect x={3} y={3} width={w - 6} height={h - 6} /><path d={`M${w / 2} 3 v${h - 6}`} /><circle cx={w / 2} cy={h / 2} r={9} /><circle cx={w / 2} cy={h / 2} r={0.9} fill="#dbeafe" />
            <path d={`M3 ${h / 2 - 15} a15 15 0 0 1 0 30 M${w - 3} ${h / 2 - 15} a15 15 0 0 0 0 30`} />
            <path d={`M3 ${h / 2 - 6} h-3.4 v12 h3.4 M${w - 3} ${h / 2 - 6} h3.4 v12 h-3.4`} strokeWidth={1} />
        </g>
    )
    if (tipo === 'padel') return (
        <g {...raya}>
            <rect x={0} y={0} width={w} height={h} strokeWidth={1.6} stroke="#bfdbfe" /><path d={`M${w * 0.18} 0 v${h} M${w * 0.82} 0 v${h} M${w * 0.18} ${h / 2} H${w * 0.82}`} />
            <path d={`M${w / 2} -1.5 v${h + 3}`} strokeWidth={1.4} stroke="#fff" />{[0.09, 0.91].map(k => <path key={k} d={`M${w * k} 0 v2.6 M${w * k} ${h} v-2.6`} strokeWidth={1.4} />)}
        </g>
    )
    return (
        <g {...raya}>
            <rect x={8} y={5} width={w - 16} height={h - 10} /><path d={`M8 ${5 + (h - 10) * 0.14} H${w - 8} M8 ${h - 5 - (h - 10) * 0.14} H${w - 8} M${w * 0.29} ${5 + (h - 10) * 0.14} V${h - 5 - (h - 10) * 0.14} M${w * 0.71} ${5 + (h - 10) * 0.14} V${h - 5 - (h - 10) * 0.14} M${w * 0.29} ${h / 2} H${w * 0.71}`} />
            <path d={`M${w / 2} 2 v${h - 4}`} strokeWidth={1.4} stroke="#fff" />
        </g>
    )
}

function Pista({ c, i, alTocar, mira, abierto }: { c: Cancha; i: number; alTocar: (i: number) => void; mira: boolean; abierto: boolean }) {
    const conTecla = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alTocar(i) } }
    const jugadores = c.tipo === 'futbol' ? EQUIPO : [[0.22, 0.3], [0.3, 0.74], [0.72, 0.28], [0.8, 0.7]]
    return (
        <g className="ac-toca" data-mira={mira} role="button" tabIndex={abierto ? 0 : -1} aria-label={`${c.titulo}: ${c.ahora}`} onClick={() => alTocar(i)} onKeyDown={conTecla} transform={`translate(${c.x} ${c.y})`}>
            <rect x={-5} y={-5} width={c.w + 10} height={c.h + 10} rx={3} fill="#0d2050" />
            <rect className="ac-borde" width={c.w} height={c.h} rx={1.5} fill={PISO[c.tipo]} stroke="#5b8def" strokeWidth={0.6} />
            <Lineas c={c} />
            {c.jugando && jugadores.map(([a, b], k) => <circle key={k} className="ac-juega" style={{ animationDelay: `${-k * 0.7}s`, animationDuration: `${3.4 + (k % 4) * 0.6}s`, ['--dx' as string]: `${(k % 2 ? 1 : -1) * c.w * 0.07}px`, ['--dy' as string]: `${(k % 3 - 1) * c.h * 0.12}px` }} cx={a * c.w} cy={b * c.h} r={c.tipo === 'futbol' ? 2.1 : 1.7} fill={k % 2 ? '#fff' : '#7fb0ff'} stroke="#0b1738" strokeWidth={0.4} />)}
            {c.jugando && <circle className="ac-pelota" cx={c.w * 0.5} cy={c.h * 0.5} r={0.95} fill="#fff" style={{ ['--dx' as string]: `${c.w * 0.26}px`, ['--dy' as string]: `${c.h * 0.16}px` }} />}
            {c.techada && <g stroke="#93c5fd" strokeOpacity=".4" strokeWidth={0.6}><rect x={-4} y={-4} width={c.w + 8} height={c.h + 8} rx={2} fill="#93c5fd" fillOpacity=".07" />{[1, 2, 3, 4, 5].map(k => <path key={k} d={`M${k * c.w / 6} -4 v${c.h + 8}`} />)}</g>}
            {/* Las torres de luz */}
            {[[-4, -4], [c.w + 4, -4], [-4, c.h + 4], [c.w + 4, c.h + 4]].map(([x, y]) => <g key={`${x},${y}`}>{c.jugando && <circle cx={x} cy={y} r={15} fill="url(#ac-foco)" />}<circle cx={x} cy={y} r={1.5} fill={c.jugando ? '#fff' : '#3b5fae'} /></g>)}
            <text x={0} y={-7.4} className="ac-num">{c.corto}</text>
        </g>
    )
}

export function Canchas({ alTocar, cual, abierto }: { alTocar: (i: number) => void; cual: number | null; abierto: boolean }) {
    return (
        <g>
            <defs><radialGradient id="ac-foco"><stop offset="0" stopColor="#dbeafe" stopOpacity=".5" /><stop offset="1" stopColor="#93c5fd" stopOpacity="0" /></radialGradient></defs>
            <rect width={300} height={190} rx={6} fill="#0a1839" stroke="#2f5fd0" strokeWidth={1} />
            <path d="M150 0 v104 M0 106 h300 M212 106 v84" stroke="#16306f" strokeWidth={7} />
            {[[150, 14], [150, 40], [150, 66], [103, 150], [103, 174], [22, 180], [60, 180], [190, 181]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={4} fill="#12295f" stroke="#2f5fd0" strokeWidth={0.6} />)}
            {/* El buffet y el estacionamiento */}
            <g transform="translate(224 116)"><rect width={64} height={26} rx={2} fill="#17336f" stroke="#5b8def" strokeWidth={0.7} /><path d="M0 9 h64 M0 17 h64" stroke="#5b8def" strokeOpacity=".4" strokeWidth={0.6} /><text x={32} y={16} textAnchor="middle" className="ac-num">Buffet</text></g>
            <g transform="translate(224 152)" stroke="#5b8def" strokeWidth={0.6}>{[0, 1, 2, 3, 4, 5].map(k => <g key={k} transform={`translate(${k * 11} 0)`}><path d="M0 0 v24" />{k % 3 !== 2 && k < 5 && <rect x={2.4} y={4} width={6.2} height={14} rx={2} fill={k % 2 ? '#2f5fd0' : '#bfdbfe'} stroke="none" />}</g>)}</g>
            <g aria-hidden={!abierto} pointerEvents={abierto ? undefined : 'none'}>{CANCHAS.map((c, i) => <Pista key={c.corto} c={c} i={i} alTocar={alTocar} mira={cual === i} abierto={abierto} />)}</g>
        </g>
    )
}
