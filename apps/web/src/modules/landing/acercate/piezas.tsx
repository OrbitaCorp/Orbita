// Lo que comparten los dibujos de «Acercate»: lo que se toca, la gente y el cartel de cada negocio. Todo en azul y blanco.
import type { KeyboardEvent, ReactNode } from 'react'
import type { Detalle } from './datos'

/** `datos`: los detalles de ese negocio con lo que ya se hizo. */
export interface PropsDibujo { datos: readonly Detalle[]; alTocar: (i: number) => void; cual: number | null; abierto: boolean }

/** Algo que se puede tocar o elegir con el teclado. Cerrado (todavía de lejos) no recibe ni el dedo ni el foco. */
export function Toca({ i, etiqueta, x, y, cual, abierto, alTocar, children }: Omit<PropsDibujo, 'datos'> & { i: number; etiqueta: string; x: number; y: number; children: ReactNode }) {
    const conTecla = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alTocar(i) } }
    return (
        <g className="ac-toca" data-mira={cual === i} role="button" tabIndex={abierto ? 0 : -1} aria-label={etiqueta} onClick={() => alTocar(i)} onKeyDown={conTecla} transform={`translate(${x} ${y})`} pointerEvents={abierto ? undefined : 'none'}>
            {children}
        </g>
    )
}

/** El «!» de lo que está esperando. */
export function Aviso({ x, y, r = 3.4 }: { x: number; y: number; r?: number }) {
    return <g transform={`translate(${x} ${y}) scale(${r / 3.4})`} className="ac-aviso"><circle r={3.4} fill="#fff" stroke="#1d4ed8" strokeWidth={0.7} /><path d="M0 -1.8 v2 M0 1.5 v.1" stroke="#1d4ed8" strokeWidth={1} strokeLinecap="round" /></g>
}

/** Una persona de frente. Los pies en (0, 0); mide 20 de alto. */
export function Persona({ x, y, escala = 1, valija = false, color = '#fff' }: { x: number; y: number; escala?: number; valija?: boolean; color?: string }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${escala})`} fill={color}>
            <circle cx={0} cy={-16.6} r={2.7} />
            <path d="M-3.4 -12.8 h6.8 a1.2 1.2 0 0 1 1.2 1.2 v5.4 h-1.9 v6.2 h-2.2 v-5 h-1 v5 h-2.2 v-6.2 h-1.9 v-5.4 a1.2 1.2 0 0 1 1.2 -1.2 z" />
            {valija && <g fill="#93c5fd"><rect x={6} y={-7} width={6.4} height={7} rx={1} /><path d="M7.9 -7 v-2.4 h2.6 v2.4" fill="none" stroke="#93c5fd" strokeWidth={0.8} /></g>}
        </g>
    )
}

export function Letrero({ ancho, children }: { ancho: number; children: string }) {
    const w = 26 + children.length * 8.4
    return (
        <g>
            <path d={`M${ancho / 2 - w * 0.4} 6 v-9 M${ancho / 2 + w * 0.4} 6 v-9`} stroke="#93c5fd" strokeWidth={1} />
            <rect x={ancho / 2 - w / 2} y={-24} width={w} height={22} rx={2} fill="#050a1c" stroke="#3b82f6" strokeWidth={1.2} />
            <text x={ancho / 2} y={-8.6} textAnchor="middle" fontSize={14} fontWeight={800} letterSpacing={0.4} fill="#fff">{children}</text>
        </g>
    )
}

/** El local abierto: la caja, el piso y la vereda. */
export function Local({ w, h, piso, children, nombre }: { w: number; h: number; piso: number; children: ReactNode; nombre: string }) {
    return (
        <g>
            <path d={`M-300 ${h - 4} h${w + 600}`} stroke="#5b8def" strokeWidth={1} />
            {[-34, -18, w + 18, w + 36].map((x, i) => <g key={x} transform={`translate(${x} ${h - 4})`}><path d="M0 0 v-18" stroke="#5b8def" strokeWidth={1.4} /><circle cy={-28} r={i % 2 ? 10 : 13} fill="#12295f" stroke="#2f5fd0" strokeWidth={0.8} /></g>)}
            <rect x={3} y={6} width={w - 6} height={h - 10} rx={2} fill="#0b1a44" />
            <rect x={3} y={piso} width={w - 6} height={h - 4 - piso} fill="#12275f" />
            <path d={`M3 ${piso} h${w - 6}`} stroke="#5b8def" strokeOpacity=".7" strokeWidth={0.7} />
            {children}
            <rect x={3} y={6} width={w - 6} height={h - 10} rx={2} fill="none" stroke="#93c5fd" strokeWidth={1.4} />
            <Letrero ancho={w}>{nombre}</Letrero>
        </g>
    )
}

/** Las luces y degradés que usan varios dibujos. Se definen una sola vez. */
export function Luces() {
    return (
        <defs>
            <radialGradient id="ac-luz"><stop offset="0" stopColor="#e0edff" stopOpacity=".55" /><stop offset="1" stopColor="#93c5fd" stopOpacity="0" /></radialGradient>
            <radialGradient id="ac-foco"><stop offset="0" stopColor="#dbeafe" stopOpacity=".5" /><stop offset="1" stopColor="#93c5fd" stopOpacity="0" /></radialGradient>
            <linearGradient id="ac-pared" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1a357c" /><stop offset="1" stopColor="#0f2256" /></linearGradient>
        </defs>
    )
}
