import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TiendaPausada } from './TiendaPausada'

const contacto = { llamar: 'tel:+5493757000000', whatsapp: 'https://wa.me/5493757000000' }

describe('la pantalla de página en pausa', () => {
  it('en Traslados habla de una página y deja contactar', () => {
    const html = renderToStaticMarkup(<TiendaPausada status="paused" nombre="Remises Sur" traslados contacto={contacto} />)
    expect(html).toContain('Esta página está en pausa')
    expect(html).toContain(contacto.llamar)
    expect(html).toContain(contacto.whatsapp)
    expect(html).not.toMatch(/tienda|catálogo|vendedor/i)
  })
  it('sin contacto (suspendida) no promete que se puede llamar', () => {
    const html = renderToStaticMarkup(<TiendaPausada status="paused" traslados />)
    expect(html).not.toMatch(/tel:|wa\.me|llamar/)
  })
  it('una tienda se ve como siempre', () => {
    const html = renderToStaticMarkup(<TiendaPausada status="paused" />)
    expect(html).toContain('Esta tienda está en pausa')
    expect(html).toContain('catálogo')
  })
})
