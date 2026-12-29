// Los turnos que se recuerdan en el navegador de quien reservó: con eso los encuentra sin cuenta ni email.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anotarTurno, olvidarTurno, turnosDelEquipo } from '../cuenta'

const T = (n: number) => `token-de-prueba-numero-${String(n).padStart(9, '0')}`
const turno = (n: number, fecha: string) => ({ token: T(n), fecha, inicio: 600, servicio: 'Corte' })

beforeEach(() => {
  const datos = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => { datos.set(k, v) }, removeItem: (k: string) => { datos.delete(k) } })
})
afterEach(() => vi.unstubAllGlobals())

describe('turnos del equipo', () => {
  it('quedan los que vienen, de cada negocio por separado, y el mismo no se repite', () => {
    anotarTurno('rios', turno(1, '2026-12-10'), '2026-12-01')
    anotarTurno('rios', turno(2, '2026-12-05'), '2026-12-01')
    anotarTurno('rios', turno(1, '2026-12-12'), '2026-12-01')
    expect(turnosDelEquipo('rios', '2026-12-01').map(t => [t.token, t.fecha])).toEqual([[T(2), '2026-12-05'], [T(1), '2026-12-12']])
    expect(turnosDelEquipo('otro', '2026-12-01')).toEqual([])
    expect(turnosDelEquipo('rios', '2026-12-06').map(t => t.token)).toEqual([T(1)])
    olvidarTurno('rios', T(1), '2026-12-06')
    expect(turnosDelEquipo('rios', '2026-12-06')).toEqual([])
  })
  it('sin almacenamiento (modo privado) no rompe', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } })
    expect(() => anotarTurno('rios', turno(1, '2026-12-10'), '2026-12-01')).not.toThrow()
    expect(turnosDelEquipo('rios', '2026-12-01')).toEqual([])
  })
})
