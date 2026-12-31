// El adorno de una temática: lo que se cuelga del principio de la página, justo
// debajo del navbar (no acompaña el scroll: decora la entrada, no persigue al
// visitante). Tres, cada uno con su carácter:
//
//   luces       la guirnalda de bombitas de colores, la de siempre;
//   banderines  la tira de banderines;
//   colgantes   hilos finos con esferas y estrellas a distintas alturas, más
//               cortos en el centro para no tapar el saludo ni el título
//               (21/12). Toma los colores de la temática: sin color propio sale
//               en el azul de Órbita y plata.
//
// Se arman con tramos iguales de ancho fijo, repetidos y centrados: así no hay
// que medir la pantalla ni se deforma el dibujo (un SVG estirado al ancho
// aplastaría las bombitas). Sobran tramos a propósito y el contenedor recorta.
// Como van centrados, el medio de la tira es el medio de la pantalla: de ahí
// sale que los colgantes del centro sean los más cortos.
//
// Es decoración: aria-hidden, sin clics (lo de abajo se sigue pudiendo tocar), y
// con "menos movimiento" queda quieto. Solo se animan transform y opacity (lo
// resuelve la placa de video, sin volver a pintar): nada que cueste batería.

import type { CSSProperties } from 'react';
import type { Adorno } from '@/lib/sitio/tipos';

const TRAMO = 132;   // ancho de un tramo, en px
const TRAMOS = 22;   // 22 × 132 = 2904 px: cubre un monitor ultra ancho
const ALTO = 54;

// La comba del hilo entre dos puntos de apoyo: una curva cuadrática que baja 15 px.
const HILO = `M0 6 Q ${TRAMO / 2} 36 ${TRAMO} 6`;
// Dónde cuelga cada cosa sobre esa curva (x, y), a mano: tres por tramo.
const COLGANTES: [number, number][] = [[22, 14], [66, 21], [110, 14]];

const r1 = (n: number) => Math.round(n * 10) / 10;

function Luces({ colores }: { colores: string[] }) {
    return (
        <>
            {Array.from({ length: TRAMOS }, (_, tramo) => (
                <svg key={tramo} width={TRAMO} height={ALTO} viewBox={`0 0 ${TRAMO} ${ALTO}`} style={{ flexShrink: 0, overflow: 'visible' }}>
                    <path d={HILO} fill="none" stroke="var(--oc-text-4)" strokeWidth="1.2" opacity="0.55" />
                    {COLGANTES.map(([x, y], i) => {
                        const n = tramo * COLGANTES.length + i;
                        const color = colores[n % colores.length];
                        return (
                            <g key={i} className="oc-luz" style={{ animationDelay: `${(n % 7) * -0.43}s` }}>
                                {/* El resplandor, el casquillo y la bombita. */}
                                <circle cx={x} cy={y + 9} r="11" fill={color} opacity="0.2" />
                                <rect x={x - 2} y={y - 1} width="4" height="4" rx="1" fill="var(--oc-text-4)" />
                                <ellipse cx={x} cy={y + 9} rx="4.2" ry="6" fill={color} />
                            </g>
                        );
                    })}
                </svg>
            ))}
        </>
    );
}

function Banderines({ colores }: { colores: string[] }) {
    return (
        <>
            {Array.from({ length: TRAMOS }, (_, tramo) => (
                <svg key={tramo} width={TRAMO} height={ALTO} viewBox={`0 0 ${TRAMO} ${ALTO}`} style={{ flexShrink: 0, overflow: 'visible' }}>
                    <path d={HILO} fill="none" stroke="var(--oc-text-4)" strokeWidth="1.2" opacity="0.55" />
                    {COLGANTES.map(([x, y], i) => {
                        const n = tramo * COLGANTES.length + i;
                        return (
                            <path
                                key={i}
                                className="oc-banderin"
                                d={`M${x - 12} ${y - 1} L${x + 12} ${y - 1} L${x} ${y + 25} Z`}
                                fill={colores[n % colores.length]}
                                opacity="0.9"
                                style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${(n % 5) * -0.6}s` }}
                            />
                        );
                    })}
                </svg>
            ))}
        </>
    );
}

// ── Colgantes ────────────────────────────────────────────────────────────────
// Hilos de distinto largo con una esfera o una estrella en la punta. El largo
// sale de la distancia al centro: cortos al medio (ahí van el saludo y el
// título), largos hacia los costados, como una cortina recogida. Seis piezas que
// se repiten, de tamaños distintos: con todas iguales parecía una fila de
// monedas.

const ALTO_COLGANTES = 128;
export const TOTAL_DE_COLGANTES = TRAMOS * COLGANTES.length;
const VAIVEN = [0, 16, 6, 20, 3, 12];

/**
 * El largo del hilo número `n` (de 0 a 65), en px. En el centro son cortos y
 * casi parejos (abajo está el saludo del hero y tiene que quedar con aire); el
 * vaivén entre uno y otro crece recién hacia los costados. Los de las puntas llegan a
 * unos 70 px: con 90 la cortina pesaba demasiado sobre el título (Mateo, 22/12/2026).
 */
export function largoDelHilo(n: number): number {
    const alCentro = Math.abs(n + 0.5 - TOTAL_DE_COLGANTES / 2);
    return Math.round(9 + Math.min(alCentro, 10) * 4.6 + VAIVEN[n % VAIVEN.length] * 0.8 * Math.min(1, alCentro / 5));
}

function estrella(puntas: number, afuera: number, adentro: number): string {
    let d = '';
    for (let i = 0; i < puntas * 2; i++) {
        const radio = i % 2 === 0 ? afuera : adentro;
        const a = (Math.PI * i) / puntas - Math.PI / 2;
        d += `${i === 0 ? 'M' : 'L'}${r1(Math.cos(a) * radio)} ${r1(Math.sin(a) * radio)}`;
    }
    return `${d}Z`;
}
const ESTRELLA_5 = estrella(5, 8.6, 3.5);
// La de cuatro puntas, afinada: el mismo destello del efecto de partículas.
const ESTRELLA_4 = 'M0-10Q1.5-1.5 10 0Q1.5 1.5 0 10Q-1.5 1.5-10 0Q-1.5-1.5 0-10Z';

// Qué cuelga de cada hilo: la forma, su tamaño y cuál de los colores de la fiesta usa
// (0 el acento, 1 el segundo color, 2 el casi blanco, 3 el acento claro).
type Forma = 'esfera' | 'destello' | 'estrella' | 'espejos' | 'serpentina';
const PIEZAS: { forma: Forma; escala: number; color: number }[] = [
    { forma: 'esfera', escala: 1, color: 1 },
    { forma: 'destello', escala: 1, color: 0 },
    { forma: 'esfera', escala: 0.7, color: 2 },
    { forma: 'estrella', escala: 1, color: 3 },
    { forma: 'esfera', escala: 0.86, color: 0 },
    { forma: 'destello', escala: 0.72, color: 1 },
];

// En Año Nuevo cuelga otra cosa: bolas de espejos y serpentinas en lugar de las esferas de Navidad.
const PIEZAS_ANIO_NUEVO: { forma: Forma; escala: number; color: number }[] = [
    { forma: 'espejos', escala: 1.12, color: 1 },
    { forma: 'serpentina', escala: 1, color: 0 },
    { forma: 'estrella', escala: 0.9, color: 3 },
    { forma: 'serpentina', escala: 0.86, color: 1 },
    { forma: 'espejos', escala: 0.86, color: 0 },
    { forma: 'destello', escala: 0.8, color: 1 },
];
// Los azulejos de la bola: meridianos y paralelos, curvados como en una esfera.
const ESPEJOS = 'M-7.6 0H7.6M-6.6-3.8H6.6M-6.6 3.8H6.6M0-7.6V7.6M0-7.6C-5.4-4-5.4 4 0 7.6M0-7.6C5.4-4 5.4 4 0 7.6';
const SERPENTINA = 'M0-8C6-6 6-2 0-1C-6 0-6 4 0 5C6 6 6 10 0 11C-5 12-5 15-1 17';

function Colgantes({ colores, piezas }: { colores: string[]; piezas: typeof PIEZAS }) {
    return (
        <>
            <svg width="0" height="0" style={{ position: 'absolute' }}>
                <defs>
                    {/* El volumen de las esferas: una sombra hacia abajo a la derecha y un brillo arriba a la izquierda. */}
                    <radialGradient id="oc-esf-sombra" cx="0.36" cy="0.3" r="0.78">
                        <stop offset="0.42" stopColor="#000" stopOpacity="0" />
                        <stop offset="1" stopColor="#000" stopOpacity="0.42" />
                    </radialGradient>
                    <radialGradient id="oc-esf-brillo" cx="0.33" cy="0.27" r="0.36">
                        <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
                        <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </radialGradient>
                    {/* El resplandor de cada pieza, que se apaga hacia afuera: con un círculo liso quedaba un disco. */}
                    {colores.map((c, i) => (
                        <radialGradient key={i} id={`oc-halo-${i}`}>
                            <stop offset="0" stopColor={c} stopOpacity="0.4" />
                            <stop offset="0.5" stopColor={c} stopOpacity="0.1" />
                            <stop offset="1" stopColor={c} stopOpacity="0" />
                        </radialGradient>
                    ))}
                </defs>
            </svg>
            {Array.from({ length: TRAMOS }, (_, tramo) => (
                <svg key={tramo} width={TRAMO} height={ALTO_COLGANTES} viewBox={`0 0 ${TRAMO} ${ALTO_COLGANTES}`} style={{ flexShrink: 0, overflow: 'visible' }}>
                    {/* El riel del que cuelga todo: una línea que apenas se ve. */}
                    <path className="oc-riel" d={`M0 0.5H${TRAMO}`} stroke={colores[3]} strokeWidth="1" opacity="0.3" />
                    {COLGANTES.map(([x], i) => {
                        const n = tramo * COLGANTES.length + i;
                        const largo = largoDelHilo(n);
                        const pieza = piezas[n % piezas.length];
                        const cual = pieza.color % colores.length;
                        const color = colores[cual];
                        return (
                            <g
                                key={i}
                                className="oc-colgante"
                                style={{ transformOrigin: `${x}px 0px`, animationDuration: `${5.6 + (n % 5) * 0.55}s`, animationDelay: `${(n % 9) * -0.71}s` }}
                            >
                                <path className="oc-hilo" d={`M${x} 0V${largo}`} stroke={colores[3]} strokeWidth="0.8" opacity="0.55" />
                                <g transform={`translate(${x} ${largo + 8}) scale(${pieza.escala})`}>
                                    <circle r="19" fill={`url(#oc-halo-${cual})`} />
                                    {pieza.forma === 'serpentina' ? (
                                        <path d={SERPENTINA} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
                                    ) : pieza.forma === 'esfera' || pieza.forma === 'espejos' ? (
                                        <>
                                            <rect x="-2.2" y="-11" width="4.4" height="3.6" rx="1.1" fill={colores[3]} stroke="rgba(0,0,0,.2)" strokeWidth="0.4" />
                                            <circle r="7.6" fill={color} stroke="rgba(0,0,0,.2)" strokeWidth="0.6" />
                                            {pieza.forma === 'espejos' && <path d={ESPEJOS} fill="none" stroke="#0f172a" strokeOpacity="0.4" strokeWidth="0.7" />}
                                            <circle r="7.6" fill="url(#oc-esf-sombra)" />
                                            <circle r="7.6" fill="url(#oc-esf-brillo)" />
                                        </>
                                    ) : (
                                        <path
                                            className="oc-titila"
                                            d={pieza.forma === 'destello' ? ESTRELLA_4 : ESTRELLA_5}
                                            fill={color}
                                            stroke="rgba(0,0,0,.18)"
                                            strokeWidth="0.5"
                                            strokeLinejoin="round"
                                            style={{ animationDelay: `${(n % 6) * -0.9}s` }}
                                        />
                                    )}
                                </g>
                            </g>
                        );
                    })}
                </svg>
            ))}
        </>
    );
}

// Cada adorno, con su lugar: dónde empieza y cuánto ocupa. Van delante del
// contenido (las secciones están en z-10) y por debajo del navbar.
const LUGAR: Record<Exclude<Adorno, 'ninguno'>, { clase: string; estilo: CSSProperties }> = {
    // 64 px es el alto del navbar; el anuncio, si hay, empuja todo hacia abajo.
    luces: { clase: 'oc-adorno-tira', estilo: { top: 'calc(var(--oc-anuncio-h, 0px) + 64px)', height: ALTO + 8 } },
    banderines: { clase: 'oc-adorno-tira', estilo: { top: 'calc(var(--oc-anuncio-h, 0px) + 64px)', height: ALTO + 8 } },
    colgantes: { clase: 'oc-adorno-tira oc-adorno-colgantes', estilo: { top: 'calc(var(--oc-anuncio-h, 0px) + 66px)', height: ALTO_COLGANTES + 6 } },
};

export function AdornoTematica({ adorno, colores, anioNuevo = false }: { adorno: Adorno; colores: string[]; anioNuevo?: boolean }) {
    if (adorno === 'ninguno') return null;
    const { clase, estilo } = LUGAR[adorno];
    return (
        <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 z-20 overflow-hidden ${clase}`} style={estilo}>
            <style>{CSS}</style>
            {/* La fila es la que se achica en el celular (los colgantes): el recorte de afuera sigue a lo ancho. */}
            <div className="oc-adorno-fila">
                {adorno === 'luces' && <Luces colores={colores} />}
                {adorno === 'banderines' && <Banderines colores={colores} />}
                {adorno === 'colgantes' && <Colgantes colores={colores} piezas={anioNuevo ? PIEZAS_ANIO_NUEVO : PIEZAS} />}
            </div>
        </div>
    );
}

const CSS = `
    .oc-adorno-fila { display: flex; justify-content: center; }

    .oc-luz { animation: ocLuz 3s ease-in-out infinite; }
    @keyframes ocLuz { 0%, 100% { opacity: 1; } 50% { opacity: .42; } }
    .oc-banderin { animation: ocBanderin 4.2s ease-in-out infinite; }
    @keyframes ocBanderin { 0%, 100% { transform: rotate(-3deg); } 50% { transform: rotate(3deg); } }

    /* Los colgantes se mecen apenas, cada uno a su ritmo, y las estrellas titilan. */
    .oc-colgante { animation: ocMecer 6s ease-in-out infinite; }
    @keyframes ocMecer { 0%, 100% { transform: rotate(-2.4deg); } 50% { transform: rotate(2.4deg); } }
    .oc-titila { animation: ocTitila 3.6s ease-in-out infinite; }
    @keyframes ocTitila { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }
    /* Sobre el fondo claro un hilo celeste no se ve: va en el gris del texto. */
    html.light .oc-hilo, html.light .oc-riel { stroke: var(--oc-text-4); }
    /* En el celular el título queda mucho más cerca del navbar: la tira se achica entera. */
    @media (max-width: 640px) { .oc-adorno-colgantes .oc-adorno-fila { transform: scale(.66); transform-origin: 50% 0; } }

    @media (prefers-reduced-motion: reduce) { .oc-luz, .oc-banderin, .oc-colgante, .oc-titila { animation: none !important; } }
`;
