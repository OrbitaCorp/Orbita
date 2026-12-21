// Píxel de Meta propio de cada tienda (lib/analytics/pixelTienda.ts): solo en la tienda, con el número que manda la
// API, nunca en orbita.site ni en la vista previa, y se apaga con "Solo necesarias".
import { beforeEach, describe, expect, it, vi } from 'vitest'

const PIXEL = '123456789012345'

function entorno(hostname: string, opts: { consentimiento?: object; search?: string; cookie?: string } = {}) {
  vi.resetModules()
  const datos = new Map<string, string>()
  if (opts.consentimiento) datos.set('orbita-cookies', JSON.stringify({ version: 1, fecha: '', ...opts.consentimiento }))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  })
  const eventos = new EventTarget()
  const win = Object.assign(eventos, {
    location: { hostname, pathname: '/', search: opts.search ?? '', href: `https://${hostname}/checkout/pago${opts.search ?? ''}#arriba` },
    navigator: { doNotTrack: null },
  }) as unknown as Window
  vi.stubGlobal('window', win)
  const scripts: string[] = []
  vi.stubGlobal('document', {
    cookie: opts.cookie ?? '',
    createElement: () => ({}),
    head: { appendChild: (s: { src: string }) => scripts.push(s.src) },
  })
  return { win, scripts }
}

const llamadas = (win: Window) =>
  ((win as unknown as { fbq?: { queue: unknown[][] } }).fbq?.queue ?? []).map(a => a.filter(x => typeof x === 'string').join(' '))

describe('píxel de Meta de la tienda', () => {
  beforeEach(() => vi.unstubAllGlobals())

  it('espera a saber el píxel, después inicia y manda lo que estaba en cola solo a ese píxel', async () => {
    const { win, scripts } = entorno('mitienda.orbita.site')
    const p = await import('../pixelTienda')
    p.tiendaPageView()
    p.tiendaEvento('ViewContent', { content_ids: ['prod-1'], value: 1000 })
    expect(scripts).toEqual([])
    p.configurarPixelTienda(PIXEL)
    expect(scripts).toEqual(['https://connect.facebook.net/en_US/fbevents.js'])
    expect(llamadas(win)).toEqual([
      `set autoConfig ${PIXEL}`,
      `init ${PIXEL}`,
      `trackSingle ${PIXEL} PageView`,
      `trackSingle ${PIXEL} ViewContent`,
    ])
  })

  it('la compra lleva el mismo eventID que el aviso del servidor', async () => {
    const { win } = entorno('www.tiendapropia.com.ar')
    const p = await import('../pixelTienda')
    p.configurarPixelTienda(PIXEL)
    p.tiendaEvento('Purchase', { value: 2500 }, p.eventIdDeCompra('pedido-9'))
    const compra = (win as unknown as { fbq: { queue: unknown[][] } }).fbq.queue.find(a => a[2] === 'Purchase')!
    expect(compra[3]).toMatchObject({ currency: 'ARS', value: 2500 })
    expect(compra[4]).toEqual({ eventID: 'compra-pedido-9' })
  })

  it('sin píxel, en orbita.site o en la vista previa del panel no carga nada', async () => {
    for (const [host, search, pixel] of [
      ['mitienda.orbita.site', '', null],
      ['orbita.site', '', PIXEL],
      ['www.orbita.site', '', PIXEL],
      ['mitienda.orbita.site', '?preview=1', PIXEL],
    ] as const) {
      const { win, scripts } = entorno(host, { search })
      const p = await import('../pixelTienda')
      p.configurarPixelTienda(pixel)
      p.tiendaPageView()
      p.tiendaEvento('AddToCart', { value: 1 })
      expect((win as unknown as { fbq?: unknown }).fbq).toBeUndefined()
      expect(scripts).toEqual([])
    }
  })

  it('"Solo necesarias" no lo deja arrancar, y si después acepta arranca', async () => {
    const { win } = entorno('mitienda.orbita.site', { consentimiento: { estadisticas: false, publicidad: false } })
    const p = await import('../pixelTienda')
    const { guardarConsentimiento } = await import('@/lib/cookies/consentimiento')
    p.configurarPixelTienda(PIXEL)
    p.tiendaPageView()
    expect((win as unknown as { fbq?: unknown }).fbq).toBeUndefined()
    expect(p.tiendaConPixel()).toBe(true) // el aviso de cookies igual pregunta
    expect(p.pixelTiendaActivo()).toBe(false)
    guardarConsentimiento(true, true)
    expect(llamadas(win)).toEqual([`set autoConfig ${PIXEL}`, `init ${PIXEL}`, `trackSingle ${PIXEL} PageView`])
  })

  it('al checkout le pasa las cookies del píxel solo si la tienda tiene uno, y nada si eligió "Solo necesarias"', async () => {
    entorno('mitienda.orbita.site', { cookie: 'a=1; _fbp=fb.1.1700.42; _fbc=fb.1.1700.AbC' })
    let p = await import('../pixelTienda')
    expect(p.datosParaElCheckout()).toBeUndefined()
    p.configurarPixelTienda(PIXEL)
    expect(p.datosParaElCheckout()).toEqual({
      publicidad: true, fbp: 'fb.1.1700.42', fbc: 'fb.1.1700.AbC', url: 'https://mitienda.orbita.site/checkout/pago',
    })

    entorno('mitienda.orbita.site', { cookie: '_fbp=fb.1.1700.42', consentimiento: { estadisticas: true, publicidad: false } })
    p = await import('../pixelTienda')
    p.configurarPixelTienda(PIXEL)
    expect(p.datosParaElCheckout()).toEqual({ publicidad: false })
  })
})
