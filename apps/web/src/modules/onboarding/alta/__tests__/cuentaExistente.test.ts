// "Tu cuenta" con un email que ya tiene una: se pide la contraseña de siempre, no una nueva.
import { describe, expect, it } from 'vitest'
import { DATOS_INICIALES, validar, type Chequeo, type DatosAlta } from '../modelo'

const errores = (mail: Chequeo, extra: Partial<DatosAlta>) =>
  validar('cuenta', { ...DATOS_INICIALES, nombre: 'Ana Ríos', email: 'ana@ejemplo.com', acepta: true, ...extra }, { rubro: null, servicios: [], sub: 'libre', mail, validarReservas: null })

describe('validar "Tu cuenta"', () => {
  it('con cuenta: alcanza con la contraseña, sin largo mínimo ni repetirla', () => {
    expect(errores('cuenta', { clave: 'corta', clave2: '' })).toEqual({})
    expect(Object.keys(errores('cuenta', { clave: '', clave2: '' }))).toEqual(['clave'])
  })
  it('sin cuenta sigue pidiendo una nueva, de 8 o más y repetida', () => {
    expect(Object.keys(errores('libre', { clave: 'corta', clave2: '' }))).toEqual(['clave', 'clave2'])
    expect(errores('libre', { clave: 'una-clave-larga', clave2: 'una-clave-larga' })).toEqual({})
  })
  it('un email que no admite sumar espacios sigue frenando el paso', () => {
    expect(Object.keys(errores('ocupado', { clave: 'una-clave-larga', clave2: 'una-clave-larga' }))).toEqual(['email'])
  })
})
