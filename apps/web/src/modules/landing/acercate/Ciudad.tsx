// El planeta y la ciudad: el fondo de «Acercate». Se dibuja una sola vez (memo) y no cambia con el recorrido.
import { memo } from 'react'
import { LUGARES } from './datos'

/** Azar repetible: el servidor y el navegador tienen que dibujar la misma ciudad. */
function azar(semilla: number) { let s = semilla; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }
const f = (n: number) => Number(n.toFixed(1))

const CENTRO = { x: 600, y: 400 }
export const RADIO = 2600
const GIRO = -0.2
const girar = (x: number, y: number) => ({ x: CENTRO.x + x * Math.cos(GIRO) - y * Math.sin(GIRO), y: CENTRO.y + x * Math.sin(GIRO) + y * Math.cos(GIRO) })
// El río pasa entre el hotel y las canchas.
const rio = (x: number) => 470 + Math.sin(x / 210) * 60 - (x - 600) * 0.32

interface Casa { x: number; y: number; w: number; h: number; tono: number; luz: boolean }
const MANZANAS: { x: number; y: number; ver: number; casas: Casa[] }[] = []
{
    const r = azar(77)
    for (let i = -13; i <= 13; i++) {
        for (let j = -10; j <= 10; j++) {
            const x = i * 76, y = j * 60, c = girar(x + 32, y + 24)
            const lejos = Math.hypot((c.x - CENTRO.x) / 900, (c.y - CENTRO.y) / 560)
            const casas: Casa[] = []
            for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) casas.push({ x: f(4 + a * 20 + r() * 2), y: f(4 + b * 21 + r() * 2), w: f(12 + r() * 6), h: f(11 + r() * 7), tono: Math.floor(r() * 3), luz: r() > 0.72 })
            const enElRio = Math.abs(c.y - rio(c.x)) < 52
            const enUnLugar = Object.values(LUGARES).some(({ en }) => Math.hypot(c.x - en.x - 28, c.y - en.y - 20) < 78)
            if (lejos < 1.15 && !enElRio && !enUnLugar) MANZANAS.push({ x, y, ver: f(Math.min(1, (1.2 - lejos) * 2.2)), casas })
        }
    }
}
const TONOS = ['#122352', '#162961', '#0f1d47']
const PUNTOS = Array.from({ length: 420 }, (_, i) => {
    const y = 1 - (i / 419) * 2, radio = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)), x = Math.cos(a) * radio, z = Math.sin(a) * radio
    return { x: f(CENTRO.x + x * RADIO), y: f(CENTRO.y + y * RADIO), z, r: f(9 + z * 9) }
}).filter(p => p.z > 0.05 && Math.hypot(p.x - CENTRO.x, p.y - CENTRO.y) > 760)
const COSTA = Array.from({ length: 44 }, (_, i) => { const x = -420 + i * 48; return `${i ? 'L' : 'M'}${x} ${f(rio(x))}` }).join(' ')

export const Ciudad = memo(function Ciudad() {
    return (
        <>
            <defs>
                <radialGradient id="ac-planeta"><stop offset="0" stopColor="#081330" /><stop offset=".55" stopColor="#0a1c4d" /><stop offset=".9" stopColor="#17409f" /><stop offset="1" stopColor="#3b82f6" /></radialGradient>
                <radialGradient id="ac-halo"><stop offset=".82" stopColor="#3b82f6" stopOpacity=".42" /><stop offset="1" stopColor="#3b82f6" stopOpacity="0" /></radialGradient>
                <radialGradient id="ac-brillo"><stop offset="0" stopColor="#93c5fd" stopOpacity=".5" /><stop offset="1" stopColor="#3b82f6" stopOpacity="0" /></radialGradient>
            </defs>
            <g className="ac-planeta">
                <circle cx={CENTRO.x} cy={CENTRO.y} r={RADIO * 1.2} fill="url(#ac-halo)" />
                <circle cx={CENTRO.x} cy={CENTRO.y} r={RADIO} fill="url(#ac-planeta)" />
                {PUNTOS.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#bfdbfe" opacity={f(0.15 + p.z * 0.45)} />)}
                <g className="ac-orbita">
                    <ellipse cx={CENTRO.x} cy={CENTRO.y} rx={3560} ry={1120} fill="none" stroke="#93c5fd" strokeOpacity=".55" strokeWidth={14} transform={`rotate(-16 ${CENTRO.x} ${CENTRO.y})`} />
                    <circle cx={3930} cy={-240} r={120} fill="#bfdbfe" />
                </g>
                <circle cx={CENTRO.x} cy={CENTRO.y} r={900} fill="url(#ac-brillo)" className="ac-brillo" />
            </g>
            <g className="ac-mapa">
                <path d={COSTA} fill="none" stroke="#123a8f" strokeWidth={64} strokeLinecap="round" />
                <path d={COSTA} fill="none" stroke="#1d4ed8" strokeOpacity=".5" strokeWidth={48} strokeLinecap="round" />
                {[-260, 40, 330].map(d => <path key={d} d={COSTA} fill="none" stroke="#93c5fd" strokeOpacity=".4" strokeWidth={1.4} strokeDasharray="26 90" strokeDashoffset={d} transform={`translate(0 ${d / 26})`} />)}
                <g transform={`translate(${CENTRO.x} ${CENTRO.y}) rotate(${f(GIRO * 180 / Math.PI)})`}>
                    {MANZANAS.map(m => (
                        <g key={`${m.x},${m.y}`} transform={`translate(${m.x} ${m.y})`} opacity={m.ver}>
                            <rect width={64} height={48} rx={4} fill="#0b1738" />
                            {m.casas.map((c, i) => <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} rx={1.5} fill={c.luz ? '#2f5fd0' : TONOS[c.tono]} />)}
                        </g>
                    ))}
                </g>
            </g>
        </>
    )
})
