import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GetServerSidePropsContext } from 'next'

const api = vi.hoisted(() => ({ caida: false, industry: 'turismo' as string, idiomas: [] as string[], negocio: {} as Record<string, unknown>, destinos: [] as { id: string; name: string }[], notas: [] as { slug: string; title: string; productId: string | null }[] }))
const nota = (n: { slug: string; title: string; productId: string | null }) => ({ ...n, excerpt: '', imageUrl: null, publishedAt: '2026-12-10T12:00:00.000Z', updatedAt: '2026-12-11T12:00:00.000Z', sections: [{ titulo: '', texto: 'Son 25 minutos.' }] })
vi.mock('../api', async (original) => ({
  ...(await original<typeof import('../api')>()),
  getStorefrontBlog: async () => ({ items: api.notas.map(nota) }),
  getStorefrontNota: async (_s: string, slug: string) => {
    const n = api.notas.find((x) => x.slug === slug)
    if (n) return nota(n)
    const { StorefrontApiError } = await original<typeof import('../api')>()
    throw new StorefrontApiError(404, 'no')
  },
  getStorefrontConfig: async (slug: string) => ({
    business: { id: slug, name: 'Traslados X', industry: api.industry, isActive: true, isPaused: false, idiomas: api.idiomas, ...api.negocio },
    appearance: {}, contact: { whatsapp: '5493757000000' }, payment: { pickupAddress: 'Av. Victoria Aguirre 100, Puerto Iguazú, Misiones' },
  }),
  getStorefrontTextos: async () => ({ textos: { Aeropuerto: 'Airport' }, faltan: 0 }),
  getStorefrontSeo: async () => ({ indexable: true, primaryDomain: 'mitraslado.com.ar' }),
  getStorefrontCategories: async () => [],
  getStorefrontProducts: async () => api.caida ? Promise.reject(new Error('caída')) : ({ data: api.destinos.map((d) => ({ ...d, price: 0, categoryId: 'z', imageUrl: null, images: [], inStock: true, lowStock: false })) }),
  getStorefrontProduct: async (_s: string, id: string) => ({
    id, name: api.destinos.find((d) => d.id === id)!.name, description: null, price: 0, images: [], specs: [{ label: 'Distancia', value: '18 km' }],
  }),
  getStorefrontTestimonials: async () => { throw new Error('caído') },
}))
import { getServerSidePropsBlog, getServerSidePropsNota, getServerSidePropsCatalogo, getServerSidePropsCategoria, getServerSidePropsDestino, getServerSidePropsInicio, getServerSidePropsOpinar, getServerSidePropsOpinarEn, getServerSidePropsProducto } from '../forceSSR'

let n = 0
let slug = ''
const ctx = (params: Record<string, string>, query: Record<string, string> = {}, host = 'mitraslado.com.ar') => ({
  params: { slug, ...params }, query: { slug, ...params, ...query },
  req: { headers: { host }, url: '/' }, res: { setHeader() {}, statusCode: 200 }, resolvedUrl: '/',
}) as unknown as GetServerSidePropsContext

beforeEach(() => {
  slug = `negocio-${n++}` // cada test con su propia memoria
  api.industry = 'turismo'
  api.caida = false
  api.idiomas = []
  api.negocio = {}
  api.notas = []
  api.destinos = [{ id: 'c1', name: 'Cataratas del Iguazú' }, { id: 'a1', name: 'Aeropuerto' }]
})

describe('/traslados/<destino>', () => {
  it('entrega el contenido y el SEO con el dominio del negocio, aunque fallen los testimonios', async () => {
    const r = await getServerSidePropsDestino(ctx({ destino: 'cataratas-del-iguazu' })) as { props: Record<string, never> }
    expect(r.props.__destino).toMatchObject({ numero: '5493757000000', testimonios: [], destino: { nombre: 'Cataratas del Iguazú' }, otros: [{ direccion: 'aeropuerto' }] })
    expect(r.props.__seo).toMatchObject({
      title: 'Traslado a Cataratas del Iguazú | Traslados X', robots: 'index, follow',
      canonical: 'https://mitraslado.com.ar/traslados/cataratas-del-iguazu',
      description: 'Traslado a Cataratas del Iguazú con Traslados X. Distancia: 18 km.',
    })
  })
  it('si cambió el nombre, redirige a la nueva y conserva el gclid del anuncio', async () => {
    expect(await getServerSidePropsDestino(ctx({ destino: 'cataratas' }, { gclid: 'abc' })))
      .toEqual({ redirect: { destination: '/traslados/cataratas-del-iguazu?gclid=abc', permanent: false } })
  })
  it('si no existe, va a la portada y nunca a la misma dirección', async () => {
    expect(await getServerSidePropsDestino(ctx({ destino: 'marte' }, { gclid: 'abc' }))).toMatchObject({ redirect: { destination: '/?gclid=abc' } })
    expect(await getServerSidePropsDestino(ctx({ destino: 'marte' }))).toMatchObject({ redirect: { destination: '/' } })
    expect(await getServerSidePropsDestino(ctx({ destino: 'marte' }, {}, 'localhost:3005'))).toMatchObject({ redirect: { destination: `/tienda/${slug}` } })
  })
  it('en una tienda no existe', async () => {
    api.industry = 'indumentaria'
    expect(await getServerSidePropsDestino(ctx({ destino: 'aeropuerto' }))).toEqual({ notFound: true })
  })
})

describe('/blog', () => {
  const NOTAS = [{ slug: 'como-ir', title: 'Cómo ir del aeropuerto al centro', productId: 'a1' }, { slug: 'que-llevar', title: 'Qué llevar', productId: null }]
  it('la nota sale entera, enlaza su destino y se presenta como artículo del negocio', async () => {
    api.notas = NOTAS
    const r = await getServerSidePropsNota(ctx({ nota: 'como-ir' })) as { props: Record<string, never> }
    expect(r.props.__nota).toMatchObject({ nota: { title: 'Cómo ir del aeropuerto al centro' }, destino: { nombre: 'Aeropuerto', direccion: 'aeropuerto' }, otras: [{ slug: 'que-llevar' }] })
    const seo = r.props.__seo as unknown as { jsonLd: Record<string, unknown>[] }
    expect(seo).toMatchObject({ tipo: 'article', canonical: 'https://mitraslado.com.ar/blog/como-ir', description: 'Son 25 minutos.', title: 'Cómo ir del aeropuerto al centro | Traslados X' })
    expect(seo.jsonLd[0]).toMatchObject({ '@type': 'BlogPosting', datePublished: '2026-12-10T12:00:00.000Z', author: { name: 'Traslados X' } })
  })
  it('la página de un destino enlaza solo las notas que hablan de él', async () => {
    api.notas = NOTAS
    const r = await getServerSidePropsDestino(ctx({ destino: 'aeropuerto' })) as { props: Record<string, never> }
    expect(r.props.__destino).toMatchObject({ notas: [{ slug: 'como-ir' }] })
  })
  it('una nota oculta lleva al blog, y un blog vacío a la portada', async () => {
    expect(await getServerSidePropsNota(ctx({ nota: 'oculta' }, { gclid: 'abc' }))).toMatchObject({ redirect: { destination: '/blog?gclid=abc' } })
    expect(await getServerSidePropsBlog(ctx({}))).toMatchObject({ redirect: { destination: '/' } })
    api.notas = NOTAS
    slug += '-b'
    expect(await getServerSidePropsBlog(ctx({}))).toHaveProperty('props.__blog.notas.length', 2)
  })
  it('en una tienda no existe', async () => {
    api.industry = 'indumentaria'
    expect(await getServerSidePropsBlog(ctx({}))).toEqual({ notFound: true })
    expect(await getServerSidePropsNota(ctx({ nota: 'como-ir' }))).toEqual({ notFound: true })
  })
})

describe('/producto/<id>', () => {
  it('en Traslados lleva a la página del destino', async () => {
    expect(await getServerSidePropsProducto(ctx({ id: 'a1' }, { utm_source: 'wpp' }))).toMatchObject({ redirect: { destination: '/traslados/aeropuerto?utm_source=wpp' } })
  })
  it('en una tienda sigue siendo la ficha', async () => {
    api.industry = 'indumentaria'
    expect(await getServerSidePropsProducto(ctx({ id: 'a1' }))).toHaveProperty('props')
  })
})

describe('la portada', () => {
  it('en Traslados lleva los destinos en el HTML y se presenta como servicio, no como tienda', async () => {
    const r = await getServerSidePropsInicio(ctx({})) as { props: Record<string, never> }
    expect(r.props.__portada).toMatchObject({ testimonios: null, destinos: [{ nombre: 'Cataratas del Iguazú' }, { nombre: 'Aeropuerto' }] })
    const seo = r.props.__seo as unknown as { title: string; canonical: string; jsonLd: Record<string, unknown>[] }
    expect(seo.title).toBe('Traslados en Puerto Iguazú | Traslados X')
    expect(seo.canonical).toBe('https://mitraslado.com.ar/')
    expect(seo.jsonLd.map((x) => x['@type'])).toEqual(['LocalBusiness', 'TaxiService', 'WebSite'])
  })
  it('si la API no trae los destinos, la página sale igual y la arma el navegador', async () => {
    api.caida = true
    const r = await getServerSidePropsInicio(ctx({})) as { props: Record<string, unknown> }
    expect(r.props.__storeStatus).toBe('ok')
    expect(r.props.__portada).toBeUndefined()
  })
  it('en una tienda no cambia nada', async () => {
    api.industry = 'indumentaria'
    const r = await getServerSidePropsInicio(ctx({})) as { props: Record<string, never> }
    expect(r.props.__portada).toBeUndefined()
    expect((r.props.__seo as unknown as { jsonLd: Record<string, unknown>[] }).jsonLd[0]['@type']).toBe('OnlineStore')
  })
})

describe('/opinar', () => {
  it('llega con los destinos y no va a los buscadores', async () => {
    const r = await getServerSidePropsOpinar(ctx({})) as { props: Record<string, never> }
    expect(r.props.__opinar).toMatchObject({ nombreNegocio: 'Traslados X', destinos: ['Cataratas del Iguazú', 'Aeropuerto'], idioma: null })
    expect(r.props.__seo).toMatchObject({ title: 'Dejá tu testimonio | Traslados X', robots: 'noindex, nofollow' })
  })
  it('en inglés si el dueño lo prendió; si no, lleva a la de español', async () => {
    expect(await getServerSidePropsOpinarEn(ctx({}))).toMatchObject({ redirect: { destination: '/opinar' } })
    slug += '-en'
    api.idiomas = ['en']
    const r = await getServerSidePropsOpinarEn(ctx({})) as { props: Record<string, never> }
    expect(r.props).toMatchObject({ __idioma: 'en', __opinar: { idioma: { idioma: 'en', textos: { Aeropuerto: 'Airport' } } }, __seo: { title: 'Leave a review | Traslados X' } })
  })
  it('si no llegan los destinos, igual se puede opinar', async () => {
    api.caida = true
    expect(await getServerSidePropsOpinar(ctx({}))).toMatchObject({ props: { __opinar: { destinos: [] } } })
  })
  it('una tienda no tiene esta página', async () => {
    api.industry = 'indumentaria'
    expect(await getServerSidePropsOpinar(ctx({}))).toEqual({ notFound: true })
  })
})

describe('la página en pausa', () => {
  it('si la pausó el dueño, lleva los enlaces para llamar y escribir', async () => {
    api.negocio = { isPaused: true, contactoEnPausa: true }
    const r = await getServerSidePropsInicio(ctx({})) as { props: Record<string, never> }
    expect(r.props).toMatchObject({ __storeStatus: 'paused', __storeMeta: { contacto: { llamar: 'tel:+5493757000000', whatsapp: expect.stringContaining('wa.me/5493757000000') } } })
  })
  it('si está suspendida, no', async () => {
    api.negocio = { isPaused: true }
    const r = await getServerSidePropsInicio(ctx({})) as { props: { __storeMeta: object } }
    expect(r.props.__storeMeta).not.toHaveProperty('contacto')
  })
})

describe('el catálogo', () => {
  it('en Traslados lleva a la portada y conserva el gclid', async () => {
    expect(await getServerSidePropsCatalogo(ctx({}, { gclid: 'abc' }))).toMatchObject({ redirect: { destination: '/?gclid=abc' } })
    expect(await getServerSidePropsCategoria(ctx({ categoria: 'iguazu' }))).toMatchObject({ redirect: { destination: '/' } })
  })
  it('en una tienda sigue siendo el catálogo', async () => {
    api.industry = 'indumentaria'
    expect(await getServerSidePropsCatalogo(ctx({}))).toHaveProperty('props')
  })
})
