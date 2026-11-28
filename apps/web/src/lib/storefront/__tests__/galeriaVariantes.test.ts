import { describe, it, expect } from 'vitest'
import { agruparImagenesGaleria } from '../utils'

interface ImgTest {
  url: string
  optionValueId: string | null
}

const img = (url: string, optionValueId: string | null = null): ImgTest => ({ url, optionValueId })

describe('agruparImagenesGaleria', () => {
  it('devuelve arreglos vacíos si no hay imágenes', () => {
    expect(agruparImagenesGaleria([])).toEqual({ imagenes: [], celdas: [] })
  })

  it('mantiene una celda individual por cada foto general en su orden', () => {
    const entrada = [img('g1.jpg'), img('g2.jpg'), img('g3.jpg')]
    const res = agruparImagenesGaleria(entrada)

    expect(res.imagenes).toEqual(entrada)
    expect(res.celdas).toHaveLength(3)
    expect(res.celdas.map(c => ({ inicioIdx: c.inicioIdx, fotos: c.fotos.map(f => f.url) }))).toEqual([
      { inicioIdx: 0, fotos: ['g1.jpg'] },
      { inicioIdx: 1, fotos: ['g2.jpg'] },
      { inicioIdx: 2, fotos: ['g3.jpg'] },
    ])
  })

  it('agrupa fotos consecutivas de una variante en una sola celda y conserva variantes de una foto', () => {
    const entrada = [
      img('general.jpg', null),
      img('m-1.jpg', 'val-m'),
      img('m-2.jpg', 'val-m'),
      img('l-1.jpg', 'val-l'),
    ]
    const res = agruparImagenesGaleria(entrada)

    expect(res.imagenes).toEqual(entrada)
    expect(res.celdas).toHaveLength(3)
    expect(res.celdas[0]).toMatchObject({ optionValueId: null, inicioIdx: 0 })
    expect(res.celdas[0].fotos.map(f => f.url)).toEqual(['general.jpg'])
    expect(res.celdas[1]).toMatchObject({ optionValueId: 'val-m', inicioIdx: 1 })
    expect(res.celdas[1].fotos.map(f => f.url)).toEqual(['m-1.jpg', 'm-2.jpg'])
    expect(res.celdas[2]).toMatchObject({ optionValueId: 'val-l', inicioIdx: 3 })
    expect(res.celdas[2].fotos.map(f => f.url)).toEqual(['l-1.jpg'])
  })

  it('ordena contiguas las fotos de variantes cargadas intercaladas', () => {
    const entrada = [
      img('verde-1.jpg', 'verde'),
      img('bordo-1.jpg', 'bordo'),
      img('verde-2.jpg', 'verde'),
      img('bordo-2.jpg', 'bordo'),
    ]
    const res = agruparImagenesGaleria(entrada)

    expect(res.imagenes.map(i => i.url)).toEqual([
      'verde-1.jpg',
      'verde-2.jpg',
      'bordo-1.jpg',
      'bordo-2.jpg',
    ])
    expect(res.celdas).toHaveLength(2)
    expect(res.celdas[0]).toMatchObject({ optionValueId: 'verde', inicioIdx: 0 })
    expect(res.celdas[0].fotos.map(f => f.url)).toEqual(['verde-1.jpg', 'verde-2.jpg'])
    expect(res.celdas[1]).toMatchObject({ optionValueId: 'bordo', inicioIdx: 2 })
    expect(res.celdas[1].fotos.map(f => f.url)).toEqual(['bordo-1.jpg', 'bordo-2.jpg'])
  })

  it('mantiene sincronizados inicioIdx e imagenes cuando hay una general entre fotos de la misma variante', () => {
    const entrada = [
      img('verde-1.jpg', 'verde'),
      img('general.jpg', null),
      img('verde-2.jpg', 'verde'),
    ]
    const res = agruparImagenesGaleria(entrada)

    expect(res.imagenes.map(i => i.url)).toEqual(['verde-1.jpg', 'verde-2.jpg', 'general.jpg'])
    expect(res.celdas).toHaveLength(2)
    expect(res.celdas[0].inicioIdx).toBe(0)
    expect(res.celdas[0].fotos).toHaveLength(2)
    expect(res.celdas[1].inicioIdx).toBe(2)
    expect(res.imagenes[res.celdas[1].inicioIdx]?.url).toBe('general.jpg')
  })
})
