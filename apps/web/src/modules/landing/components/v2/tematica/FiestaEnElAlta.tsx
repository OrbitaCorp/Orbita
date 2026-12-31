// La fiesta en los pasos del alta (pedido de Alan, 30/12/2026): al pasar de la
// portada a «Crear tu espacio» sigue el mismo ambiente. Lo dibuja
// EfectoEnOtrasPantallas.tsx, además del efecto de fondo.
//
// Acá alguien está completando un formulario, así que todo va en el encabezado, a
// los costados de la órbita de pasos, y se va con el scroll:
//  · los colgantes de la portada en miniatura, pegados al borde de arriba;
//  · en Año Nuevo, con pantalla ancha, el brindis debajo del logo y los globos con
//    el contador a la derecha. En una angosta no hay lugar sin tapar los pasos.
// No ocupa espacio ni recibe clics: ningún paso se corre por esto.

import type { CSSProperties } from 'react';
import type { Tematica } from '@/lib/sitio/tipos';
import { coloresDeFiesta } from '@/lib/sitio/color';
import { conDetallesDeAnioNuevo, conDetallesDeNavidad } from '@/lib/sitio/tematicas';
import { AdornoTematica } from './AdornoTematica';
import { Brindis, GlobosDelAnio } from './DetallesAnioNuevo';

export function FiestaEnElAlta({ tematica, oscuro }: { tematica: Tematica; oscuro: boolean }) {
    const anioNuevo = conDetallesDeAnioNuevo(tematica);
    if (!anioNuevo && !conDetallesDeNavidad(tematica)) return null;
    const colores = coloresDeFiesta(tematica);
    return (
        // oc-page: los dibujos toman de ahí sus colores (--oc-*). El -66px deshace el lugar del navbar de la portada.
        <div className="oc-page oc-fa" data-oscuro={oscuro} style={{ '--oc-anuncio-h': '-66px' } as CSSProperties}>
            <style>{CSS}</style>
            <div className="oc-fa-tira"><AdornoTematica adorno={tematica.adorno} colores={colores} anioNuevo={anioNuevo} /></div>
            {anioNuevo && (
                <>
                    <svg className="oc-fa-brindis" viewBox="-34 -128 104 132" aria-hidden="true" focusable="false"><Brindis acento={colores[0]} /></svg>
                    <div className="oc-fa-globos">
                        <GlobosDelAnio colores={colores}><span className="oc-fa-saludo">{tematica.hero.insignia}</span></GlobosDelAnio>
                    </div>
                </>
            )}
        </div>
    );
}

const CSS = `
    .oc-fa { position: absolute; inset: 0 0 auto; z-index: 6; height: 0; pointer-events: none;
        --oc-text: #fff; --oc-text-3: #94a3b8; --oc-text-4: #6a7b91; --oc-accent: #93c5fd; --oc-accent-bd: rgba(147,197,253,.2); --oc-panel: rgba(2,6,23,.82); }
    .oc-fa[data-oscuro="false"] { --oc-text: #0f172a; --oc-text-3: #475569; --oc-text-4: #5b6b80; --oc-accent: #2563eb; --oc-accent-bd: rgba(37,99,235,.2); --oc-panel: rgba(255,255,255,.94); }

    /* Se apaga donde está el logo y donde está «Ver tutorial». */
    .oc-fa-tira { position: relative; height: 70px; overflow: hidden;
        -webkit-mask-image: linear-gradient(90deg, transparent 120px, #000 190px, #000 calc(100% - 250px), transparent calc(100% - 170px));
        mask-image: linear-gradient(90deg, transparent 120px, #000 190px, #000 calc(100% - 250px), transparent calc(100% - 170px)); }
    .oc-fa .oc-fa-tira .oc-adorno-fila { transform: scale(.5); transform-origin: 50% 0; }

    .oc-fa-brindis, .oc-fa-globos { position: absolute; display: none; }
    .oc-fa-brindis { left: 34px; top: 62px; height: 92px; }
    .oc-fa-globos { right: 26px; top: 82px; }
    .oc-fa .oc-anio { --ancho: 34px; margin-top: 0; }
    .oc-fa .oc-anio-pie { min-height: 36px; }
    .oc-fa .oc-cuenta { border-radius: 11px; padding: 4px 3px; }
    .oc-fa .oc-cuenta-casilla { min-width: 33px; padding: 0 5px; }
    .oc-fa .oc-cuenta-casilla:nth-last-child(2) { border-right: 0; }
    .oc-fa .oc-cuenta-casilla b { font-size: 14px; }
    .oc-fa .oc-cuenta-casilla i { font-size: 10.5px; }
    .oc-fa .oc-cuenta-para { display: none; }
    .oc-fa-saludo { color: var(--oc-accent); font-size: 12.5px; font-weight: 700; }
    /* La órbita de pasos mide hasta 880 px y va en el medio. */
    @media (min-width: 1260px) { .oc-fa-brindis, .oc-fa-globos { display: block; } }
    /* Con menos ancho el logo pasa al medio, arriba de los pasos, y ahí se apaga el centro. Con el botón del
       tutorial eso pasa antes (los mismos cortes de alta/estilo.ts y alta/TutorialAlta.tsx). */
    @media (max-width: 1280px) { html:has(.tuob-tutorial) .oc-fa-tira { -webkit-mask-image: linear-gradient(90deg, #000 calc(50% - 130px), transparent calc(50% - 75px), transparent calc(50% + 75px), #000 calc(50% + 130px), #000 calc(100% - 240px), transparent calc(100% - 165px)); mask-image: linear-gradient(90deg, #000 calc(50% - 130px), transparent calc(50% - 75px), transparent calc(50% + 75px), #000 calc(50% + 130px), #000 calc(100% - 240px), transparent calc(100% - 165px)); } }
    @media (max-width: 1100px) { .oc-fa-tira { -webkit-mask-image: linear-gradient(90deg, #000 calc(50% - 130px), transparent calc(50% - 75px), transparent calc(50% + 75px), #000 calc(50% + 130px), #000 calc(100% - 240px), transparent calc(100% - 165px)); mask-image: linear-gradient(90deg, #000 calc(50% - 130px), transparent calc(50% - 75px), transparent calc(50% + 75px), #000 calc(50% + 130px), #000 calc(100% - 240px), transparent calc(100% - 165px)); } .oc-fa .oc-fa-tira .oc-adorno-fila { transform: scale(.4); } }
    @media (max-width: 720px) { html .oc-fa .oc-fa-tira { height: 34px;
        -webkit-mask-image: linear-gradient(90deg, transparent 110px, #000 135px, #000 calc(100% - 165px), transparent calc(100% - 145px));
        mask-image: linear-gradient(90deg, transparent 110px, #000 135px, #000 calc(100% - 165px), transparent calc(100% - 145px)); } .oc-fa .oc-fa-tira .oc-adorno-fila { transform: scale(.34); } }
`;
