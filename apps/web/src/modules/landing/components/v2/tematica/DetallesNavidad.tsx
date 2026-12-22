// Los detalles de Navidad de la portada (pedido de Mateo, 22/12/2026): Papá Noel
// en su trineo llevando a remolque el saludo «Feliz Navidad», un gorro sobre
// algunas letras del título y regalos apoyados en el horizonte del planeta.
//
// Son dibujos propios en SVG, planos y con tres colores: el azul de la fiesta (el
// de Órbita, o el de la temática si trae uno), plata, y el rojo de Navidad SOLO en
// el gorro, en Papá Noel y en algún moño. Ese rojo es del dibujo, no de la marca:
// el título, el planeta y los botones siguen en el azul de siempre.
//
// Todo es decoración: aria-hidden, sin clics, y quieto con «menos movimiento». Se
// ven cuando la temática sale de «Navidad» y tiene un adorno puesto
// (conDetallesDeNavidad, en lib/sitio/tematicas.ts).

import type { CSSProperties, ReactNode } from 'react';

const ROJO = '#e5343d';
const ROJO_SOMBRA = '#b3202b';
const NIEVE = '#f8fafc';
const NIEVE_SOMBRA = '#cbd8ea';
// El moño claro: sobre el fondo claro va un tono más abajo, porque blanco no se veía.
const CINTA = 'var(--oc-cinta)';
const PIEL = '#f6c9a8';

// ── El gorro ─────────────────────────────────────────────────────────────────

/** El gorro, inclinado y con la punta caída hacia la derecha. Se apoya en y = 66. */
function Gorro({ style }: { style?: CSSProperties }) {
    return (
        <svg viewBox="0 0 104 70" aria-hidden="true" focusable="false" style={{ overflow: 'visible', ...style }}>
            <path d="M14 54C17 31 32 9 54 5C75 1 92 14 95 37C88 30 80 27 73 28C77 36 79 45 80 54Z" fill={ROJO} />
            {/* El pliegue de la punta y la sombra del lado de adentro. */}
            <path d="M73 28C68 20 60 16 51 17C61 21 68 30 71 54H80C79 45 77 36 73 28Z" fill={ROJO_SOMBRA} />
            <path d="M25 46C28 32 36 20 47 14" fill="none" stroke="#fff" strokeOpacity="0.32" strokeWidth="3.4" strokeLinecap="round" />
            <rect x="6" y="49" width="82" height="18" rx="9" fill={NIEVE} />
            <path d="M8.5 62C12 66 14 67 17 67H79C84 67 88 63 88 58C84 62 78 62.5 74 62.5H20C15 62.5 11 63 8.5 62Z" fill={NIEVE_SOMBRA} />
            <circle cx="95" cy="42" r="9.5" fill={NIEVE} />
            <path d="M87 47A9.5 9.5 0 0 0 104.4 43A10.5 10.5 0 0 1 87 47Z" fill={NIEVE_SOMBRA} />
        </svg>
    );
}

/**
 * A qué letra de un texto le queda bien el gorro: la última redonda y baja (a, c,
 * e, o), que parece una cabeza y deja aire arriba. Con tilde no, porque el gorro la
 * taparía. El título lo escribe el equipo, así que se busca; -1 = no hay ninguna.
 */
export function letraParaGorro(texto: string): number {
    for (let i = texto.length - 1; i >= 0; i--) if ('aceo'.includes(texto[i])) return i;
    return -1;
}

/** Un tramo del título con el gorro puesto. El texto queda igual para Google y los lectores de pantalla. */
export function ConGorro({ texto }: { texto: string }) {
    const i = letraParaGorro(texto);
    if (i < 0) return <>{texto}</>;
    return (
        <>
            {texto.slice(0, i)}
            <span className="relative">
                {texto[i]}
                {/* En `em`: el gorro crece con la letra, en el celular y en un monitor grande. */}
                <span aria-hidden="true" className="oc-gorro pointer-events-none absolute"><Gorro style={{ display: 'block', width: '100%' }} /></span>
            </span>
            {texto.slice(i + 1)}
        </>
    );
}

// ── Los regalos ──────────────────────────────────────────────────────────────

/** Un paquete con moño de 48 × 52, apoyado en y = 0 y centrado en x = 0. */
function Paquete({ caja, cinta }: { caja: string; cinta: string }) {
    return (
        <g transform="translate(-24 -52)">
            <rect x="5" y="22" width="38" height="30" rx="3" fill={caja} />
            <path d="M31 22H43V49A3 3 0 0 1 40 52H31Z" fill="#020617" opacity="0.2" />
            <rect x="20" y="22" width="8" height="30" fill={cinta} />
            <rect x="2" y="14" width="44" height="10" rx="2.5" fill={caja} />
            <rect x="2" y="14" width="44" height="4" rx="2" fill="#fff" opacity="0.22" />
            <rect x="5" y="24" width="38" height="2.5" fill="#020617" opacity="0.22" />
            <rect x="20" y="14" width="8" height="10" fill={cinta} />
            <path d="M23 13C17 13 9 12 9 7C9 2 18 2 23 13ZM25 13C31 13 39 12 39 7C39 2 30 2 25 13Z" fill="none" stroke={cinta} strokeWidth="3.4" strokeLinejoin="round" />
            <rect x="20.5" y="10" width="7" height="5.5" rx="2" fill={cinta} />
        </g>
    );
}

/** Un regalo suelto, para apoyar en el cupón de los días gratis. */
export function RegaloSuelto({ colores, className, style }: { colores: string[]; className?: string; style?: CSSProperties }) {
    return (
        <svg viewBox="0 0 48 53" aria-hidden="true" focusable="false" className={className} style={style}>
            <g transform="translate(24 52.5)"><Paquete caja={colores[0]} cinta={CINTA} /></g>
        </svg>
    );
}

/** Un punto del borde del planeta: dónde está y cuánto se inclina el suelo ahí. */
export type PuntoDelHorizonte = (x: number) => { x: number; y: number; giro: number };

const ANCHO_MINIMO = 1100;

/**
 * Los regalos apoyados en el horizonte, uno a cada lado del contenido. Van DENTRO
 * de la escena (design-system/EscenaEspacial.tsx) para que acompañen al planeta
 * cuando se scrollea. En pantallas angostas no van: ahí los botones ocupan todo el
 * ancho y los paquetes quedaban asomando por detrás.
 */
export function RegalosEnElHorizonte({ punto, W, colores }: { punto: PuntoDelHorizonte; W: number; colores: string[] }) {
    if (W < ANCHO_MINIMO) return null;
    const [acento, claro, , suave] = colores;
    // Cada uno: lugar (fracción del ancho), corrimiento en px, escala y colores.
    const paquetes: [number, number, number, string, string][] = [
        [0.17, 0, 1.3, acento, CINTA],
        [0.17, 53, 0.86, NIEVE, ROJO],
        [0.17, -44, 0.68, suave, acento],
        [0.83, 0, 1.12, claro, acento],
        [0.83, -48, 0.8, acento, CINTA],
    ];
    return (
        <>
            {paquetes.map(([lugar, corrido, escala, caja, cinta], i) => {
                const p = punto(W * lugar + corrido);
                return (
                    <g key={i} transform={`translate(${p.x} ${p.y + 1}) rotate(${p.giro}) scale(${escala})`}>
                        <Paquete caja={caja} cinta={cinta} />
                    </g>
                );
            })}
        </>
    );
}

// ── El trineo ────────────────────────────────────────────────────────────────

function Reno({ guia = false }: { guia?: boolean }) {
    return (
        <g fill="var(--oc-reno)" stroke="var(--oc-reno)" strokeLinecap="round" strokeLinejoin="round">
            <g fill="none" strokeWidth="3">
                <path d="M50 33L58 37L64 32.5" />
                <path d="M46 35L53 42L60.5 41" />
                <path d="M18 35L10 41L3 38.5" />
                <path d="M23 36L16 44.5L8 46" />
            </g>
            <path stroke="none" d="M12 32C13 26.5 20 25 28 25.5C36 26 43 25 47 19L51 12C52.5 9 55.5 8.5 58 9.5L66 13C68.2 14 68 16.8 66 17.2L59.5 18.2C57.5 22 56.5 27 54 31.5C51.5 36.5 47 37.5 41 37C34 36.5 29 36.5 23 38C16 39.5 11 37.5 12 32Z" />
            <path stroke="none" d="M14 30L6.5 25.5L10 34ZM52.5 11.5L45.5 9.5L50.5 15Z" />
            <g fill="none" strokeWidth="1.7">
                <path d="M55.5 9C54.5 4.5 51 1.5 46.5 0.5M53.5 4.5L49 6M54.3 6L57.5 0" />
            </g>
            {/* El arnés, y la nariz roja del que va adelante. */}
            <path d="M46.5 20.5L54.5 28" fill="none" stroke={ROJO} strokeWidth="2.4" />
            {guia && <circle cx="67.3" cy="14.5" r="2.3" fill={ROJO} stroke="none" />}
        </g>
    );
}

/** Papá Noel en su trineo con dos renos, volando hacia la derecha. */
function Trineo({ colores, style }: { colores: string[]; style?: CSSProperties }) {
    const [acento, claro] = colores;
    return (
        <svg viewBox="0 0 236 74" aria-hidden="true" focusable="false" style={{ overflow: 'visible', ...style }}>
            {/* Las riendas, por detrás de todo. */}
            <path d="M60 35C78 41 92 38 128 32M60 35C96 47 150 34 206 21" fill="none" stroke="var(--oc-reno)" strokeWidth="1.1" opacity="0.8" />
            <g transform="translate(152 0)"><Reno guia /></g>
            <g transform="translate(78 10)"><Reno /></g>

            {/* La bolsa, con un regalo asomado. */}
            <g transform="translate(20 25) rotate(-14) scale(.38)"><Paquete caja={claro} cinta={ROJO} /></g>
            <path d="M12 46C7 33 13 22 22 22.5C32 23 36 34 33 47Z" fill={NIEVE_SOMBRA} />
            <path d="M16 25.5C20 28 25 28 29 26" fill="none" stroke={ROJO} strokeWidth="2" strokeLinecap="round" />

            {/* Papá Noel: cuerpo, cinturón, brazo, cara, barba y gorro al viento. */}
            <path d="M31 47C29 35 33 27 41.5 27C50 27 54 35 53 47Z" fill={ROJO} />
            <path d="M31 40.5H53.3V44H31Z" fill="#0f172a" />
            <rect x="42.5" y="39.8" width="5" height="5" rx="1" fill="#fbbf24" />
            <circle cx="43.5" cy="20" r="7" fill={PIEL} />
            <path d="M36.5 19C36 27 38 33.5 45.5 33.5C51.5 33.5 53 28 51.5 22.5C49 24.5 46 23.5 44 22C41.5 21 39 20 36.5 19Z" fill={NIEVE} />
            <circle cx="47.3" cy="18" r="1" fill="#0f172a" />
            <circle cx="51" cy="20.5" r="1.5" fill="#eda383" />
            <path d="M36 14.5C35 7 41 3.5 47 6C50 7.5 51.5 11 51.5 14.5ZM39.5 6.5C33 3 27 5 24.5 10.5C30 8.5 34 10 37 13.5Z" fill={ROJO} />
            <rect x="34" y="12.5" width="19.5" height="4.6" rx="2.3" fill={NIEVE} />
            <circle cx="24" cy="11.5" r="3" fill={NIEVE} />
            <path d="M43 34L56 35" stroke={ROJO_SOMBRA} strokeWidth="5.6" strokeLinecap="round" />
            <circle cx="59" cy="35.2" r="3.2" fill={NIEVE} />

            {/* El trineo. */}
            <path d="M22 56L20 66M56 56L58 66" stroke="var(--oc-reno)" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M8 66.5H68C77 66.5 81 60 77 54.5" fill="none" stroke="var(--oc-reno)" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M3 32C3 45 10 57 24 57H58C69 57 76 49 76 39C76 33 69 31.5 67.5 37C66 42.5 61 44 53 44H29C20 44 15.5 39 14 31C12.5 24.5 3 25.5 3 32Z" fill={acento} />
            <path d="M7.5 43C11 51.5 16 54 24 54H58C66 54 71.5 49.5 73 43C73 52 66 57 58 57H24C15 57 9.5 51.5 7.5 43Z" fill="#020617" opacity="0.25" />
            <path d="M29 48.5H56" stroke={NIEVE} strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
        </svg>
    );
}

/** El saludo de la temática a remolque del trineo: la cuerda sale del borde de la insignia. */
export function TrineoConSaludo({ colores, corto, children }: { colores: string[]; corto: boolean; children: ReactNode }) {
    return (
        <span className={`oc-trineo-grupo flex max-w-full items-center justify-center ${corto ? 'flex-row' : 'flex-col-reverse gap-2'}`}>
            <style>{CSS_NAVIDAD}</style>
            {children}
            {corto && (
                <svg viewBox="0 0 30 14" aria-hidden="true" focusable="false" className="oc-cuerda shrink-0">
                    <path d="M0 8C9 15 20 11 30 3" fill="none" stroke="var(--oc-reno)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
            )}
            <span aria-hidden="true" className="oc-trineo pointer-events-none shrink-0"><Trineo colores={colores} style={{ display: 'block', width: '100%' }} /></span>
        </span>
    );
}

const CSS_NAVIDAD = `
    .oc-page { --oc-reno: #dbe7f7; --oc-cinta: #f8fafc; }
    html.light .oc-page { --oc-reno: #64748b; --oc-cinta: #b7cdf0; }

    /* El aire de arriba lo separa de los colgantes, que en el centro bajan unos 55 px. */
    .oc-trineo-grupo { margin-top: 18px; }
    .oc-trineo { width: 212px; transform-origin: 0 60%; animation: ocTrineo 5.6s ease-in-out infinite; }
    .oc-cuerda { width: 26px; margin: 0 -3px 0 -1px; }
    @keyframes ocTrineo { 0%, 100% { transform: translateY(1.5px) rotate(-1deg); } 50% { transform: translateY(-1.5px) rotate(-3deg); } }
    @media (max-width: 640px) { .oc-trineo-grupo { margin-top: 10px; } .oc-trineo { width: 148px; } .oc-cuerda { width: 18px; } }

    /* El gorro: medido sobre la letra (Geist), en em. */
    .oc-gorro { width: .5em; left: .085em; top: .165em; transform: rotate(-5deg); transform-origin: 45% 100%; }
    /* Sobre el fondo claro la piel blanca se perdía: una sombra fina le marca el borde. */
    html.light .oc-gorro { filter: drop-shadow(0 0 1px rgba(15,23,42,.45)) drop-shadow(0 2px 3px rgba(15,23,42,.18)); }

    .oc-regalo-cupon { width: 40px; left: -25px; top: -1px; transform: rotate(-12deg); }

    @media (prefers-reduced-motion: reduce) { .oc-trineo { animation: none; transform: rotate(-2deg); } }
`;
