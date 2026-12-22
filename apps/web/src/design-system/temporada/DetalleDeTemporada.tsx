// El detalle de temporada del panel de los negocios: una tirita de esferas y
// estrellas colgando del borde de arriba del encabezado. Sale cuando la temática
// vigente de orbita.site lo pide (Superadmin → Sitio web → Efecto y adorno →
// «Detalle en el panel de los negocios»); Navidad y Año Nuevo lo traen prendido.
//
// Es el motivo de la portada en miniatura y quieto. El panel es una herramienta
// de trabajo: ahí no van ni la nieve ni el anuncio ni un cambio de colores, que
// cansarían a quien lo tiene abierto todo el día. Por eso:
//  · no ocupa lugar ni recibe clics (absolute, pointer-events: none, aria-hidden);
//  · entra en la franja libre de arriba del encabezado (11 px en computadora, 8
//    en celular): no pisa ningún botón;
//  · no se mueve. Adentro de la app del celular nada decorativo se anima sin
//    parar; acá ni siquiera afuera. Lo único es que aparece con un fundido corto;
//  · usa los colores del panel (el azul de la marca), en claro y en oscuro.
//
// Lo montan los dos paneles (layouts/components/Header.tsx y
// design-system/reservas/LayoutPanel.tsx) con un import dinámico: el pedido de la
// temática y este dibujo se cargan después de que el panel ya está en pantalla.
// El encabezado que lo recibe tiene que ser `position: relative` (o tener un
// ancestro posicionado que empiece donde él).

import { useId } from 'react'
import { SitioProvider, useSitio } from '@/lib/sitio/SitioContext'

const ANCHO = 192 // el dibujo se repite cada 192 px
const ALTO = 11

const r1 = (n: number) => Math.round(n * 10) / 10

function estrella(puntas: number, afuera: number, adentro: number): string {
    let d = ''
    for (let i = 0; i < puntas * 2; i++) {
        const radio = i % 2 === 0 ? afuera : adentro
        const a = (Math.PI * i) / puntas - Math.PI / 2
        d += `${i === 0 ? 'M' : 'L'}${r1(Math.cos(a) * radio)} ${r1(Math.sin(a) * radio)}`
    }
    return `${d}Z`
}
// La de cuatro puntas, afinada: la misma de los colgantes de la portada, en un radio de 10.
const DESTELLO = 'M0-10Q1.5-1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5-10 0Q-1.5-1.5 0-10Z'
const ESTRELLA = estrella(5, 10, 4.1)

type Pieza = { x: number; hilo: number; forma: 'esfera' | 'destello' | 'estrella'; radio: number; color: 'a' | 'b' | 'c' }

// Ocho piezas por tramo, a distancias y alturas desparejas para que no parezca una regla.
// Ninguna baja de los 10 px: la franja libre del encabezado.
const PIEZAS: Pieza[] = [
    { x: 12, hilo: 3, forma: 'esfera', radio: 2.3, color: 'a' },
    { x: 36, hilo: 4, forma: 'destello', radio: 3, color: 'b' },
    { x: 58, hilo: 2, forma: 'esfera', radio: 1.8, color: 'c' },
    { x: 84, hilo: 3.5, forma: 'estrella', radio: 3, color: 'a' },
    { x: 108, hilo: 4.5, forma: 'esfera', radio: 2.3, color: 'b' },
    { x: 134, hilo: 2.5, forma: 'destello', radio: 2.6, color: 'c' },
    { x: 158, hilo: 3.5, forma: 'esfera', radio: 2, color: 'a' },
    { x: 180, hilo: 2, forma: 'destello', radio: 3, color: 'b' },
]

function Tira() {
    const { tematica } = useSitio()
    // El id va adentro de un url(#…): solo letras, números y guiones.
    const id = `dt${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
    if (!tematica.panel) return null
    return (
        <div className="dt-tira" aria-hidden="true" data-detalle-de-temporada={tematica.base}>
            <style>{CSS}</style>
            <svg width="100%" height={ALTO} style={{ display: 'block' }}>
                <defs>
                    <pattern id={id} width={ANCHO} height={ALTO} patternUnits="userSpaceOnUse">
                        {PIEZAS.map((p, i) => {
                            const cy = p.hilo + p.radio
                            return (
                                <g key={i}>
                                    <path d={`M${p.x} 0V${p.hilo}`} className="dt-hilo" strokeWidth="0.7" />
                                    {p.forma === 'esfera' ? (
                                        <>
                                            <circle cx={p.x} cy={cy} r={p.radio} className={`dt-${p.color}`} />
                                            <circle cx={r1(p.x - p.radio * 0.3)} cy={r1(cy - p.radio * 0.32)} r={r1(p.radio * 0.3)} fill="#fff" opacity="0.7" />
                                        </>
                                    ) : (
                                        <path d={p.forma === 'destello' ? DESTELLO : ESTRELLA} className={`dt-${p.color}`} transform={`translate(${p.x} ${cy}) scale(${r1(p.radio / 10)})`} />
                                    )}
                                </g>
                            )
                        })}
                    </pattern>
                </defs>
                <rect width="100%" height={ALTO} fill={`url(#${id})`} />
            </svg>
        </div>
    )
}

export default function DetalleDeTemporada() {
    return (
        <SitioProvider>
            <Tira />
        </SitioProvider>
    )
}

const CSS = `
    .dt-tira {
        position: absolute; left: 0; right: 0; top: env(safe-area-inset-top, 0px); height: ${ALTO}px;
        overflow: hidden; pointer-events: none;
        --dt-a: var(--color-primary, #3b82f6);
        --dt-b: color-mix(in srgb, var(--color-primary, #3b82f6) 52%, #fff);
        --dt-c: #a9b7cd;
        animation: dtAparece .6s ease-out both;
    }
    .dark .dt-tira { --dt-c: #e2e8f0; }
    .dt-a { fill: var(--dt-a); }
    .dt-b { fill: var(--dt-b); }
    .dt-c { fill: var(--dt-c); }
    .dt-hilo { stroke: color-mix(in srgb, var(--color-muted, #94a3b8) 70%, transparent); fill: none; }
    @keyframes dtAparece { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
    /* En el celular el encabezado es más bajo: la tira se achica entera. */
    @media (max-width: 768px) {
        .dt-tira { height: 8px; }
        .dt-tira svg { transform: scale(.74); transform-origin: 0 0; width: 135.2% !important; }
    }
    @media (prefers-reduced-motion: reduce) { .dt-tira { animation: none; } }
`
