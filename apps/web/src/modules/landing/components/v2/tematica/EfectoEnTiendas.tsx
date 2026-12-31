// El efecto de la temática en las TIENDAS de los negocios (los fuegos de Año
// Nuevo, la nieve de Navidad): un saludo corto al entrar, no una ambientación.
//
// La tienda es del negocio, no de Órbita, y la gente entra a comprar. Por eso:
//  · sale solo si la temática lo pide («Efecto en las tiendas», apagado de
//    fábrica) y solo en la portada de la tienda: nunca en un producto, el
//    carrito, el pago ni la cuenta;
//  · dura unos segundos y se apaga; si la persona empieza a bajar, se apaga ahí;
//  · una vez por visita: volver a la portada no lo repite;
//  · usa el color principal de la tienda, no el de Órbita. Sin saludo ni adornos.
//
// Lo monta _app.tsx con un import dinámico: no demora lo que se ve primero.

import { useEffect, useState } from 'react';
import { useEnApp } from '@/lib/app/enApp';
import { color as hexValido } from '@/lib/sitio/normalizar';
import { coloresDeFiesta } from '@/lib/sitio/color';
import { fondoOscuroEnPantalla } from '@/lib/sitio/fondo';
import { SitioProvider, useSitio } from '@/lib/sitio/SitioContext';
import { EfectoTematica } from './EfectoTematica';

const DURA_MS = 14_000;
const SE_APAGA_MS = 1200;
const CLAVE = 'orbita-saludo-tienda';

const yaSaludo = () => { try { return window.sessionStorage.getItem(CLAVE) === '1'; } catch { return false; } };
const anotar = () => { try { window.sessionStorage.setItem(CLAVE, '1'); } catch { /* sin sessionStorage se repite en la próxima portada: no pasa nada */ } };

function Saludo() {
    const { tematica } = useSitio();
    const va = tematica.tiendas && tematica.efecto !== 'ninguno';
    const [estado, setEstado] = useState<'visible' | 'apagandose' | 'fuera'>(() => (yaSaludo() ? 'fuera' : 'visible'));
    // Solo existe en el navegador (import dinámico sin SSR): se puede mirar la pantalla al nacer.
    const [oscuro, setOscuro] = useState(() => fondoOscuroEnPantalla());
    const [primario] = useState(() => hexValido(getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()));

    useEffect(() => {
        if (!va || estado === 'fuera') return;
        if (estado === 'apagandose') {
            const reloj = window.setTimeout(() => setEstado('fuera'), SE_APAGA_MS);
            return () => window.clearTimeout(reloj);
        }
        const apagar = () => { anotar(); setEstado('apagandose'); };
        // El loader de la tienda tapa la pantalla al principio: se vuelve a mirar cuando ya se fue.
        const mirar = window.setTimeout(() => setOscuro(fondoOscuroEnPantalla()), 900);
        const fin = window.setTimeout(apagar, DURA_MS);
        const alBajar = () => { if (window.scrollY > window.innerHeight * 0.35) apagar(); };
        window.addEventListener('scroll', alBajar, { passive: true });
        return () => { window.clearTimeout(mirar); window.clearTimeout(fin); window.removeEventListener('scroll', alBajar); };
    }, [va, estado]);

    if (!va || estado === 'fuera') return null;
    return (
        <div aria-hidden="true" data-saludo-de-temporada={tematica.base} style={{ position: 'fixed', inset: 0, zIndex: 5, pointerEvents: 'none', opacity: estado === 'visible' ? 1 : 0, transition: `opacity ${SE_APAGA_MS}ms ease` }}>
            <EfectoTematica efecto={tematica.efecto} intensidad={tematica.intensidad} colores={coloresDeFiesta({ color: primario ?? tematica.color, color2: null })} oscuro={oscuro} sobreFotos />
        </div>
    );
}

export default function EfectoEnTiendas() {
    // Adentro de la app del celular nada decorativo se anima sin parar.
    if (useEnApp()) return null;
    return (
        <SitioProvider>
            <Saludo />
        </SitioProvider>
    );
}
