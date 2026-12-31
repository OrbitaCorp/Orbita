// La vidriera de Nébula Moda: seis productos con su precio. Mide 270 × 170.
import type { Encuadre } from './camara'
import { LUGARES, urge, type Prenda, type Producto } from './datos'
import { Aviso, Local, Toca, type PropsDibujo } from './piezas'

const AN = 82, AL = 72
const lugarDe = (i: number) => ({ x: 9 + (i % 3) * (AN + 3), y: 13 + Math.floor(i / 3) * (AL + 4) })
export const encuadresTienda = {
    adentro: { x: -10, y: -34, w: 290, h: 212 } as Encuadre,
    detalle: (i: number): Encuadre => { const { x, y } = lugarDe(i); return { x: x - 6, y: y - 6, w: AN + 12, h: AL + 12 } },
}

// Cada prenda, centrada en (0, 0) y de unos 44 de alto.
function Dibujo({ de }: { de: Prenda }) {
    const tela = { fill: '#5b8def', stroke: '#dbeafe', strokeWidth: 0.9, strokeLinejoin: 'round' as const }
    const costura = { fill: 'none', stroke: '#dbeafe', strokeWidth: 0.7, strokeOpacity: 0.8 }
    if (de === 'remera') return <g><path {...tela} fill="#fff" stroke="#93c5fd" d="M-8 -20 L-24 -12 L-18 1 L-12 -2 V22 H12 V-2 L18 1 L24 -12 L8 -20 Q0 -12 -8 -20 z" /><circle r={4.4} cy={2} fill="none" stroke="#3b82f6" strokeWidth={1} /><circle r={1.7} cy={2} fill="#3b82f6" /></g>
    if (de === 'pantalon') return <g><path {...tela} fill="#2563eb" d="M-13 -22 H13 L17 22 H4 L0 -4 L-4 22 H-17 z" /><path {...costura} d="M-13.5 -16.6 H13.5 M0 -16.6 V-4 M-15 4 h7 v8 h-8 M15 4 h-7 v8 h8" /></g>
    if (de === 'vestido') return <g><path {...tela} d="M-8 -22 L-6 -22 Q0 -13 6 -22 L8 -22 L9 -6 L21 22 Q0 27 -21 22 L-9 -6 z" /><path {...costura} d="M-9 -6 H9" />{[[-7, 6], [2, 2], [8, 11], [-12, 17], [-1, 14], [13, 19]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={1.6} fill="#fff" />)}</g>
    if (de === 'campera') return <g><path {...tela} fill="#1d4ed8" d="M-9 -21 L-20 -15 L-27 14 L-18 17 L-14 0 V22 H14 V0 L18 17 L27 14 L20 -15 L9 -21 L0 -14 z" /><path {...costura} d="M0 -14 V22 M-14 -5 H-4 V3 H-14 M14 -5 H4 V3 H14 M-14 17 H14" />{[-6, 2, 10].map(y => <circle key={y} cx={2} cy={y} r={0.9} fill="#fff" />)}</g>
    if (de === 'zapatilla') return <g><path {...tela} fill="#fff" stroke="#93c5fd" d="M-24 -10 Q-22 -4 -14 -6 L-4 -12 Q2 -2 14 2 Q24 4 24 12 H-24 z" /><path d="M-25 12 H25 V16 Q25 18 22 18 H-22 Q-25 18 -25 15 z" fill="#3b82f6" /><path {...costura} stroke="#3b82f6" d="M-3 -9 l-6 5 M1 -5 l-6 5 M6 -1 l-6 5" strokeWidth={1.2} /></g>
    return <g><path {...tela} d="M-20 8 Q-21 -15 0 -16 Q19 -15 19 8 z" /><path d="M17 3 Q32 5 34 12 Q20 11 -20 9 V6 z" fill="#1d4ed8" stroke="#dbeafe" strokeWidth={0.9} /><circle cy={-16.4} r={1.8} fill="#fff" /><path {...costura} d="M0 -15 Q-6 -4 -6 7" /></g>
}

export function Tienda(p: PropsDibujo) {
    return (
        <Local w={270} h={170} piso={160} nombre={LUGARES.tienda.cartel}>
            <g aria-hidden={!p.abierto}>
                {(p.datos as Producto[]).map((x, i) => {
                    const l = lugarDe(i), colgada = x.prenda !== 'zapatilla' && x.prenda !== 'gorra'
                    return (
                        <Toca key={x.titulo} i={i} etiqueta={`${x.titulo}, ${x.precio}: ${x.ahora}`} x={l.x} y={l.y} {...p}>
                            <rect className="ac-borde" width={AN} height={AL} rx={2} fill="#14306f" stroke="#5b8def" strokeWidth={0.7} />
                            <ellipse cx={AN / 2} cy={30} rx={34} ry={30} fill="url(#ac-luz)" />
                            {colgada ? <path d={`M6 5 H${AN - 6} M${AN / 2} 5 v3 l-9 5 M${AN / 2} 8 l9 5`} stroke="#bfdbfe" strokeWidth={0.9} fill="none" /> : <path d={`M14 54 h${AN - 28}`} stroke="#93c5fd" strokeWidth={1.6} strokeLinecap="round" />}
                            <g transform={`translate(${AN / 2} ${colgada ? 33 : 36})`}><Dibujo de={x.prenda} /></g>
                            <rect x={0.4} y={AL - 13} width={AN - 0.8} height={12.6} fill="#050a1c" fillOpacity=".8" />
                            <text x={5} y={AL - 4.6} className="ac-num">{x.precio}</text>
                            {x.estado && <text x={AN - 5} y={AL - 4.6} textAnchor="end" className="ac-estado">{x.estado}</text>}
                            {urge(x) && <Aviso x={AN - 8} y={12} r={4.4} />}
                        </Toca>
                    )
                })}
            </g>
        </Local>
    )
}
