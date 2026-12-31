// El mostrador de Kiosco La Esquina: la pantalla con la venta, la libreta del fiado, el cajón, los estantes y el router sin
// señal. Mide 280 × 170.
import type { Encuadre } from './camara'
import { LUGARES, RINCONES, urge, type Rincon as DatosRincon } from './datos'
import { Aviso, Local, Persona, Toca, type PropsDibujo } from './piezas'

export const encuadresKiosco = {
    adentro: { x: -10, y: -34, w: 300, h: 212 } as Encuadre,
    detalle: (i: number): Encuadre => { const r = RINCONES[i]; return { x: r.x - 9, y: r.y - 9, w: r.w + 18, h: r.h + 18 } },
}
// Los estantes: qué tan alta es cada cosa. 0 es un hueco: eso es lo que hay que reponer.
const ESTANTES = [[9, 9, 12, 12, 0, 0, 10, 10, 8], [12, 0, 11, 11, 9, 9, 0, 12, 12]]
const TONOS = ['#5b8def', '#bfdbfe', '#2f5fd0', '#93c5fd']
const estante = (cosas: number[], y: number, x0 = 15) => cosas.map((alto, k) => (alto ? <rect key={`${y}${k}`} x={x0 + k * 8.6} y={y - alto} width={6.6} height={alto} rx={1.4} fill={TONOS[(k + y) % 4]} /> : <rect key={`${y}${k}`} x={x0 + k * 8.6} y={y - 9} width={6.6} height={9} rx={1.4} fill="none" stroke="#7fa8f5" strokeWidth={0.6} strokeDasharray="1.8 1.4" />))

function Rincon({ i, hecho }: { i: number; hecho: boolean }) {
    const { w, h } = RINCONES[i]
    if (i === 0) return ( // la pantalla
        <g><path d={`M${w / 2} ${h - 6} v6 M${w / 2 - 9} ${h} h18`} stroke="#93c5fd" strokeWidth={2} strokeLinecap="round" /><rect className="ac-borde" width={w} height={h - 5} rx={2.4} fill="#050a1c" stroke="#93c5fd" strokeWidth={1} />
            {['Gaseosa', 'Alfajor x2', 'Papas'].map((t, k) => <g key={t}><text x={4} y={8 + k * 6} fontSize={4.4} fill="#bfdbfe">{t}</text><text x={w - 4} y={8 + k * 6} textAnchor="end" fontSize={4.4} fill="#bfdbfe">{['3.200', '3.000', '2.400'][k]}</text></g>)}
            <rect x={3} y={24} width={w - 6} height={10} rx={1.6} fill={hecho ? '#dbeafe' : '#2563eb'} /><text x={w / 2} y={31.2} textAnchor="middle" fontSize={6.2} fontWeight={800} fill={hecho ? '#1d4ed8' : '#fff'}>{hecho ? 'Cobrado' : '$8.600'}</text></g>
    )
    if (i === 1) return ( // la libreta del fiado
        <g><rect className="ac-borde" width={w} height={h} rx={2} fill="#eff6ff" stroke="#93c5fd" strokeWidth={1} /><path d={`M${w / 2} 0 v${h}`} stroke="#93c5fd" strokeWidth={0.8} />{[8, 14, 20, 26].map(y => <path key={y} d={`M3 ${y} h${w / 2 - 6} M${w / 2 + 3} ${y} h${w / 2 - 6}`} stroke="#bfdbfe" strokeWidth={0.6} />)}<text x={4} y={7} fontSize={4.6} fontWeight={700} fill="#1e3a8a">Rosa</text><text x={4} y={13} fontSize={4.6} fill="#1e40af">{hecho ? '$0' : '$9.400'}</text>{hecho && <path d="M4 17.4 l2.4 2.6 5 -5.6" fill="none" stroke="#2563eb" strokeWidth={1.6} strokeLinecap="round" />}<text x={w / 2 + 4} y={7} fontSize={4.6} fontWeight={700} fill="#1e3a8a">Beto</text><text x={w / 2 + 4} y={13} fontSize={4.6} fill="#1e40af">$22.100</text></g>
    )
    if (i === 2) return ( // el cajón, abierto
        <g><rect className="ac-borde" width={w} height={h} rx={2} fill="#1e40af" stroke="#93c5fd" strokeWidth={1} /><rect x={3} y={3} width={w - 6} height={16} rx={1} fill="#050a1c" />{[0, 1, 2, 3].map(k => <g key={k} transform={`translate(${5.4 + k * 15} 5)`}><rect width={13} height={12} rx={1} fill={k % 2 ? '#93c5fd' : '#dbeafe'} /><circle cx={6.5} cy={6} r={2.6} fill="none" stroke="#1d4ed8" strokeWidth={0.8} /></g>)}<path d={`M${w / 2 - 8} 25.4 h16`} stroke="#fff" strokeWidth={2} strokeLinecap="round" /></g>
    )
    if (i === 3) return ( // los estantes
        <g><rect className="ac-borde" width={w} height={h} rx={2} fill="#14306f" stroke="#5b8def" strokeWidth={0.7} />{estante(hecho ? ESTANTES[0].map(x => x || 11) : ESTANTES[0], 20, 3.6)}{estante(hecho ? ESTANTES[1].map(x => x || 11) : ESTANTES[1], 40, 3.6)}<path d={`M0 20.6 h${w} M0 40.6 h${w}`} stroke="#93c5fd" strokeWidth={1.2} /></g>
    )
    return ( // el router
        <g><rect className="ac-borde" width={w} height={h} rx={3} fill="#0f2352" stroke="#5b8def" strokeWidth={0.7} /><rect x={11} y={22} width={24} height={7} rx={2} fill="#dbeafe" /><circle cx={16} cy={25.5} r={1} fill="#1d4ed8" /><path d="M15 15 q8 -7 16 0 M18.4 18.4 q4.6 -4 9.2 0" stroke="#93c5fd" strokeWidth={1.4} fill="none" strokeLinecap="round" />{!hecho && <path d="M13 21 L33 6" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" />}</g>
    )
}

export function Kiosco(p: PropsDibujo) {
    return (
        <Local w={280} h={170} piso={148} nombre={LUGARES.kiosco.cartel}>
            {/* El fondo: más estantes y la luz */}
            <circle cx={138} cy={40} r={56} fill="url(#ac-luz)" opacity={0.6} />
            <g opacity={0.55}>{estante([11, 11, 9, 9, 12, 12, 8, 10, 10, 12], 34, 110)}{estante([9, 12, 12, 10, 10, 9, 11, 11, 9, 12], 54, 110)}<path d="M106 34.6 h94 M106 54.6 h94" stroke="#5b8def" strokeWidth={1} /></g>
            <Persona x={184} y={122} escala={3.1} color="#dbeafe" />
            {/* El mostrador */}
            <rect x={8} y={106} width={196} height={58} rx={2} fill="#1a357c" stroke="#93c5fd" strokeWidth={1} /><rect x={4} y={102} width={204} height={6} rx={2} fill="#bfdbfe" />
            <path d="M14 116 h76 v40 h-76 z M176 116 h22 v40 h-22 z" fill="none" stroke="#5b8def" strokeOpacity=".7" strokeWidth={0.7} />
            {/* La compra y quien compra */}
            <g><rect x={170} y={88} width={7} height={14} rx={2} fill="#3b82f6" /><rect x={171.6} y={84} width={3.8} height={5} rx={1} fill="#bfdbfe" />{[180, 186].map(x => <circle key={x} cx={x} cy={99} r={3} fill="#fff" stroke="#3b82f6" strokeWidth={0.8} />)}</g>
            <Persona x={236} y={164} escala={4.1} />
            <path d="M222 118 L204 106" stroke="#fff" strokeWidth={7} strokeLinecap="round" /><g transform="translate(192 100) rotate(18)"><rect width={15} height={7.4} rx={1} fill="#93c5fd" stroke="#fff" strokeWidth={0.7} /><circle cx={7.5} cy={3.7} r={1.8} fill="none" stroke="#1d4ed8" strokeWidth={0.8} /></g>
            <g aria-hidden={!p.abierto}>
                {(p.datos as DatosRincon[]).map((r, i) => <Toca key={r.corto} i={i} etiqueta={`${r.titulo}: ${r.ahora}`} x={r.x} y={r.y} {...p}><Rincon i={i} hecho={!!r.hecho} />{urge(r) && <Aviso x={r.w - 2} y={1} r={4.4} />}</Toca>)}
            </g>
        </Local>
    )
}
