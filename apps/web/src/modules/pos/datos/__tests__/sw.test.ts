// public/pos-sw.js en un navegador de mentira: con lo que guardó la página, la caja vuelve a abrir sin internet.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { beforeEach, describe, expect, it } from 'vitest'

const CODIGO = readFileSync(new URL('../../../../../public/pos-sw.js', import.meta.url), 'utf8')
const SITIO = 'https://kiosco.orbita.site'
type Manejador = (e: Record<string, unknown>) => void
let red: Record<string, string> | null
let guardado: Map<string, Response>
let mirar: (url: string, modo?: string, method?: string) => Promise<string | null>
let avisar: (archivos: string[]) => Promise<void>

beforeEach(() => {
  guardado = new Map()
  const oyentes: Record<string, Manejador> = {}
  const abs = (u: string | { url: string }) => new URL(typeof u === 'string' ? u : u.url, SITIO).href
  const cache = {
    match: async (u: string | { url: string }) => guardado.get(abs(u))?.clone(),
    put: async (u: string | { url: string }, r: Response) => { guardado.set(abs(u), r) },
    keys: async () => [...guardado.keys()].map(url => ({ url })), delete: async (k: { url: string }) => guardado.delete(k.url),
  }
  const fetch = async (u: string | { url: string }) => {
    if (!red) throw new TypeError('sin internet')
    const cuerpo = red[new URL(abs(u)).pathname]
    return cuerpo === undefined ? new Response('no está', { status: 404 }) : new Response(cuerpo, { status: cuerpo === 'caído' ? 503 : 200 })
  }
  runInNewContext(CODIGO, {
    self: { location: new URL(`${SITIO}/pos-sw.js`), addEventListener: (n: string, f: Manejador) => { oyentes[n] = f }, skipWaiting: () => {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache, match: cache.match, keys: async () => [], delete: async () => true }, fetch, Response, URL, AbortController, setTimeout, clearTimeout,
  })
  mirar = async (url, mode = 'cors', method = 'GET') => {
    let r: Promise<Response> | null = null
    const espera: unknown[] = []
    oyentes.fetch({ request: { url: abs(url), mode, method }, respondWith: (p: Promise<Response>) => { r = p }, waitUntil: (p: unknown) => espera.push(p) })
    if (!r) return null
    const texto = await (await (r as Promise<Response>)).text()
    await Promise.all(espera)
    return texto
  }
  avisar = async archivos => { const e: unknown[] = []; oyentes.message({ data: { tipo: 'guardar', archivos }, waitUntil: (p: unknown) => e.push(p) }); await Promise.all(e) }
  red = { '/panel/pos': 'la caja', '/_next/static/a.js': 'código', '/panel': 'otro panel' }
})

describe('la caja sin internet', () => {
  it('guarda la página y sus archivos, y con la red cortada vuelve a abrir, también con ?vista=', async () => {
    await avisar([`${SITIO}/_next/static/a.js`, 'https://otro.sitio/x.js', `${SITIO}/api/auth/me`])
    expect([...guardado.keys()].sort()).toEqual([`${SITIO}/_next/static/a.js`, `${SITIO}/panel/pos`])
    red = null
    expect(await mirar('/panel/pos', 'navigate')).toBe('la caja')
    expect(await mirar('/panel/pos?vista=caja', 'navigate')).toBe('la caja')
    expect(await mirar('/_next/static/a.js')).toBe('código')
  })
  it('con internet siempre abre la última versión, y si el servidor está caído usa la guardada', async () => {
    await avisar([])
    red = { '/panel/pos': 'la caja nueva' }
    expect(await mirar('/panel/pos', 'navigate')).toBe('la caja nueva')
    red = { '/panel/pos': 'caído' }
    expect(await mirar('/panel/pos', 'navigate')).toBe('la caja nueva')
  })
  it('no toca la sesión, otras páginas ni lo que se manda', async () => {
    expect(await mirar('/api/auth/refresh')).toBeNull()
    expect(await mirar('https://api.orbita.site/api/v1/pos/arranque')).toBeNull()
    expect(await mirar('/panel', 'navigate')).toBeNull()
    expect(await mirar('/panel/pos', 'navigate', 'POST')).toBeNull()
  })
})
