import { describe, expect, it } from 'vitest'
import { leerMonto, plata, topeDelMes } from './googleAds'

describe('la plata de los anuncios', () => {
  it.each([
    ['5000', 5000], ['5.000', 5000], ['$ 5.000', 5000], ['1.250.000', 1250000], ['5000,50', 5000.5], ['5.000,5', 5000.5], ['12.5', 12.5],
    ['', null], ['0', null], ['abc', null], ['-5', null], ['5,000', null], ['1.2.3', null],
  ])('«%s» es %s', (t, n) => { expect(leerMonto(t)).toBe(n) })

  it('se muestra como en Argentina', () => {
    expect(plata(5000, 'ARS').replace(/\s/g, ' ')).toBe('$ 5.000')
    expect(plata(12.5, 'USD')).toContain('12,5')
    expect(plata(5000, '??')).toBe('?? 5.000')
    expect(topeDelMes(5000)).toBe(152000)
  })
})
