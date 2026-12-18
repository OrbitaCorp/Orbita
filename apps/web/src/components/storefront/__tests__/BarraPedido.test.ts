import { describe, expect, it } from 'vitest'
import { contraste, esRutaDeCompra, textoResumen } from '../BarraPedido'

describe('BarraPedido', () => {
  it('resume cantidad y total como en la referencia', () => {
    expect(textoResumen(1, 48000)).toBe('1 producto · $ 48.000')
    expect(textoResumen(3, 148500.5)).toBe('3 productos · $ 148.500,50')
  })

  it('no sale en el carrito ni en el checkout', () => {
    expect(esRutaDeCompra('/tienda/[slug]/carrito')).toBe(true)
    expect(esRutaDeCompra('/tienda/[slug]/checkout/datos')).toBe(true)
    expect(esRutaDeCompra('/tienda/[slug]/checkout/pago')).toBe(true)
    expect(esRutaDeCompra('/tienda/[slug]')).toBe(false)
    expect(esRutaDeCompra('/tienda/[slug]/catalogo')).toBe(false)
    expect(esRutaDeCompra('/tienda/[slug]/producto/[id]')).toBe(false)
  })

  it('detecta un primario que se pierde contra la barra', () => {
    // Primario negro sobre barra casi negra: hay que invertir el botón.
    expect(contraste('#111111', '#0F172A')!).toBeLessThan(1.8)
    // Violeta sobre barra oscura: se distingue.
    expect(contraste('#A855F7', '#1E1B2E')!).toBeGreaterThan(1.8)
    expect(contraste(' rgb(255, 255, 255)', '#000')).toBeCloseTo(21, 0)
    // Colores que no sabe leer: no decide nada.
    expect(contraste('color-mix(in srgb, red 50%, blue)', '#000')).toBeNull()
  })
})
