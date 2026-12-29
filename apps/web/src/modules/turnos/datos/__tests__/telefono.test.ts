import { describe, expect, it } from 'vitest'
import { celularParaMandar, errorDeCelular } from '../telefono'

describe('el celular de quien reserva', () => {
  it('se acepta como lo escriba y se manda siempre igual', () => {
    for (const t of ['3757550101', '3757 55-0101', '03757 15 550101', '+54 9 3757 550101', '5493757550101']) {
      expect(errorDeCelular(t)).toBeUndefined()
      expect(celularParaMandar(t)).toBe('3757550101')
    }
  })
  it('de otro país, con su código', () => {
    expect(errorDeCelular('+55 45 99999-0101')).toBeUndefined()
    expect(celularParaMandar('+55 45 99999-0101')).toBe('+5545999990101')
  })
  it('dice qué falta', () => {
    expect(errorDeCelular('')).toContain('Escribí')
    expect(errorDeCelular('55 0101')).toContain('llevás 6')
    expect(errorDeCelular('5545999990101')).toContain('otro país')
  })
})
