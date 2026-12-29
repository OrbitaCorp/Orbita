// Metadatos de SEO (title, description, Open Graph, Twitter Card, canonical)
// para las páginas públicas de marketing (home, /nosotros, /planes). Antes
// cada página ponía su propio <title>/<meta description> a mano (o, en
// /nosotros y /planes, no ponía ninguno) y no había Open Graph en ningún
// lado — auditoría de SEO 2026-09-22: eso hace que Google arme el título y
// la descripción del resultado por su cuenta en vez de usar los que se le
// dan, y que compartir un link en WhatsApp/redes no muestre nada.
import Head from 'next/head'
import { SEO_CANONICAL_HOST } from '@/lib/tenant'

// La imagen que se ve al compartir un link de Órbita por WhatsApp o redes. Mide
// 1200x630, que es lo que esperan, y pesa poco: WhatsApp no muestra las pesadas.
// Si se cambia el dibujo, cambiarle también el nombre: las redes guardan la
// anterior por semanas.
const OG_IMAGE_PATH = '/compartir-orbita.png'
const OG_IMAGE_ALT = 'Órbita. Tu negocio, en órbita.'

type SeoProps = {
    title: string
    description: string
    /** Path de la página, ej. '/', '/nosotros', '/planes'. */
    path: string
}

export function Seo({ title, description, path }: SeoProps) {
    const url = `https://${SEO_CANONICAL_HOST}${path}`
    const image = `https://${SEO_CANONICAL_HOST}${OG_IMAGE_PATH}`

    return (
        <Head>
            <title>{title}</title>
            <meta name="description" content={description} />
            <link rel="canonical" href={url} />

            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="Órbita" />
            <meta property="og:locale" content="es_AR" />
            <meta property="og:title" content={title} />
            <meta property="og:description" content={description} />
            <meta property="og:url" content={url} />
            <meta property="og:image" content={image} />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta property="og:image:alt" content={OG_IMAGE_ALT} />

            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={title} />
            <meta name="twitter:description" content={description} />
            <meta name="twitter:image" content={image} />
            <meta name="twitter:image:alt" content={OG_IMAGE_ALT} />
        </Head>
    )
}
