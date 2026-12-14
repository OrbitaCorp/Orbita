// El cupón de los días gratis del hero, pegado a los botones. No es un botón (pedido del usuario, 14/12/2026: había
// demasiados): avisa que los días gratis valen por las dos puertas, «Crear tu espacio» en la web (pages/onboarding/
// plan.tsx) y «Crear por WhatsApp». Sirve igual en el tema claro y en el oscuro.
// Desde el 14/12 dice también cuánto sale después (pedido del usuario), con los precios vigentes del superadmin
// (useOferta), no un número fijo: con una campaña prendida, su precio del plan Base y por cuántos meses (decir solo
// "$10.000 por mes" sería falso desde el cuarto mes); sin campaña, el precio de lista del Base mensual.

import { DIAS_GRATIS, VERDE } from './whatsappOrbita';
import { useOferta } from './useOferta';
import { fmt, meses, precioCongelado } from './planesDatos';

export function PromoGratis() {
    const { campania, periodos } = useOferta();
    const mensual = periodos.find(p => p.key === 'mensual') ?? periodos[0];
    const despues = campania ? precioCongelado('base', campania) : mensual.porMes.base;
    const aclaracion = campania ? `Los primeros ${meses(campania.months)} · prueba sin tarjeta` : 'Sin tarjeta, en la web o por WhatsApp';
    return (
        <>
            <style>{`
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
                .pg-corte { left: var(--pg-talon); border-left: 2px dashed rgba(6,33,15,.38); }

                /* Un destello cada tanto: cruza en ~1 s y descansa el resto del ciclo. */
                @keyframes pgBrillo { 0%, 82% { transform: translateX(-160%) skewX(-18deg); } 100% { transform: translateX(620%) skewX(-18deg); } }
                .pg-brillo { width: 22%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); animation: pgBrillo 6s ease-in-out 1s infinite both; }
                @media (prefers-reduced-motion: reduce) {
                    .pg-brillo { display: none; }
                }
            `}</style>
            <div className="pg mt-6 inline-flex w-full max-w-[320px] sm:w-auto sm:max-w-none">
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
                            <span className="block text-[15px] font-extrabold leading-tight">Después, {fmt(despues)} por mes</span>{' '}
                            <span className="mt-0.5 block text-[13px] font-medium leading-snug">{aclaracion}</span>
                        </span>
                    </span>
                    <span className="pg-brillo pointer-events-none absolute inset-y-0 left-0" aria-hidden="true" />
                </span>
            </div>
        </>
    );
}
