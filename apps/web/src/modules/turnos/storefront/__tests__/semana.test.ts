// El selector de días del sitio: semanas completas, su título y el teclado.
import { describe, expect, it } from 'vitest'
import { sumarDias } from '@/lib/reservas/fechas'
import { diaVecino, semanasDe, tituloSemana, type DiaElegible } from '../reserva/semana'

/** 21 días desde el sábado 19/12/2026, con los fines de semana cerrados. */
const dias: DiaElegible[] = Array.from({ length: 21 }, (_, i) => {
  const cerrado = i % 7 === 0 || i % 7 === 1
  return { iso: sumarDias('2026-12-19', i), libres: cerrado ? 0 : 8, cerrado }
})

describe('semana del selector de días', () => {
  it('va de lunes a domingo y completa con lo que no se puede reservar', () => {
    const s = semanasDe(dias)
    expect(s).toHaveLength(4)
    expect(s.every(x => x.length === 7)).toBe(true)
    expect(s[0][0]).toEqual({ iso: '2026-12-14', dia: undefined })
    expect(s[0][5].dia?.iso).toBe('2026-12-19')
    expect(s[3][4].dia?.iso).toBe('2027-01-08')
    expect(s[3][5].dia).toBeUndefined()
    expect(semanasDe([])).toEqual([])
  })

  it('el título dice el mes, o los dos si la semana cruza', () => {
    const s = semanasDe(dias)
    expect(tituloSemana(s[1])).toBe('Diciembre 2026')
    expect(tituloSemana(s[2])).toBe('Dic – ene 2027')
  })

  it('las flechas del teclado saltan los días sin lugar, pasan de semana y dan la vuelta', () => {
    expect(diaVecino(dias, '2026-12-25', 'ArrowRight')).toBe('2026-12-28')
    expect(diaVecino(dias, '2026-12-28', 'ArrowLeft')).toBe('2026-12-25')
    expect(diaVecino(dias, '2027-01-08', 'ArrowRight')).toBe('2026-12-21')
    expect(diaVecino(dias, '2026-12-23', 'End')).toBe('2027-01-08')
    expect(diaVecino(dias, '2026-12-23', 'Home')).toBe('2026-12-21')
    expect(diaVecino(dias, '2026-12-23', 'Enter')).toBeNull()
  })
})
