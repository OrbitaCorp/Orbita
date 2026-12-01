import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MAXIMO_BYTES_FOTO, motivoFotoInvalida, sinFoto, sumarFoto } from '../configuracion/fotos'
import { MiniFoto } from '../Disponibilidad'

describe('una foto que termina de subir', () => {
  it('se suma a su propiedad sobre lo que hay ahora: no pisa lo que se editó mientras subía', () => {
    const a = { id: 'a', descripcion: 'Vista al río', fotos: ['1.webp'] }
    const b = { id: 'b', descripcion: 'Editada mientras tanto', fotos: [] as string[] }
    expect(sumarFoto([a, b], 'a', '2.webp')).toEqual([{ ...a, fotos: ['1.webp', '2.webp'] }, b])
  })
  it('si esa propiedad se quitó mientras subía, no la vuelve a traer', () => {
    const b = { id: 'b', fotos: [] as string[] }
    expect(sumarFoto([b], 'a', '2.webp')).toEqual([b])
  })
})

describe('la miniatura de Qué hay libre', () => {
  it('sin foto no dibuja una imagen vacía', () => {
    expect(renderToStaticMarkup(createElement(MiniFoto, { src: '' }))).not.toContain('<img')
    expect(renderToStaticMarkup(createElement(MiniFoto, { src: undefined }))).not.toContain('<img')
  })
  it('con foto, la foto', () => {
    expect(renderToStaticMarkup(createElement(MiniFoto, { src: 'x.webp' }))).toContain('src="x.webp"')
  })
})

describe('subir una foto de una cancha o una propiedad', () => {
  it('una imagen de hasta 10 MB se puede subir', () => {
    expect(motivoFotoInvalida({ size: 2_000_000, type: 'image/jpeg' })).toBeNull()
    expect(motivoFotoInvalida({ size: MAXIMO_BYTES_FOTO, type: 'image/webp' })).toBeNull()
  })
  it('lo que no es una imagen no se manda', () => {
    expect(motivoFotoInvalida({ size: 1000, type: 'application/pdf' })).toBe('Elegí una imagen (JPG, PNG o WebP).')
    expect(motivoFotoInvalida({ size: 1000, type: '' })).toBe('Elegí una imagen (JPG, PNG o WebP).')
  })
  it('una de más de 10 MB tampoco: el servidor la rechazaría', () => {
    expect(motivoFotoInvalida({ size: MAXIMO_BYTES_FOTO + 1, type: 'image/png' })).toBe('La foto pesa más de 10 MB. Probá con una más chica.')
  })
  it('sinFoto: la foto vacía no cuenta', () => {
    expect(sinFoto('')).toBe(true)
    expect(sinFoto('   ')).toBe(true)
    expect(sinFoto(undefined)).toBe(true)
    expect(sinFoto('https://x/y.webp')).toBe(false)
  })
})
