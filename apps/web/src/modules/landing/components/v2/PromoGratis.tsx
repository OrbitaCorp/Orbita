// El cupón de los días gratis del hero: va pegado a los botones y abre el alta por WhatsApp.
//
// Nombra a WhatsApp a propósito: los días gratis son SOLO de quien crea la tienda por ahí. En «Crear tu espacio» se
// paga el primer mes al registrarse (ver Cierre.tsx), así que un «25 días gratis» suelto prometería algo que no es.
// El verde es el de WhatsApp (VERDE) porque es lo que abre, y sirve igual en el tema claro y en el oscuro.

import { DIAS_GRATIS, LINK_CREAR, VERDE, contarContacto } from './whatsappOrbita';

export function PromoGratis() {
    return (
        <>
            <style>{`
                /* El ancho del talón manda sobre las dos muescas y la línea de puntos. */
                .pg { --pg-talon: 132px; border-radius: 16px; filter: drop-shadow(0 10px 26px rgba(37,211,102,.30)); transition: filter 200ms ease; }
                .pg:hover { filter: drop-shadow(0 12px 32px rgba(37,211,102,.48)); }
                .pg:focus-visible { outline: 2px solid #93c5fd; outline-offset: 4px; }
                .pg-papel {
                    background: ${VERDE}; color: #06210f;
                    -webkit-mask:
                        radial-gradient(circle 7px at var(--pg-talon) 0, transparent 96%, #000) top / 100% 51% no-repeat,
                        radial-gradient(circle 7px at var(--pg-talon) 100%, transparent 96%, #000) bottom / 100% 51% no-repeat;
                    mask:
                        radial-gradient(circle 7px at var(--pg-talon) 0, transparent 96%, #000) top / 100% 51% no-repeat,
                        radial-gradient(circle 7px at var(--pg-talon) 100%, transparent 96%, #000) bottom / 100% 51% no-repeat;
                    transition: background-color 200ms ease;
                }
                .pg:hover .pg-papel { background: #3be07a; }
                .pg-talon { width: var(--pg-talon); }
                .pg-corte { left: var(--pg-talon); border-left: 2px dashed rgba(6,33,15,.38); }
                .pg-flecha { transition: transform 200ms ease; }
                .pg:hover .pg-flecha { transform: translateX(3px); }

                /* Un destello cada tanto: cruza en ~1 s y descansa el resto del ciclo. */
                @keyframes pgBrillo { 0%, 82% { transform: translateX(-160%) skewX(-18deg); } 100% { transform: translateX(620%) skewX(-18deg); } }
                .pg-brillo { width: 22%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); animation: pgBrillo 6s ease-in-out 1s infinite both; }
                @media (prefers-reduced-motion: reduce) {
                    .pg-brillo { display: none; }
                    .pg, .pg-papel, .pg-flecha { transition: none; }
                    .pg:hover .pg-flecha { transform: none; }
                }
            `}</style>
            <a
                href={LINK_CREAR} onClick={contarContacto}
                target="_blank"
                rel="noopener noreferrer"
                className="pg mt-6 inline-flex w-full max-w-[320px] cursor-pointer sm:w-auto sm:max-w-none"
            >
                <span className="pg-papel relative flex w-full items-stretch overflow-hidden rounded-2xl">
                    <span className="pg-talon flex shrink-0 items-center justify-center gap-2 py-3">
                        <span className="text-[38px] font-black leading-none tracking-[-0.05em]">{DIAS_GRATIS}</span>{' '}
                        <span className="text-left text-[14px] font-black uppercase leading-[1.05]">
                            días{' '}<br />gratis
                        </span>
                    </span>{' '}
                    <span className="pg-corte absolute inset-y-3" aria-hidden="true" />
                    <span className="flex flex-1 items-center gap-3 py-3 pl-5 pr-4 text-left sm:pr-5">
                        <span className="flex-1">
                            <span className="block text-[15px] font-extrabold leading-tight">Sin tarjeta</span>{' '}
                            <span className="mt-0.5 block text-[13px] font-medium leading-snug">Creando tu tienda por WhatsApp</span>
                        </span>
                        <svg className="pg-flecha shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                    </span>
                    <span className="pg-brillo pointer-events-none absolute inset-y-0 left-0" aria-hidden="true" />
                </span>
            </a>
        </>
    );
}
