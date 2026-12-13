// src/modules/ventas/cliente/juegos/escenas.tsx — el ARTE de cada juego del
// paquete Avanzado. Vive aparte de JuegoInline.tsx a propósito: ese archivo
// tiene la lógica (timing, sesión, reclamo del premio) y esto es 100%
// presentación, sin estado propio. Agregar un juego nuevo es agregar una
// entrada acá + una en TEMAS/MECANICAS, sin tocar la mecánica.
//
// (2026-08-28) Nace del pedido del dueño tras ver juegos de referencia de
// otras tiendas: "quiero que los juegos de Órbita tengan calidad, buena
// jugabilidad y buen ux/ui, para todos los juegos". Antes 4 de las 5
// mecánicas eran una barra abstracta gris oscilando, y solo básquet tenía
// algo parecido a una escena. Ahora las 5 tienen ambientación propia
// (cancha, estadio, bar, fondo del mar, campo de golf).
//
// Convenciones comunes a todas:
//  - Colores FIJOS, nunca var(--color-*): son escenas (cielo, pasto, agua),
//    no superficies de UI que deban seguir el tema claro/oscuro del sitio.
//  - Los <defs> llevan ids prefijados por escena — los ids de SVG son
//    globales al documento y las 5 pueden llegar a coexistir en el DOM.
//  - Fondo llena el contenedor con preserveAspectRatio="none": el alto es
//    fijo (ALTO_ESCENA) y el ancho es el del modal, que cambia según la
//    pantalla; estirar unos px el cielo o el pasto no se nota, y evita
//    bandas vacías a los costados en pantallas anchas.

import type { ReactElement } from 'react'

// La escena se diseña SIEMPRE contra este lienzo fijo y después se escala
// entera (ver EscenaTiro) — como el canvas de un juego. Es lo que la hace
// de verdad responsive: fondo, objetivo y proyectil mantienen exactamente
// las mismas proporciones y posiciones relativas en cualquier pantalla.
//
// Antes el contenedor era fluido (width:100%) pero el objetivo tenía tamaño
// FIJO en px (el aro 132, el arco 146): en un celular la escena mide ~292px,
// así que el arco ocupaba media pantalla y, al oscilar hasta su extremo, se
// cortaba contra el borde — no se veía a qué apuntabas. Verificado
// renderizando las escenas a 292px, no leyendo el código.
//
// ANCHO_DISENO matchea el viewBox de todos los Fondo (400x290), así que no
// hay distorsión: el escalado es uniforme en los dos ejes.
export const ANCHO_DISENO = 400
export const ALTO_ESCENA = 290
// Tope de escalado, para que en pantallas anchas el juego no se vuelva
// gigante ni empuje el modal más allá del alto de la ventana.
export const ESCALA_MAX = 1.5

export type EstadoTiro = 'moviendo' | 'acierto' | 'fallo'

export interface EscenaConfig {
    // Se muestra en la barra de arriba mientras se juega ("Tocá para tirar").
    instruccion: string
    // Dónde vive el objetivo que oscila, en px desde arriba del contenedor.
    objetivoTop: number
    // Cuánto se aleja del centro, en % del ancho, hacia cada lado.
    amplitud: number
    // Adónde llega el proyectil (px desde abajo) cuando el tiro es bueno.
    destinoY: number
    // Alto del arco del tiro. `picoFallo` suele ser mayor: fallar se ve como
    // "se pasó de largo" en vez de simplemente no llegar.
    pico: number
    picoFallo: number
    // 'lanzar' = el proyectil sale desde abajo (pelota, dardo). 'soltar' = cae
    // desde arriba, en el eje del centro (el anzuelo de la pesca). 'cortar' =
    // cae desde donde estaba el objetivo al momento del tap (la etiqueta que
    // se suelta del globo) — el único en que el proyectil NO sale del centro.
    direccion: 'lanzar' | 'soltar' | 'cortar'
    // Cómo se mueve el objetivo. 'suave' es una sinusoide limpia; 'irregular'
    // le suma un armónico más rápido, así frena y acelera de forma menos
    // predecible (pedido del dueño para el globo del juego de la tijera).
    ritmo?: 'suave' | 'irregular'
    Fondo: () => ReactElement
    // Decorado FIJO que va por DELANTE del proyectil (a diferencia de
    // ObjetivoFrente, que sigue al objetivo que se mueve). Hoy lo usa la
    // tijera para la cara delantera de la caja: sin esto la etiqueta caía
    // ENCIMA de la caja en vez de adentro.
    FondoFrente?: () => ReactElement
    // El objetivo se dibuja en DOS capas para dar profundidad: `Objetivo` va
    // DETRÁS del proyectil y `ObjetivoFrente` (opcional) por DELANTE. Es lo
    // que hace que la pelota se vea entrar al aro/arco en vez de pasarle por
    // encima como una calcomanía — pedido del dueño: "es difícil saber si la
    // pelota entra, no tiene profundidad". Las dos capas se posicionan igual,
    // así que hay que repartir el dibujo entre ambas (ej: tablero y aro de
    // atrás en una, aro de adelante y red en la otra).
    Objetivo: (p: { estado: EstadoTiro; etiqueta?: string }) => ReactElement
    ObjetivoFrente?: (p: { estado: EstadoTiro }) => ReactElement
    Proyectil: (p: { estado: EstadoTiro; etiqueta?: string }) => ReactElement
}

// ─── HOOP · Encestar ──────────────────────────────────────────────────────
// Cancha callejera: pared de ladrillos, asfalto y un poco de vegetación
// asomando arriba (referencia que mandó el dueño).

function FondoCancha() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <pattern id="orbLadrillos" width="80" height="40" patternUnits="userSpaceOnUse">
                    <rect width="80" height="40" fill="#c9a07d" />
                    <rect x="1" y="1" width="38" height="18" rx="1" fill="#b1543c" />
                    <rect x="41" y="1" width="38" height="18" rx="1" fill="#a94d36" />
                    <rect x="0" y="21" width="19" height="18" rx="1" fill="#a94d36" />
                    <rect x="21" y="21" width="38" height="18" rx="1" fill="#b1543c" />
                    <rect x="61" y="21" width="19" height="18" rx="1" fill="#b1543c" />
                </pattern>
                <linearGradient id="orbCanchaSombra" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(0,0,0,0.28)" />
                    <stop offset="45%" stopColor="rgba(0,0,0,0)" />
                    <stop offset="100%" stopColor="rgba(0,0,0,0.22)" />
                </linearGradient>
                <linearGradient id="orbAsfalto" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6b7280" />
                    <stop offset="100%" stopColor="#4b5563" />
                </linearGradient>
            </defs>
            <rect width="400" height="290" fill="url(#orbLadrillos)" />
            {/* Follaje asomando por arriba de la pared */}
            <g fill="#3f7d40" opacity="0.95">
                <circle cx="26" cy="12" r="26" /><circle cx="62" cy="6" r="20" />
                <circle cx="352" cy="10" r="24" /><circle cx="386" cy="20" r="22" />
            </g>
            <g fill="#4e9950" opacity="0.9">
                <circle cx="44" cy="4" r="16" /><circle cx="372" cy="2" r="18" />
            </g>
            {/* Cornisa + asfalto */}
            <rect y="248" width="400" height="7" fill="#8a5a44" />
            <rect y="255" width="400" height="35" fill="url(#orbAsfalto)" />
            <rect y="255" width="400" height="2" fill="rgba(255,255,255,0.18)" />
            <rect width="400" height="290" fill="url(#orbCanchaSombra)" />
        </svg>
    )
}

// Capa de ATRÁS: tablero, soporte y la mitad de atrás del aro. La pelota se
// dibuja encima de esto y debajo de AroCanastaFrente, así se ve pasar POR
// DENTRO del aro en vez de por encima de todo.
function AroCanasta() {
    return (
        <svg width="132" height="98" viewBox="0 0 132 98" fill="none" style={{ display: 'block' }}>
            <defs>
                <linearGradient id="orbTablero" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#d5dde5" />
                </linearGradient>
                <linearGradient id="orbAro" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fdba74" /><stop offset="100%" stopColor="#dc2626" />
                </linearGradient>
            </defs>
            <rect x="32" y="6" width="68" height="47" rx="4" fill="rgba(0,0,0,0.18)" />
            <rect x="30" y="3" width="68" height="47" rx="4" fill="url(#orbTablero)" stroke="#7c8794" strokeWidth="1.5" />
            <rect x="53" y="16" width="23" height="19" fill="none" stroke="#dc2626" strokeWidth="2.2" />
            <rect x="60" y="50" width="10" height="7" fill="#5b6673" />
            {/* mitad de atrás del aro (el arco de arriba de la elipse) */}
            <path d="M35 57 A30 7.5 0 0 1 95 57" stroke="url(#orbAro)" strokeWidth="5" fill="none" />
            <path d="M35 55.5 A30 7.5 0 0 1 95 55.5" stroke="#fed7aa" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
    )
}

// Capa de ADELANTE: mitad delantera del aro + la red. Va sobre la pelota.
function AroCanastaFrente({ estado }: { estado: EstadoTiro }) {
    return (
        <svg width="132" height="98" viewBox="0 0 132 98" fill="none" style={{ display: 'block' }}>
            <defs>
                <linearGradient id="orbAroF" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" /><stop offset="100%" stopColor="#b91c1c" />
                </linearGradient>
            </defs>
            <path d="M95 57 A30 7.5 0 0 1 35 57" stroke="url(#orbAroF)" strokeWidth="5" fill="none" />
            {/* La red se "estira" cuando entra la pelota */}
            <g stroke="#f8fafc" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.95"
                style={{ transform: estado === 'acierto' ? 'scaleY(1.14)' : 'scaleY(1)', transformOrigin: '65px 60px', transition: 'transform 220ms ease-out' }}>
                <path d="M37 60 L42 90 M45 60.5 L48 91 M53 61 L54 92 M60 61.3 L60 92.5 M65 61.3 L65 92.5 M70 61.3 L70 92.5 M77 61 L76 92 M85 60.5 L82 91 M93 60 L88 90" />
                <path d="M39 69 Q65 75 91 69" strokeWidth="1.1" />
                <path d="M42 81 Q65 86 88 81" strokeWidth="1.1" />
            </g>
        </svg>
    )
}

function PelotaBasquet() {
    return (
        <svg width="34" height="34" viewBox="0 0 36 36" fill="none" style={{ display: 'block' }}>
            <defs>
                <radialGradient id="orbPelotaB" cx="35%" cy="30%" r="75%">
                    <stop offset="0%" stopColor="#fdba74" /><stop offset="55%" stopColor="#f97316" /><stop offset="100%" stopColor="#b23c06" />
                </radialGradient>
            </defs>
            <circle cx="18" cy="18" r="16.5" fill="url(#orbPelotaB)" stroke="#7c2d12" strokeWidth="1" />
            <path d="M1.5 18 H34.5 M18 1.5 V34.5 M5.8 5.8 Q18 18 5.8 30.2 M30.2 5.8 Q18 18 30.2 30.2" stroke="#7c2d12" strokeWidth="1.3" fill="none" />
        </svg>
    )
}

// ─── GOAL · Meter un gol ──────────────────────────────────────────────────
// Estadio de noche: torres de luz, tribuna en sombra y césped rayado.

function FondoEstadio() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <linearGradient id="orbCieloNoche" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0b1229" /><stop offset="100%" stopColor="#1e3a5f" />
                </linearGradient>
                <linearGradient id="orbCesped" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2f6b34" /><stop offset="100%" stopColor="#4c9c46" />
                </linearGradient>
                <radialGradient id="orbFoco" cx="50%" cy="0%" r="70%">
                    <stop offset="0%" stopColor="rgba(255,247,214,0.42)" /><stop offset="100%" stopColor="rgba(255,247,214,0)" />
                </radialGradient>
            </defs>
            <rect width="400" height="185" fill="url(#orbCieloNoche)" />
            <g fill="#fff">
                <circle cx="42" cy="30" r="1.1" opacity="0.85" /><circle cx="118" cy="18" r="0.9" opacity="0.7" />
                <circle cx="196" cy="36" r="1.2" opacity="0.8" /><circle cx="268" cy="14" r="0.9" opacity="0.65" />
                <circle cx="330" cy="40" r="1.1" opacity="0.75" /><circle cx="86" cy="58" r="0.8" opacity="0.6" />
                <circle cx="242" cy="62" r="0.9" opacity="0.6" /><circle cx="368" cy="66" r="1" opacity="0.7" />
            </g>
            {/* Torres de luz */}
            <ellipse cx="46" cy="30" rx="80" ry="90" fill="url(#orbFoco)" />
            <ellipse cx="354" cy="30" rx="80" ry="90" fill="url(#orbFoco)" />
            <g fill="#111827">
                <rect x="42" y="26" width="7" height="130" /><rect x="26" y="14" width="40" height="16" rx="3" />
                <rect x="351" y="26" width="7" height="130" /><rect x="334" y="14" width="40" height="16" rx="3" />
            </g>
            <g fill="#fde68a">
                <circle cx="34" cy="22" r="3.4" /><circle cx="46" cy="22" r="3.4" /><circle cx="58" cy="22" r="3.4" />
                <circle cx="342" cy="22" r="3.4" /><circle cx="354" cy="22" r="3.4" /><circle cx="366" cy="22" r="3.4" />
            </g>
            {/* Tribuna */}
            <rect y="140" width="400" height="46" fill="#101a33" />
            <g fill="#1e2b4d">
                {Array.from({ length: 26 }).map((_, i) => <rect key={i} x={i * 16 + 2} y={146} width="12" height="34" rx="2" />)}
            </g>
            {/* Césped rayado */}
            <rect y="185" width="400" height="105" fill="url(#orbCesped)" />
            <g fill="rgba(255,255,255,0.05)">
                {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={i * 68} y={185} width="34" height="105" />)}
            </g>
            <rect y="185" width="400" height="3" fill="rgba(255,255,255,0.32)" />
        </svg>
    )
}

// Capa de ATRÁS: el "adentro" del arco (fondo en sombra). La pelota va
// encima de esto y debajo de la red + los postes, así se ve DENTRO del arco,
// a través de la malla — que es como se ve un gol de verdad.
function ArcoFutbol() {
    return (
        <svg width="146" height="92" viewBox="0 0 146 92" fill="none" style={{ display: 'block' }}>
            <rect x="12" y="14" width="122" height="66" fill="rgba(8,15,32,0.5)" />
        </svg>
    )
}

// Capa de ADELANTE: malla de la red + los tres postes.
function ArcoFutbolFrente({ estado }: { estado: EstadoTiro }) {
    return (
        <svg width="146" height="92" viewBox="0 0 146 92" fill="none" style={{ display: 'block' }}>
            <defs>
                <pattern id="orbRedArco" width="9" height="9" patternUnits="userSpaceOnUse">
                    <path d="M9 0 L0 0 0 9" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.9" />
                </pattern>
            </defs>
            <rect x="12" y="14" width="122" height="66" fill="url(#orbRedArco)"
                style={{ transform: estado === 'acierto' ? 'scaleX(1.03) scaleY(1.05)' : 'none', transformOrigin: '73px 14px', transition: 'transform 220ms ease-out' }} />
            <g fill="#f8fafc">
                <rect x="8" y="10" width="7" height="72" rx="2" />
                <rect x="131" y="10" width="7" height="72" rx="2" />
                <rect x="8" y="10" width="130" height="7" rx="2" />
            </g>
            <rect x="8" y="10" width="130" height="2.5" fill="rgba(255,255,255,0.9)" />
        </svg>
    )
}

function PelotaFutbol() {
    return (
        <svg width="30" height="30" viewBox="0 0 36 36" fill="none" style={{ display: 'block' }}>
            <defs>
                <radialGradient id="orbPelotaF" cx="35%" cy="28%" r="78%">
                    <stop offset="0%" stopColor="#ffffff" /><stop offset="70%" stopColor="#e8edf2" /><stop offset="100%" stopColor="#9aa7b4" />
                </radialGradient>
            </defs>
            <circle cx="18" cy="18" r="16.5" fill="url(#orbPelotaF)" stroke="#475569" strokeWidth="1" />
            <path d="M18 7 L25.5 12.5 L22.5 21.5 L13.5 21.5 L10.5 12.5 Z" fill="#1f2937" />
            <path d="M18 2 L18 7 M25.5 12.5 L33 10.5 M22.5 21.5 L27 29.5 M13.5 21.5 L9 29.5 M10.5 12.5 L3 10.5" stroke="#1f2937" strokeWidth="1.5" />
        </svg>
    )
}

// ─── DART · Tiro al blanco ────────────────────────────────────────────────
// Bar: pared de madera, lámpara colgante con su cono de luz y estantería.

function FondoBar() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <pattern id="orbMadera" width="34" height="290" patternUnits="userSpaceOnUse">
                    <rect width="34" height="290" fill="#6b4429" />
                    <rect x="1" width="31" height="290" fill="#7d5231" />
                    <rect x="6" width="2" height="290" fill="rgba(255,255,255,0.07)" />
                    <rect x="22" width="1.5" height="290" fill="rgba(0,0,0,0.16)" />
                </pattern>
                <radialGradient id="orbLuzBar" cx="50%" cy="8%" r="62%">
                    <stop offset="0%" stopColor="rgba(255,220,150,0.62)" /><stop offset="100%" stopColor="rgba(255,220,150,0)" />
                </radialGradient>
                <linearGradient id="orbBarraTop" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a06a3c" /><stop offset="100%" stopColor="#6e4526" />
                </linearGradient>
                <radialGradient id="orbVinieta" cx="50%" cy="45%" r="72%">
                    <stop offset="55%" stopColor="rgba(0,0,0,0)" /><stop offset="100%" stopColor="rgba(0,0,0,0.42)" />
                </radialGradient>
            </defs>
            <rect width="400" height="290" fill="url(#orbMadera)" />
            {/* cono de luz de la lámpara */}
            <path d="M200 0 L96 290 L304 290 Z" fill="url(#orbLuzBar)" />
            {/* lámpara */}
            <rect x="198" y="0" width="4" height="18" fill="#2a1a10" />
            <path d="M176 18 L224 18 L214 36 L186 36 Z" fill="#1f2937" />
            <ellipse cx="200" cy="36" rx="14" ry="4" fill="#ffd98a" />
            {/* estantería con botellas, en sombra */}
            <rect y="196" width="400" height="6" fill="#3a2416" />
            <g opacity="0.55">
                <rect x="24" y="168" width="9" height="28" rx="2" fill="#1f4d3a" /><rect x="40" y="162" width="8" height="34" rx="2" fill="#3d2a4d" />
                <rect x="55" y="172" width="10" height="24" rx="2" fill="#4d3a1f" />
                <rect x="330" y="166" width="9" height="30" rx="2" fill="#1f3d4d" /><rect x="346" y="172" width="8" height="24" rx="2" fill="#4d1f2a" />
                <rect x="360" y="160" width="10" height="36" rx="2" fill="#2a4d1f" />
            </g>
            {/* barra */}
            <rect y="256" width="400" height="34" fill="#3a2416" />
            <rect y="252" width="400" height="8" rx="2" fill="url(#orbBarraTop)" />
            <rect y="252" width="400" height="2" fill="rgba(255,255,255,0.2)" />
            {/* Viñeta suave, solo en los bordes — antes era un velo parejo de
                0.16 sobre TODA la escena y hundía el dardo contra el fondo. */}
            <rect width="400" height="290" fill="url(#orbVinieta)" />
        </svg>
    )
}

function Diana({ estado }: { estado: EstadoTiro }) {
    const rot = estado === 'acierto' ? 'rotate(6deg)' : 'none'
    return (
        <svg width="96" height="96" viewBox="0 0 96 96" fill="none" style={{ display: 'block', transform: rot, transition: 'transform 240ms ease-out' }}>
            <circle cx="48" cy="48" r="46" fill="#1c1917" />
            <circle cx="48" cy="48" r="43" fill="#0c0a09" stroke="#57534e" strokeWidth="1.5" />
            {/* gajos alternados */}
            <g>
                {Array.from({ length: 12 }).map((_, i) => (
                    <path key={i} d={`M48 48 L${48 + 40 * Math.cos((i * 30 - 90) * Math.PI / 180)} ${48 + 40 * Math.sin((i * 30 - 90) * Math.PI / 180)} A40 40 0 0 1 ${48 + 40 * Math.cos(((i + 1) * 30 - 90) * Math.PI / 180)} ${48 + 40 * Math.sin(((i + 1) * 30 - 90) * Math.PI / 180)} Z`}
                        fill={i % 2 === 0 ? '#f5f0e4' : '#1c1917'} />
                ))}
            </g>
            <circle cx="48" cy="48" r="28" fill="none" stroke="#dc2626" strokeWidth="5" />
            <circle cx="48" cy="48" r="16" fill="none" stroke="#16a34a" strokeWidth="5" />
            <circle cx="48" cy="48" r="9" fill="#dc2626" />
            <circle cx="48" cy="48" r="4" fill="#16a34a" />
        </svg>
    )
}

// Dardo apuntando hacia ARRIBA (la dirección en la que viaja). Se dibuja
// derecho en vez de con un rotate(-90) sobre un viewBox chico como estaba
// antes: así quedaba de ~22×10px y prácticamente no se veía contra el fondo
// oscuro del bar.
function Dardo() {
    return (
        <svg width="26" height="54" viewBox="0 0 26 54" fill="none" style={{ display: 'block' }}>
            {/* punta */}
            <path d="M13 0 L18 14 L8 14 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.8" />
            {/* cuerpo */}
            <rect x="9" y="13" width="8" height="24" rx="2" fill="#dc2626" />
            <rect x="10.5" y="15" width="2" height="20" rx="1" fill="rgba(255,255,255,0.4)" />
            {/* aletas */}
            <path d="M4 52 L13 36 L22 52 L13 46 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />
        </svg>
    )
}

// ─── FISH · Pescá el premio ───────────────────────────────────────────────
// Bajo el agua: rayos de sol, burbujas, algas. Acá el anzuelo CAE desde
// arriba y lo que oscila es el pez (dirección 'soltar').

function FondoAgua() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <linearGradient id="orbAgua" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4bb3d4" /><stop offset="55%" stopColor="#1c6f9c" /><stop offset="100%" stopColor="#0c3f63" />
                </linearGradient>
                <linearGradient id="orbRayo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(255,255,255,0.34)" /><stop offset="100%" stopColor="rgba(255,255,255,0)" />
                </linearGradient>
            </defs>
            <rect width="400" height="290" fill="url(#orbAgua)" />
            {/* rayos de sol */}
            <g fill="url(#orbRayo)">
                <path d="M60 0 L96 0 L142 220 L100 220 Z" /><path d="M180 0 L206 0 L232 210 L200 210 Z" />
                <path d="M290 0 L322 0 L344 200 L308 200 Z" />
            </g>
            {/* superficie */}
            <path d="M0 8 Q40 0 80 8 T160 8 T240 8 T320 8 T400 8 L400 0 L0 0 Z" fill="rgba(255,255,255,0.35)" />
            {/* burbujas */}
            <g fill="rgba(255,255,255,0.4)">
                <circle cx="54" cy="150" r="4" /><circle cx="62" cy="124" r="2.6" /><circle cx="50" cy="100" r="3.2" />
                <circle cx="330" cy="168" r="3.4" /><circle cx="340" cy="140" r="2.2" /><circle cx="326" cy="116" r="4" />
            </g>
            {/* fondo arenoso + algas */}
            <path d="M0 262 Q60 246 120 258 T260 254 T400 262 L400 290 L0 290 Z" fill="#c9a86a" />
            <path d="M0 268 Q60 254 120 264 T260 260 T400 268 L400 290 L0 290 Z" fill="#a98a51" />
            <g stroke="#16794f" strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.9">
                <path d="M40 268 Q30 240 44 216 Q52 200 44 184" /><path d="M62 270 Q74 246 62 224" />
                <path d="M346 268 Q358 242 344 218 Q336 202 346 188" /><path d="M320 270 Q310 250 322 230" />
            </g>
        </svg>
    )
}

function Pez({ estado }: { estado: EstadoTiro }) {
    return (
        <svg width="76" height="46" viewBox="0 0 76 46" fill="none" style={{ display: 'block', transform: estado === 'acierto' ? 'rotate(-16deg)' : 'none', transition: 'transform 240ms ease-out' }}>
            <defs>
                <linearGradient id="orbPez" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" /><stop offset="100%" stopColor="#ea7317" />
                </linearGradient>
            </defs>
            <path d="M70 23 L52 10 L52 36 Z" fill="#ea7317" />
            <ellipse cx="32" cy="23" rx="24" ry="14" fill="url(#orbPez)" />
            <path d="M30 9 Q34 2 42 8" stroke="#c2410c" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M30 37 Q34 44 42 38" stroke="#c2410c" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="18" cy="20" r="3.6" fill="#fff" /><circle cx="17" cy="20" r="1.9" fill="#1f2937" />
            <path d="M44 14 Q48 23 44 32" stroke="#c2410c" strokeWidth="1.6" fill="none" />
        </svg>
    )
}

// Anzuelo con boya y línea. Más grande y con más contraste que la primera
// versión (era un trazo gris de 1.6px que se perdía contra el azul del agua).
function Anzuelo() {
    return (
        <svg width="30" height="72" viewBox="0 0 30 72" fill="none" style={{ display: 'block' }}>
            {/* línea */}
            <path d="M15 0 V40" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M15 0 V40" stroke="rgba(15,23,42,0.25)" strokeWidth="0.8" />
            {/* boya */}
            <circle cx="15" cy="40" r="6" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
            <circle cx="13" cy="38" r="1.8" fill="rgba(255,255,255,0.65)" />
            {/* gancho */}
            <path d="M15 46 V56 Q15 66 8 66 Q1 66 4 57" stroke="#e2e8f0" strokeWidth="3.2" fill="none" strokeLinecap="round" />
            <path d="M15 46 V56 Q15 66 8 66 Q1 66 4 57" stroke="rgba(15,23,42,0.3)" strokeWidth="1" fill="none" strokeLinecap="round" />
        </svg>
    )
}

// ─── GOLF · Hoyo en uno ───────────────────────────────────────────────────
// Campo al atardecer: colinas, arboleda y green rayado con la bandera.

function FondoGolf() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <linearGradient id="orbCieloGolf" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5eb3e4" /><stop offset="70%" stopColor="#bfe3f2" /><stop offset="100%" stopColor="#ffe9b8" />
                </linearGradient>
                <linearGradient id="orbGreen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5aa84a" /><stop offset="100%" stopColor="#3d7f33" />
                </linearGradient>
            </defs>
            <rect width="400" height="290" fill="url(#orbCieloGolf)" />
            <circle cx="326" cy="52" r="26" fill="#fff3c4" opacity="0.9" />
            {/* nubes */}
            <g fill="rgba(255,255,255,0.85)">
                <ellipse cx="70" cy="42" rx="30" ry="13" /><ellipse cx="96" cy="38" rx="22" ry="15" />
                <ellipse cx="214" cy="26" rx="24" ry="10" /><ellipse cx="236" cy="24" rx="18" ry="12" />
            </g>
            {/* colinas */}
            <path d="M0 150 Q70 112 150 148 Q220 178 300 142 Q356 118 400 148 L400 290 L0 290 Z" fill="#7cb85f" />
            <path d="M0 176 Q90 146 180 178 Q270 208 400 172 L400 290 L0 290 Z" fill="#67a44e" />
            {/* arboleda */}
            <g>
                {[28, 62, 96, 300, 336, 370].map((x, i) => (
                    <g key={x}>
                        <rect x={x - 3} y={150 - (i % 2) * 6} width="6" height="26" fill="#5c3a21" />
                        <circle cx={x} cy={142 - (i % 2) * 6} r="17" fill="#2f7d3e" />
                        <circle cx={x - 9} cy={150 - (i % 2) * 6} r="12" fill="#37904a" />
                        <circle cx={x + 9} cy={150 - (i % 2) * 6} r="12" fill="#276b35" />
                    </g>
                ))}
            </g>
            {/* green rayado */}
            <path d="M0 198 Q200 176 400 198 L400 290 L0 290 Z" fill="url(#orbGreen)" />
            <g fill="rgba(255,255,255,0.06)">
                {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={i * 68} y={198} width="34" height="92" />)}
            </g>
        </svg>
    )
}

// Capa de ATRÁS: bandera, mástil y el borde del hoyo.
function HoyoGolf({ estado }: { estado: EstadoTiro }) {
    return (
        <svg width="70" height="104" viewBox="0 0 70 104" fill="none" style={{ display: 'block' }}>
            {/* bandera — flamea un poco más fuerte al acertar */}
            <rect x="33" y="8" width="3" height="78" fill="#e2e8f0" />
            <path d={estado === 'acierto' ? 'M36 10 L64 20 L36 30 Z' : 'M36 10 L60 19 L36 28 Z'} fill="#dc2626"
                style={{ transition: 'd 200ms ease-out' }} />
            <ellipse cx="34" cy="90" rx="17" ry="6" fill="#2b5c25" />
        </svg>
    )
}

// Capa de ADELANTE: la boca oscura del hoyo. Va sobre la pelota, así al
// llegar se ve DESAPARECER adentro en vez de quedar apoyada encima.
function HoyoGolfFrente() {
    return (
        <svg width="70" height="104" viewBox="0 0 70 104" fill="none" style={{ display: 'block' }}>
            <ellipse cx="34" cy="88" rx="14" ry="5" fill="#12210f" />
            <path d="M20 88 A14 5 0 0 1 48 88" stroke="rgba(0,0,0,0.45)" strokeWidth="2" fill="none" />
        </svg>
    )
}

function PelotaGolf() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{ display: 'block' }}>
            <defs>
                <radialGradient id="orbPelotaG" cx="34%" cy="28%" r="76%">
                    <stop offset="0%" stopColor="#ffffff" /><stop offset="72%" stopColor="#eef2f6" /><stop offset="100%" stopColor="#9fb0bf" />
                </radialGradient>
            </defs>
            <circle cx="12" cy="12" r="11" fill="url(#orbPelotaG)" stroke="#94a3b8" strokeWidth="0.8" />
            <g fill="rgba(148,163,184,0.5)">
                <circle cx="9" cy="8" r="1.1" /><circle cx="14" cy="7" r="1.1" /><circle cx="17" cy="12" r="1.1" />
                <circle cx="12" cy="12" r="1.1" /><circle cx="8" cy="14" r="1.1" /><circle cx="14" cy="17" r="1.1" />
            </g>
        </svg>
    )
}

// ─── CUT · Cortá el hilo ──────────────────────────────────────────────────
// Ciudad de noche: un globo pasea la etiqueta del descuento y hay que cortar
// el hilo justo cuando está sobre la caja. Único juego donde el proyectil no
// sale del centro: la etiqueta cae desde donde estaba el globo (direccion
// 'cortar'), así fallar se VE — la etiqueta cae al costado de la caja.
//
// La caja se dibuja en el fondo, centrada y del ancho exacto de la zona de
// acierto (ZONA = 38%-62% de 400px → x de 152 a 248): lo que ves es
// literalmente el margen que tenés, no una referencia decorativa.

function FondoCiudad() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <linearGradient id="orbCieloCiudad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0a1024" /><stop offset="60%" stopColor="#16294d" /><stop offset="100%" stopColor="#294066" />
                </linearGradient>
                <linearGradient id="orbCaja" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d9a066" /><stop offset="100%" stopColor="#b07a42" />
                </linearGradient>
            </defs>
            <rect width="400" height="290" fill="url(#orbCieloCiudad)" />
            {/* luna */}
            <circle cx="336" cy="42" r="19" fill="#fdf6d8" opacity="0.95" />
            <circle cx="328" cy="37" r="16" fill="#16294d" opacity="0.75" />
            {/* estrellas */}
            <g fill="#fff">
                {[[30, 26, 1.1], [92, 16, .9], [148, 40, 1], [212, 22, 1.2], [268, 52, .9],
                  [60, 62, .8], [180, 70, .9], [300, 20, 1], [372, 76, .9], [120, 92, .8]].map(([x, y, r], i) => (
                    <circle key={i} cx={x} cy={y} r={r} opacity={0.55 + (i % 3) * 0.15} />
                ))}
            </g>
            {/* skyline lejano */}
            <g fill="#0d1730" opacity="0.9">
                <rect x="0" y="150" width="46" height="140" /><rect x="52" y="128" width="34" height="162" />
                <rect x="300" y="140" width="42" height="150" /><rect x="352" y="120" width="48" height="170" />
            </g>
            {/* skyline cercano */}
            <g fill="#060c1c">
                <rect x="22" y="176" width="58" height="114" /><rect x="88" y="158" width="44" height="132" />
                <rect x="138" y="188" width="38" height="102" /><rect x="252" y="170" width="46" height="120" />
                <rect x="304" y="192" width="40" height="98" /><rect x="348" y="164" width="52" height="126" />
            </g>
            {/* ventanas encendidas */}
            <g fill="#f6c453">
                {[[32, 188], [46, 188], [60, 188], [32, 206], [60, 206], [32, 224], [46, 224],
                  [98, 170], [112, 170], [98, 188], [126, 188], [112, 206], [98, 224],
                  [148, 200], [162, 200], [148, 218], [162, 236],
                  [262, 182], [276, 182], [262, 200], [288, 200], [276, 218],
                  [314, 204], [328, 204], [314, 222],
                  [358, 176], [372, 176], [386, 176], [358, 194], [386, 194], [372, 212]].map(([x, y], i) => (
                    <rect key={i} x={x} y={y} width="8" height="10" opacity={i % 4 === 0 ? 0.55 : 0.9} />
                ))}
            </g>
            {/* vereda */}
            <rect y="272" width="400" height="18" fill="#1b2740" />
            <rect y="272" width="400" height="2" fill="rgba(255,255,255,0.14)" />
            {/* Caja, parte de ATRÁS (interior). El ancho es EXACTAMENTE el de
                la zona de acierto (x 152→248 = 38%-62%): lo que ves es
                literalmente el margen que tenés, no una referencia
                decorativa. La cara delantera va en FondoFrenteCiudad. */}
            <path d="M158 236 L242 236 L238 274 L162 274 Z" fill="#4a2d16" />
            <path d="M158 236 L242 236 L236 246 L164 246 Z" fill="#33200f" />
        </svg>
    )
}

// Cara delantera + solapas de la caja: van POR DELANTE de la etiqueta que
// cae, así se la ve entrar y quedar adentro en vez de apoyada encima.
function FondoFrenteCiudad() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <linearGradient id="orbCajaF" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d9a066" /><stop offset="100%" stopColor="#a97038" />
                </linearGradient>
            </defs>
            {/* solapas abiertas */}
            <path d="M158 236 L142 226 L148 248 L158 252 Z" fill="#c99a62" />
            <path d="M242 236 L258 226 L252 248 L242 252 Z" fill="#b98a52" />
            {/* cara delantera */}
            <path d="M158 252 L242 252 L238 274 L162 274 Z" fill="url(#orbCajaF)" />
            <path d="M158 252 L242 252 L238 274 L162 274 Z" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="1.2" />
            <rect x="192" y="252" width="16" height="22" fill="rgba(0,0,0,0.12)" />
        </svg>
    )
}

// Globo con la etiqueta del descuento colgando de un hilo.
function GloboDescuento({ estado, etiqueta }: { estado: EstadoTiro; etiqueta?: string }) {
    // Al cortar, el globo se va para arriba aliviado del peso.
    const subio = estado !== 'moviendo'
    return (
        <svg width="86" height="150" viewBox="0 0 86 150" fill="none" style={{ display: 'block' }}>
            <defs>
                <radialGradient id="orbGlobo" cx="36%" cy="28%" r="72%">
                    <stop offset="0%" stopColor="#fca5a5" /><stop offset="60%" stopColor="#ef4444" /><stop offset="100%" stopColor="#991b1b" />
                </radialGradient>
            </defs>
            <g style={{ transform: subio ? 'translateY(-10px)' : 'none', transition: 'transform 320ms ease-out' }}>
                <ellipse cx="43" cy="36" rx="27" ry="32" fill="url(#orbGlobo)" />
                <ellipse cx="34" cy="24" rx="8" ry="11" fill="rgba(255,255,255,0.35)" />
                <path d="M39 67 L47 67 L43 74 Z" fill="#991b1b" />
            </g>
            {/* hilo — desaparece al cortarlo */}
            {!subio && <path d="M43 74 Q46 88 43 100" stroke="#e2e8f0" strokeWidth="1.6" fill="none" />}
            {/* etiqueta colgando — solo mientras no se cortó */}
            {!subio && (
                <g>
                    <rect x="18" y="100" width="50" height="30" rx="6" fill="#fff" stroke="#cbd5e1" strokeWidth="1.5" />
                    <circle cx="43" cy="105" r="2.4" fill="#94a3b8" />
                    <text x="43" y="122" textAnchor="middle" fontSize="15" fontWeight="800" fill="#16a34a" fontFamily="system-ui, sans-serif">{etiqueta ?? '%'}</text>
                </g>
            )}
        </svg>
    )
}

// La etiqueta que cae hacia la caja. Es lo que "se corta".
function EtiquetaCayendo({ etiqueta }: { etiqueta?: string }) {
    return (
        <svg width="54" height="34" viewBox="0 0 54 34" fill="none" style={{ display: 'block' }}>
            <rect x="2" y="2" width="50" height="30" rx="6" fill="#fff" stroke="#cbd5e1" strokeWidth="1.5" />
            <circle cx="27" cy="7" r="2.4" fill="#94a3b8" />
            <text x="27" y="24" textAnchor="middle" fontSize="15" fontWeight="800" fill="#16a34a" fontFamily="system-ui, sans-serif">{etiqueta ?? '%'}</text>
        </svg>
    )
}

// Tijera — se muestra en la intro como ícono de la mecánica.
export function TijeraIcon({ size = 24, color = 'currentColor' }: { size?: number; color?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" />
            <path d="M20 4 L8.12 15.88 M14.47 14.48 L20 20 M8.12 8.12 L12 12" />
        </svg>
    )
}

// ─── SANTA · Papá Noel tira regalos ───────────────────────────────────────
// Juego de temporada (2026-12-13), traído del que se hizo para una tienda
// cliente: Papá Noel pasa en su trineo de un lado al otro con un regalo
// colgando y hay que soltarlo justo sobre la chimenea. Es la misma mecánica
// que la tijera (direccion 'cortar'): el regalo cae desde donde estaba el
// trineo, así fallar se VE — cae en el techo, al costado de la chimenea.
//
// Igual que la caja de la tijera, la boca de la chimenea mide exactamente la
// zona de acierto (x 152→248 = 38%-62%). Va en dos capas: el borde de atrás y
// el hueco en el Fondo, y el borde de adelante con el cuerpo de ladrillos en
// FondoFrenteNavidad, que tapa el regalo cuando entra.
//
// El trineo se dibuja de frente y simétrico (sin renos): va y viene, y uno
// mirando hacia un costado se vería andar marcha atrás la mitad del tiempo.
//
// Tiene su propio dibujo navideño y no acepta temáticas (ver
// JUEGOS_CON_DISENO_PROPIO en escenasTematicas.tsx).

// Copos que caen. Posiciones fijas (nada de Math.random: el SVG se renderiza
// también en el servidor y tiene que salir igual). La animación es solo CSS y
// se apaga con prefers-reduced-motion.
const COPOS: [number, number, number, number][] = [
    [18, 30, 1.6, 0], [52, 90, 1.2, 1.8], [84, 12, 2, 0.6], [118, 140, 1.4, 2.6], [146, 60, 1.8, 1.1],
    [176, 110, 1.2, 3.1], [214, 40, 1.6, 0.3], [242, 150, 2, 2.2], [270, 80, 1.3, 1.5], [298, 20, 1.8, 2.9],
    [326, 120, 1.4, 0.9], [356, 64, 2, 1.9], [384, 150, 1.2, 0.4], [34, 180, 1.4, 2.4], [362, 196, 1.6, 1.3],
]

function FondoNavidad() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <linearGradient id="orbCieloNavidad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0b1d3a" /><stop offset="70%" stopColor="#1d3a63" /><stop offset="100%" stopColor="#2c4f7c" />
                </linearGradient>
                <style>{`
                    @keyframes orbSantaCopo { from { transform: translateY(-40px) } to { transform: translateY(330px) } }
                    .orbSantaCopo { animation: orbSantaCopo 9s linear infinite }
                    @media (prefers-reduced-motion: reduce) { .orbSantaCopo { animation: none } }
                `}</style>
            </defs>
            <rect width="400" height="290" fill="url(#orbCieloNavidad)" />
            {/* luna */}
            <circle cx="344" cy="40" r="18" fill="#fdf6d8" />
            <circle cx="352" cy="35" r="15" fill="#13284a" />
            {/* estrellas */}
            <g fill="#fff">
                {[[26, 22, 1.1], [70, 48, .8], [104, 18, 1], [160, 34, .9], [232, 16, 1.1],
                  [258, 56, .8], [296, 30, 1], [388, 70, .9], [130, 70, .8], [200, 62, .7]].map(([x, y, r], i) => (
                    <circle key={i} cx={x} cy={y} r={r} opacity={0.55 + (i % 3) * 0.15} />
                ))}
            </g>
            {/* casas lejanas, con nieve en el techo y ventanas encendidas */}
            <g fill="#132a4b">
                <path d="M0 200 L30 176 L60 200 V290 H0 Z" /><path d="M54 212 L92 182 L130 212 V290 H54 Z" />
                <path d="M270 206 L306 178 L342 206 V290 H270 Z" /><path d="M336 196 L368 170 L400 196 V290 H336 Z" />
            </g>
            <g fill="#e8eef5" opacity="0.85">
                <path d="M0 200 L30 176 L60 200 L56 203 L30 182 L4 203 Z" /><path d="M54 212 L92 182 L130 212 L126 215 L92 188 L58 215 Z" />
                <path d="M270 206 L306 178 L342 206 L338 209 L306 184 L274 209 Z" /><path d="M336 196 L368 170 L400 196 L396 199 L368 176 L340 199 Z" />
            </g>
            <g fill="#f6c453">
                {[[18, 214], [36, 214], [72, 226], [104, 226], [88, 244], [288, 222], [318, 222], [352, 210], [376, 210], [362, 230]].map(([x, y], i) => (
                    <rect key={i} x={x} y={y} width="9" height="11" rx="1" opacity={i % 3 === 0 ? 0.6 : 0.9} />
                ))}
            </g>
            {/* techo de la casa de adelante */}
            <rect y="262" width="400" height="28" fill="#5a2a26" />
            <g stroke="rgba(0,0,0,0.22)" strokeWidth="1">
                <path d="M0 276 H400 M0 286 H400" />
            </g>
            <path d="M0 266 Q10 258 20 264 T40 264 T60 264 T80 264 T100 264 T120 264 T140 264 T160 264 T180 264 T200 264 T220 264 T240 264 T260 264 T280 264 T300 264 T320 264 T340 264 T360 264 T380 264 T400 264 V260 H0 Z" fill="#f4f8fb" />
            {/* Chimenea, capa de ATRÁS: borde nevado de atrás y el hueco. */}
            <rect x="152" y="232" width="96" height="12" rx="6" fill="#f4f8fb" />
            <ellipse cx="200" cy="241" rx="40" ry="5" fill="#1a0f0c" />
            {/* nieve cayendo */}
            <g fill="#fff" opacity="0.85">
                {COPOS.map(([x, y, r, d], i) => (
                    <circle key={i} cx={x} cy={y} r={r} className="orbSantaCopo" style={{ animationDelay: `${-d * 3}s` }} />
                ))}
            </g>
        </svg>
    )
}

// Borde de adelante y cuerpo de ladrillos de la chimenea: van POR DELANTE del
// regalo que cae, así se lo ve entrar en vez de quedar apoyado arriba.
function FondoFrenteNavidad() {
    return (
        <svg width="100%" height="100%" viewBox="0 0 400 290" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
            <defs>
                <pattern id="orbLadrilloChimenea" width="26" height="12" patternUnits="userSpaceOnUse" x="161" y="248">
                    <rect width="26" height="12" fill="#a3402f" />
                    <path d="M0 11.5 H26 M13 0 V6 M0 6 H26 M0 6 V12 M26 6 V12" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
                </pattern>
            </defs>
            <rect x="160" y="246" width="80" height="24" fill="url(#orbLadrilloChimenea)" />
            <rect x="160" y="246" width="80" height="4" fill="rgba(0,0,0,0.25)" />
            {/* borde nevado de adelante */}
            <path d="M152 241 Q200 248 248 241 V246 Q248 251 242 251 H158 Q152 251 152 246 Z" fill="#f4f8fb" />
            {/* nieve acumulada al pie, sobre el techo */}
            <path d="M154 270 Q170 262 186 268 Q200 262 214 268 Q230 262 246 270 Z" fill="#f4f8fb" />
        </svg>
    )
}

// El regalo, igual colgando del trineo que cayendo: caja roja con moño dorado
// y el descuento escrito en la caja. 44×40.
function DibujoRegalo({ etiqueta }: { etiqueta?: string }) {
    return (
        <>
            <rect x="4" y="13" width="36" height="27" rx="3" fill="#c41e31" />
            <rect x="2" y="10" width="40" height="8" rx="2" fill="#a3172b" />
            <rect x="2" y="15" width="40" height="3" fill="#e8b84a" />
            <path d="M22 10 C14 0 6 4 12 9 Z M22 10 C30 0 38 4 32 9 Z" fill="#e8b84a" />
            <circle cx="22" cy="10" r="3" fill="#d4a03a" />
            <text x="22" y="34" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">{etiqueta ?? '%'}</text>
        </>
    )
}

// Papá Noel de frente en su trineo, con el regalo colgando de una cinta. El
// borde de abajo del regalo cae justo en y=132, que es de donde la mecánica
// hace salir el proyectil en 'cortar' (JuegoInline: origenY).
function TrineoPapaNoel({ estado, etiqueta }: { estado: EstadoTiro; etiqueta?: string }) {
    // Al soltar el regalo, el trineo sube un poco, aliviado del peso.
    const solto = estado !== 'moviendo'
    return (
        <svg width="140" height="150" viewBox="0 0 140 150" fill="none" style={{ display: 'block' }}>
            <g style={{ transform: solto ? 'translateY(-8px)' : 'none', transition: 'transform 320ms ease-out' }}>
                {/* bolsas de regalos a los costados */}
                <circle cx="40" cy="44" r="13" fill="#7a4b2a" />
                <circle cx="100" cy="44" r="13" fill="#7a4b2a" />
                <path d="M36 32 Q40 28 44 32 M96 32 Q100 28 104 32" stroke="#e8b84a" strokeWidth="2" />
                {/* Papá Noel: cuerpo, cinturón, cara, barba y gorro */}
                <circle cx="70" cy="46" r="16" fill="#c41e31" />
                <rect x="55" y="48" width="30" height="5" fill="#1f1a17" />
                <rect x="66" y="47" width="8" height="7" rx="1" fill="none" stroke="#e8b84a" strokeWidth="1.6" />
                <circle cx="70" cy="22" r="10" fill="#f1c9a5" />
                <path d="M59 22 Q60 40 70 42 Q80 40 81 22 Q76 30 70 30 Q64 30 59 22 Z" fill="#fff" />
                <circle cx="66" cy="20" r="1.4" fill="#2b1d16" /><circle cx="74" cy="20" r="1.4" fill="#2b1d16" />
                <circle cx="70" cy="25" r="2" fill="#e88a7a" />
                <path d="M59 15 Q62 0 74 2 Q84 4 88 12 L80 14 Z" fill="#c41e31" />
                <circle cx="89" cy="12" r="3.5" fill="#fff" />
                <rect x="57" y="12" width="26" height="6" rx="3" fill="#fff" />
                {/* trineo, simétrico */}
                <path d="M22 54 H118 Q122 54 121 60 L117 74 Q116 78 112 78 H28 Q24 78 23 74 L19 60 Q18 54 22 54 Z" fill="#b3122b" />
                <path d="M24 60 H116" stroke="#e8b84a" strokeWidth="3" />
                <path d="M36 78 V86 M104 78 V86" stroke="#e8b84a" strokeWidth="2.5" />
                <path d="M14 82 Q10 90 18 90 H122 Q130 90 126 82" stroke="#e8b84a" strokeWidth="3" fill="none" strokeLinecap="round" />
            </g>
            {/* cinta y regalo — desaparecen al soltarlo */}
            {!solto && (
                <>
                    <path d="M70 90 V94" stroke="#e8b84a" strokeWidth="1.6" />
                    <g transform="translate(48 92)"><DibujoRegalo etiqueta={etiqueta} /></g>
                </>
            )}
        </svg>
    )
}

// El regalo que cae hacia la chimenea.
function RegaloCayendo({ etiqueta }: { etiqueta?: string }) {
    return (
        <svg width="44" height="40" viewBox="0 0 44 40" fill="none" style={{ display: 'block' }}>
            <DibujoRegalo etiqueta={etiqueta} />
        </svg>
    )
}

// ─── Registro ─────────────────────────────────────────────────────────────

// OJO con `destinoY`: es dónde TERMINA el proyectil, y tiene que caer justo
// en la boca del objetivo, si no se ve quedarse corto aunque el tiro haya
// sido bueno. Dos cosas a tener en cuenta al calcularlo:
//
//  1. La boca del objetivo, medida desde ABAJO de la escena:
//        boca = ALTO_ESCENA - (objetivoTop + <y de la boca dentro del SVG>)
//  2. `destinoY` posiciona el BORDE INFERIOR del proyectil (es un `bottom`),
//     no su centro. Para uno chico y simétrico (una pelota) alcanza con
//     restarle medio alto; para uno alto y asimétrico (el dardo, que apunta
//     hacia arriba y cuya punta está en el TOPE de su SVG) hay que restarle
//     casi todo el alto, si no queda flotando muy por encima del objetivo:
//        destinoY = boca - <distancia de la punta al borde inferior del SVG>
//
// La primera versión tenía 3 escenas desalineadas 25-45px por (1) y el dardo
// 54px por (2). Nada de esto se ve leyendo el código: salió de renderizar las
// escenas a un HTML estático con el proyectil ya en su posición final y
// mirarlas. Si tocás objetivoTop, el SVG del objetivo o el del proyectil,
// recalculá y volvé a mirarlo.
export const ESCENAS: Record<string, EscenaConfig> = {
    HOOP: {
        instruccion: 'Tocá la cancha para tirar',
        // aro: cy=57 → boca 290-(14+57)=219. Pelota de 34px, centro a mitad:
        // 219 - 17 = 202.
        objetivoTop: 14, amplitud: 36, destinoY: 202, pico: 118, picoFallo: 136,
        direccion: 'lanzar', Fondo: FondoCancha,
        Objetivo: AroCanasta, ObjetivoFrente: AroCanastaFrente, Proyectil: PelotaBasquet,
    },
    GOAL: {
        instruccion: 'Tocá la cancha para patear',
        // objetivoTop 118 (no 96): con 96 el arco quedaba flotando sobre la
        // tribuna en vez de apoyar en el césped, que arranca en y=185.
        // boca: y≈45 → 290-(118+45)=127. Pelota de 30px: 127 - 15 = 112.
        objetivoTop: 118, amplitud: 32, destinoY: 112, pico: 96, picoFallo: 116,
        direccion: 'lanzar', Fondo: FondoEstadio,
        Objetivo: ArcoFutbol, ObjetivoFrente: ArcoFutbolFrente, Proyectil: PelotaFutbol,
    },
    DART: {
        instruccion: 'Tocá para lanzar el dardo',
        // centro de la diana: cy=48 → 202. El dardo apunta hacia arriba y su
        // punta está en el TOPE de un SVG de 54px: 202 - 54 = 148.
        objetivoTop: 40, amplitud: 34, destinoY: 148, pico: 96, picoFallo: 118,
        direccion: 'lanzar', Fondo: FondoBar, Objetivo: Diana, Proyectil: Dardo,
    },
    FISH: {
        instruccion: 'Tocá para soltar el anzuelo',
        // el pez nada a media agua: cy≈23 → 91. El gancho del anzuelo está
        // casi al pie de su SVG (y≈66 de 72), así que apenas se corrige.
        objetivoTop: 176, amplitud: 34, destinoY: 85, pico: 0, picoFallo: 0,
        direccion: 'soltar', Fondo: FondoAgua, Objetivo: Pez, Proyectil: Anzuelo,
    },
    GOLF: {
        instruccion: 'Tocá para pegarle',
        // boca del hoyo: cy=88 → 52. Pelota de 20px: 52 - 10 = 42.
        objetivoTop: 150, amplitud: 33, destinoY: 42, pico: 124, picoFallo: 146,
        direccion: 'lanzar', Fondo: FondoGolf,
        Objetivo: HoyoGolf, ObjetivoFrente: HoyoGolfFrente, Proyectil: PelotaGolf,
    },
    CUT: {
        instruccion: 'Tocá para cortar el hilo',
        // El globo cuelga arriba; la etiqueta cae desde donde esté al cortar
        // hasta la boca de la caja (y=248 en el fondo → 290-248 = 42, menos
        // el alto de la etiqueta para que entre y no quede apoyada arriba).
        // destinoY 28: la etiqueta (34px) queda medio metida en la caja —
        // la cara delantera le tapa la mitad de abajo, así se lee que entró
        // pero el % sigue visible.
        objetivoTop: 8, amplitud: 34, destinoY: 28, pico: 0, picoFallo: 0,
        direccion: 'cortar', ritmo: 'irregular',
        Fondo: FondoCiudad, FondoFrente: FondoFrenteCiudad,
        Objetivo: GloboDescuento, Proyectil: EtiquetaCayendo,
    },
    SANTA: {
        instruccion: 'Tocá para soltar el regalo',
        // El regalo cuelga con el borde de abajo en y=132 del trineo (origen
        // de 'cortar'). destinoY 24: el borde de abajo termina en y=266,
        // detrás del cuerpo de la chimenea, y apenas asoma el moño sobre el
        // borde nevado. Fallar cae a la misma altura, que es el techo (y≈262):
        // el regalo queda apoyado al costado de la chimenea.
        objetivoTop: 8, amplitud: 34, destinoY: 24, pico: 0, picoFallo: 0,
        direccion: 'cortar',
        Fondo: FondoNavidad, FondoFrente: FondoFrenteNavidad,
        Objetivo: TrineoPapaNoel, Proyectil: RegaloCayendo,
    },
}
