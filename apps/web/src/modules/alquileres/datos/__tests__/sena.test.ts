import { describe, expect, it } from 'vitest'
import { NEGOCIOS_DEMO, senaPara } from '../index'

describe('senaPara: la seña antes de reservar', () => {
  const cancha = NEGOCIOS_DEMO.cancha
  it('en la demo, redondeada a cien', () => {
    expect(senaPara({ ...cancha, senaPct: 30, pagos: { ...cancha.pagos, senaSobre: 'total' } }, 77150, 77150)).toBe(23100)
  })
  it('en un negocio real, al peso, como la cobra el servidor: la estimada y la registrada son la misma', () => {
    const real = { ...cancha, senaPct: 30, pagos: { ...cancha.pagos, senaSobre: 'total' as const, senaAlPeso: true } }
    expect(senaPara(real, 77150, 77150)).toBe(23145)
    expect(senaPara(real, 100000, 100000)).toBe(30000)
    expect(senaPara({ ...real, senaPct: 0 }, 100000, 100000)).toBe(0)
  })
})
