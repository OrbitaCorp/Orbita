import { describe, expect, it } from 'vitest'
import { esColorOscuro } from '../fondo'

describe('esColorOscuro', () => {
    it('lee los colores tal como los devuelve el navegador', () => {
        // La entrada: la tarjeta casi negra, con transparencia.
        expect(esColorOscuro('rgba(8, 11, 19, 0.72)')).toBe(true)
        expect(esColorOscuro('rgb(0, 0, 0)')).toBe(true)
        // Recuperar la contraseña, en claro.
        expect(esColorOscuro('rgb(255, 255, 255)')).toBe(false)
        expect(esColorOscuro('rgb(238, 244, 255)')).toBe(false)
        // La forma nueva, con espacios y barra.
        expect(esColorOscuro('rgb(15 23 42 / 0.9)')).toBe(true)
        expect(esColorOscuro('rgb(248 250 252)')).toBe(false)
        expect(esColorOscuro('color(srgb 0.03 0.04 0.07)')).toBe(true)
        expect(esColorOscuro('color(srgb 0.97 0.98 0.99 / 1)')).toBe(false)
        expect(esColorOscuro('oklch(0.21 0.03 264)')).toBe(true)
        expect(esColorOscuro('oklch(96% 0.01 250)')).toBe(false)
        expect(esColorOscuro('oklab(0.2 0 0)')).toBe(true)
        expect(esColorOscuro('lab(92 0 0)')).toBe(false)
        expect(esColorOscuro('lch(12 4 280)')).toBe(true)
    })

    it('un fondo transparente o casi no decide: hay que mirar lo de atrás', () => {
        expect(esColorOscuro('rgba(0, 0, 0, 0)')).toBeNull()
        expect(esColorOscuro('rgba(255, 255, 255, 0.03)')).toBeNull()
        expect(esColorOscuro('rgb(0 0 0 / 0.2)')).toBeNull()
        expect(esColorOscuro('transparent')).toBeNull()
        expect(esColorOscuro('')).toBeNull()
    })

    it('lo que no entiende no rompe', () => {
        expect(esColorOscuro('linear-gradient(red, blue)')).toBeNull()
        expect(esColorOscuro('rgb(a, b, c)')).toBeNull()
        expect(esColorOscuro('hsl(220 40% 10%)')).toBeNull()
    })
})
