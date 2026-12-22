// La barra de anuncio de orbita.site: una línea arriba de todo, con un enlace
// opcional y una cuenta regresiva opcional. La escribe el equipo desde
// Superadmin → Sitio web (es parte de la temática).
//
// Es `fixed` arriba del navbar. Su alto real se le avisa a PaginaV2 (onAlto),
// que lo publica en --oc-anuncio-h: con eso el navbar baja y el contenido deja
// el lugar. Se mide porque en un celular el texto puede ocupar dos líneas.
//
// La cuenta regresiva se dibuja recién en el navegador: el servidor no sabe qué
// hora es para quien mira, y dibujarla de los dos lados daría dos números
// distintos.

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { coloresDeAnuncio } from '@/lib/sitio/color';
import { ATRIBUTO_PREVIA, esPrevia } from '@/lib/sitio/previa';
import type { Tematica } from '@/lib/sitio/tipos';

const CLAVE_CERRADO = 'orbita-anuncio-cerrado';
const DOS = (n: number) => String(n).padStart(2, '0');

/** "2 d 04 h 15 m" o, el último día, "04:15:09". null si ya pasó. */
export function textoDeCuenta(hasta: string, ahora: number): string | null {
    const falta = Date.parse(hasta) - ahora;
    if (!Number.isFinite(falta) || falta <= 0) return null;
    const s = Math.floor(falta / 1000);
    const dias = Math.floor(s / 86_400), horas = Math.floor((s % 86_400) / 3600), min = Math.floor((s % 3600) / 60), seg = s % 60;
    return dias > 0 ? `${dias} d ${DOS(horas)} h ${DOS(min)} m` : `${DOS(horas)}:${DOS(min)}:${DOS(seg)}`;
}

// useLayoutEffect avisa en el servidor; ahí no hay nada que medir.
const useMedir = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Qué anuncio cerró el visitante en esta visita. Se lee del navegador recién
// después de hidratar (en el servidor no hay sessionStorage, y el primer dibujo
// tiene que coincidir con el HTML servido). En la vista previa del editor no se
// recuerda el cierre: quien edita tiene que ver siempre lo que está escribiendo.
const sinAvisos = () => () => {};
function cierreGuardado(): string | null {
    if (esPrevia()) return null;
    try { return window.sessionStorage.getItem(CLAVE_CERRADO); } catch { return null; }
}

export function BarraAnuncio({ tematica, onAlto }: { tematica: Tematica; onAlto: (px: number) => void }) {
    const { anuncio, cuenta } = tematica;
    const ref = useRef<HTMLDivElement>(null);
    // Qué anuncio se cerró: si cambia el texto, es otro anuncio y vuelve a verse.
    const clave = `${anuncio.texto}|${anuncio.enlaceUrl}`;
    const guardado = useSyncExternalStore(sinAvisos, cierreGuardado, () => null);
    const [cerradoAhora, setCerrado] = useState<string | null>(null);
    const cerrado = cerradoAhora ?? guardado;
    const [ahora, setAhora] = useState<number | null>(null);

    const conCuenta = cuenta.activa && cuenta.hasta.length > 0;
    useEffect(() => {
        if (!conCuenta) return;
        const tic = () => setAhora(Date.now());
        const primero = setTimeout(tic, 0);
        const reloj = setInterval(tic, 1000);
        return () => { clearTimeout(primero); clearInterval(reloj); };
    }, [conCuenta]);

    const visible = anuncio.activo && cerrado !== clave;

    useMedir(() => {
        const el = ref.current;
        if (!visible || !el) { onAlto(0); return; }
        const medir = () => onAlto(Math.round(el.getBoundingClientRect().height));
        medir();
        const ro = new ResizeObserver(medir);
        ro.observe(el);
        return () => ro.disconnect();
    }, [visible, onAlto]);

    if (!visible) return null;

    const cerrar = () => {
        setCerrado(clave);
        if (!esPrevia()) { try { window.sessionStorage.setItem(CLAVE_CERRADO, clave); } catch { /* se cierra igual por esta vez */ } }
    };

    const colores = coloresDeAnuncio(tematica);
    const falta = conCuenta && ahora !== null ? textoDeCuenta(cuenta.hasta, ahora) : null;
    const externo = anuncio.enlaceUrl.startsWith('https://');

    return (
        <div
            ref={ref}
            {...{ [ATRIBUTO_PREVIA]: 'anuncio' }}
            role="region"
            aria-label="Anuncio"
            className="oc-anuncio fixed inset-x-0 top-0 z-[45] flex items-center justify-center"
            style={{
                minHeight: 40,
                padding: anuncio.cerrable ? '7px 46px' : '7px 16px',
                background: colores ? colores.fondo : 'var(--oc-panel)',
                color: colores ? colores.texto : 'var(--oc-text)',
                borderBottom: `1px solid ${colores ? colores.borde : 'var(--oc-accent-bd)'}`,
                backdropFilter: colores ? undefined : 'blur(14px)',
            }}
        >
            <style>{`
                .oc-anuncio a { text-underline-offset: 3px; }
                .oc-anuncio a:hover { text-decoration: underline; }
                .oc-anuncio a:focus-visible, .oc-anuncio button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 6px; }
                .oc-anuncio-x:hover { opacity: 1 !important; }
            `}</style>
            <p className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-center text-[12.5px] font-medium leading-snug sm:text-[13px]">
                <span>{anuncio.texto}</span>
                {falta && (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        <span aria-hidden="true" style={{ opacity: 0.5 }}>·</span>
                        {cuenta.etiqueta} {falta}
                    </span>
                )}
                {anuncio.enlaceTexto && anuncio.enlaceUrl && (
                    <a
                        href={anuncio.enlaceUrl}
                        {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-bold"
                        style={{ color: colores ? colores.texto : 'var(--oc-accent)' }}
                    >
                        {anuncio.enlaceTexto}
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                    </a>
                )}
            </p>
            {anuncio.cerrable && (
                <button
                    type="button"
                    onClick={cerrar}
                    aria-label="Cerrar el anuncio"
                    className="oc-anuncio-x absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center transition-opacity duration-200"
                    style={{ background: 'transparent', border: 'none', color: 'inherit', opacity: 0.7 }}
                >
                    <X size={15} strokeWidth={2.2} aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
