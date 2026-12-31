import { describe, expect, it } from 'vitest'
import type { StorefrontConfigResponse } from '@/lib/storefront/api'
import { sitemapDeTraslados, type ContextoSeo } from '@/lib/storefront/seo'
import { crearTraductor } from './idiomas'
import { ciudadDe, seoDestino, seoPortadaTraslados } from './seoTraslados'
import type { DestinoDetalle } from './storefront/DestinoPagina'

const ctx = (over: Partial<ContextoSeo> = {}): ContextoSeo => ({
  slug: 'x', nombre: 'Traslados X', tagline: null, logo: null, origen: 'https://x.orbita.site', indexable: true,
  instagram: null, facebook: null, tiktok: null, ...over,
})
const cfg = (zona: string | null, whatsapp: string | null = '5493757000000') =>
  ({ business: { name: 'Traslados X' }, appearance: {}, contact: { whatsapp }, payment: { pickupAddress: zona } }) as unknown as StorefrontConfigResponse
const destino = (over: Partial<DestinoDetalle> = {}) =>
  ({ nombre: 'Aeropuerto', precio: 0, descripcion: '', fotos: [], datos: [], ...over }) as unknown as DestinoDetalle

describe('ciudadDe', () => {
  it.each([
    ['Puerto Iguazú, Misiones', 'Puerto Iguazú'], ['Av. Aguirre 100, Eldorado', 'Eldorado'], ['Calle Los Lapachos', null], ['', null], [null, null],
  ])('%s → %s', (zona, ciudad) => expect(ciudadDe(zona)).toBe(ciudad))
})

describe('seoPortadaTraslados', () => {
  it('declara solo lo que el dueño cargó', () => {
    const texto = JSON.stringify(seoPortadaTraslados(ctx(), cfg(null, null), []))
    expect(texto).not.toMatch(/telephone|areaServed|address|aggregateRating|OnlineStore/)
    expect(texto).toContain('Traslados | Traslados X')
  })
  it('un negocio que no se indexa no declara nada', () => {
    expect(seoPortadaTraslados(ctx({ indexable: false }), cfg('Eldorado'), [])).toMatchObject({ robots: 'noindex, follow', jsonLd: [] })
  })
})

describe('seoDestino', () => {
  const ld = (d: DestinoDetalle) => seoDestino(ctx(), cfg('Puerto Iguazú'), d, 'aeropuerto').jsonLd[0] as Record<string, unknown>
  it('con precio lo declara como mínimo, y sin precio no inventa una oferta', () => {
    expect(ld(destino({ precio: 25000 }))).toMatchObject({ '@type': 'TaxiService', offers: { priceSpecification: { minPrice: 25000, priceCurrency: 'ARS' } } })
    expect(ld(destino())).not.toHaveProperty('offers')
  })
})

it('sitemapDeTraslados lista la portada, los destinos por su nombre y el blog, sin catálogo ni fichas', () => {
  const xml = sitemapDeTraslados('https://x.orbita.site', {
    indexable: true, categories: [{ slug: 'z', updatedAt: '2026-09-01T00:00:00.000Z' }], products: [{ id: 'a1', updatedAt: '2026-10-01T10:00:00.000Z' }],
  }, new Map([['a1', 'aeropuerto']]), [{ slug: 'como-ir', updatedAt: '2026-12-11T10:00:00.000Z' }])
  expect(xml.match(/<loc>[^<]+/g)).toEqual(['/', '/traslados/aeropuerto', '/blog', '/blog/como-ir'].map((r) => `<loc>https://x.orbita.site${r}`))
  expect(xml).toContain('<lastmod>2026-10-01T10:00:00.000Z</lastmod>')
})

describe('en otro idioma', () => {
  const conIdiomas = { ...cfg('Puerto Iguazú'), business: { name: 'Traslados X', idiomas: ['en', 'pt'] } } as unknown as StorefrontConfigResponse
  const en = crearTraductor('en', { Aeropuerto: 'Airport' })

  it('cada versión es su propia canónica y nombra a las otras', () => {
    const s = seoDestino(ctx(), conIdiomas, destino(), 'aeropuerto', en)
    expect(s).toMatchObject({ title: 'Transfer to Airport | Traslados X', canonical: 'https://x.orbita.site/en/traslados/aeropuerto', locale: 'en_US' })
    expect(s.alternativas).toEqual([
      { idioma: 'es', url: 'https://x.orbita.site/traslados/aeropuerto' }, { idioma: 'en', url: 'https://x.orbita.site/en/traslados/aeropuerto' }, { idioma: 'pt', url: 'https://x.orbita.site/pt/traslados/aeropuerto' },
    ])
    expect(seoPortadaTraslados(ctx(), conIdiomas, [], en)).toMatchObject({ title: 'Transfers in Puerto Iguazú | Traslados X', canonical: 'https://x.orbita.site/en' })
    expect(seoPortadaTraslados(ctx(), conIdiomas, []).canonical).toBe('https://x.orbita.site/')
  })
  it('sin otros idiomas prendidos no declara ninguno', () => {
    expect(seoPortadaTraslados(ctx(), cfg('Eldorado'), [])).not.toHaveProperty('alternativas')
  })
  it('el mapa del sitio lista cada idioma, y el blog una sola vez', () => {
    const xml = sitemapDeTraslados('https://x.orbita.site', { indexable: true, categories: [], products: [{ id: 'a1', updatedAt: '2026-10-01T10:00:00.000Z' }] },
      new Map([['a1', 'aeropuerto']]), [{ slug: 'como-ir', updatedAt: '2026-12-11T10:00:00.000Z' }], ['en'])
    expect(xml.match(/<loc>[^<]+/g)).toEqual(['/', '/traslados/aeropuerto', '/en', '/en/traslados/aeropuerto', '/blog', '/blog/como-ir'].map((r) => `<loc>https://x.orbita.site${r}`))
  })
})
