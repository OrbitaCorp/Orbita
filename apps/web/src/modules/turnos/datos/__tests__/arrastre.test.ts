// Dónde cae un turno arrastrado en la agenda y qué hueco se toca (27/12).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fijarReloj, type Tramo } from '../../horario'
import type { TurnoAgenda } from '../agenda'
import { dondeCae, dondeCaeEnElDia, huecoEn, mismoLugar, sePuedeMover } from '../arrastre'

beforeEach(() => fijarReloj({ hoy: '2026-12-16', minutos: 10 * 60 + 40 }))
afterEach(() => fijarReloj(null))

const H = 60
const turno = (id: string, inicio: number, extra: Partial<TurnoAgenda> = {}) =>
  ({ id, recursoId: 'r1', clienteId: 'c1', servicio: 'Corte', inicio, duracion: 60, precio: 1000, estado: 'confirmado', dia: 1, ...extra }) as TurnoAgenda
const partido: Tramo[] = [[9 * H, 13 * H], [16 * H, 20 * H]]
const t = turno('a', 9 * H)
const otro = turno('b', 11 * H)
const dia = (extra = {}) => ({ dia: 1, recursoId: 'r1', turnos: [t, otro], tramos: partido, ...extra })

describe('dónde cae en la grilla', () => {
  it('se acomoda al horario libre que está bajo la mano', () => {
    expect(dondeCae(t, dia(), 16 * H + 10)).toEqual({ dia: 1, recursoId: 'r1', inicio: 16 * H, libre: true })
    expect(dondeCae(t, dia(), 9 * H + 32).inicio).toBe(9 * H + 30) // pisa su propio lugar: vale
  })
  it('no entra sobre otro turno, en el corte ni si termina después de cerrar', () => {
    for (const m of [10 * H + 30, 11 * H, 14 * H, 19 * H + 30]) expect(dondeCae(t, dia(), m).libre).toBe(false)
  })
  it('otra agenda no lo frena con los turnos de esta', () => {
    expect(dondeCae(t, dia({ recursoId: 'r2' }), 11 * H)).toEqual({ dia: 1, recursoId: 'r2', inicio: 11 * H, libre: true })
  })
  it('no va para atrás: ni a un día que pasó ni a una hora que pasó de hoy', () => {
    expect(dondeCae(t, dia({ dia: -1, turnos: [] }), 9 * H).libre).toBe(false)
    expect(dondeCae(t, dia({ dia: 0, turnos: [] }), 10 * H).libre).toBe(false)
    expect(dondeCae(t, dia({ dia: 0, turnos: [] }), 11 * H).libre).toBe(true)
  })
  it('soltarlo donde estaba no es moverlo, aunque arranque fuera de la media hora', () => {
    const raro = turno('c', 9 * H + 20)
    expect(mismoLugar(raro, dondeCae(raro, dia({ turnos: [raro] }), 9 * H + 25))).toBe(true)
    expect(mismoLugar(t, dondeCae(t, dia({ recursoId: 'r2' }), 9 * H))).toBe(false)
  })
})

describe('dónde cae en el mes', () => {
  it('va a la misma hora y, si está ocupada, a la libre más cercana', () => {
    expect(dondeCaeEnElDia(t, dia({ dia: 2, turnos: [] }))).toMatchObject({ dia: 2, inicio: 9 * H, libre: true })
    expect(dondeCaeEnElDia(t, dia({ dia: 2, turnos: [turno('d', 9 * H, { dia: 2 })] }))).toMatchObject({ inicio: 10 * H, libre: true })
  })
  it('un día cerrado no lo recibe', () => {
    expect(dondeCaeEnElDia(t, dia({ dia: 2, turnos: [], tramos: [] })).libre).toBe(false)
  })
})

describe('el hueco que se toca', () => {
  it('es la media hora tocada', () => expect(huecoEn(dia(), 16 * H + 50)).toBe(16 * H + 30))
  it('si la media hora está ocupada, el que empieza enseguida', () => {
    expect(huecoEn(dia({ turnos: [turno('e', 10 * H, { duracion: 20 })] }), 10 * H + 25)).toBe(10 * H + 30)
  })
  it('nada sobre un turno largo, en el corte ni en lo que ya pasó', () => {
    expect(huecoEn(dia(), 11 * H + 5)).toBeNull()
    expect(huecoEn(dia(), 14 * H)).toBeNull()
    expect(huecoEn(dia({ dia: 0, turnos: [] }), 9 * H + 10)).toBeNull()
  })
})

it('un turno que ya terminó no se arrastra', () => {
  expect(sePuedeMover(t)).toBe(true)
  expect(sePuedeMover(turno('x', 0, { estado: 'pendiente' }))).toBe(true)
  for (const estado of ['cancelado', 'completado', 'ausente'] as const) expect(sePuedeMover(turno('x', 0, { estado }))).toBe(false)
})
