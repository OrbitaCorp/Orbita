// Estudio Norte: tres sillones contra el espejo y el banco de espera. Mide 280 × 170.
import type { Encuadre } from './camara'
import { LUGARES, urge, type Sillon as DatosSillon } from './datos'
import { Aviso, Local, Persona, Toca, type PropsDibujo } from './piezas'

const AN = 64
const lugarDe = (i: number) => ({ x: 9 + i * (AN + 2.6), y: 14 })
export const encuadresPeluqueria = {
    adentro: { x: -10, y: -34, w: 300, h: 212 } as Encuadre,
    detalle: (i: number): Encuadre => ({ x: lugarDe(i).x - 6, y: 10, w: AN + 12, h: 160 }),
}

function Sillon({ ocupado }: { ocupado: boolean }) {
    return (
        <g transform="translate(26 132)">
            <path d="M0 -12 v12 M-9 0 h18" stroke="#93c5fd" strokeWidth={2} strokeLinecap="round" />
            <rect x={-13} y={-50} width={26} height={30} rx={5} fill="#1e40af" stroke="#5b8def" strokeWidth={0.8} />
            <rect x={-6} y={-58} width={12} height={8} rx={3} fill="#1e40af" stroke="#5b8def" strokeWidth={0.8} />
            <rect x={-15} y={-23} width={30} height={9} rx={3} fill="#2f5fd0" />
            <path d="M-17 -34 v10 M17 -34 v10" stroke="#93c5fd" strokeWidth={2.4} strokeLinecap="round" />
            {ocupado && (
                <g>
                    <circle cx={0} cy={-54} r={6.4} fill="#fff" /><path d="M-6.4 -55 a6.4 6.4 0 0 1 12.8 0 q-3 -3.4 -6.4 -3.2 t-6.4 3.2 z" fill="#5b8def" />
                    <path d="M-4 -47.4 h8 q9 4 11 27 q-15 5 -30 0 q2 -23 11 -27 z" fill="#dbeafe" />
                    {/* Los pelitos que caen */}
                    {[[-7, -36], [4, -31], [9, -26], [-2, -27]].map(([x, y]) => <path key={x} d={`M${x} ${y} l1.8 1`} stroke="#5b8def" strokeWidth={0.7} strokeLinecap="round" />)}
                </g>
            )}
        </g>
    )
}

export function Peluqueria(p: PropsDibujo) {
    return (
        <Local w={280} h={170} piso={126} nombre={LUGARES.peluqueria.cartel}>
            <g aria-hidden={!p.abierto}>
                {(p.datos as DatosSillon[]).map((s, i) => {
                    const { x, y } = lugarDe(i)
                    return (
                        <Toca key={s.con} i={i} etiqueta={`${s.titulo}: ${s.ahora}`} x={x} y={y} {...p}>
                            <rect className="ac-borde" width={AN} height={145} rx={3} fill="#fff" fillOpacity={0} stroke="#fff" strokeOpacity={0} strokeWidth={0.9} />
                            <text x={AN / 2} y={9} textAnchor="middle" className="ac-num">{s.con}</text>
                            {urge(s) && <Aviso x={AN - 7} y={7} r={4.4} />}
                            {i < 3 ? (
                                <>
                                    {/* El espejo con sus luces y la repisa */}
                                    <circle cx={26} cy={44} r={34} fill="url(#ac-luz)" opacity={s.ocupado ? 1 : 0.35} />
                                    <rect x={6} y={15} width={40} height={54} rx={5} fill="#17336f" stroke="#93c5fd" strokeWidth={1} /><path d="M12 60 L34 20 M22 64 L42 28" stroke="#bfdbfe" strokeOpacity=".22" strokeWidth={3} />
                                    {[21, 33, 45, 57].map(k => <g key={k} fill={s.ocupado ? '#fff' : '#3b5fae'}><circle cx={6} cy={k} r={1.6} /><circle cx={46} cy={k} r={1.6} /></g>)}
                                    <path d="M2 78 h48" stroke="#93c5fd" strokeWidth={1.4} />{[6, 12, 41].map((k, q) => <rect key={k} x={k} y={q === 1 ? 70 : 72} width={3.6} height={q === 1 ? 8 : 6} rx={1} fill={q % 2 ? '#bfdbfe' : '#3b82f6'} />)}
                                    <Sillon ocupado={s.ocupado} />
                                    {s.ocupado
                                        ? <g><Persona x={52} y={136} escala={2.7} color="#93c5fd" /><g className="ac-corta"><path d="M46 104 L36 88" stroke="#93c5fd" strokeWidth={4} strokeLinecap="round" /><path d="M37 90 l-6 -5 M37 87 l-7 2" stroke="#fff" strokeWidth={1.3} strokeLinecap="round" /></g></g>
                                        : <text x={26} y={106} textAnchor="middle" className="ac-estado">Libre</text>}
                                </>
                            ) : (
                                <>
                                    <rect x={8} y={18} width={46} height={30} rx={2} fill="#17336f" stroke="#5b8def" strokeWidth={0.7} /><path d="M8 40 l12 -11 10 8 9 -12 15 15" stroke="#93c5fd" strokeWidth={1} fill="none" />
                                    <path d="M8 112 h48 M12 112 v20 M52 112 v20" stroke="#93c5fd" strokeWidth={2} strokeLinecap="round" /><rect x={6} y={104} width={52} height={8} rx={3} fill="#2f5fd0" /><rect x={6} y={82} width={52} height={14} rx={4} fill="#1e40af" />
                                    {/* Valentina, sentada, mirando el celular */}
                                    <g fill="#fff"><circle cx={24} cy={74} r={6.6} /><path d="M16 84 q8 -5 16 0 l1.6 20 h12 v24 h-5 v-17 h-22 q-5 0 -4.4 -6 z" /></g><rect x={36} y={88} width={5} height={8} rx={1} fill="#93c5fd" /><path d="M30 92 h6" stroke="#fff" strokeWidth={3} strokeLinecap="round" />
                                </>
                            )}
                        </Toca>
                    )
                })}
            </g>
        </Local>
    )
}
