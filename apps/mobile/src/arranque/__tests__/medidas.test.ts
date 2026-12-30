import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { altoDeLaHoja, escenaDe, formaDe, LADO_DEL_LOGO, medidasDelArranque, radioDelPlaneta } from '../medidas'
import { COLORES, HORIZONTE } from '../../tema'

const iphone = { ancho: 390, alto: 844, margenDeArriba: 47, margenDeAbajo: 34 }
const iphoneSE = { ancho: 375, alto: 667, margenDeArriba: 20, margenDeAbajo: 0 }
const tablet = { ancho: 820, alto: 1180, margenDeArriba: 24, margenDeAbajo: 20 }
const acostado = { ancho: 844, alto: 390, margenDeArriba: 0, margenDeAbajo: 21 }

describe('la forma de la pantalla', () => {
  it('un teléfono parado, una tablet y un teléfono acostado', () => {
    expect(formaDe(390, 844)).toBe('telefono')
    expect(formaDe(820, 1180)).toBe('tablet')
    expect(formaDe(844, 390)).toBe('acostado')
  })

  it('una tablet acostada sigue siendo una tablet: tiene alto de sobra', () => {
    expect(formaDe(1180, 820)).toBe('tablet')
  })
})

describe('la escena según lo que viene después', () => {
  it('con la sesión hecha, el horizonte queda donde lo pide el bloqueo', () => {
    const escena = escenaDe(iphone, false)
    expect(escena).toEqual({ forma: 'telefono', ...HORIZONTE.telefono, altoDelTexto: 190 })
    // 14 de aire, 190 para el texto, el margen del teléfono y 15 más.
    expect(altoDeLaHoja(escena, 34)).toBe(253)
  })

  it('sin sesión, la hoja mide lo que el formulario de la entrada', () => {
    expect(altoDeLaHoja(escenaDe(iphone, true), 34)).toBe(454 + 34)
    expect(escenaDe(iphone, true)).toMatchObject(HORIZONTE.telefono)
  })

  it('en un teléfono bajo, los anillos se achican como los de la entrada', () => {
    const { anillo, flecha } = escenaDe(iphoneSE, true)
    expect(anillo).toBeCloseTo((667 - 20 - 470) / 14, 6)
    expect(flecha).toBeCloseTo((667 - 20 - 470) / 10, 6)
    // Nunca menos que el mínimo.
    expect(escenaDe({ ...iphoneSE, alto: 500 }, true)).toMatchObject({ anillo: 4, flecha: 10 })
  })

  it('en una tablet y en un teléfono acostado es una sola', () => {
    for (const pantalla of [tablet, acostado]) expect(escenaDe(pantalla, true)).toEqual(escenaDe(pantalla, false))
  })

  it('la entrada de la web sigue con las medidas que se copiaron acá', () => {
    const entrada = readFileSync(new URL('../../../../web/src/pages/app/index.tsx', import.meta.url), 'utf8')
    expect(entrada).toContain('--anillo: clamp(4px, (100vh - 470px) / 14, 18px); --flecha: clamp(10px, (100vh - 470px) / 10, 24px);')
    expect(entrada).toContain('min-height: min(454px, 61vh);')
    expect(HORIZONTE.telefono).toEqual({ anillo: 18, flecha: 24 })
  })
})

describe('la imagen de arranque del teléfono', () => {
  it('es el primer cuadro de la animación: el mismo cielo, y el planeta del mismo tamaño', () => {
    const { expo } = JSON.parse(readFileSync(new URL('../../../app.json', import.meta.url), 'utf8')) as { expo: { plugins: (string | [string, Record<string, unknown>])[] } }
    const plugin = expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, Record<string, unknown>]
    // La imagen es la caja del logo con el planeta solo (scripts/generar-iconos.cjs): tiene que medir lo que el logo.
    expect(plugin[1]).toEqual({ image: './assets/splash-icon.png', imageWidth: LADO_DEL_LOGO, resizeMode: 'contain', backgroundColor: COLORES.fondo })
  })
})

describe('el planeta del arranque', () => {
  it('termina donde la escena dibuja el horizonte, con sesión y sin sesión', () => {
    // El horizonte se mete un punto abajo de la hoja, y la curva sube `flecha` en el medio.
    expect(medidasDelArranque(iphone).horizonte).toBe(844 - 253 - 24 + 1)
    expect(medidasDelArranque(iphone, true).horizonte).toBe(844 - 488 - 24 + 1)
  })

  it('arranca del tamaño del planeta del logo, en el medio de la pantalla', () => {
    for (const haciaLaEntrada of [false, true]) {
      const m = medidasDelArranque(iphone, haciaLaEntrada)
      expect(m.logo).toBe(118)
      expect(m.punto).toBeCloseTo(118 * 0.3, 6)
      expect((2 * m.radio) / m.aumento).toBeCloseTo(m.punto, 6)
      // El centro del planeta, al terminar, menos lo que bajó: el medio de la pantalla.
      expect(m.horizonte + m.radio - m.baja).toBeCloseTo(844 / 2, 6)
      expect(m.baja).toBeGreaterThan(0)
    }
  })

  it('tiene la misma curva que el horizonte dibujado: en los bordes se separan un punto en un teléfono y dos en una tablet', () => {
    for (const [ancho, flecha, tope] of [[390, 24, 1.1], [320, 24, 1.1], [430, 24, 1.1], [844, 12, 1.1], [820, 40, 2.1], [1180, 40, 2.1]] as const) {
      const radio = radioDelPlaneta(ancho, flecha)
      const a = 1.1 * ancho
      const b = 9.15 * flecha
      let peor = 0
      for (let x = 0; x <= ancho / 2; x += 1) {
        const elipse = b - b * Math.sqrt(1 - (x / a) ** 2)
        const circulo = radio - Math.sqrt(radio ** 2 - x ** 2)
        peor = Math.max(peor, Math.abs(elipse - circulo))
      }
      expect(peor, `${ancho} de ancho`).toBeLessThan(tope)
    }
  })

  it('en una pantalla baja el logo se achica para entrar', () => {
    const m = medidasDelArranque(acostado)
    expect(m.forma).toBe('acostado')
    expect(m.logo).toBeLessThan(118)
    expect(m.logo).toBeLessThan(m.alto / 2)
    // Sin texto reservado, la hoja es solo el aire y el margen.
    expect(m.horizonte).toBe(390 - (14 + 21 + 15) - HORIZONTE.acostado.flecha + 1)
  })

  it('en una tablet usa los anillos anchos, y el logo mide lo mismo que en el teléfono: es el de la imagen de arranque', () => {
    const m = medidasDelArranque(tablet)
    expect(m.forma).toBe('tablet')
    expect(m).toMatchObject(HORIZONTE.tablet)
    expect(m.radio).toBeCloseTo((1.1 * 820) ** 2 / (9.15 * 40), 6)
    expect(m.logo).toBe(118)
  })
})
