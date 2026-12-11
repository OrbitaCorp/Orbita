import { describe, expect, it } from 'vitest'
import { pideSena, senaDe, senaRotulo, senaTxt } from '../index'

describe('la seña de un turno', () => {
  const pct = { sena: 30 }
  const fija = { sena: 30, senaFija: 5000 }

  it('en porcentaje, al peso, como el motor', () => {
    expect(senaDe(10_001, pct)).toBe(3000)
    expect(senaDe(0, pct)).toBe(0)
    expect(senaDe(10_000, { sena: 0 })).toBe(0)
  })

  it('de monto fijo manda sobre el porcentaje y nunca pasa del precio', () => {
    expect(senaDe(10_000, fija)).toBe(5000)
    expect(senaDe(3000, fija)).toBe(3000)
    expect(senaDe(0, fija)).toBe(0)
  })

  it('se pide con cualquiera de las dos y se nombra según cuál', () => {
    expect(pideSena({ sena: 0 })).toBe(false)
    expect(pideSena({ sena: 0, senaFija: 2000 })).toBe(true)
    expect(senaTxt(pct)).toBe('del 30%')
    expect(senaTxt(fija)).toBe('de $5.000')
    expect(senaRotulo(fija)).toBe('Seña $5.000')
  })
})
