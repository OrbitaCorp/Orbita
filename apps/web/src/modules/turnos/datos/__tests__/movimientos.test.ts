// Gastos, adelantos y lo que falta pagarle a cada uno del equipo (22/12).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../agenda'
import { sumarPago, type Pago, type PagoEquipo, type Persona } from '../equipo'
import { cubiertosHoy, movimientosEntre, pendienteDe, sumaDe, type Movimiento } from '../movimientos'

beforeEach(() => fijarReloj({ hoy: '2026-12-16', minutos: 18 * 60 })) // miércoles
afterEach(() => fijarReloj(null))

const persona = (pago: Partial<Pago> | null): Persona => ({
  id: 'p1', nombre: 'Lucas', rolId: 'profesional', email: '', telefono: '', color: '#000', recursoId: 'r1',
  pago: pago && { forma: 'comision', comision: 50, sueldo: 0, alquiler: 0, cada: 'semana', ...pago },
})
const turno = (id: string, precio: number, estado = 'completado') => ({ id, recursoId: 'r1', clienteId: 'c1', servicio: 'Corte', inicio: 600, duracion: 30, precio, estado }) as TurnoAgenda
const agenda = (porDia: Record<number, TurnoAgenda[]>) => (d: number) => porDia[d] ?? []
const adelanto = (id: string, monto: number, personaId = 'p1'): Movimiento => ({ id, tipo: 'ADELANTO', personaId, fecha: '2026-12-15', concepto: 'Adelanto', monto })
const pago = (extra: Partial<PagoEquipo> = {}): PagoEquipo => ({ id: 'pg1', personaId: 'p1', monto: 5000, hasta: '2026-12-16', ...extra })

describe('lo que falta pagarle a alguien', () => {
  const dias = agenda({ [-2]: [turno('a', 10000)], [-1]: [turno('b', 10000), turno('x', 9000, 'ausente')], 0: [turno('c', 10000)] })

  it('desde el último pago hasta hoy, con los adelantos descontados', () => {
    const p = pendienteDe(persona({}), -3, [], [adelanto('m1', 4000), adelanto('m2', 999, 'otra')], dias)
    expect(p.l.paraLaPersona).toBe(15000)
    expect([p.adelantado, p.neto]).toEqual([4000, 11000])
  })

  it('un adelanto que ya descontó un pago no se descuenta de nuevo; al deshacer el pago vuelve', () => {
    const ms = [adelanto('m1', 4000)]
    expect(pendienteDe(persona({}), -2, [pago({ hasta: '2026-12-14', adelantos: ['m1'] })], ms, dias).adelantado).toBe(0)
    expect(pendienteDe(persona({}), -2, [], ms, dias).adelantado).toBe(4000)
  })

  it('si le adelantaron más de lo que hizo, no queda en negativo', () => {
    expect(pendienteDe(persona({}), -3, [], [adelanto('m1', 50000)], dias).neto).toBe(0)
  })

  it('quien alquila no tiene adelantos ni se le paga', () => {
    const p = pendienteDe(persona({ forma: 'alquiler', alquiler: 310000 }), -3, [], [adelanto('m1', 4000)], dias)
    expect([p.adelantado, p.neto]).toEqual([0, 0])
    expect(p.l.alquiler).toBe(30000)
  })
})

describe('los turnos del día del pago', () => {
  it('el que se atiende después de pagarle entra en la próxima, solo él', () => {
    const antes = agenda({ 0: [turno('a', 10000), turno('b', 8000, 'confirmado')] })
    const cubiertos = cubiertosHoy(persona({}), antes)
    expect(cubiertos).toEqual(['a'])
    const despues = agenda({ 0: [turno('a', 10000), turno('b', 8000)] })
    const p = pendienteDe(persona({}), 0, [pago({ turnos: cubiertos })], [], despues)
    expect([p.l.turnos, p.neto]).toEqual([1, 4000])
  })

  it('el sueldo de ese día no se paga dos veces', () => {
    const p = pendienteDe(persona({ forma: 'mixto', sueldo: 310000, comision: 10 }), 0, [pago({ turnos: [] })], [], agenda({ 0: [turno('a', 10000)] }))
    expect(p.neto).toBe(1000)
  })

  it('un pago de antes, sin la lista de turnos, cuenta el día entero como pagado', () => {
    expect(pendienteDe(persona({}), 0, [pago()], [], agenda({ 0: [turno('a', 10000)] })).neto).toBe(0)
  })

  it('la lista de turnos queda solo en el último pago de cada uno', () => {
    const r = sumarPago([pago({ turnos: ['a'] }), pago({ id: 'otro', personaId: 'p2', turnos: ['z'] })], pago({ id: 'pg2', turnos: ['b'] }))
    expect(r.map(p => p.turnos)).toEqual([undefined, ['z'], ['b']])
  })
})

describe('los movimientos de un período', () => {
  const ms: Movimiento[] = [
    { id: '1', tipo: 'GASTO_NEGOCIO', personaId: null, fecha: '2026-12-16', concepto: 'Luz', monto: 0.1 },
    { id: '2', tipo: 'GASTO_NEGOCIO', personaId: null, fecha: '2026-12-10', concepto: 'Luz', monto: 0.2 },
    { id: '3', tipo: 'GASTO_PROPIO', personaId: 'p1', fecha: '2026-12-16', concepto: 'Navajas', monto: 5 },
  ]
  it('por clase, por días y por persona', () => {
    expect(movimientosEntre(ms, 'GASTO_NEGOCIO', -2, 0).map(m => m.id)).toEqual(['1'])
    expect(movimientosEntre(ms, 'GASTO_NEGOCIO', -30, 0).map(m => m.id)).toEqual(['1', '2'])
    expect(movimientosEntre(ms, 'GASTO_PROPIO', -30, 0, 'p2')).toEqual([])
  })
  it('suma sin centavos perdidos', () => expect(sumaDe(ms.slice(0, 2))).toBe(0.3))
})
