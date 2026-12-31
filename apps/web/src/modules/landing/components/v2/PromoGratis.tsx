// El cupón de los días gratis. Tres lugares, el mismo dibujo:
//
//   PromoGratis         el del hero. Desde el 30/12/2026 es un enlace al alta (pedido de Alan): la gente lo tocaba. Antes
//                       (14/12) era solo un aviso, para no sumar otro botón.
//   CuponEnElAlta       el chico que acompaña los pasos del alta (modules/onboarding/alta/Alta.tsx).
//   CuponAplicado       el del último paso, con lo que se paga hoy y hasta qué día (pages/onboarding/plan.tsx).
//
// No hay nada que «canjear»: los días gratis los tiene todo el que crea su espacio, entre por donde entre (el cupón, los
// otros botones o WhatsApp). «Aplicado» dice eso, y por eso los del alta no dependen de haber tocado el del hero.
//
// Dice también cuánto sale después, y solo eso (pedido del usuario, 14/12): el precio del plan Base con la campaña
// prendida (useOferta, el vigente del superadmin), o el de lista del Base mensual si no hay campaña. Que la campaña dura
// unos meses lo dicen Planes y Cierre, no el cupón (decisión del usuario).

import type { ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { DIAS_GRATIS, VERDE } from './whatsappOrbita';
import { useOferta } from './useOferta';
import { fmt, precioCongelado } from './planesDatos';

const CSS = `
    /* El ancho del talón manda sobre las dos muescas y la línea de puntos. */
    .pg { --pg-talon: 132px; border-radius: 16px; filter: drop-shadow(0 10px 26px rgba(37,211,102,.30)); }
    .pg-papel {
        background: ${VERDE}; color: #06210f;
        -webkit-mask:
            radial-gradient(circle 7px at var(--pg-talon) 0, transparent 96%, #000) top / 100% 51% no-repeat,
            radial-gradient(circle 7px at var(--pg-talon) 100%, transparent 96%, #000) bottom / 100% 51% no-repeat;
        mask:
            radial-gradient(circle 7px at var(--pg-talon) 0, transparent 96%, #000) top / 100% 51% no-repeat,
            radial-gradient(circle 7px at var(--pg-talon) 100%, transparent 96%, #000) bottom / 100% 51% no-repeat;
    }
    .pg-talon { width: var(--pg-talon); }
    @media (max-width: 640px) { .pg { --pg-talon: 120px; } }
    .pg-corte { left: var(--pg-talon); border-left: 2px dashed rgba(6,33,15,.38); }

    /* El del hero se toca: se levanta apenas y la flecha avanza. */
    a.pg { cursor: pointer; text-decoration: none; transition: transform 200ms ease, filter 200ms ease; }
    a.pg:focus-visible { outline: 2px solid var(--oc-accent, #93c5fd); outline-offset: 4px; }
    .pg-flecha { flex-shrink: 0; transition: transform 200ms ease; }
    @media (hover: hover) {
        a.pg:hover { transform: translateY(-2px); filter: drop-shadow(0 14px 30px rgba(37,211,102,.46)); }
        a.pg:hover .pg-flecha { transform: translateX(4px); }
    }
    a.pg:active { transform: scale(.985); }

    /* Un destello cada tanto: cruza en ~1 s y descansa el resto del ciclo. */
    @keyframes pgBrillo { 0%, 82% { transform: translateX(-160%) skewX(-18deg); } 100% { transform: translateX(620%) skewX(-18deg); } }
    .pg-brillo { width: 22%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); animation: pgBrillo 6s ease-in-out 1s infinite both; }
    @media (prefers-reduced-motion: reduce) {
        .pg-brillo { display: none; }
        a.pg, .pg-flecha { transition: none; }
    }
`;

/** El papel: el talón con los días y, del otro lado del corte, lo que diga cada lugar. */
function Papel({ children }: { children: ReactNode }) {
    return (
        <span className="pg-papel relative flex w-full items-stretch overflow-hidden rounded-2xl">
            <span className="pg-talon flex shrink-0 items-center justify-center gap-2 py-3">
                <span className="text-[38px] font-black leading-none tracking-[-0.05em]">{DIAS_GRATIS}</span>{' '}
                <span className="text-left text-[14px] font-black uppercase leading-[1.05]">
                    días{' '}<br />gratis
                </span>
            </span>{' '}
            <span className="pg-corte absolute inset-y-3" aria-hidden="true" />
            <span className="flex flex-1 items-center gap-2 py-3 pl-4 pr-3.5 text-left sm:gap-3 sm:px-5">{children}</span>
            <span className="pg-brillo pointer-events-none absolute inset-y-0 left-0" aria-hidden="true" />
        </span>
    );
}

export function PromoGratis() {
    const { campania, periodos } = useOferta();
    const mensual = periodos.find(p => p.key === 'mensual') ?? periodos[0];
    const despues = campania ? precioCongelado('base', campania) : mensual.porMes.base;
    return (
        <>
            <style>{CSS}</style>
            <a href="/onboarding/rubro" className="pg mt-6 inline-flex w-full max-w-[320px] sm:w-auto sm:max-w-none">
                <Papel>
                    <span className="flex-1 text-[15px] font-extrabold leading-tight">Después, {fmt(despues)} por mes</span>
                    <ArrowRight className="pg-flecha" size={18} strokeWidth={2.75} aria-hidden="true" />
                    <span className="sr-only">. Crear tu espacio</span>
                </Papel>
            </a>
        </>
    );
}

/** El del último paso del alta. `hasta`: el día en que terminan. */
export function CuponAplicado({ hasta }: { hasta: Date }) {
    return (
        <>
            <style>{CSS}</style>
            <div className="pg flex w-full" role="status">
                <Papel>
                    <span className="flex-1">
                        <span className="flex items-center gap-1.5 text-[14px] font-extrabold leading-tight sm:text-[15px]">
                            <Check size={16} strokeWidth={3.25} aria-hidden="true" /> Aplicado: hoy pagás $0
                        </span>
                        <span className="mt-1 block text-[12.5px] font-semibold leading-tight sm:text-[13px]">
                            Hasta el {hasta.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })}, sin tarjeta
                        </span>
                    </span>
                </Papel>
            </div>
        </>
    );
}

/** El chico, para la barra fija de los pasos del alta y, donde ahí no entra, debajo del título. */
export function CuponEnElAlta({ className = '' }: { className?: string }) {
    return (
        <span
            className={`shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-extrabold leading-tight ${className}`}
            style={{ background: VERDE, color: '#06210f' }}
        >
            <Check size={14} strokeWidth={3.25} aria-hidden="true" />
            {DIAS_GRATIS} días gratis aplicados
        </span>
    );
}
