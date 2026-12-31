// El panel de la muestra interna de Traslados sin API ni base: mientras la página está abierta, las llamadas a la API se
// contestan acá con datos en memoria. Al recargar vuelve todo a como estaba.
import type { ApiAnuncioGoogle, ApiConversionGoogle, ApiEstadoGoogleAds, ApiNota, ApiNotaDatos, ApiResumenContactos } from '@/lib/api'
import { API_URL_DEMO, DESTINOS_DEMO, NOTAS_DEMO, configDemo } from './demo'
import { slugDestino } from './direcciones'
import type { DestinoDetalle } from './storefront/DestinoPagina'
import { leerDatosDestino, type Spec } from './tipos'

interface ProductoDemo {
  id: string; name: string; description: string; categoryId: string; basePrice: number; status: string; specs: Spec[]; fotos: { id: string; url: string }[]
}

const ZONA = { id: 'zona-1', name: 'Puerto Iguazú' }
const zonas = [ZONA]
let cuenta = 0
const nuevoId = (p: string) => `${p}-${++cuenta}`

const productos: ProductoDemo[] = DESTINOS_DEMO.map((d) => ({
  id: d.id, name: d.nombre, description: d.descripcion, categoryId: ZONA.id, basePrice: d.precio, status: 'PUBLISHED', fotos: d.fotos.map((url) => ({ id: nuevoId('foto'), url })),
  specs: [
    ...d.datos.map((x) => ({ label: x.etiqueta, value: x.valor })),
    ...d.incluye.map((value) => ({ label: 'Incluye', value })),
    ...d.aTenerEnCuenta.map((value) => ({ label: 'Antes de viajar', value })),
  ],
}))

let config = configDemo('turismo-iguazu', 1)
let notas: ApiNota[] = NOTAS_DEMO.map((n) => ({ ...n, id: nuevoId('nota'), status: 'PUBLISHED' }))
let conversion: ApiConversionGoogle | null = null
let idiomas: ('en' | 'pt')[] = []
let faltan = 0
let google: ApiEstadoGoogleAds = { disponible: true, configurado: true, conectado: true, cuenta: { customerId: '1234567890', nombre: 'Traslados Iguazú', moneda: 'ARS' } }
let anuncios: ApiAnuncioGoogle[] = DESTINOS_DEMO.slice(0, 2).map((d, i) => ({
  id: `anuncio-${i}`, productId: d.id, destino: d.nombre, publicado: true, aviso: null, estado: i === 0 ? 'prendido' as const : 'pausado' as const,
  presupuestoDiario: [5000, 3000][i], gasto: [96400, 21300][i], clics: [128, 27][i], vistas: [2140, 610][i], contactos: [17, 4][i],
}))
const RESUMEN: ApiResumenContactos = {
  dias: 30, total: 47, totalAnterior: 31, llamadas: 18, whatsapp: 29, deAnuncios: 21, visitas: 412,
  lugares: [{ id: 'inicio', nombre: 'Página de inicio', contactos: 19 }, ...DESTINOS_DEMO.slice(0, 3).map((d, i) => ({ id: d.id, nombre: d.nombre, contactos: [14, 8, 4][i] })), { id: 'blog', nombre: 'Blog', contactos: 2 }],
}
const apariencia = () => config.appearance!

const fila = (p: ProductoDemo) => ({
  ...p, categoryName: zonas.find((z) => z.id === p.categoryId)?.name ?? null, primaryImageUrl: p.fotos[0]?.url ?? null,
  images: p.fotos, variants: [{ id: `${p.id}-v` }],
})

/** Lo que mostraría la página pública con lo guardado hasta ahora. */
export function paginaDemo() {
  const publicados = productos.filter((p) => p.status === 'PUBLISHED')
  return {
    config,
    notas: notas.filter((n) => n.status === 'PUBLISHED'),
    destinos: publicados.map((p): DestinoDetalle => {
      const d = leerDatosDestino(p.specs)
      return {
        id: p.id, nombre: p.name, precio: p.basePrice, fotos: p.fotos.map((f) => f.url), descripcion: p.description,
        datos: [
          ...(d.distancia ? [{ etiqueta: 'Distancia', valor: d.distancia }] : []),
          ...(d.tiempo ? [{ etiqueta: 'Tiempo de viaje', valor: d.tiempo }] : []),
          ...d.otros.map((o) => ({ etiqueta: o.label, valor: o.value })),
        ],
        incluye: d.incluye, aTenerEnCuenta: d.antes,
      }
    }),
  }
}

async function responder(metodo: string, ruta: string, body: BodyInit | null | undefined): Promise<unknown> {
  const datos = typeof body === 'string' ? JSON.parse(body) : {}
  const archivo = body instanceof FormData ? URL.createObjectURL(body.get('file') as File) : ''
  const [, producto, resto] = ruta.match(/^\/products\/([^/]+)(\/.*)?$/) ?? []
  const p = productos.find((x) => x.id === producto)

  if (ruta === '/business/storefront-config/upload-image') return { url: archivo }
  if (ruta === '/business/storefront-config/turismo-template') config = { ...config, appearance: { ...apariencia(), homeTemplate: datos.template } }
  else if (ruta === '/business/storefront-config' && metodo === 'PUT') config = { ...config, appearance: { ...apariencia(), ...datos } }
  if (ruta.startsWith('/business/storefront-config')) return apariencia()

  if (ruta === '/idiomas') {
    if (metodo === 'PUT') { faltan = datos.idiomas.length > idiomas.length ? 18 : 0; idiomas = datos.idiomas }
    return { disponible: true, idiomas, faltan }
  }
  if (ruta === '/idiomas/al-dia') {
    if (faltan > 0) await new Promise((r) => setTimeout(r, 1500))
    faltan = 0
    return { disponible: true, idiomas, faltan }
  }
  if (ruta.startsWith('/google-ads')) return responderGoogleAds(metodo, ruta.slice('/google-ads'.length), datos)
  if (ruta === '/contactos') return RESUMEN
  if (ruta === '/contactos/google') {
    const m = metodo === 'PUT' && String(datos.codigo).match(/(AW-\d{6,15})\/([\w-]{6,80})/)
    if (metodo === 'PUT' && !m) return null
    conversion = m ? { conversionId: m[1], label: m[2] } : metodo === 'DELETE' ? null : conversion
    return { conversion }
  }

  if (ruta === '/blog/borrador') {
    await new Promise((r) => setTimeout(r, 1500))
    return {
      title: datos.tema, excerpt: 'Un borrador de ejemplo: en tu panel lo escribe Orbi con lo que cargaste.',
      sections: [
        { titulo: '', texto: 'Acá va la respuesta corta a lo que la persona buscó en Google.' },
        { titulo: 'Antes de salir', texto: 'El lugar abre a las [COMPLETAR: horario de apertura].\n\n- Llevá agua\n- Calzado cómodo' },
      ],
    }
  }
  if (ruta.startsWith('/blog')) {
    const id = ruta.split('/')[2]
    if (metodo === 'GET') return notas
    if (metodo === 'DELETE') { notas = notas.filter((n) => n.id !== id); return { deleted: true } }
    const previa = notas.find((n) => n.id === id)
    const ahora = new Date().toISOString()
    const nota: ApiNota = {
      ...(datos as ApiNotaDatos), id: id ?? nuevoId('nota'), updatedAt: ahora,
      slug: previa?.publishedAt ? previa.slug : slugDestino(datos.title), publishedAt: previa?.publishedAt ?? (datos.status === 'PUBLISHED' ? ahora : null),
    }
    notas = [nota, ...notas.filter((n) => n.id !== nota.id)]
    return nota
  }

  if (ruta.startsWith('/categories')) {
    if (metodo !== 'POST') return zonas
    const zona = { id: nuevoId('zona'), name: datos.name }
    zonas.push(zona)
    return zona
  }
  if (ruta === '/products' && metodo === 'POST') {
    const nuevo: ProductoDemo = { id: nuevoId('destino'), description: '', specs: [], fotos: [], ...datos }
    productos.push(nuevo)
    return fila(nuevo)
  }
  if (ruta === '/products') return { data: productos.map(fila), total: productos.length, page: 1, limit: 100 }
  if (p && resto === '/images') {
    const foto = { id: nuevoId('foto'), url: archivo }
    p.fotos.push(foto)
    return foto
  }
  if (p && resto?.startsWith('/images/')) { p.fotos = p.fotos.filter((f) => !resto.endsWith(`/${f.id}`)); return { ok: true } }
  if (p && metodo === 'DELETE') { productos.splice(productos.indexOf(p), 1); return { ok: true } }
  // Igual que la API: lo que no viene en specs se pierde.
  if (p && metodo !== 'GET') Object.assign(p, metodo === 'PUT' ? { description: '', specs: [] } : {}, datos)
  if (p) return fila(p)
  return null
}

const LUGARES = ['Puerto Iguazú, Misiones, Argentina', 'Misiones, Argentina', 'Buenos Aires, Argentina', 'Foz do Iguaçu, Paraná, Brasil', 'Brasil'].map((nombre, i) => ({ id: String(100 + i), nombre }))

async function responderGoogleAds(metodo: string, ruta: string, datos: Record<string, unknown>): Promise<unknown> {
  if (ruta === '' && metodo === 'DELETE') {
    google = { ...google, conectado: false, cuenta: null }
    anuncios = anuncios.map((a) => ({ ...a, estado: 'pausado' }))
    return { pausados: true }
  }
  if (ruta === '') return google
  // Acá Google no participa: al recargar, la muestra vuelve a estar conectada.
  if (ruta === '/conectar') return { authUrl: '/traslados-demo/panel?pantalla=Google%20Ads' }
  if (ruta === '/lugares') return LUGARES
  if (ruta === '/borrador') {
    await new Promise((r) => setTimeout(r, 1200))
    const nombre = productos.find((p) => p.id === datos.productId)?.name ?? ''
    const corto = nombre.split(',')[0].slice(0, 18)
    return {
      titulos: [`Viajá a ${corto}`, 'Coordiná tu traslado', 'Pedí el precio por WhatsApp'], url: `https://tu-negocio.orbita.site/traslados/${slugDestino(nombre)}`, ciudad: ZONA.name,
      descripciones: ['Contanos de dónde salís, qué día y cuántos son. Te pasamos el precio por WhatsApp.', 'Mirá el recorrido y en qué vehículo viajás. Escribinos o llamanos para coordinar.'],
      palabras: ['traslado a', 'remis a', 'taxi a'].map((x) => `${x} ${corto.toLowerCase()}`),
    }
  }
  if (ruta === '/anuncios' && metodo === 'POST') {
    const p = productos.find((x) => x.id === datos.productId)
    anuncios = [{
      id: String(datos.id), productId: String(datos.productId), destino: p?.name ?? '', publicado: true, estado: 'prendido', aviso: 'Google lo está revisando. Suele tardar un día hábil.',
      presupuestoDiario: Number(datos.presupuestoDiario), gasto: 0, clics: 0, vistas: 0, contactos: 0,
    }, ...anuncios]
    return { id: datos.id }
  }
  if (ruta === '/anuncios') return { dias: 30, moneda: 'ARS', anuncios }
  const id = ruta.match(/^\/anuncios\/(.+)$/)?.[1]
  if (id && metodo === 'PATCH') { anuncios = anuncios.map((a) => (a.id === id ? { ...a, ...datos } : a)); return { ok: true } }
  return null
}

/** Reemplaza fetch mientras la muestra está abierta. Devuelve cómo dejarlo como estaba. */
export function simularApi(): () => void {
  const original = window.fetch
  window.fetch = async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    if (!url.startsWith(API_URL_DEMO)) return original(entrada, init)
    const r = await responder(init?.method ?? 'GET', url.slice(API_URL_DEMO.length).split('?')[0], init?.body)
    return r === null
      ? new Response(JSON.stringify({ message: 'La muestra no tiene esta parte' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
      : new Response(JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  return () => { window.fetch = original }
}
