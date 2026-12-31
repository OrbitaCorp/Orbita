// La clase de las 19 en Box Norte: diez lugares en dos filas, frente al espejo. Quien ya vino entrena; quien falta y los lugares
// libres se ven en línea de puntos. Mide 280 × 170.
import type { Encuadre } from './camara'
import { CLASE, LUGARES } from './datos'
import { Local, Persona, Toca, type PropsDibujo } from './piezas'

const lugarDe = (i: number) => (i < 5 ? { x: 36 + i * 50, y: 104, e: 1.25 } : { x: 30 + (i - 5) * 55, y: 153, e: 1.6 })
export const encuadresGimnasio = {
    adentro: { x: -10, y: -34, w: 300, h: 212 } as Encuadre,
    detalle: (i: number): Encuadre => { const { x, y, e } = lugarDe(i); return { x: x - 28, y: y - 26 * e - 8, w: 56, h: 26 * e + 22 } },
}

export function Gimnasio(p: PropsDibujo) {
    return (
        <Local w={280} h={170} piso={78} nombre={LUGARES.gimnasio.cartel}>
            {/* El espejo, la barra con discos y el reloj */}
            {[0, 1, 2].map(k => <g key={k} transform={`translate(${62 + k * 54} 16)`}><rect width={50} height={52} rx={1} fill="#17336f" stroke="#5b8def" strokeWidth={0.6} /><path d="M6 46 L30 6 M16 48 L42 6" stroke="#93c5fd" strokeOpacity=".25" strokeWidth={2.4} /></g>)}
            <g stroke="#93c5fd" strokeWidth={1.2} fill="none"><path d="M16 78 V30 M48 78 V30 M12 40 H52" /></g>
            {[13, 51].map(x => <g key={x}><rect x={x - 2} y={29} width={4} height={22} rx={1.4} fill="#3b82f6" /><rect x={x < 30 ? x - 5 : x + 2} y={32} width={3} height={16} rx={1.2} fill="#bfdbfe" /></g>)}
            <circle cx={246} cy={30} r={10} fill="#050a1c" stroke="#93c5fd" strokeWidth={1} /><path d="M246 30 v-6 M246 30 l-4.6 3.4" stroke="#fff" strokeWidth={1} strokeLinecap="round" />
            {[0, 1, 2].map(k => <g key={k} transform={`translate(${234 + k * 13} 76)`} fill="#3b82f6"><circle cy={-4} r={4} /><path d="M-2.4 -7 a2.4 3 0 0 1 4.8 0" fill="none" stroke="#bfdbfe" strokeWidth={1.1} /></g>)}
            <g aria-hidden={!p.abierto}>
                {CLASE.map((a, i) => {
                    const { x, y, e } = lugarDe(i), falta = a.libre || !a.vino
                    return (
                        <Toca key={i} i={i} etiqueta={`${a.titulo}: ${(a.pendiente ?? a.ahora).toLowerCase()}`} x={x} y={y} {...p}>
                            <rect className="ac-borde" x={-16 * e} y={-23 * e} width={32 * e} height={23 * e + 13} rx={3} fill="#fff" fillOpacity={0} stroke="#fff" strokeOpacity={0} strokeWidth={0.8} />
                            <rect x={-13 * e} y={-3.2} width={26 * e} height={6.4} rx={3.2} fill={a.libre ? 'none' : a.avisa ? '#3b82f6' : '#1e40af'} stroke={a.libre ? '#7fa8f5' : 'none'} strokeWidth={0.7} strokeDasharray="2.4 1.8" />
                            {falta
                                ? <g fill="none" stroke={a.libre ? '#7fa8f5' : '#bfdbfe'} strokeWidth={0.7} strokeDasharray="1.8 1.3"><circle cy={-16.6 * e} r={2.7 * e} /><path d={`M${-4 * e} ${-12.8 * e} h${8 * e} v${6 * e} h${-2 * e} v${6.4 * e} h${-4 * e} v${-6.4 * e} h${-2 * e} z`} /></g>
                                : <g className="ac-entrena" style={{ animationDelay: `${-i * 0.31}s` }}><Persona x={0} y={0} escala={e} /><path d={`M${-8 * e} ${-9.4 * e} h${16 * e}`} stroke="#93c5fd" strokeWidth={1.1} strokeLinecap="round" />{[-8, 8].map(k => <circle key={k} cx={k * e} cy={-9.4 * e} r={2.1 * e} fill="#3b82f6" stroke="#bfdbfe" strokeWidth={0.5} />)}</g>}
                            {a.avisa && <g transform={`translate(${6.4 * e} ${-20 * e})`}><circle r={3.4} fill="#fff" /><path d="M0 -1.8 v2 M0 1.5 v.1" stroke="#1d4ed8" strokeWidth={1} strokeLinecap="round" /></g>}
                            <text y={10} textAnchor="middle" className="ac-estado">{a.nombre}</text>
                        </Toca>
                    )
                })}
            </g>
        </Local>
    )
}
