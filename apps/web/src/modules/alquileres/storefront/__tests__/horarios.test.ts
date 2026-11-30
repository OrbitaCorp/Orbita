import { describe, expect, it } from 'vitest'
import { claveDeHorarios, esTurno, proximosLibres, soloLoQueViene } from '../horarios'

const f = (inicio: number, libre = true) => ({ inicio, fin: inicio + 60, libre })

describe('los horarios del servidor en el sitio de un negocio por hora', () => {
  it('soloLoQueViene: de hoy saca los turnos que ya empezaron; de otro día no saca nada', () => {
    const fs = [f(600), f(660)]
    expect(soloLoQueViene(fs, '2026-12-05', '2026-12-05', 640)).toEqual([fs[1]])
    // Justo a la hora en que empieza, ese turno ya no se ofrece.
    expect(soloLoQueViene(fs, '2026-12-05', '2026-12-05', 660)).toEqual([])
    expect(soloLoQueViene(fs, '2026-12-06', '2026-12-05', 640)).toEqual(fs)
  })

  it('proximosLibres: los primeros libres, en orden', () => {
    const fs = [f(600, false), f(660), f(720), f(780)]
    expect(proximosLibres(fs, 2)).toEqual([fs[1], fs[2]])
    expect(proximosLibres([f(600, false)], 3)).toEqual([])
  })

  it('claveDeHorarios distingue la cancha y el día', () => {
    expect(claveDeHorarios('c1', '2026-12-05')).toBe('c1|2026-12-05')
    expect(claveDeHorarios('c1', '2026-12-05')).not.toBe(claveDeHorarios('c2', '2026-12-05'))
    expect(claveDeHorarios('c1', '2026-12-05')).not.toBe(claveDeHorarios('c1', '2026-12-06'))
  })
})

describe('Mi reserva: si lo reservado es un turno o una estadía', () => {
  it('esTurno: lo dice el recurso de la reserva; si no vino, el modo del negocio', () => {
    expect(esTurno({ tipo: 'CANCHA' }, null)).toBe(true)
    expect(esTurno({ tipo: 'ALOJAMIENTO' }, { tipo: 'cancha' })).toBe(false)
    expect(esTurno(null, { tipo: 'cancha' })).toBe(true)
    expect(esTurno(null, { tipo: 'estadia' })).toBe(false)
    expect(esTurno(null, null)).toBe(false)
  })
})
