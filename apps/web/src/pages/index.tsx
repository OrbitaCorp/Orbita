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

const PlanetaInteractivo = dynamic(() => import('@/modules/landing/components/v2/PlanetaInteractivo').then(m => m.PlanetaInteractivo), { ssr: false });
const Comparativa = dynamic(() => import('@/modules/landing/components/v2/Comparativa').then(m => m.Comparativa));
const Rubros = dynamic(() => import('@/modules/landing/components/v2/Rubros').then(m => m.Rubros));
const Avanzado = dynamic(() => import('@/modules/landing/components/v2/Avanzado').then(m => m.Avanzado));
const Precios = dynamic(() => import('@/modules/landing/components/v2/Cierre').then(m => m.Precios));
const Faq = dynamic(() => import('@/modules/landing/components/v2/Cierre').then(m => m.Faq));
const CierreCta = dynamic(() => import('@/modules/landing/components/v2/Cierre').then(m => m.CierreCta));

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

export default function HomePage() {
    return (
        <PaginaV2 scrollKey="/">
            <Seo
                title="Órbita — Tu tienda online sin comisiones por venta"
                description="Tu tienda online con catálogo, stock y pedidos, sin comisiones por venta y con tu propio dominio. Todo en un solo lugar."
                path="/"
            />
            <Head>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
                />
            </Head>
            <HeroCinematic />
            <PorWhatsapp />
            <Modulos />
            <ComoFunciona />
            <Demo />
            <PlanetaInteractivo />
            <Comparativa />
            <Rubros />
            <Avanzado />
            <Precios />
            <Faq />
            <CierreCta />
            <WhatsappFlotante />
        </PaginaV2>
    );
}
