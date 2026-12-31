// Hero "cinematográfico" — propuesta de rediseño del home de orbita.site.
//
// Referencia visual acordada con el dueño: t3code-cinematic-dark-saas-landing-page
// (negro total + arco de glow tipo horizonte de planeta + titular gigante bicolor
// + marquee de testimonios abajo).
//
// OJO: acá NO está el planeta. El planeta, los anillos, los satélites y las
// estrellas viven en EscenaEspacial.tsx, una capa fija detrás de TODA la página.
// Se hizo así por pedido explícito del dueño: teniéndolo dentro del hero, la
// escena se cortaba al terminar la primera pantalla y el resto del sitio parecía
// otra página. Este componente es solo el contenido que va encima.
//
// Se mantiene aparte de Hero.tsx a propósito: es una propuesta, el hero viejo
// sigue intacto para poder comparar los dos.

import { useEffect, useState, type ReactNode } from 'react';
import { MousePointerClick } from 'lucide-react';
import { BotonVideoUnDia } from '@/modules/landing/components/v2/VideoUnDia';
import { PromoGratis } from '@/modules/landing/components/v2/PromoGratis';
import { IconoWhatsapp, contarContacto, LINK_CREAR, VERDE } from '@/modules/landing/components/v2/whatsappOrbita';
import { useSitio } from '@/lib/sitio/SitioContext';
import { heroVigente } from '@/lib/sitio/normalizar';
import { ATRIBUTO_PREVIA } from '@/lib/sitio/previa';
import { coloresDeFiesta } from '@/lib/sitio/color';
import { conDetallesDeAnioNuevo, conDetallesDeNavidad } from '@/lib/sitio/tematicas';
import { GlobosDelAnio } from '@/modules/landing/components/v2/tematica/DetallesAnioNuevo';
import { ConGorro, TrineoConSaludo, letraParaGorro } from '@/modules/landing/components/v2/tematica/DetallesNavidad';

// Acá abajo había un carrusel de testimonios, pero eran INVENTADOS: Órbita
// todavía no tiene clientes con citas reales para mostrar, y una landing que
// arranca con testimonios falsos es lo primero que se nota. En su lugar va algo
// que sí es cierto hoy y que además contesta la pregunta que se hace el que
// entra ("¿esto sirve para lo mío?"): los rubros que el producto contempla.
//
// Cuando haya testimonios de verdad, esta tira es el lugar natural para ellos.
interface Rubro { nombre: string; icon: ReactNode }

// Son los subrubros REALES que ofrece el onboarding (TIENDA_SUBRUBROS en
// apps/api/src/onboarding/onboarding.service.ts). Antes esta tira tenía
// barberías, gimnasios y gastronomía: esos rubros dependen del módulo de Turnos,
// que todavía figura como `disponible: false` — prometerlos acá era mandar a
// alguien a registrarse para algo que no puede hacer.
const RUBROS: Rubro[] = [
    { nombre: 'Indumentaria',   icon: <><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" /></> },
    { nombre: 'Calzado',        icon: <><path d="M4 18h16v-2a4 4 0 0 0-4-4l-3-3H4z" /><path d="M4 14h5" /></> },
    { nombre: 'Cosmética',      icon: <><path d="M9 2h6v5l2 3v12H7V10l2-3z" /><path d="M7 14h10" /></> },
    { nombre: 'Electrónica',    icon: <><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></> },
    { nombre: 'Ferreterías',    icon: <><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></> },
    { nombre: 'Corralones',     icon: <><path d="M3 21h18M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /></> },
    { nombre: 'Librerías',      icon: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></> },
    { nombre: 'Jugueterías',    icon: <><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></> },
    { nombre: 'Pet shops',      icon: <><circle cx="11" cy="4" r="2" /><circle cx="18" cy="8" r="2" /><circle cx="20" cy="16" r="2" /><path d="M9 10a5 5 0 0 1 5 5v3a3 3 0 0 1-6 0v-3a5 5 0 0 1 1-3z" /></> },
    { nombre: 'Repuestos',      icon: <><path d="M19 17h2v-6l-3-4h-5v10h2" /><path d="M10 17h4V5H2v12h3" /><circle cx="7.5" cy="17.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></> },
    { nombre: 'Joyerías',       icon: <><path d="M6 3h12l4 6-10 12L2 9z" /><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12" /></> },
    { nombre: 'Mueblerías',     icon: <><path d="M4 18v3M20 18v3" /><path d="M2 11V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v3" /><path d="M4 18h16a2 2 0 0 0 2-2v-3a2 2 0 0 0-4 0v1H6v-1a2 2 0 0 0-4 0v3a2 2 0 0 0 2 2z" /></> },
    { nombre: 'Informática',    icon: <><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></> },
    { nombre: 'Distribuidoras', icon: <><path d="M16 16V4H2v12h2M22 16h-2v-5l-3-3h-3" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></> },
    { nombre: 'Limpieza',       icon: <><path d="M12 2 8 8v13h8V8z" /><path d="M8 12h8" /></> },
    { nombre: 'Viveros',        icon: <><path d="M7 20h10M12 20V9" /><path d="M12 9c0-3 2-5 6-5 0 4-2 6-6 6zM12 12c0-3-2-5-6-5 0 4 2 6 6 6z" /></> },
    { nombre: 'Mercerías',      icon: <><circle cx="12" cy="12" r="9" /><path d="M8 8c3 3 5 5 8 8M16 8c-3 3-5 5-8 8" /></> },
    { nombre: 'De todo un poco', icon: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18M16 10a4 4 0 0 1-8 0" /></> },
];

/** Hasta cuántas letras una insignia se considera un saludo corto y se dibuja más grande. */
const INSIGNIA_CORTA = 24;

export function HeroCinematic() {
    const [mounted, setMounted] = useState(false);
    // Los textos salen del sitio (lib/sitio): los de fábrica, los que el equipo
    // escribió desde Superadmin → Sitio web, o los de la temática vigente
    // mientras dure (una insignia de Navidad, por ejemplo).
    const sitio = useSitio();
    const t = heroVigente(sitio);
    // "mirá cómo" lleva a la sección de rubros: si la ocultaron, la línea no va.
    const hayRubros = !sitio.contenido.ocultas.includes('rubros');

    // Los detalles de Navidad (v2/tematica/DetallesNavidad.tsx), mientras dure esa temática.
    const navidad = conDetallesDeNavidad(sitio.tematica);
    // Los de Año Nuevo (v2/tematica/DetallesAnioNuevo.tsx): el año en globos y el contador, que hasta
    // la medianoche ocupa el lugar de la insignia.
    const anioNuevo = conDetallesDeAnioNuevo(sitio.tematica);
    const fiesta = coloresDeFiesta(sitio.tematica);
    // Un solo gorro: en la parte resaltada («en órbita.») o, si no tiene dónde, en la primera.
    const gorroEnResalte = navidad && letraParaGorro(t.resalte) >= 0;

    useEffect(() => {
        const t = setTimeout(() => setMounted(true), 60);
        return () => clearTimeout(t);
    }, []);

    const aparece = (delayMs: number) => ({
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(24px)',
        transition: 'opacity 900ms cubic-bezier(.16,1,.3,1), transform 900ms cubic-bezier(.16,1,.3,1)',
        transitionDelay: `${delayMs}ms`,
    });

    // whitespace-nowrap + achicar en mobile: con el tamaño de
    // desktop, esta frase (39 caracteres, mayúsculas, con
    // tracking) no entraba en una pantalla chica y se partía en
    // dos líneas — se ve mejor una sola línea más chica que dos
    // con el texto grande. El puntito verde se sacó: no
    // representaba nada (no hay un estado "en vivo" real detrás),
    // era decoración sin motivo.
    //
    // Una insignia corta (el saludo de una temática: «Feliz
    // Navidad») va más grande: esos 8,5 px son los que hacen
    // falta para que la frase larga entre en un celular, y con
    // dos palabras quedaba tan chica que no se leía.
    const insignia = t.insignia ? (
        <span
            className={`inline-flex max-w-full items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full font-semibold uppercase text-blue-100/80 ${
                t.insignia.length <= INSIGNIA_CORTA
                    ? 'px-3.5 py-1.5 text-[11.5px] tracking-[0.14em] sm:px-4 sm:py-[7px] sm:text-[12.5px] sm:tracking-[0.16em]'
                    : 'px-2.5 py-1 text-[8.5px] tracking-[0.08em] sm:px-3.5 sm:py-1.5 sm:text-[11px] sm:tracking-[0.14em]'
            }`}
            style={{ border: '1px solid var(--oc-accent-bd)', background: 'var(--oc-accent-soft)' }}
        >
            {t.insignia}
        </span>
    ) : null;

    return (
        <section
            {...{ [ATRIBUTO_PREVIA]: 'hero' }}
            className="oc-hero relative z-10 w-full"
            style={{ minHeight: '100svh', display: 'flex', flexDirection: 'column' }}
        >
            <style>{`
                @keyframes ocMarquee { from { transform: translate3d(0,0,0); } to { transform: translate3d(-50%,0,0); } }
                .oc-marquee       { animation: ocMarquee 44s linear infinite; }
                .oc-marquee:hover { animation-play-state: paused; }

                .oc-cta:focus-visible,
                .oc-ghost:focus-visible { outline: 2px solid var(--oc-accent); outline-offset: 3px; }

                @media (prefers-reduced-motion: reduce) { .oc-marquee { animation: none !important; } }
            `}</style>

            <div className="flex flex-1 flex-col items-center justify-center px-6 pt-28 pb-10 text-center">
                {navidad ? (
                    <div className="max-w-full" style={aparece(120)}>
                        <TrineoConSaludo colores={fiesta} corto={t.insignia.length > 0 && t.insignia.length <= INSIGNIA_CORTA}>{insignia}</TrineoConSaludo>
                    </div>
                ) : anioNuevo ? (
                    <div className="max-w-full" style={aparece(120)}><GlobosDelAnio colores={fiesta}>{insignia}</GlobosDelAnio></div>
                ) : insignia && <div className="max-w-full" style={aparece(120)}>{insignia}</div>}

                {/* El piso sube de 44 a 58px: en celulares angostos el 9.5vw
                    quedaba muy por debajo del piso viejo (35px en un iPhone
                    de 375px) y el título se veía chico. El piso nuevo entra
                    en juego solo hasta ~610px de ancho — de ahí para arriba
                    9.5vw ya lo supera y la curva queda igual que antes, así
                    que esto no le cambia nada al tamaño de escritorio. */}
                <h1
                    className="mt-7 font-black tracking-[-0.045em]"
                    style={{ ...aparece(240), fontSize: 'clamp(58px, 9.5vw, 132px)', lineHeight: 0.92 }}
                >
                    <span className="text-white">{navidad && !gorroEnResalte ? <ConGorro texto={t.titulo} /> : t.titulo}</span>
                    {t.resalte && <>{' '}<span style={{ color: 'var(--oc-title-2)' }}>{gorroEnResalte ? <ConGorro texto={t.resalte} /> : t.resalte}</span></>}
                </h1>

                {t.bajada && (
                <p
                    className="mt-6 max-w-[560px] text-[15px] leading-relaxed sm:text-lg"
                    style={{ ...aparece(360), color: 'var(--oc-text-2)' }}
                >
                    {t.bajada}
                </p>
                )}

                {/* Los días gratis, como cupón: en una línea de texto gris no se veían (pedido del usuario, 13/12). En el
                    celular va ARRIBA de los botones: debajo quedaba fuera de la primera pantalla, tapado por el aviso de
                    cookies. De md en adelante baja (md:order-1) y queda justo debajo de los botones. Vale para los dos. */}
                <div className="flex w-full justify-center md:order-1" style={aparece(440)}>
                    <PromoGratis />
                </div>

                {/* En mobile los botones van apilados y a ancho completo e
                    igualado (columna centrada de 320px máx): con ancho-según-
                    contenido caían uno debajo del otro con anchos distintos y se
                    veía roto. De md en adelante vuelven a ser fila de ancho
                    automático. */}
                <div
                    className="mt-5 md:mt-9 flex w-full max-w-[320px] flex-col items-stretch gap-3 md:w-auto md:max-w-none md:flex-row md:items-center md:justify-center"
                    style={aparece(480)}
                >
                    <a
                        href="/onboarding/rubro"
                        className="oc-cta inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-6 text-[15px] font-bold transition-colors duration-200 md:w-auto"
                        style={{ minHeight: 48, background: 'var(--oc-cta-bg)', color: 'var(--oc-cta-fg)', boxShadow: 'var(--oc-cta-sombra)' }}
                    >
                        {t.cta}
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                    </a>
                    {/* La otra puerta para crear la tienda: charlando con Orbi por WhatsApp (v2/PorWhatsapp.tsx). */}
                    <a
                        href={LINK_CREAR} onClick={contarContacto}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="oc-ghost inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl px-6 text-[15px] font-semibold text-white/90 transition-colors duration-200 hover:bg-white/10 md:w-auto"
                        style={{ minHeight: 48, border: '1px solid var(--oc-ghost-bd)', background: 'var(--oc-ghost-bg)' }}
                    >
                        <IconoWhatsapp size={18} color={VERDE} />
                        Crear por WhatsApp
                    </a>
                </div>

                {/* Dos accesos más chicos que los botones, para no competir con crear el espacio (pedido del usuario, 14/12:
                    con tres botones y el cupón había demasiado): el video «Un día con Órbita» (abre un modal, v2/VideoUnDia.tsx)
                    y la demo (/demo, v2/DemoEntrada.tsx). Los dos con su círculo, para que la demo no se pierda como un link. */}
                <div className="flex flex-col items-center sm:flex-row sm:gap-6 md:order-2" style={aparece(600)}>
                    <BotonVideoUnDia />
                    <a
                        href="/demo"
                        className="vud-btn mt-3 inline-flex cursor-pointer items-center gap-3 rounded-full py-1 pl-1 pr-4 text-[14px] font-medium transition-colors duration-200 sm:mt-6"
                    >
                        <span
                            className="vud-circulo inline-flex items-center justify-center rounded-full transition-colors duration-200"
                            style={{ width: 36, height: 36, border: '1px solid var(--oc-accent-bd, rgba(255,255,255,.26))', background: 'var(--oc-accent-soft, rgba(255,255,255,.08))', color: 'var(--oc-text, #fff)' }}
                        >
                            <MousePointerClick size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                        <span>
                            {t.ctaDemo}
                            <span className="vud-sufijo"> · sin registrarte</span>
                        </span>
                    </a>
                </div>
            </div>

            {/* ── Tira de rubros pegada al borde inferior ───────────────────── */}
            <div className="pb-10" style={aparece(760)}>
                {t.rubros && (
                <p className="mb-4 text-center text-[10.5px] font-bold uppercase tracking-[0.22em] text-slate-500">
                    {t.rubros}
                </p>
                )}
                <div
                    className="relative overflow-hidden"
                    style={{ maskImage: 'linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent)', WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 10%, #000 90%, transparent)' }}
                >
                    {/* Se repite la lista DOS veces y la animación corre hasta -50%:
                        cuando termina la primera copia, la segunda está exactamente
                        donde arrancó la primera, así que el salto no se ve y el
                        carrusel queda infinito de verdad. Con una sola copia (o con
                        un desplazamiento que no sea la mitad justa) se ve el corte. */}
                    <div className="oc-marquee flex w-max gap-2.5">
                        {[...RUBROS, ...RUBROS].map((r, i) => (
                            <span
                                key={`${r.nombre}-${i}`}
                                className="inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold text-slate-200"
                                // Fondo casi opaco: el arco del planeta pasa justo por
                                // detrás de esta fila y con algo translúcido el texto
                                // quedaba ilegible sobre el resplandor.
                                style={{ border: '1px solid var(--oc-panel-bd)', background: 'var(--oc-panel)' }}
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="var(--oc-accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
                                    style={{ width: 16, height: 16 }} aria-hidden="true">
                                    {r.icon}
                                </svg>
                                {r.nombre}
                            </span>
                        ))}
                    </div>
                </div>
                {hayRubros && (
                <p className="mt-4 text-center text-[12.5px] text-slate-500">
                    ¿No ves el tuyo? Órbita se adapta igual,{' '}
                    <a href="#rubros" className="cursor-pointer text-blue-300 underline-offset-4 transition-colors hover:text-blue-200 hover:underline">
                        mirá cómo
                    </a>
                </p>
                )}
            </div>
        </section>
    );
}
