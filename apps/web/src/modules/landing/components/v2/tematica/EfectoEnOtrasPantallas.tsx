// La temática de orbita.site fuera de las páginas que arma PaginaV2.
//
// PaginaV2 (la portada, /planes, /nosotros, /tiendas, las legales) dibuja la
// temática entera: anuncio, adorno, efecto y colores. Las demás pantallas de
// Órbita por las que pasa quien viene de ahí (la entrada, el alta y sus pasos,
// recuperar la contraseña, aceptar una invitación) tienen su propio diseño y no
// la conocen. Acá reciben SOLO el efecto de fondo (la nieve de Navidad), para
// que al tocar «Crear tu espacio» no se corte la fiesta. Sin adorno, sin anuncio
// y sin colores: son pantallas donde se está haciendo algo.
//
// Lo monta _app.tsx con un import dinámico y solo en esas rutas (ver
// `llevaElEfectoDelSitio`): las tiendas y los paneles no cargan este archivo ni
// piden la temática. Tampoco va:
//  · en la tienda de un negocio ni en su dominio (es SU sitio, no el de Órbita);
//  · adentro de la app del celular, donde nada decorativo se anima sin parar.
//
// El efecto en sí (el canvas, "menos movimiento", la pestaña oculta) es el mismo
// de la portada: EfectoTematica.tsx.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useEnApp } from '@/lib/app/enApp';
import { coloresDeFiesta } from '@/lib/sitio/color';
import { fondoOscuroEnPantalla } from '@/lib/sitio/fondo';
import { SitioProvider, useSitio } from '@/lib/sitio/SitioContext';
import { esHostDePlataforma } from '@/lib/tenant';
import { EfectoTematica } from './EfectoTematica';

function Efecto() {
    const { tematica } = useSitio();
    const { asPath } = useRouter();
    const hayEfecto = tematica.efecto !== 'ninguno';
    // Este componente solo existe en el navegador (import dinámico sin SSR): se puede mirar la pantalla al nacer.
    const [oscuro, setOscuro] = useState(() => fondoOscuroEnPantalla());

    useEffect(() => {
        if (!hayEfecto) return;
        const medir = () => setOscuro(fondoOscuroEnPantalla());
        // La pantalla termina de pintarse después (el loader que se va, la página nueva al navegar)
        // y puede cambiar de tema: se vuelve a mirar.
        const relojes = [0, 700, 2500].map(ms => window.setTimeout(medir, ms));
        const mirador = new MutationObserver(medir);
        mirador.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return () => { relojes.forEach(r => window.clearTimeout(r)); mirador.disconnect(); };
    }, [hayEfecto, asPath]);

    if (!hayEfecto) return null;
    return <EfectoTematica efecto={tematica.efecto} intensidad={tematica.intensidad} colores={coloresDeFiesta(tematica)} oscuro={oscuro} />;
}

export default function EfectoEnOtrasPantallas() {
    const enLaApp = useEnApp();
    // Solo en el sitio de Órbita. Bajo el subdominio de un negocio o su dominio propio también
    // se sirven algunas de estas páginas (restablecer la contraseña, aceptar una invitación,
    // activar una prueba: `isPassthrough` en middleware.ts), y un dominio propio no se reconoce
    // por el nombre: por eso se pregunta si el host es el de la plataforma, y no si es una tienda.
    const [enOrbita] = useState(() => esHostDePlataforma(window.location.host));
    if (enLaApp || !enOrbita) return null;
    return (
        <SitioProvider>
            <Efecto />
        </SitioProvider>
    );
}
