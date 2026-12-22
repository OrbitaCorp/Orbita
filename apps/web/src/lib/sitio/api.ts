// Lo que orbita.site muestra hoy, pedido a la API (GET /sitio, público).
//
// Se usa en dos lugares: en el servidor, cuando Next arma o regenera una página
// pública de orbita.site (propsDelSitio, más abajo), y en el navegador, para
// tener lo último aunque la página servida tenga unos segundos (SitioContext.tsx).
//
// Nunca tira ni se queda esperando: si la API no contesta a tiempo, devuelve
// null y el sitio se dibuja como viene en el código. La portada de Órbita no
// puede depender de que este pedido salga bien.

import type { GetStaticProps } from 'next'
import type { SitioPublico } from './tipos'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

export async function pedirSitioPublico(esperaMs = 4000): Promise<SitioPublico | null> {
    const corte = new AbortController()
    const reloj = setTimeout(() => corte.abort(), esperaMs)
    try {
        const res = await fetch(`${API_BASE}/sitio`, { signal: corte.signal, headers: { Accept: 'application/json' } })
        if (!res.ok) return null
        const datos = (await res.json()) as Partial<SitioPublico> | null
        if (!datos || typeof datos.revision !== 'string') return null
        return { config: datos.config ?? null, revision: datos.revision }
    } catch {
        return null
    } finally {
        clearTimeout(reloj)
    }
}

/**
 * El getStaticProps de las páginas públicas de orbita.site (portada, /nosotros,
 * /planes, las legales): arman su HTML con lo publicado, la temática del día
 * incluida, y se regeneran solas como mucho una vez por minuto. Si la API no
 * contesta en 3 segundos, `sitio` va en null y la página sale como viene en el
 * código: armarla nunca depende de la API.
 */
export const propsDelSitio: GetStaticProps<{ sitio: SitioPublico | null }> = async () => ({
    props: { sitio: await pedirSitioPublico(3000) },
    revalidate: 60,
})
