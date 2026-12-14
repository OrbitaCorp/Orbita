import { describe, expect, it } from 'vitest'
import { appDe, senalesDeOrigen, sitioDe } from '../origenVisita'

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
