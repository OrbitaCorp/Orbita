// Ganancias en un negocio real (09/12): los períodos salen del calendario de hoy, lo facturado y lo
// cobrado de /reservas/resumen, y los pagos al equipo quedan guardados.
import { afterEach, describe, expect, it } from 'vitest'
import type { Estado, Reserva, Resumen } from '@/lib/reservasApi/tipos'
import { fijarReloj } from '../../horario'
import { leerDatos, conCambios } from '../origen/datosConfig'
import { formaCorta, leerPagosEquipo, pagadoHastaDe, pagosDe, pagadoHastaInicial, pagoTxt, periodoTxt, rangoDe, sinPagoDefinido, type Cada, type Persona } from '../equipo'
import { cobrosDeApi, sumarCobros } from '../resumen'

afterEach(() => fijarReloj(null))
const hoyEs = (hoy: string) => fijarReloj({ hoy, minutos: 11 * 60 })
const persona = (cada: Cada): Persona => ({
  id: 'p1', nombre: 'Lu', rolId: 'profesional', email: '', telefono: '', color: '#000', recursoId: 'r1',
  pago: { forma: 'comision', comision: 40, sueldo: 0, alquiler: 0, cada },
})

describe('los períodos de Ganancias', () => {
  it('en la demo (sábado 26/09) son los de siempre', () => {
    expect(rangoDe('hoy')).toEqual([0, 0])
    expect(rangoDe('semana')).toEqual([-5, 0])
    expect(rangoDe('mes')).toEqual([-25, 0])
    expect(rangoDe('anterior')).toEqual([-56, -26])
    expect(periodoTxt('anterior')).toBe('Del 1 al 31 de agosto')
  })

  it('en un negocio real siguen al calendario de hoy', () => {
    hoyEs('2026-12-05') // sábado
    expect(rangoDe('semana')).toEqual([-5, 0])
    expect(rangoDe('mes')).toEqual([-4, 0])
    expect(rangoDe('anterior')).toEqual([-34, -5])
    expect(periodoTxt('mes')).toBe('Del 1 al 5 de diciembre')
    expect(periodoTxt('anterior')).toBe('Del 1 al 30 de noviembre')

    hoyEs('2026-12-07') // lunes: la semana es solo hoy
    expect(rangoDe('semana')).toEqual([0, 0])

    hoyEs('2026-12-01') // el 1: el mes es solo hoy
    expect(rangoDe('mes')).toEqual([0, 0])
  })

  it('el mes pasado tiene los días que tuvo (febrero bisiesto, enero desde marzo)', () => {
    hoyEs('2028-03-01')
    expect(periodoTxt('anterior')).toBe('Del 1 al 29 de febrero')
    hoyEs('2027-01-10')
    expect(periodoTxt('anterior')).toBe('Del 1 al 31 de diciembre')
  })
})

describe('hasta cuándo está pagado cada uno', () => {
  it('sin pagos registrados, el último cierre según cada cuánto cobra', () => {
    // La demo: el domingo 20, el 15 y el 31 de agosto.
    expect([pagadoHastaInicial(persona('semana')), pagadoHastaInicial(persona('quincena')), pagadoHastaInicial(persona('mes'))]).toEqual([-6, -11, -26])
    hoyEs('2026-12-05')
    // El domingo 29/11, el 30/11 (todavía no llegó el 15) y el 30/11.
    expect([pagadoHastaInicial(persona('semana')), pagadoHastaInicial(persona('quincena')), pagadoHastaInicial(persona('mes'))]).toEqual([-6, -5, -5])
    hoyEs('2026-12-20')
    expect(pagadoHastaInicial(persona('quincena'))).toBe(-5)
  })

  it('con pagos registrados, el último que cubre a cada uno', () => {
    const pagos = [
      { id: 'a', personaId: 'p1', monto: 1000, hasta: '2026-11-30' },
      { id: 'b', personaId: 'p1', monto: 2000, hasta: '2026-12-04' },
      { id: 'c', personaId: 'p1', monto: 500, hasta: '2026-11-15' },
      { id: 'd', personaId: 'p2', monto: 800, hasta: '2026-12-05' },
      { id: 'e', personaId: 'p1', monto: 300, hasta: '2026-12-04' },
    ]
    expect(pagadoHastaDe(pagos, '2026-12-05')).toEqual({ p1: -1, p2: 0 })
    // Del más nuevo al más viejo (el mismo día, el último registrado primero): el primero es el que se puede deshacer.
    expect(pagosDe(pagos, 'p1').map(p => p.id)).toEqual(['e', 'b', 'a', 'c'])
    // Deshacer el último vuelve al anterior; sin ninguno, al último cierre.
    expect(pagadoHastaDe(pagos.filter(p => p.id !== 'e' && p.id !== 'b'), '2026-12-05')).toEqual({ p1: -5, p2: 0 })
    expect(pagadoHastaDe([], '2026-12-05')).toEqual({})
  })

  it('de `datos` se leen solo los pagos con forma de pago, y guardarlos no toca lo demás', () => {
    expect(leerPagosEquipo(undefined)).toBeUndefined()
    const bien = { id: 'x', personaId: 'p1', monto: 10, hasta: '2026-12-05' }
    expect(leerPagosEquipo([bien, { ...bien, monto: 'diez' }, { ...bien, hasta: 'ayer' }, { personaId: 'p1', monto: 10, hasta: '2026-12-05' }, null]))
      .toEqual([bien])
    const guardado = { turnos: { grilla: 15 }, otraCosa: 1 }
    const nuevo = conCambios(guardado, { turnos: { pagosEquipo: [bien] } })
    expect(leerDatos(nuevo).turnos).toMatchObject({ grilla: 15, pagosEquipo: [bien] })
    expect(nuevo.otraCosa).toBe(1)
  })
})

describe('lo cobrado, de /reservas/resumen', () => {
  let serie = 0
  const reserva = (recursoId: string, estado: Estado, precio: number, pagado: number) =>
    ({ id: `r${++serie}`, recursoId, estado, fecha: '2026-12-02', precio, pagado }) as unknown as Reserva

  /** Lo mismo que hace la API con las reservas (reservas.service.ts, resumen). */
  function comoLaApi(reservas: Reserva[]): Resumen {
    const porRecurso = new Map<string, NonNullable<Resumen['porRecurso']>[number]>()
    for (const r of reservas) {
      const suyo = porRecurso.get(r.recursoId) ?? { recursoId: r.recursoId, minutosAbiertos: null, porEstado: {} }
      const e = suyo.porEstado[r.estado] ?? { cantidad: 0, minutos: 0, precio: 0, pagado: 0 }
      suyo.porEstado[r.estado] = { ...e, cantidad: e.cantidad + 1, precio: e.precio + r.precio, pagado: e.pagado + r.pagado }
      porRecurso.set(r.recursoId, suyo)
    }
    return { desde: '2026-12-01', hasta: '2026-12-31', porEstado: {}, ingresos: 0, cobrado: 0, porRecurso: [...porRecurso.values()] }
  }

  it('el cobrado del mes es la suma de los pagos registrados, en cualquier estado; lo facturado, lo atendido', () => {
    const reservas = [
      reserva('a', 'COMPLETADA', 12000, 12000),
      reserva('a', 'COMPLETADA', 8000.1, 2400.1),
      reserva('a', 'CONFIRMADA', 9000, 2700), // la seña de un turno que viene
      reserva('b', 'AUSENTE', 10000, 3000), // la seña de quien no vino
      reserva('b', 'CANCELADA', 7000, 2100.2),
      reserva('b', 'PENDIENTE', 5000, 0),
      reserva('b', 'COMPLETADA', 6000, 0), // atendido y todavía sin registrar el pago
    ]
    const porAgenda = cobrosDeApi(comoLaApi(reservas))
    expect(porAgenda.a).toEqual({ atendidos: 2, facturado: 20000.1, cobrado: 17100.1 })
    expect(porAgenda.b).toEqual({ atendidos: 1, facturado: 6000, cobrado: 5100.2 })
    const total = sumarCobros(porAgenda)
    const suma = reservas.reduce((s, r) => s + r.pagado, 0)
    expect(total.cobrado).toBe(Math.round(suma * 100) / 100)
    expect(total).toEqual({ atendidos: 3, facturado: 26000.1, cobrado: 22200.3 })
  })

  it('una API anterior sin lo de cada agenda avisa en vez de dar cero', () => {
    expect(() => cobrosDeApi({ desde: '', hasta: '', porEstado: {}, ingresos: 0, cobrado: 0 })).toThrow(/actualizando/)
  })
})

// QA del 06/12: una agenda que llegó sin su ficha (creada antes que el equipo) no tiene forma de
// pago guardada. No es el dueño: figura "sin definir" hasta que se cargue, y no se le liquida nada.
describe('quien todavía no tiene forma de pago', () => {
  const sin = (rolId: string): Persona => ({ ...persona('semana'), rolId, pago: null })
  it('un barbero sin pago guardado queda "sin definir", no como dueño', async () => {
    const { equipoApi } = await import('../origen/api')
    const { rubroPorKey } = await import('..')
    const recurso = { id: 'r9', nombre: 'Lucas', rol: 'Barbero', color: '#8B5CF6' }
    const { personas } = equipoApi(rubroPorKey('barberia'), [recurso as never], { r9: 'profesional' })
    const lucas = personas.find(p => p.recursoId === 'r9')!
    expect(lucas.pago).toBeNull()
    expect(sinPagoDefinido(lucas)).toBe(true)
    expect(formaCorta(lucas.pago, sinPagoDefinido(lucas))).toBe('Sin definir')
    expect(pagoTxt(lucas.pago, rubroPorKey('barberia'), sinPagoDefinido(lucas))).toMatch(/no se definió/)
  })
  it('el dueño sin pago sigue siendo el dueño', async () => {
    const { rubroPorKey } = await import('..')
    expect(sinPagoDefinido(sin('dueno'))).toBe(false)
    expect(formaCorta(null, sinPagoDefinido(sin('dueno')))).toBe('Dueño')
    expect(pagoTxt(null, rubroPorKey('barberia'))).toMatch(/dueño/)
  })
  it('con pago cargado no está "sin definir"', () => {
    expect(sinPagoDefinido(persona('mes'))).toBe(false)
  })
})
