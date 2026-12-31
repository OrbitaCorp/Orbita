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
// El río parte la ciudad en dos; ningún negocio queda encima (se mira con cada `en` de datos.ts).
const rio = (x: number) => 470 + Math.sin(x / 210) * 60 - (x - 600) * 0.32

// Todas las casas de un mismo tono van en un solo trazo. Sueltas eran más de mil piezas, y en un celular lento el viaje de la
// cámara se trababa.
const caja = (x: number, y: number, w: number, h: number) => {
    const [a, b, c, d] = [girar(x, y), girar(x + w, y), girar(x + w, y + h), girar(x, y + h)]
    return `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}L${f(c.x)} ${f(c.y)}L${f(d.x)} ${f(d.y)}z`
}
const COLORES = { suelo: '#0b1738', casa0: '#122352', casa1: '#162961', casa2: '#0f1d47', luz: '#2f5fd0' }
type Color = keyof typeof COLORES
/** Tres anillos: el centro, lo de alrededor y el borde, que se va apagando. */
const ANILLOS: { ver: number; trazos: Record<Color, string> }[] = [1, 0.6, 0.25].map(ver => ({ ver, trazos: { suelo: '', casa0: '', casa1: '', casa2: '', luz: '' } }))
{
    const r = azar(77)
    for (let i = -13; i <= 13; i++) {
        for (let j = -10; j <= 10; j++) {
            const x = i * 76, y = j * 60, c = girar(x + 32, y + 24)
            const lejos = Math.hypot((c.x - CENTRO.x) / 900, (c.y - CENTRO.y) / 560)
            const enElRio = Math.abs(c.y - rio(c.x)) < 52
            const enUnLugar = Object.values(LUGARES).some(({ en }) => Math.hypot(c.x - en.x - en.w * en.escala / 2, c.y - en.y - en.h * en.escala / 2) < 40 + en.w * en.escala * 0.62)
            const { trazos } = ANILLOS[lejos < 0.75 ? 0 : lejos < 0.95 ? 1 : 2]
            const va = lejos < 1.15 && !enElRio && !enUnLugar
            if (va) trazos.suelo += caja(x, y, 64, 48)
            for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
                const px = x + 4 + a * 20 + r() * 2, py = y + 4 + b * 21 + r() * 2, w = 12 + r() * 6, h = 11 + r() * 7, tono = Math.floor(r() * 3), prendida = r() > 0.72
                if (va) trazos[prendida ? 'luz' : (`casa${tono}` as Color)] += caja(px, py, w, h)
            }
        }
    }
}
// Los puntos del planeta, también juntos: los de adelante y los del borde.
const PUNTOS = ['', '', '']
for (let i = 0; i < 420; i++) {
    const y = 1 - (i / 419) * 2, radio = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)), z = Math.sin(a) * radio
    const x = CENTRO.x + Math.cos(a) * radio * RADIO, py = CENTRO.y + y * RADIO, t = f(9 + z * 9)
    if (z > 0.05 && Math.hypot(x - CENTRO.x, py - CENTRO.y) > 760) PUNTOS[Math.min(2, Math.floor(z * 3))] += `M${f(x - t)} ${f(py)}a${t} ${t} 0 1 0 ${2 * t} 0a${t} ${t} 0 1 0 ${-2 * t} 0`
}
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
                {PUNTOS.map((d, i) => <path key={i} d={d} fill="#bfdbfe" fillOpacity={0.22 + i * 0.15} />)}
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
                {ANILLOS.map(({ ver, trazos }) => (Object.keys(COLORES) as Color[]).map(c => <path key={`${ver}${c}`} d={trazos[c]} fill={COLORES[c]} fillOpacity={ver} />))}
            </g>
        </>
    )
})
