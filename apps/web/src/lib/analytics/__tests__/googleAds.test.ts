// La conversión de Google Ads de un sitio de Traslados y el contador de toques: corren solo en el sitio del negocio, una vez
// por visita, y se apagan con "Solo necesarias".
import { beforeEach, describe, expect, it, vi } from 'vitest'

const C = { conversionId: 'AW-123456789', label: 'AbC-dEf_123' }

function memoria(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial))
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), removeItem: (k: string) => void datos.delete(k) }
}

function entorno(hostname: string, { consentimiento, search = '', dnt = null }: { consentimiento?: object; search?: string; dnt?: string | null } = {}) {
  vi.resetModules()
  vi.stubGlobal('localStorage', memoria(consentimiento ? { 'orbita-cookies': JSON.stringify({ version: 1, fecha: '', ...consentimiento }) } : {}))
  vi.stubGlobal('sessionStorage', memoria())
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { hostname, search }, navigator: { doNotTrack: dnt } }))
  const scripts: string[] = []
  vi.stubGlobal('document', { createElement: () => ({}), head: { appendChild: (s: { src: string }) => scripts.push(s.src) } })
  return scripts
}
const enviado = () => ((window as unknown as { dataLayer?: IArguments[] }).dataLayer ?? []).map((a) => Array.from(a) as unknown[])
const conversiones = () => enviado().filter((a) => a[1] === 'conversion')

describe('conversión de Google Ads', () => {
  beforeEach(() => vi.unstubAllGlobals())

  it('carga la cuenta al entrar, con los permisos antes que nada, y avisa una sola vez por visita', async () => {
    const scripts = entorno('viajes.orbita.site')
    const g = await import('../googleAds')
    g.configurarGoogleAds(C)
    expect(scripts).toEqual(['https://www.googletagmanager.com/gtag/js?id=AW-123456789'])
    expect(enviado().map((a) => a[0])).toEqual(['consent', 'js', 'config'])
    expect(enviado()[0][2]).toMatchObject({ ad_storage: 'granted', ad_personalization: 'denied' })
    // Google ignora un array común: tiene que ser el objeto arguments.
    expect(Array.isArray((window as unknown as { dataLayer: unknown[] }).dataLayer[0])).toBe(false)
    g.avisarConversion()
    g.avisarConversion()
    expect(conversiones()).toEqual([['event', 'conversion', { send_to: 'AW-123456789/AbC-dEf_123', transport_type: 'beacon' }]])
  })

  it.each([
    ['orbita.site', {}],
    ['viajes.orbita.site', { consentimiento: { estadisticas: false, publicidad: false } }],
    ['viajes.orbita.site', { dnt: '1' }],
  ])('no carga nada en %s con %o', async (host, opciones) => {
    const scripts = entorno(host, opciones)
    const g = await import('../googleAds')
    g.configurarGoogleAds(C)
    g.avisarConversion()
    expect(scripts).toEqual([])
    expect(enviado()).toEqual([])
  })

  it('sin código, o con uno mal formado, no hace nada', async () => {
    const scripts = entorno('viajes.orbita.site')
    const g = await import('../googleAds')
    g.configurarGoogleAds(null)
    g.configurarGoogleAds({ conversionId: 'AW-1"><script>', label: 'abcdefg' })
    g.avisarConversion()
    expect(scripts).toEqual([])
    expect(g.sitioConGoogleAds()).toBe(false)
  })

  it('elegir "Solo necesarias" en medio de la visita corta los avisos; volver a aceptar los retoma', async () => {
    entorno('viajes.orbita.site')
    const g = await import('../googleAds')
    const { guardarConsentimiento } = await import('@/lib/cookies/consentimiento')
    g.configurarGoogleAds(C)
    guardarConsentimiento(false, false)
    expect(enviado().at(-1)).toMatchObject(['consent', 'update', { ad_storage: 'denied' }])
    g.avisarConversion()
    expect(conversiones()).toEqual([])
    guardarConsentimiento(true, true)
    g.avisarConversion()
    expect(conversiones()).toHaveLength(1)
  })
})
