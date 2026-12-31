// Shell compartido de las páginas del rediseño (el home real en index.tsx,
// nosotros.tsx, ...).
//
// Antes esto vivía duplicado adentro de cada page: la escena espacial, el
// navbar, el footer, la paleta de colores (--oc-*) y el mecanismo de
// guardar/restaurar el scroll. Con una sola página no era un problema, pero
// apenas "Sobre nosotros" se separó del home a su propia ruta, mantener dos
// copias de ~200 líneas de CSS y del bug ya resuelto del scroll-restore
// (ver comentario más abajo) era pedir que una de las dos copias se
// desactualizara. Ahora ambas páginas envuelven su contenido en <PaginaV2>.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ThemeProvider, useTheme } from '@/modules/landing/context/ThemeContext';
import { SitioProvider, useSitio, useTemaDePrevia } from '@/lib/sitio/SitioContext';
import { coloresDeFiesta, cssDeTematica } from '@/lib/sitio/color';
import { esPrevia } from '@/lib/sitio/previa';
import { conDetallesDeAnioNuevo } from '@/lib/sitio/tematicas';
import type { SitioPublico } from '@/lib/sitio/tipos';
import { ContactoProvider } from './Contacto';
import { EscenaEspacial } from './EscenaEspacial';
import { NavbarV2, type LinkDelMenu } from './NavbarV2';
import { FooterV2 } from './FooterV2';
import { AdornoTematica } from './tematica/AdornoTematica';
import { BarraAnuncio } from './tematica/BarraAnuncio';
import { EfectoTematica } from './tematica/EfectoTematica';

// `sitio` es lo que el equipo publicó desde Superadmin → Sitio web (textos y
// temática), tal como lo dio la API. La portada lo trae de getStaticProps; las
// demás páginas no lo pasan y el SitioProvider lo pide al entrar. Sin él, todo
// se dibuja como viene en el código.
//
// `adorno`: el adorno de la temática (los colgantes de Navidad) cuelga del navbar
// y baja hasta 134 px. Solo la portada tiene ese aire arriba del título; en las
// demás páginas (/planes, /nosotros, /tiendas, las legales) pisaba el encabezado.
// Ahí la temática deja el anuncio y el efecto de fondo, sin adorno.
//
// `menu`: otros links para el navbar (las opciones de portada, /landing-opciones). Sin él, los de siempre.
export function PaginaV2({ children, scrollKey, planeta = true, adorno = false, sitio = null, menu }: { children: ReactNode; scrollKey: string; planeta?: boolean; adorno?: boolean; sitio?: SitioPublico | null; menu?: LinkDelMenu[] }) {
    return (
        <SitioProvider inicial={sitio}>
            <ConTema>
                <Marco scrollKey={scrollKey} planeta={planeta} adorno={adorno} menu={menu}>{children}</Marco>
            </ConTema>
        </SitioProvider>
    );
}

// Oscuro por defecto y claro a elección (pedido de Ale, 04/11/2026: "modo
// oscuro y claro para todo, tanto home y demás"): el ThemeContext arranca
// en oscuro, el claro solo si el visitante lo eligió con el botón del
// navbar, y el cambio se funde (conFundidoDeTema). Del 06/09 al 04/11 estas
// páginas fueron solo oscuras (forceDark) porque el claro de entonces
// quedaba como una versión de segunda; la paleta clara de más abajo es la que
// volvió a revisarse para esto.
//
// En la vista previa del editor del sitio el tema lo elige quien edita (fijo).
function ConTema({ children }: { children: ReactNode }) {
    const fijo = useTemaDePrevia();
    return <ThemeProvider fijo={fijo}>{children}</ThemeProvider>;
}

function Marco({ children, scrollKey, planeta, adorno, menu }: { children: ReactNode; scrollKey: string; planeta: boolean; adorno: boolean; menu?: LinkDelMenu[] }) {
    const barraRef = useRef<HTMLDivElement>(null);
    const { isDark } = useTheme();
    const { tematica } = useSitio();
    // El alto real de la barra de anuncio (null = todavía no se midió: se
    // reserva el alto de una línea, que es lo que mide casi siempre). Lo
    // publica --oc-anuncio-h, y con eso el navbar y el contenido le dejan lugar.
    const [altoAnuncio, setAltoAnuncio] = useState<number | null>(null);
    const lugarDelAnuncio = tematica.anuncio.activo ? (altoAnuncio ?? 40) : 0;
    const cssTematica = cssDeTematica(tematica);
    const fiesta = coloresDeFiesta(tematica);

    // Barra de progreso de scroll: además de ser útil, mantiene la idea de
    // "trayectoria" del tema espacial de punta a punta.
    useEffect(() => {
        const actualizar = () => {
            const alto = document.documentElement.scrollHeight - window.innerHeight;
            const p = alto > 0 ? window.scrollY / alto : 0;
            if (barraRef.current) barraRef.current.style.transform = `scaleX(${p})`;
        };
        actualizar();
        window.addEventListener('scroll', actualizar, { passive: true });
        window.addEventListener('resize', actualizar);
        return () => {
            window.removeEventListener('scroll', actualizar);
            window.removeEventListener('resize', actualizar);
        };
    }, []);

    // Guarda y restaura el scroll a mano, en vez de confiar en el navegador o
    // en `experimental.scrollRestoration` de Next (se probó en next.config.ts:
    // restaura en un momento demasiado temprano del pintado, antes de que el
    // alto final de una página así de larga esté calculado, y terminaba
    // "clampeando" el scroll cerca del fondo).
    //
    // Dos cosas que costó encontrar la primera vez:
    //
    //  1. localStorage, no sessionStorage. Con sessionStorage, cerrar la
    //     pestaña (no solo recargarla) borra la posición guardada — si
    //     "reiniciar la página" significa cerrar y volver a abrir, ahí
    //     quedaba en blanco siempre. localStorage sobrevive eso.
    //  2. `behavior: 'instant'` explícito. Esta página tiene
    //     `scroll-behavior: smooth` en el <html> (más abajo, para que los
    //     links del navbar se sientan bien) — sin esto, `scrollTo` HEREDA
    //     ese smooth y la restauración queda animada. Una animación de
    //     scroll se CANCELA apenas el usuario toca la rueda o el trackpad, y
    //     eso es exactamente lo que hace cualquiera que esté probando "¿ya
    //     volvió a mi posición?" — quedaba a mitad de camino, pareciendo que
    //     no hizo nada.
    //
    // `scrollKey` distingue la posición guardada de una página de la otra
    // (cada página del rediseño usa la suya, ej. "/", "/nosotros").
    useEffect(() => {
        // En la vista previa del editor no se restaura ni se guarda nada: el
        // iframe comparte el localStorage con la página real, y scrollear la
        // previa le movería la posición guardada a quien edita.
        if (esPrevia()) return;
        const CLAVE = `orbita-scroll:${scrollKey}`;
        if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';

        const restaurar = () => {
            // Si la URL trae un ancla (ej. viniendo de /nosotros a "/#rubros"
            // vía el navbar), esa ancla gana: el navegador ya saltó ahí solo,
            // y pisarlo con la posición guardada de "/" rompería justo el
            // link que se acaba de tocar.
            if (window.location.hash) return;
            const guardado = localStorage.getItem(CLAVE);
            if (!guardado) return;
            const y = Number(guardado);
            if (!Number.isFinite(y) || y <= 0) return;
            window.scrollTo({ top: y, left: 0, behavior: 'instant' });
        };
        const aplicar = () => requestAnimationFrame(() => requestAnimationFrame(restaurar));
        if (document.readyState === 'complete') aplicar();
        else window.addEventListener('load', aplicar, { once: true });

        // Guardado con throttle por rAF (no en cada evento de scroll suelto) y
        // al salir de la página. `pagehide` es más confiable que `beforeunload`
        // acá: también dispara con el back-forward cache del navegador.
        let guardando = false;
        const guardar = () => {
            guardando = false;
            localStorage.setItem(CLAVE, String(window.scrollY));
        };
        const onScroll = () => {
            if (guardando) return;
            guardando = true;
            requestAnimationFrame(guardar);
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('pagehide', guardar);

        return () => {
            window.removeEventListener('load', aplicar);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('pagehide', guardar);
        };
    }, [scrollKey]);

    return (
            <div
                className="oc-page relative min-h-screen"
                style={{ background: 'var(--oc-bg)', '--oc-anuncio-h': `${lugarDelAnuncio}px` } as CSSProperties}
            >
                <style>{`
                    /* ── Paleta ───────────────────────────────────────────────
                       Todas las páginas del rediseño pintan con estas variables,
                       así el tema claro es un solo bloque de overrides y no una
                       cacería de colores por cada componente. Los valores claros
                       se eligieron para pasar 4.5:1 sobre el fondo (texto
                       principal #0f172a y secundario #475569 sobre #f8fafc). */
                    .oc-page {
                        --oc-bg:            #000;
                        --oc-text:          #ffffff;
                        --oc-text-2:        rgba(203,213,225,.82);
                        --oc-text-3:        #94a3b8;
                        --oc-text-4:        #6a7b91;
                        /* Empezó gris (#7c869b), después un azul grisáceo
                           (#7fa6dd) — pedido de subirlo: se ve más marca así,
                           el azul del logo y del resto del sitio (#3b82f6). */
                        --oc-title-2:       #3b82f6;
                        --oc-card-bg:       rgba(255,255,255,.028);
                        --oc-card-bd:       rgba(255,255,255,.075);
                        --oc-card-hover-bg: rgba(59,130,246,.055);
                        --oc-card-hover-bd: rgba(147,197,253,.34);
                        --oc-card-alt-bg:   rgba(30,58,138,.16);
                        --oc-card-alt-bd:   rgba(147,197,253,.36);
                        --oc-panel:         rgba(2,6,23,.82);
                        --oc-panel-bd:      rgba(147,197,253,.16);
                        --oc-accent:        #93c5fd;
                        --oc-accent-fuerte: #bfdbfe;
                        --oc-accent-soft:   rgba(59,130,246,.12);
                        --oc-accent-bd:     rgba(147,197,253,.20);
                        --oc-linea:         rgba(147,197,253,.42);
                        --oc-ok:            #4ade80;
                        --oc-cta-bg:        #ffffff;
                        --oc-cta-fg:        #0f172a;
                        --oc-cta-bg-hover:  #eff6ff;
                        --oc-cta-sombra:    0 10px 40px rgba(147,197,253,.22);
                        --oc-ghost-bg:      rgba(255,255,255,.04);
                        --oc-ghost-bd:      rgba(255,255,255,.16);
                        --oc-ghost-hover:   rgba(255,255,255,.10);
                    }
                    /* La paleta clara: aplica cuando el visitante elige claro
                       (html.light, puesto por el ThemeContext de la landing).
                       Texto principal #0f172a y secundario #334155 sobre #f6f8fc:
                       los dos arriba de 4,5:1. */
                    html.light .oc-page {
                        --oc-bg:            #f6f8fc;
                        --oc-text:          #0f172a;
                        --oc-text-2:        #334155;
                        --oc-text-3:        #475569;
                        /* #64748b daba 4,48:1 sobre #f6f8fc (justo abajo de AA):
                           un punto más oscuro, 5,2:1. */
                        --oc-text-4:        #5b6b80;
                        --oc-title-2:       #2563eb;
                        --oc-card-bg:       rgba(255,255,255,.86);
                        --oc-card-bd:       rgba(15,23,42,.10);
                        --oc-card-hover-bg: rgba(255,255,255,.98);
                        --oc-card-hover-bd: rgba(37,99,235,.38);
                        --oc-card-alt-bg:   rgba(219,234,254,.75);
                        --oc-card-alt-bd:   rgba(37,99,235,.32);
                        --oc-panel:         rgba(255,255,255,.94);
                        --oc-panel-bd:      rgba(15,23,42,.10);
                        --oc-accent:        #2563eb;
                        --oc-accent-fuerte: #1d4ed8;
                        --oc-accent-soft:   rgba(37,99,235,.09);
                        --oc-accent-bd:     rgba(37,99,235,.20);
                        --oc-linea:         rgba(37,99,235,.38);
                        --oc-ok:            #15803d;
                        --oc-cta-bg:        #0f172a;
                        --oc-cta-fg:        #ffffff;
                        --oc-cta-bg-hover:  #1e293b;
                        --oc-cta-sombra:    0 10px 30px rgba(15,23,42,.16);
                        --oc-ghost-bg:      rgba(255,255,255,.75);
                        --oc-ghost-bd:      rgba(15,23,42,.14);
                        --oc-ghost-hover:   rgba(15,23,42,.06);
                    }

                    /* Clases de texto de Tailwind usadas en el rediseño, mapeadas a
                       la paleta. Se hace acá y no clase por clase en cada archivo
                       para no tener que duplicar cada color en dos temas. */
                    .oc-page .text-white   { color: var(--oc-text) !important; }
                    .oc-page .text-slate-200,
                    .oc-page .text-slate-300 { color: var(--oc-text-2) !important; }
                    .oc-page .text-slate-400 { color: var(--oc-text-3) !important; }
                    .oc-page .text-slate-500,
                    .oc-page .text-slate-600 { color: var(--oc-text-4) !important; }
                    .oc-page .text-blue-200,
                    .oc-page .text-blue-300,
                    .oc-page .text-blue-300\\/70,
                    .oc-page .text-blue-300\\/80,
                    .oc-page .text-blue-100\\/80 { color: var(--oc-accent) !important; }
                    html.light .oc-page .text-slate-300\\/85 { color: var(--oc-text-2) !important; }

                    /* Botones: se pintan por clase y no por utilidades de Tailwind,
                       porque el CTA invierte entre temas (blanco sobre negro /
                       negro sobre claro) y con clases fijas habría que duplicar
                       cada botón. */
                    .oc-page .oc-cta {
                        background: var(--oc-cta-bg) !important;
                        color: var(--oc-cta-fg) !important;
                        box-shadow: var(--oc-cta-sombra);
                    }
                    .oc-page .oc-cta:hover { background: var(--oc-cta-bg-hover) !important; }
                    .oc-page .oc-ghost {
                        background: var(--oc-ghost-bg) !important;
                        border-color: var(--oc-ghost-bd) !important;
                        color: var(--oc-text) !important;
                    }
                    .oc-page .oc-ghost:hover { background: var(--oc-ghost-hover) !important; }

                    /* Los anclas del navbar y de los CTA internos viajan suave. */
                    html { scroll-behavior: smooth; }
                    @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }

                    /* Nada de esta pagina debe generar scroll horizontal. En
                       iOS Safari, un hijo con transform dentro de un contenedor
                       fixed + overflow hidden (la escena espacial) a veces se
                       escapa del recorte. Se corta el desborde con overflow-x
                       clip (no vuelve auto el eje vertical, a diferencia de
                       hidden); hidden queda como fallback para navegadores sin
                       clip. */
                    html, body { overflow-x: hidden; overflow-x: clip; }

                    /* Realce al pasar el mouse: solo color, nunca transform — un
                       scale acá correría las tarjetas vecinas de la grilla. */
                    .oc-card-hover:hover {
                        border-color: var(--oc-card-hover-bd) !important;
                        background: var(--oc-card-hover-bg) !important;
                    }

                    .oc-faq summary::-webkit-details-marker { display: none; }
                    .oc-faq summary:hover { background: var(--oc-card-hover-bg) !important; }
                    .oc-faq summary:focus-visible { outline: 2px solid var(--oc-accent); outline-offset: 2px; }
                    .oc-faq-chevron { transition: transform 220ms ease; }
                    .oc-faq[open] .oc-faq-chevron { transform: rotate(180deg); }
                `}</style>

                {/* La temática del sitio (Superadmin → Sitio web): si trae color,
                    pisa la paleta de arriba con la suya, para los dos temas. Va
                    DESPUÉS a propósito: mismos selectores, gana por orden. El CSS
                    lo arma lib/sitio/color.ts con números propios a partir de un
                    #rrggbb ya validado; acá no entra texto escrito por nadie. */}
                {cssTematica && <style>{cssTematica}</style>}

                {/* Progreso de scroll */}
                <div className="fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent" aria-hidden="true">
                    <div
                        ref={barraRef}
                        className="h-full origin-left"
                        style={{
                            // Con temática de color, la barra va en sus tonos; sin ella, el degradé de siempre.
                            background: tematica.color
                                ? 'linear-gradient(90deg, var(--oc-title-2), var(--oc-accent), var(--oc-accent-fuerte))'
                                : 'linear-gradient(90deg,#3b82f6,#818cf8,#c7d2fe)',
                            transform: 'scaleX(0)',
                        }}
                    />
                </div>

                {/* Una sola escena espacial detrás de TODA la página. Con
                    `planeta` en false quedan solo las estrellas: ver el
                    comentario del prop en EscenaEspacial.tsx. */}
                <EscenaEspacial planeta={planeta} detalles={adorno} />

                {/* El efecto de la temática (nieve, confeti…): otro canvas fijo,
                    entre la escena y el contenido. */}
                <EfectoTematica efecto={tematica.efecto} intensidad={tematica.intensidad} colores={fiesta} oscuro={isDark} />

                {tematica.anuncio.activo && <BarraAnuncio tematica={tematica} onAlto={setAltoAnuncio} />}

                <NavbarV2 links={menu} />

                {adorno && <AdornoTematica adorno={tematica.adorno} colores={fiesta} anioNuevo={conDetallesDeAnioNuevo(tematica)} />}

                <ContactoProvider>
                <main className="relative" style={{ paddingTop: 'var(--oc-anuncio-h, 0px)' }}>{children}</main>

                <FooterV2 />
                </ContactoProvider>
            </div>
    );
}
