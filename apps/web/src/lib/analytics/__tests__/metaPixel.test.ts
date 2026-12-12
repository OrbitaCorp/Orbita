// Píxel de Meta (lib/analytics/metaPixel.ts): solo corre en la landing y el alta
// de orbita.site, y se apaga con "Solo necesarias".
import { beforeEach, describe, expect, it, vi } from 'vitest'

function entorno(hostname: string, pathname: string, consentimiento?: object) {
  vi.resetModules()
  const datos = new Map<string, string>()
  if (consentimiento) datos.set('orbita-cookies', JSON.stringify({ version: 1, fecha: '', ...consentimiento }))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  })
  const eventos = new EventTarget()
  const win = Object.assign(eventos, {
    location: { hostname, pathname },
    navigator: { doNotTrack: null },
  }) as unknown as Window
  vi.stubGlobal('window', win)
  const scripts: string[] = []
  vi.stubGlobal('document', {
    createElement: () => ({}),
    head: { appendChild: (s: { src: string }) => scripts.push(s.src) },
  })
  return { win, scripts }
}

const llamadas = (win: Window) => (win.fbq?.queue ?? []).map(a => a.slice(0, 2).join(' '))

describe('píxel de Meta', () => {
  beforeEach(() => vi.unstubAllGlobals())

  it('en la landing de orbita.site carga fbevents, inicia y cuenta la página', async () => {
    const { win, scripts } = entorno('www.orbita.site', '/')
    const { pixelPageView, META_PIXEL_ID } = await import('../metaPixel')
    pixelPageView()
    expect(scripts).toEqual(['https://connect.facebook.net/en_US/fbevents.js'])
    expect(llamadas(win)).toEqual(['set autoConfig', `init ${META_PIXEL_ID}`, 'track PageView'])
  })

  it('manda las conversiones del alta', async () => {
    const { win } = entorno('orbita.site', '/onboarding/pago-retorno')
    const { pixelEvento } = await import('../metaPixel')
    pixelEvento('CompleteRegistration', 'abc')
    expect(llamadas(win)).toContain('track CompleteRegistration')
  })

  it('no corre en el panel, en las tiendas ni fuera de producción', async () => {
    for (const [host, path] of [['orbita.site', '/panel'], ['mitienda.orbita.site', '/'], ['caudaliguazu.com.ar', '/'], ['localhost', '/']]) {
      const { win, scripts } = entorno(host, path)
      const { pixelPageView } = await import('../metaPixel')
      pixelPageView()
      expect(win.fbq).toBeUndefined()
      expect(scripts).toEqual([])
    }
  })

  it('"Solo necesarias" no lo deja arrancar, y si después acepta arranca', async () => {
    const { win } = entorno('orbita.site', '/', { estadisticas: false, publicidad: false })
    const { pixelPageView } = await import('../metaPixel')
    const { guardarConsentimiento } = await import('@/lib/cookies/consentimiento')
    pixelPageView()
    expect(win.fbq).toBeUndefined()
    guardarConsentimiento(true, true)
    expect(llamadas(win)).toContain('track PageView')
  })

  it('si revoca con el píxel andando, se lo avisa a Meta y deja de contar', async () => {
    const { win } = entorno('orbita.site', '/')
    const { pixelPageView } = await import('../metaPixel')
    const { guardarConsentimiento } = await import('@/lib/cookies/consentimiento')
    pixelPageView()
    guardarConsentimiento(false, false)
    pixelPageView()
    expect(llamadas(win)).toEqual(['set autoConfig', expect.stringMatching(/^init /), 'track PageView', 'consent revoke'])
  })
})
