// Las métricas de Ganancias: del negocio y de cada persona (22/12).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fijarReloj, type Tramo } from '../../horario'
import type { TurnoAgenda } from '../agenda'
import { metricasDe, rangoPrevio, variacion } from '../metricas'

beforeEach(() => fijarReloj({ hoy: '2026-12-16', minutos: 18 * 60 })) // miércoles
afterEach(() => fijarReloj(null))

let n = 0
const turno = (recursoId: string, clienteId: string, precio: number, estado = 'completado', servicio = 'Corte') =>
  ({ id: `t${n++}`, recursoId, clienteId, servicio, inicio: 600, duracion: 60, precio, estado }) as TurnoAgenda
const porDia: Record<number, TurnoAgenda[]> = {
  [-2]: [turno('r1', 'ana', 10000), turno('r2', 'beto', 6000, 'completado', 'Barba')],
  [-1]: [turno('r1', 'ana', 10000), turno('r1', 'caro', 10000, 'ausente')],
  0: [turno('r1', 'dani', 20000), turno('r1', 'ana', 5000, 'cancelado')],
}
const visitas: Record<string, number> = { ana: 2, beto: 5, dani: 1 }
const base = {
  turnosDelDia: (d: number) => porDia[d] ?? [], todas: ['r1', 'r2'], visitas: (id: string) => visitas[id] ?? 0,
  jornada: (): Tramo[] => [[540, 780]],
}

describe('metricasDe', () => {
  it('todo el negocio', () => {
    const m = metricasDe({ ...base, recursos: null }, [-2, 0])
    expect(m).toMatchObject({ atendidos: 4, facturado: 46000, promedio: 11500, ausentes: 1, tasaAusencias: 0.2, cancelados: 1, clientes: 3, vuelven: 2, nuevos: 1 })
    expect(m.servicios).toEqual([{ nombre: 'Corte', cantidad: 3, total: 40000 }, { nombre: 'Barba', cantidad: 1, total: 6000 }])
    expect(m.ocupacion).toBeCloseTo(5 / 24) // 5 h tomadas (el cancelado no) de 24 h: 2 agendas, 3 días, 4 h
    expect(m.mejorDia).toBe('Miércoles')
  })

  it('una persona ve solo su agenda', () => {
    const m = metricasDe({ ...base, recursos: ['r2'] }, [-2, 0])
    expect(m).toMatchObject({ atendidos: 1, facturado: 6000, vuelven: 1, nuevos: 0, mejorDia: null })
  })

  it('mirando un período que ya pasó, lo que vino después no lo convierte en cliente que vuelve', () => {
    expect(metricasDe({ ...base, recursos: null }, [-2, -2])).toMatchObject({ clientes: 2, nuevos: 1, vuelven: 1 })
  })

  it('sin horario de atención no inventa una ocupación, y sin turnos no divide por cero', () => {
    expect(metricasDe({ ...base, recursos: ['r9'], jornada: () => [] }, [-2, 0])).toMatchObject({ ocupacion: null, promedio: 0, tasaAusencias: 0, atendidos: 0 })
  })
})

describe('contra qué se compara', () => {
  it('con la misma cantidad de días del período anterior', () => {
    expect(rangoPrevio('semana')!.rango).toEqual([-9, -7]) // lunes a miércoles de la semana pasada
    expect(rangoPrevio('mes')!.rango).toEqual([-45, -30]) // 1 al 16 de noviembre
    expect(rangoPrevio('anterior')).toBeNull()
  })
  it('sin dato de antes no hay variación', () => {
    expect([variacion(120, 100), variacion(50, 100), variacion(5, 0), variacion(5, undefined)]).toEqual([20, -50, undefined, undefined])
  })
})
