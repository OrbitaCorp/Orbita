import { afterEach, describe, expect, it, vi } from 'vitest'
import { appDe, origenDeLaVisita, registrarVisitaWeb, senalesDeOrigen, sitioDe } from '../origenVisita'

describe('origen de la visita a orbita.site', () => {
  it('traduce el sitio anterior a una palabra, sin mandar la dirección', () => {
    expect(sitioDe('https://l.instagram.com/?u=x')).toBe('instagram')
    expect(sitioDe('https://m.facebook.com/')).toBe('facebook')
    expect(sitioDe('https://www.google.com.ar/')).toBe('google')
    expect(sitioDe('https://web.whatsapp.com/')).toBe('whatsapp')
    expect(sitioDe('https://www.orbita.site/planes')).toBe('orbita')
    expect(sitioDe('https://un-blog.com/nota')).toBe('otro')
    expect(sitioDe('')).toBe('')
  })

  it('reconoce el navegador interno de Instagram y de Facebook', () => {
    expect(appDe('Mozilla/5.0 (iPhone) ... Instagram 300.0.0')).toBe('instagram')
    expect(appDe('Mozilla/5.0 ... [FBAN/FBIOS;FBAV/450.0]')).toBe('facebook')
    expect(appDe('Mozilla/5.0 Chrome/120')).toBe('')
  })

  it('arma las señales del link del anuncio', () => {
    const s = senalesDeOrigen(
      'https://www.orbita.site/?utm_source=instagram&utm_medium=paid&utm_campaign=reel-diciembre&fbclid=PAZ123',
      '',
      'Mozilla/5.0 Instagram 300.0',
    )
    expect(s).toEqual({ utmSource: 'instagram', utmMedium: 'paid', utmCampaign: 'reel-diciembre', fbclid: true, app: 'instagram', pagina: '/' })
  })

  it('sin datos manda solo la página', () => {
    expect(senalesDeOrigen('https://www.orbita.site/planes', '', 'Chrome')).toEqual({ pagina: '/planes' })
  })
})

describe('de dónde vino, con el alta', () => {
  const almacen = (datos: Record<string, string> = {}) => {
    const m = new Map(Object.entries(datos))
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }
  /** Una pestaña que entra por el link de un anuncio. */
  function entrar({ cookies, doNotTrack = null, sesion = almacen() }: { cookies?: object; doNotTrack?: string | null; sesion?: ReturnType<typeof almacen> } = {}) {
    const local = almacen(cookies ? { 'orbita-cookies': JSON.stringify({ version: 1, fecha: '', ...cookies }) } : {})
    const location = { href: 'https://orbita.site/?utm_source=instagram&utm_medium=paid', pathname: '/', hostname: 'orbita.site' }
    vi.stubGlobal('localStorage', local)
    vi.stubGlobal('document', { referrer: '' })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true })))
    vi.stubGlobal('window', Object.assign(new EventTarget(), { location, navigator: { doNotTrack, userAgent: 'Instagram 300.0' }, innerWidth: 390, sessionStorage: sesion, localStorage: local }))
    return { local, location, sesion }
  }
  const DEL_ANUNCIO = { utmSource: 'instagram', utmMedium: 'paid', app: 'instagram', pagina: '/' }
  afterEach(() => vi.unstubAllGlobals())

  it('recuerda cómo entró, aunque después recorra la página', () => {
    const { location } = entrar()
    expect(origenDeLaVisita()).toBeUndefined()
    registrarVisitaWeb()
    expect(origenDeLaVisita()).toEqual(DEL_ANUNCIO)
    Object.assign(location, { href: 'https://orbita.site/onboarding/rubro', pathname: '/onboarding/rubro' })
    registrarVisitaWeb()
    expect(origenDeLaVisita()).toEqual(DEL_ANUNCIO)
  })

  it('con «Solo necesarias» o Do Not Track no va, aunque lo haya elegido después de entrar', () => {
    entrar({ cookies: { estadisticas: false } })
    registrarVisitaWeb()
    expect(origenDeLaVisita()).toBeUndefined()

    const { local } = entrar()
    registrarVisitaWeb()
    local.setItem('orbita-cookies', JSON.stringify({ version: 1, fecha: '', estadisticas: false }))
    expect(origenDeLaVisita()).toBeUndefined()

    entrar({ doNotTrack: '1' })
    registrarVisitaWeb()
    expect(origenDeLaVisita()).toBeUndefined()
  })

  it('nunca frena el alta: sin almacenamiento, o con algo raro guardado, no manda nada', () => {
    for (const raro of ['1', '{no es json', 'null', '"texto"']) {
      entrar({ sesion: almacen({ orbita_visita_contada: raro }) })
      expect(origenDeLaVisita(), raro).toBeUndefined()
    }
    entrar({ sesion: { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('bloqueado') }, removeItem: () => {} } })
    expect(() => registrarVisitaWeb()).not.toThrow()
    expect(origenDeLaVisita()).toBeUndefined()
    vi.unstubAllGlobals()
    expect(origenDeLaVisita()).toBeUndefined()
  })
})
