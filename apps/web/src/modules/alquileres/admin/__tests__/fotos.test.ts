import { describe, expect, it } from 'vitest'
import { MAXIMO_BYTES_FOTO, motivoFotoInvalida, sinFoto } from '../configuracion/fotos'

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
