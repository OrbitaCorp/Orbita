import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { AnalisisDeLaPagina, titular } from './AnalisisDeLaPagina'
import type { AnalisisData } from './tipos'

const data: AnalisisData = {
  negocio: { nombre: 'Sol', logoUrl: null, foto: null, url: 'https://sol.orbita.site' },
  bien: ['Tiene tu logo'],
  mejoras: [
    { titulo: 'Sumá más fotos', detalle: 'Ayudan a decidir.', link: 'https://sol.orbita.site/admin/ventas/catalogo', muestras: [{ nombre: 'Mate', foto: null }] },
    { titulo: 'Subí tu logo', detalle: 'Se ve arriba.', link: 'https://sol.orbita.site/admin/ventas/configuracion?vista=apariencia', muestras: [] },
  ],
  conOrbi: true,
}
const ver = (d: Partial<AnalisisData> = {}) => renderToStaticMarkup(<AnalisisDeLaPagina data={{ ...data, ...d }} />)

describe('el análisis de la página', () => {
  it('cada mejora lleva a su pantalla del panel y muestra de qué habla', () => {
    const html = ver()
    for (const m of data.mejoras) expect(html).toContain(`href="${m.link}"`)
    expect(html).toContain('Sin foto')
    expect(html).toContain('Van en orden')
  })

  it('ofrece escribirle a Orbi solo a quien lo tiene, y nunca al equipo', () => {
    expect(ver()).toContain('Escribirle a Orbi')
    expect(ver({ conOrbi: false })).not.toContain('Escribirle a Orbi')
    expect(ver()).not.toMatch(/equipo|una persona/)
  })

  it('el título dice cuántas cosas hay, y sin mejoras no queda la lista vacía', () => {
    expect(titular(4, 3)).toBe('Tu página va muy bien. Le mejoraría 4 cosas.')
    expect(titular(1, 0)).toBe('Le mejoraría una cosa a tu página')
    const html = ver({ mejoras: [] })
    expect(html).toContain('Tu página está muy completa')
    expect(html).not.toContain('Por dónde empezar')
    expect(ver({ mejoras: data.mejoras.slice(0, 1) })).not.toContain('Van en orden')
  })
})
