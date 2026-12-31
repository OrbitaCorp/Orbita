import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LEGAL_CONTENT } from '@/modules/landing/components/ui/LegalModal'
import { GUIA_DE_GOOGLE } from '../googleAds'
import { Presentacion } from './TurismoGoogleAds'

const html = (x = {}) => renderToStaticMarkup(<Presentacion estado={{ disponible: true, configurado: true, conectado: false, cuenta: null, ...x }} ocupado={false} onConectar={() => {}} />)

// Lo exigen las políticas de la API de Google Ads: sin esto pueden sacarle el permiso a Órbita.
describe('lo que Google exige decir antes de conectar', () => {
  it('qué datos se ven y para qué va antes del botón, con la guía y la privacidad', () => {
    const h = html()
    expect(h.indexOf('Qué vamos a ver de tu cuenta')).toBeGreaterThan(0)
    expect(h.indexOf('Qué vamos a ver de tu cuenta')).toBeLessThan(h.indexOf('Conectar con Google'))
    expect(h).toContain(GUIA_DE_GOOGLE)
    expect(h).toContain('/privacidad#google-ads')
  })
  it('sin el plan no se ofrece conectar', () => { expect(html({ disponible: false })).not.toContain('Conectar con Google') })
  it('la privacidad tiene su sección, con el Uso Limitado y cómo borrar', () => {
    const s = LEGAL_CONTENT.privacidad.sections.find((x) => x.id === 'google-ads')
    expect(s?.text).toMatch(/Uso Limitado/)
    expect(s?.text).toMatch(/"Desconectar"/)
    expect(LEGAL_CONTENT.privacidad.sections.map((x) => x.subtitle.split('.')[0])).toEqual(LEGAL_CONTENT.privacidad.sections.map((_, i) => String(i + 1)))
  })
})
