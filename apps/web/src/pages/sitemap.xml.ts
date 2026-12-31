// /sitemap.xml — no existía (auditoría de SEO 2026-09-22). Lista las
// páginas públicas de marketing para que Google las encuentre sin tener que
// descubrirlas solo por links.
//
// Solo las páginas estáticas públicas (home, /nosotros, /planes y las legales). Las
// quedan afuera a propósito:
//   - /plantillas/[id]: son ~16 slugs que viven mezclados con ids internos
//     de piezas dentro de PLANTILLAS (datos.tsx) — listarlas bien requiere
//     tocar ese módulo, se deja para una tarea aparte si hace falta.
//   - /tienda/*, /panel, /admin, etc.: no son contenido de marketing, ver
//     robots.txt.ts.
import type { GetServerSideProps } from 'next'
import { SEO_CANONICAL_HOST, ROOT_DOMAIN } from '@/lib/tenant'
import { getStorefrontConfig, getStorefrontSitemap } from '@/lib/storefront/api'
import { esHostPrincipal, tiendaDeHost } from '@/lib/storefront/hostTienda'
import { origenDeTienda, sitemapDeTienda, sitemapDeTraslados } from '@/lib/storefront/seo'
import { pedirModulosAlta } from '@/modules/onboarding/alta/modulosAlta'
import { listarNotas } from '@/modules/turismo/blog'
import { listarDestinos } from '@/modules/turismo/cargarDestino'
import { direccionesDeDestinos } from '@/modules/turismo/direcciones'
import { tieneSitioDeTraslados } from '@/modules/turismo/tipos'

export const STATIC_PATHS = ['/', '/demo', '/nosotros', '/planes', '/tiendas', '/terminos', '/privacidad', '/cookies', '/eliminacion-de-datos']

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
    // Una tienda (por subdominio o dominio propio) sirve su propio sitemap, con
    // sus productos y categorías: antes cualquier subdominio devolvía el de la
    // plataforma, con las páginas de Órbita.
    const tienda = await tiendaDeHost(req.headers.host)
    if (tienda) {
        let datos
        // Traslados tiene una página por destino, con el nombre en la dirección, y no un catálogo.
        let destinos: Map<string, string> | null = null
        let notas: Awaited<ReturnType<typeof listarNotas>> = []
        let idiomas: string[] = []
        try {
            const [sitemap, config] = await Promise.all([getStorefrontSitemap(tienda.slug), getStorefrontConfig(tienda.slug)])
            datos = sitemap
            if (datos.indexable && tieneSitioDeTraslados(config.business.industry, config.appearance?.homeTemplate)) {
                const [lista, blog] = await Promise.all([listarDestinos(tienda.slug), listarNotas(tienda.slug)])
                destinos = direccionesDeDestinos(lista)
                notas = blog
                idiomas = config.business.idiomas ?? []
            }
        } catch (err) {
            console.error(`[sitemap] no se pudo armar el de "${tienda.slug}":`, err instanceof Error ? err.message : err)
            // Un sitemap vacío le diría a Google "no hay nada": mejor un error
            // que reintente más tarde.
            res.statusCode = 503
            res.setHeader('Retry-After', '600')
            res.end()
            return { props: {} }
        }
        const origen = origenDeTienda(tienda.slug, datos.primaryDomain, ROOT_DOMAIN)
        res.setHeader('Content-Type', 'application/xml; charset=utf-8')
        res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
        const principal = esHostPrincipal(tienda, datos.primaryDomain)
        res.write(destinos && principal ? sitemapDeTraslados(origen, datos, destinos, notas, idiomas) : sitemapDeTienda(origen, datos, principal))
        res.end()
        return { props: {} }
    }

    // La página de Traslados se ofrece a Google recién cuando se puede crear uno (pages/traslados.tsx).
    const rutas = (await pedirModulosAlta()).traslados ? [...STATIC_PATHS, '/traslados'] : STATIC_PATHS
    const urlEntries = rutas.map(
        (path) => `  <url>\n    <loc>https://${SEO_CANONICAL_HOST}${path}</loc>\n  </url>`,
    ).join('\n')

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>`

    res.setHeader('Content-Type', 'application/xml')
    res.write(xml)
    res.end()

    return { props: {} }
}

export default function SitemapXml() {
    return null
}
