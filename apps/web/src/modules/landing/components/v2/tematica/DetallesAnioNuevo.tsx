// Los detalles de Año Nuevo de la portada: el año en globos metalizados atados al
// contador, y el brindis con las cañitas voladoras en el horizonte del planeta.
//
// Los globos cuentan el cambio de año (pedido de Alan, 30/12/2026): el número que
// viene empuja al que se va desde abajo, un poco más cada día. A la medianoche de
// Argentina el viejo se suelta y se va volando, el nuevo ocupa su lugar y se pide
// la tanda grande de fuegos (EVENTO_FINALE). Quien entra el 1 de enero ve ese
// mismo cambio apenas carga la página.
//
// Mismo criterio que Navidad: dibujos propios en SVG, con el azul de la fiesta y
// plata; el dorado va SOLO en el globo que llega, en la bebida y en alguna chispa.
// Es del dibujo, no de la marca: el título, el planeta y los botones no cambian.
//
// Los dibujos son decoración (aria-hidden); lo que se lee es el contador. Con
// «menos movimiento» los globos quedan quietos y el cambio es directo.

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { asomoDelNuevo, cambioDeAnio, partesDeCuenta } from '@/lib/sitio/anioNuevo';
import { ahora } from '@/lib/sitio/local';
import type { PuntoDelHorizonte } from './DetallesNavidad';
import { EVENTO_FINALE, ORO } from './fuegos';

// ── La hora ──────────────────────────────────────────────────────────────────

// Avisa justo cuando cambia el segundo, para que el contador no salte de a dos.
function cadaSegundo(aviso: () => void) {
    let reloj = 0;
    const programar = () => { reloj = window.setTimeout(() => { aviso(); programar(); }, 1000 - (ahora() % 1000) + 5); };
    programar();
    return () => window.clearTimeout(reloj);
}
const segundoActual = () => Math.floor(ahora() / 1000) * 1000;
/** La hora, al segundo. null en el servidor: no sabe qué hora es para quien mira. */
const useHora = () => useSyncExternalStore<number | null>(cadaSegundo, segundoActual, () => null);

// ── Los globos ───────────────────────────────────────────────────────────────

// El recorrido de cada número en una caja de 72 × 100. El globo es ese trazo, gordo y redondeado.
const NUMEROS: Record<string, string> = {
    0: 'M36 15C49 15 57 28 57 50C57 72 49 85 36 85C23 85 15 72 15 50C15 28 23 15 36 15Z',
    1: 'M21 29L39 16V85',
    2: 'M16 34C16 22 24 15 36 15C48 15 56 22 56 34C56 50 34 60 17 85H57',
    3: 'M17 20C40 9 56 18 54 32C53 43 44 48 33 48C47 48 57 55 57 67C57 83 36 91 15 80',
    4: 'M43 85V16L14 63H58',
    5: 'M53 15H22L19 46C33 38 56 43 56 64C56 84 33 91 15 79',
    6: 'M50 15C30 21 16 40 16 63C16 77 24 85 36 85C48 85 57 77 57 65C57 53 48 46 37 46C27 46 19 52 16 63',
    7: 'M15 16H57C46 34 37 57 34 85',
    8: 'M36 48C25 48 18 41 18 32C18 22 26 15 36 15C46 15 54 22 54 32C54 41 47 48 36 48C24 48 15 56 15 67C15 78 24 85 36 85C48 85 57 78 57 67C57 56 48 48 36 48Z',
    9: 'M22 85C42 79 56 60 56 37C56 23 48 15 36 15C24 15 15 23 15 35C15 47 24 54 35 54C45 54 53 48 56 37',
};

interface Metal { borde: string; base: string; luz: string; sombra: string }
const PLATA: Metal = { borde: '#64748b', base: '#b9c6d8', luz: '#f4f8fd', sombra: '#8494ab' };
const DORADO: Metal = { borde: '#9a6414', base: '#eeb03c', luz: '#ffe9ae', sombra: '#c98516' };

/** Un número en globo metalizado, con el nudo y el hilo hasta abajo de la caja. */
function Globo({ numero, metal }: { numero: string; metal: Metal }) {
    const d = NUMEROS[numero] ?? NUMEROS[0];
    const trazo = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
    return (
        <svg viewBox="0 0 72 128" aria-hidden="true" focusable="false" style={{ display: 'block', width: '100%', overflow: 'visible' }}>
            <path d="M36 98C40 106 31 112 36 128" fill="none" stroke="var(--oc-hilo-globo)" strokeWidth="1.1" />
            <path d="M36 95L31.5 102H40.5Z" fill={metal.sombra} stroke={metal.borde} strokeWidth="1" strokeLinejoin="round" />
            {/* De afuera hacia adentro: el borde, el cuerpo, el volumen y los brillos. */}
            <path d={d} {...trazo} stroke={metal.borde} strokeWidth="25" />
            <path d={d} {...trazo} stroke={metal.sombra} strokeWidth="23" />
            <path d={d} {...trazo} stroke={metal.base} strokeWidth="18" transform="translate(-1.3 -1.5)" />
            <path d={d} {...trazo} stroke={metal.luz} strokeWidth="9" opacity="0.5" transform="translate(-2.6 -2.8)" />
            <path d={d} {...trazo} stroke="#fff" strokeWidth="2.6" opacity="0.92" strokeDasharray="17 26 5 34" transform="translate(-4.6 -5)" />
            {/* El reflejo de abajo, el que hace que parezca papel metalizado y no plástico. */}
            <path d={d} {...trazo} stroke={metal.luz} strokeWidth="1.5" opacity="0.6" strokeDasharray="10 40" strokeDashoffset="-22" transform="translate(6.6 6.8)" />
        </svg>
    );
}

/** Cuánto se ve el año viejo cuando alguien entra con el año ya cambiado, desde que se va el cargador. */
const ESPERA_AL_ENTRAR = 1300;
const cargando = () => document.querySelector('.emp-ol[aria-hidden="false"]') !== null; // components/LoaderEmpuje.tsx

function Contador({ falta, a }: { falta: number; a: number }) {
    const { dias, horas, min, seg } = partesDeCuenta(falta);
    const casillas: [number, string][] = [[dias, dias === 1 ? 'día' : 'días'], [horas, 'hs'], [min, 'min'], [seg, 'seg']];
    return (
        // Un temporizador que se lee entero cada segundo sería insoportable con lector de pantalla: se dice una vez, al llegar.
        <span role="timer" aria-live="off" aria-label={`Faltan ${dias} días, ${horas} horas y ${min} minutos para ${a}`} className="oc-cuenta">
            {/* El último día la casilla de los días ya no dice nada. */}
            {casillas.slice(dias > 0 ? 0 : 1).map(([n, nombre]) => (
                <span key={nombre} aria-hidden="true" className="oc-cuenta-casilla">
                    <b>{String(n).padStart(2, '0')}</b>
                    <i>{nombre}</i>
                </span>
            ))}
            <span aria-hidden="true" className="oc-cuenta-para">para {a}</span>
        </span>
    );
}

/**
 * El año en globos y, atado abajo, el contador. Cuando el año ya cambió, en lugar del
 * contador va el saludo de la temática (`children`: la insignia que escribe el equipo).
 */
export function GlobosDelAnio({ colores, children }: { colores: string[]; children: ReactNode }) {
    const hora = useHora();
    const [cambiado, setCambiado] = useState(false);
    const alEntrar = useRef<boolean | null>(null);
    const cambio = hora === null ? null : cambioDeAnio(hora);
    const llego = cambio !== null && cambio.falta === 0;

    useEffect(() => {
        if (cambio === null) return;
        // ¿Ya era año nuevo cuando entró? Entonces se le da un momento para ver el número viejo.
        if (alEntrar.current === null) alEntrar.current = llego;
        if (!llego) return;
        let reloj = 0;
        const cambiar = () => { setCambiado(true); window.dispatchEvent(new Event(EVENTO_FINALE)); };
        const esperar = () => { reloj = cargando() ? window.setTimeout(esperar, 200) : window.setTimeout(cambiar, alEntrar.current ? ESPERA_AL_ENTRAR : 0); };
        esperar();
        return () => window.clearTimeout(reloj);
        // Solo importa el momento en que llega, no cada segundo.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cambio === null, llego]);

    const azul: Metal = { borde: '#1e3a8a', base: colores[0], luz: '#dbeafe', sombra: '#1d4ed8' };
    // Hasta que se sabe la hora se guarda el lugar, así el título no salta.
    if (cambio === null) return <span className="oc-anio"><style>{CSS_ANIO_NUEVO}</style><span className="oc-anio-fila" /><span className="oc-anio-pie" /></span>;

    const viejo = String(cambio.de), nuevo = String(cambio.a);
    const asomo = cambiado ? 1 : llego ? asomoDelNuevo(1) : asomoDelNuevo(cambio.falta);
    return (
        <span className="oc-anio" data-cambiado={cambiado || undefined}>
            <style>{CSS_ANIO_NUEVO}</style>
            <span className="oc-anio-fila" aria-hidden="true" style={{ '--asomo': asomo } as CSSProperties}>
                {[...nuevo].map((n, i) => (
                    <span key={i} className="oc-anio-lugar" style={{ '--i': i } as CSSProperties}>
                        {viejo[i] === n ? (
                            <span className="oc-globo"><Globo numero={n} metal={azul} /></span>
                        ) : (
                            <>
                                <span className="oc-anio-nuevo"><span className="oc-anio-empuje"><span className="oc-globo"><Globo numero={n} metal={DORADO} /></span></span></span>
                                <span className="oc-anio-viejo"><span className="oc-anio-empuje"><span className="oc-globo"><Globo numero={viejo[i]} metal={PLATA} /></span></span></span>
                            </>
                        )}
                    </span>
                ))}
            </span>
            <span className="oc-anio-pie">
                {cambiado ? <span className="oc-anio-saludo">{children}</span> : <Contador falta={cambio.falta} a={cambio.a} />}
            </span>
        </span>
    );
}

const CSS_ANIO_NUEVO = `
    .oc-page { --oc-hilo-globo: rgba(203,213,225,.6); }
    html.light .oc-page { --oc-hilo-globo: #94a3b8; }

    .oc-anio { --ancho: 74px; --alto: calc(var(--ancho) * 128 / 72); display: flex; flex-direction: column; align-items: center; margin-top: 26px; }
    .oc-anio-fila { display: flex; justify-content: center; height: var(--alto); }
    .oc-anio-lugar { position: relative; width: var(--ancho); margin: 0 -1px; }

    /* Cada globo se mece desde el nudo de abajo, a su ritmo. */
    .oc-globo { display: block; transform-origin: 50% 100%; animation: ocGlobo 5.4s ease-in-out infinite; animation-delay: calc(var(--i) * -1.37s); }
    @keyframes ocGlobo { 0%, 100% { transform: rotate(-2.2deg) translateY(1px); } 50% { transform: rotate(2.2deg) translateY(-2px); } }

    /* El lugar que cambia: el nuevo empuja desde abajo y el viejo sube lo mismo. */
    .oc-anio-nuevo, .oc-anio-viejo { position: absolute; inset: 0; transition: transform 1.5s cubic-bezier(.3,1.5,.5,1); }
    .oc-anio-nuevo { transform: translateY(calc((1 - var(--asomo)) * 78%)); }
    .oc-anio-viejo { transform: translateY(calc(var(--asomo) * -62%)) rotate(calc(var(--asomo) * 16deg)); }
    .oc-anio:not([data-cambiado]) .oc-anio-lugar:has(.oc-anio-nuevo) { clip-path: inset(-200px -40px 0 -40px); }
    /* Cada tanto pega un empujón, como queriendo entrar. */
    .oc-anio-empuje { display: block; animation: ocEmpuje 6s ease-in-out infinite; }
    .oc-anio-nuevo .oc-anio-empuje { --hasta: -9%; }
    .oc-anio-viejo .oc-anio-empuje { --hasta: -7%; }
    @keyframes ocEmpuje { 0%, 62%, 100% { transform: none; } 70% { transform: translateY(var(--hasta)); } 76% { transform: translateY(calc(var(--hasta) * .55)); } 83% { transform: translateY(var(--hasta)); } }

    /* La medianoche: el viejo se suelta y se va; el nuevo entra con rebote y los demás saltan en fila. */
    .oc-anio[data-cambiado] .oc-anio-empuje { animation: none; }
    .oc-anio[data-cambiado] .oc-anio-viejo { animation: ocSeVa 3.6s cubic-bezier(.45,.05,.75,.6) forwards; }
    @keyframes ocSeVa { 0% { transform: translateY(-21%) rotate(6deg); opacity: 1; } 70% { opacity: 1; } 100% { transform: translate(120px, -560px) rotate(34deg); opacity: 0; } }
    .oc-anio[data-cambiado] .oc-anio-lugar { animation: ocSalto .8s cubic-bezier(.3,1.4,.5,1) calc(.5s + var(--i) * .11s); }
    @keyframes ocSalto { 40% { transform: translateY(-16px) scale(1.05); } }

    .oc-anio-pie { display: flex; min-height: 52px; align-items: center; justify-content: center; }
    .oc-anio-saludo { display: inline-flex; animation: ocSaludo .7s cubic-bezier(.3,1.5,.5,1) both; }
    @keyframes ocSaludo { from { opacity: 0; transform: scale(.7); } }

    .oc-cuenta { display: inline-flex; align-items: center; border: 1px solid var(--oc-accent-bd); border-radius: 16px; background: var(--oc-panel); padding: 7px 6px; }
    .oc-cuenta-casilla { display: flex; min-width: 50px; flex-direction: column; align-items: center; border-right: 1px solid var(--oc-accent-bd); padding: 0 8px; }
    .oc-cuenta-casilla b { color: var(--oc-text); font-size: 21px; font-weight: 800; line-height: 1.1; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    .oc-cuenta-casilla i { color: var(--oc-text-3); font-size: 11px; font-style: normal; font-weight: 600; line-height: 1.25; }
    .oc-cuenta-para { padding: 0 12px; color: var(--oc-accent); font-size: 14px; font-weight: 700; white-space: nowrap; }

    @media (max-width: 640px) {
        .oc-anio { --ancho: 56px; margin-top: 8px; }
        .oc-cuenta-casilla { min-width: 43px; padding: 0 5px; }
        .oc-cuenta-casilla b { font-size: 18px; }
        .oc-cuenta-para { padding: 0 9px; font-size: 13px; }
    }
    /* En una notebook baja el título tiene que seguir entrando en la primera pantalla. */
    @media (min-width: 641px) and (max-height: 920px) { .oc-anio { --ancho: 66px; margin-top: 18px; } }
    @media (min-width: 641px) and (max-height: 800px) { .oc-anio { --ancho: 58px; margin-top: 14px; } }
    @media (min-width: 641px) and (max-height: 720px) { .oc-anio { --ancho: 46px; margin-top: 4px; } .oc-anio-pie { min-height: 46px; } }

    @media (prefers-reduced-motion: reduce) {
        .oc-globo, .oc-anio-empuje, .oc-anio[data-cambiado] .oc-anio-lugar, .oc-anio-saludo { animation: none; }
        .oc-anio-nuevo, .oc-anio-viejo { transition: none; }
        .oc-anio[data-cambiado] .oc-anio-viejo { animation: none; opacity: 0; }
    }
`;

// ── El brindis y las cañitas, en el horizonte ────────────────────────────────

/** Una copa de champán apoyada en y = 0. */
function Copa() {
    return (
        <g>
            <path d="M-8 0H8M0 0V-20" fill="none" stroke="var(--oc-vidrio)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M-7.5 -54C-8.5 -38 -7 -22 0 -20C7 -22 8.5 -38 7.5 -54Z" fill="var(--oc-vidrio)" opacity="0.32" />
            <path d="M-7.4 -46C-7.6 -34 -6 -23.5 0 -22C6 -23.5 7.6 -34 7.4 -46Z" fill={ORO} />
            <path d="M-7.4 -46H7.4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
            <path d="M-7.5 -54C-8.5 -38 -7 -22 0 -20C7 -22 8.5 -38 7.5 -54Z" fill="none" stroke="var(--oc-vidrio)" strokeWidth="1.5" />
            <g fill="#fff" opacity="0.85"><circle cx="-2" cy="-30" r="1" /><circle cx="2.2" cy="-36" r="1.1" /><circle cx="-1.2" cy="-41" r=".9" /></g>
        </g>
    );
}

/** La botella recién abierta: el corcho saltando y la espuma. */
function Botella({ acento }: { acento: string }) {
    return (
        <g>
            <path d="M-13 0V-40C-13 -52 -5.5 -56 -5.5 -66V-84H5.5V-66C5.5 -56 13 -52 13 -40V0Q13 2 11 2H-11Q-13 2 -13 0Z" fill="#14532d" />
            <path d="M5 -84V-66C5 -56 12.5 -52 12.5 -40V2H5Z" fill="#020617" opacity="0.28" />
            <path d="M-9.5 -4V-39C-9.5 -46 -6 -50 -4 -56" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M-6 -62C-6 -66 -5.5 -70 -5.5 -86H5.5C5.5 -70 6 -66 6 -62Q0 -58 -6 -62Z" fill={ORO} />
            <rect x="-13" y="-32" width="26" height="20" fill="#f8fafc" />
            <rect x="-13" y="-32" width="26" height="3" fill={ORO} />
            <path d="M0-27.5Q.8-22.8 5-22Q.8-21.2 0-16.5Q-.8-21.2-5-22Q-.8-22.8 0-27.5Z" fill={acento} />
            <g fill="#f8fafc"><circle cx="-3" cy="-88" r="4" /><circle cx="3" cy="-89" r="4.4" /><circle cx="0" cy="-94" r="3.6" /><circle cx="6" cy="-97" r="1.8" /><circle cx="-4" cy="-101" r="1.5" /></g>
            <g transform="translate(13 -114) rotate(32)"><rect x="-4" y="-5" width="8" height="8" rx="1.5" fill="#d8b184" /><rect x="-5.4" y="-9" width="10.8" height="5.5" rx="2.7" fill="#c39a6b" /></g>
        </g>
    );
}

/** Una cañita voladora clavada en el suelo. */
function Canita({ cuerpo, punta }: { cuerpo: string; punta: string }) {
    return (
        <g>
            <path d="M0 2V-34" stroke="#c39a6b" strokeWidth="2" strokeLinecap="round" />
            <rect x="-5.5" y="-60" width="11" height="28" rx="1.5" fill={cuerpo} />
            <path d="M-5.5 -47L5.5 -53V-47L-5.5 -41Z" fill="#f8fafc" opacity="0.9" />
            <rect x="1.5" y="-60" width="4" height="28" fill="#020617" opacity="0.2" />
            <path d="M-8 -59L0 -74L8 -59Z" fill={punta} strokeLinejoin="round" />
            <path d="M-3 -32C-3 -27 -8 -27 -8 -23" fill="none" stroke="var(--oc-vidrio)" strokeWidth="1.2" strokeLinecap="round" />
            <circle className="oc-mecha" cx="-8" cy="-22" r="2" fill={ORO} />
        </g>
    );
}

/** La botella y las dos copas, sin el planeta: para el encabezado del alta (FiestaEnElAlta.tsx). */
export function Brindis({ acento }: { acento: string }) {
    return (
        <>
            <style>{CSS_BRINDIS}</style>
            <g transform="rotate(-4)"><Botella acento={acento} /></g>
            <g transform="translate(30 0) rotate(7)"><Copa /></g>
            <g transform="translate(56 0) rotate(-9)"><Copa /></g>
        </>
    );
}

const CSS_BRINDIS = `
    .oc-page { --oc-vidrio: #dbe7f7; }
    html.light .oc-page { --oc-vidrio: #7f93b2; }
    .oc-mecha { animation: ocMecha .5s ease-in-out infinite alternate; }
    @keyframes ocMecha { from { opacity: 1; } to { opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { .oc-mecha { animation: none; } }
`;

const ANCHO_MINIMO = 1100;

/** El brindis a la izquierda y las cañitas a la derecha. En pantallas angostas no van (ver RegalosEnElHorizonte). */
export function BrindisEnElHorizonte({ punto, W, colores }: { punto: PuntoDelHorizonte; W: number; colores: string[] }) {
    if (W < ANCHO_MINIMO) return null;
    const [acento, claro] = colores;
    // Cada uno: lugar (fracción del ancho), corrimiento en px, inclinación propia, escala y dibujo.
    const piezas: [number, number, number, number, ReactNode][] = [
        [0.16, -30, -4, 1.15, <Botella key="b" acento={acento} />],
        [0.16, 18, 9, 1.1, <Copa key="c1" />],
        [0.16, 50, -9, 1.1, <Copa key="c2" />],
        [0.84, -30, -11, 0.95, <Canita key="k1" cuerpo={claro} punta={acento} />],
        [0.84, 0, 0, 1.25, <Canita key="k2" cuerpo={acento} punta={ORO} />],
        [0.84, 30, 12, 0.85, <Canita key="k3" cuerpo="#f8fafc" punta={acento} />],
    ];
    return (
        <>
            <style>{CSS_BRINDIS}</style>
            {piezas.map(([lugar, corrido, giro, escala, dibujo], i) => {
                const p = punto(W * lugar + corrido);
                return <g key={i} transform={`translate(${p.x} ${p.y + 1}) rotate(${p.giro + giro}) scale(${escala})`}>{dibujo}</g>;
            })}
        </>
    );
}
