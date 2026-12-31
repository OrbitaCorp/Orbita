// Lo que Google lee de orbita.site: que ninguna página pública quede tapada por el robots.txt,
// que cada una salga del servidor con un título principal (uno solo) y que la imagen de
// compartir exista y mida lo que dice medir.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DISALLOWED_PATHS } from '@/pages/robots.txt'
import { STATIC_PATHS } from '@/pages/sitemap.xml'

// Como arma Next una página de antemano: todavía no se sabe qué dice la dirección.
vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, isReady: false, pathname: '/', asPath: '/', push: () => {}, events: { on: () => {}, off: () => {} } }) }))

// Quien llega desde Google no tiene sesión.
vi.mock('@/lib/auth/AuthContext', () => ({ useAuth: () => ({ user: null, loading: false, status: 'anonymous', logout: () => {} }) }))

const WEB = process.cwd()

describe('robots.txt y sitemap', () => {
  it('ninguna página del sitemap queda tapada por una regla del robots.txt', () => {
    // Google compara el principio de la dirección: «/tienda» tapaba «/tiendas».
    const tapadas = STATIC_PATHS.flatMap((pagina) => DISALLOWED_PATHS.filter((regla) => pagina.startsWith(regla)).map((regla) => `${pagina} por ${regla}`))
    expect(tapadas).toEqual([])
  })

  it('las tiendas por dentro de orbita.site siguen afuera: cada una tiene su dirección', () => {
    expect(DISALLOWED_PATHS.some((regla) => '/tienda/una-tienda/catalogo'.startsWith(regla))).toBe(true)
  })

  it('cada página del sitemap existe', () => {
    for (const pagina of STATIC_PATHS) {
      const archivo = pagina === '/' ? 'index' : pagina.slice(1)
      expect(existsSync(join(WEB, 'src/pages', `${archivo}.tsx`)), pagina).toBe(true)
    }
  })
})

describe('título principal', () => {
  const titulos = (html: string) => [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())

  const casos: [string, () => Promise<ReactElement>, string][] = [
    ['/demo', async () => { const { default: Pagina } = await import('@/pages/demo'); return <Pagina /> }, '¿Desde dónde querés ver Órbita?'],
    ['/nosotros', async () => { const { default: Pagina } = await import('@/pages/nosotros'); return <Pagina sitio={null} /> }, 'Detrás de Órbita hay gente que también emprende.'],
    ['/planes', async () => { const { default: Pagina } = await import('@/pages/planes'); return <Pagina sitio={null} /> }, 'Qué trae cada plan, y cuánto sale cada período.'],
  ]

  it.each(casos)('%s sale del servidor con un título principal, y uno solo', async (_ruta, armar, esperado) => {
    expect(titulos(renderToStaticMarkup(await armar()))).toEqual([esperado])
  })
})

describe('imagen de compartir', () => {
  it('es un PNG de 1200x630 y pesa menos de 300 KB, que es lo que WhatsApp llega a mostrar', () => {
    const png = readFileSync(join(WEB, 'public/compartir-orbita.png'))
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect(png.length).toBeLessThan(300 * 1024)
  })
})
