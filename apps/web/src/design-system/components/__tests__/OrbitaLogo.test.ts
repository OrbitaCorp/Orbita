// El satélite del logo quieto va inclinado a la derecha, como en el ícono de la marca. Nunca arriba en el medio.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OrbitaLogo } from '../OrbitaLogo'

describe('OrbitaLogo', () => {
  it('quieto o girando, el satélite parte de los 40° a la derecha', () => {
    for (const animated of [true, false]) {
      const html = renderToStaticMarkup(createElement(OrbitaLogo, { size: 18, animated }))
      expect(html).toContain('transform:rotate(40deg)')
      expect(html.includes('animation:')).toBe(animated)
    }
  })
})
