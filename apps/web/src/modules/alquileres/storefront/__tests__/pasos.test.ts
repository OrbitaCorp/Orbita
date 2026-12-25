import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { primerPasoQueFalta } from '../pasos'
import { Galeria } from '../Galeria'

describe('reservar: volver al paso que dejó de estar listo', () => {
  const pasos = ['unidad', 'cuando', 'extras', 'datos'] as const
  it('desde Tus datos, si el horario dejó de estar libre (el servidor rechazó la reserva y ya no lo ofrece), vuelve a Cuándo', () => {
    expect(primerPasoQueFalta([...pasos], { unidad: true, cuando: false, extras: true, datos: true }, 3)).toBe(1)
  })
  it('con todo lo anterior listo, no hay a dónde volver', () => {
    expect(primerPasoQueFalta([...pasos], { unidad: true, cuando: true, extras: true, datos: true }, 3)).toBeNull()
  })
  it('solo mira los pasos anteriores al que está', () => {
    expect(primerPasoQueFalta([...pasos], { unidad: true, cuando: false, extras: true, datos: true }, 1)).toBeNull()
  })
})

describe('la galería de una propiedad', () => {
  it('sin fotos no deja el hueco de la grilla', () => {
    expect(renderToStaticMarkup(createElement(Galeria, { fotos: [] }))).toBe('')
  })
  it('con fotos, la grilla con cada una', () => {
    const html = renderToStaticMarkup(createElement(Galeria, { fotos: ['a.webp', 'b.webp'] }))
    expect(html).toContain('data-n="2"')
    expect(html).toContain('src="b.webp"')
  })
})
