// Home de orbita.site.
//
// Hasta el 2026-09-07 esto era el diseño viejo (Navbar/Hero/ScrollSequence/
// PresentationSections/Footer de landing/components/layout y sections). Se
// reemplaza por el rediseño que se venía trabajando aparte en pages/home-v2.tsx
// — ese archivo se borra, esto ES el home ahora. /home-v2 queda con un redirect
// acá (ver next.config.ts) para no romper links viejos.
//
// El shell (escena espacial, navbar, footer, paleta de colores y el
// guardado/restauración de scroll) vive en PaginaV2.tsx — es el mismo que usa
// pages/nosotros.tsx.
//
// Desde el 2026-11-29 los textos, el orden de las secciones y la temática
// (colores, efecto, anuncio) se editan desde Superadmin → Sitio web, sin
// desplegar. La página se arma en el servidor con lo publicado (getStaticProps,
// más abajo), así el primer dibujo y lo que lee Google ya traen el título y la
// temática del día. Sin nada publicado, o con la API caída, sale tal como está
// escrita en lib/sitio/defaults.ts: es la misma portada de siempre.

import type { ComponentType } from 'react';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import { Seo } from '@/modules/landing/components/Seo';
import { SEO_CANONICAL_HOST } from '@/lib/tenant';
import { PaginaV2 } from '@/modules/landing/components/v2/PaginaV2';
import { HeroCinematic } from '@/modules/landing/components/sections/HeroCinematic';
import { PorWhatsapp, WhatsappFlotante } from '@/modules/landing/components/v2/PorWhatsapp';
import { Modulos } from '@/modules/landing/components/v2/Modulos';
import { ComoFunciona } from '@/modules/landing/components/v2/ComoFunciona';
import { Demo } from '@/modules/landing/components/v2/Demo';
import { propsDelSitio } from '@/lib/sitio/api';
import { useSitio } from '@/lib/sitio/SitioContext';
import { seccionesVisibles } from '@/lib/sitio/normalizar';
import type { IdSeccion, SitioPublico } from '@/lib/sitio/tipos';

// En prueba: la prende la temática «Acercate» (SECCIONES_EN_PRUEBA en lib/sitio/tipos.ts) y no se descarga si no se ve.
const Acercate = dynamic(() => import('@/modules/landing/acercate/Acercate').then(m => m.Acercate));
const PlanetaInteractivo = dynamic(() => import('@/modules/landing/components/v2/PlanetaInteractivo').then(m => m.PlanetaInteractivo), { ssr: false });
const Comparativa = dynamic(() => import('@/modules/landing/components/v2/Comparativa').then(m => m.Comparativa));
const Rubros = dynamic(() => import('@/modules/landing/components/v2/Rubros').then(m => m.Rubros));
const Avanzado = dynamic(() => import('@/modules/landing/components/v2/Avanzado').then(m => m.Avanzado));
const Precios = dynamic(() => import('@/modules/landing/components/v2/Cierre').then(m => m.Precios));
const Faq = dynamic(() => import('@/modules/landing/components/v2/Cierre').then(m => m.Faq));
const CierreCta = dynamic(() => import('@/modules/landing/components/v2/Cierre').then(m => m.CierreCta));

// Qué componente dibuja cada sección. El orden y cuáles se ven no se deciden
// acá: los trae el sitio (lib/sitio; de fábrica, ORDEN_POR_DEFECTO). Una sección
// nueva se suma a SECCIONES en lib/sitio/tipos.ts y TypeScript obliga a
// declararla acá.
const SECCION: Record<IdSeccion, ComponentType> = {
    acercate: Acercate,
    whatsapp: PorWhatsapp,
    modulos: Modulos,
    'como-funciona': ComoFunciona,
    demo: Demo,
    orbita: PlanetaInteractivo,
    comparativa: Comparativa,
    rubros: Rubros,
    avanzado: Avanzado,
    precios: Precios,
    faq: Faq,
    cierre: CierreCta,
};

// Organization schema (JSON-LD): le da a Google una descripción explícita y
// estructurada de qué es Órbita, en vez de tener que inferirla del texto de
// la página. No hay perfiles de redes sociales propios de Órbita todavía
// (sameAs) — se suman cuando existan.
const ORGANIZATION_JSON_LD = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Órbita',
    url: `https://${SEO_CANONICAL_HOST}`,
    logo: `https://${SEO_CANONICAL_HOST}/logo.svg`,
    description: 'Tu tienda online con catálogo, stock y pedidos, sin comisiones por venta y con tu propio dominio.',
};

// WebSite schema: de acá saca Google el nombre del sitio que pone arriba de cada
// resultado («Órbita», y no «orbita.site»). Va solo en la portada, que es donde lo busca.
const WEBSITE_JSON_LD = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Órbita',
    alternateName: ['Orbita', 'orbita.site'],
    url: `https://${SEO_CANONICAL_HOST}/`,
};

// Va adentro de PaginaV2 (que es quien provee el sitio): por eso es un
// componente aparte y no el cuerpo de HomePage.
function Portada() {
    const { contenido } = useSitio();
    return (
        <>
            <Seo title={contenido.seo.titulo} description={contenido.seo.descripcion} path="/" />
            <HeroCinematic />
            {seccionesVisibles(contenido).map(id => {
                const Seccion = SECCION[id];
                return <Seccion key={id} />;
            })}
            {/* El botón fijo de consultas: no es una sección, va siempre. */}
            <WhatsappFlotante />
        </>
    );
}

export default function HomePage({ sitio }: { sitio: SitioPublico | null }) {
    return (
        <PaginaV2 scrollKey="/" adorno sitio={sitio}>
            <Head>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
                />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(WEBSITE_JSON_LD) }}
                />
            </Head>
            <Portada />
        </PaginaV2>
    );
}

// La portada se arma de antemano y se regenera sola, como mucho una vez por
// minuto, cuando alguien entra (regeneración incremental). Publicar desde el
// superadmin no pide desplegar: el próximo armado ya trae lo nuevo, y mientras
// tanto el navegador pide lo último igual (lib/sitio/SitioContext.tsx).
//
// Si la API no contesta en 3 segundos, `sitio` va en null y la página sale con
// los textos de fábrica: armar la portada nunca depende de la API.
export const getStaticProps = propsDelSitio;
