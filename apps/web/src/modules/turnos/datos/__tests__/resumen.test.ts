// Los indicadores del Resumen: los de la API y los de la agenda tienen que dar lo mismo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bloqueo, Estado, Reserva, Resumen } from '@/lib/reservasApi/tipos'
import { sumarDias } from '@/lib/reservas/fechas'
import type { Recurso } from '../index'
import { fijarReloj, restar, semanaCon, type Tramo } from '../../horario'
import { tramosDeRecurso } from '../index'
import { aEstaHora, ahoraCorto, horariosLibres, indiceDia, type TurnoAgenda } from '../agenda'
import { agendaApi } from '../origen/api'
import { cerradosPorDia } from '../origen/mapear'
import { diasDe, indicadoresDeAgenda, indicadoresDeApi, mismosTurnos, ocupacion, pedirResumenes, resumenesDeAgenda, sumar, type AgendaLocal, type Resumenes } from '../resumen'

const HOY = '2026-12-01' // martes
const MINUTOS = 11 * 60
beforeEach(() => fijarReloj({ hoy: HOY, minutos: MINUTOS }))
afterEach(() => fijarReloj(null))

let serie = 0
const reserva = (recursoId: string, fecha: string, inicioMinutos: number, estado: Estado, precio = 10000, dura = 30): Reserva => ({
  id: `res-${++serie}`, recursoId, estado, fecha, inicioMinutos, finMinutos: inicioMinutos + dura, precio, sena: 0, pagado: 0,
  clienteId: 'c1', clienteNombre: 'Ana', clienteTelefono: null, clienteEmail: null, notas: null, servicio: { nombre: 'Corte' },
}) as unknown as Reserva

/** Lo mismo que hace la API con las reservas (reservas.service.ts, resumen). */
function comoLaApi(reservas: Reserva[], abiertos: Record<string, number | null>, desde: string, hasta: string): Resumen {
  const porRecurso = new Map<string, NonNullable<Resumen['porRecurso']>[number]>(
    Object.entries(abiertos).map(([recursoId, minutosAbiertos]) => [recursoId, { recursoId, minutosAbiertos, porEstado: {} }]))
  for (const r of reservas.filter(x => x.fecha >= desde && x.fecha <= hasta)) {
    const suyo = porRecurso.get(r.recursoId) ?? { recursoId: r.recursoId, minutosAbiertos: null, porEstado: {} }
    const e = suyo.porEstado[r.estado] ?? { cantidad: 0, minutos: 0, precio: 0, pagado: 0 }
    suyo.porEstado[r.estado] = { cantidad: e.cantidad + 1, minutos: e.minutos + r.finMinutos - r.inicioMinutos, precio: e.precio + r.precio, pagado: e.pagado + r.pagado }
    porRecurso.set(r.recursoId, suyo)
  }
  return { desde, hasta, porEstado: {}, ingresos: 0, cobrado: 0, porRecurso: [...porRecurso.values()] }
}

const ESTADOS: Estado[] = ['RETENIDA', 'PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA', 'VENCIDA', 'AUSENTE']
const SEMANA = semanaCon('09:00 – 13:00 · 16:00 – 20:00', '09:00 – 13:00')
const recursos = ['a', 'b'].map(id => ({ id, atiende: [0, 1, 2, 3, 4, 5], horario: '' })) as unknown as Recurso[]
const feriado: Bloqueo = { id: 'x', modulo: 'TURNOS', recursoId: null, inicio: '2026-12-03T03:00:00.000Z', fin: '2026-12-04T03:00:00.000Z', motivo: 'Feriado' } as Bloqueo

function panel(reservas: Reserva[], bloqueos: Bloqueo[] = []): AgendaLocal {
  const agenda = agendaApi(reservas, SEMANA, HOY, MINUTOS, bloqueos)
  return {
    agendas: recursos.map(r => r.id),
    turnosDelDia: d => agenda.delDia(d, recursos, SEMANA),
    jornada: (id, d) => restar(tramosDeRecurso(recursos.find(r => r.id === id)!, SEMANA, indiceDia(d)), agenda.cerrado?.(id, d) ?? []),
  }
}

describe('los períodos', () => {
  it('la semana va de lunes a domingo, también si hoy es lunes o domingo', () => {
    const fechas = (p: Parameters<typeof diasDe>[0], hoy: string) => diasDe(p).map(d => sumarDias(hoy, d))
    expect(fechas('semana', HOY)).toEqual(['2026-11-30', '2026-12-06'])
    expect(fechas('semanaPasada', HOY)).toEqual(['2026-11-23', '2026-11-29'])
    expect(fechas('mismoDiaPasado', HOY)).toEqual(['2026-11-24', '2026-11-24'])
    for (const hoy of ['2026-11-30', '2026-12-06']) {
      fijarReloj({ hoy, minutos: 0 })
      expect(fechas('semana', hoy)).toEqual(['2026-11-30', '2026-12-06'])
    }
  })
})

describe('la API y la agenda cuentan lo mismo', () => {
  // Una reserva de cada estado por día y por agenda, con precios y duraciones distintos.
  const reservas = ['2026-11-24', '2026-11-30', HOY, '2026-12-03', '2026-12-06'].flatMap((fecha, i) =>
    ['a', 'b'].flatMap((id, j) => ESTADOS.map((estado, k) => reserva(id, fecha, 540 + k * 45, estado, 1000 * (k + 1) + i * 10 + j + 0.5, 30 + (k % 2) * 15))))

  it('en cada período, agenda por agenda, con todos los estados y un feriado en el medio', () => {
    const local = panel(reservas, [feriado])
    for (const p of ['hoy', 'mismoDiaPasado', 'semana', 'semanaPasada'] as const) {
      const [desde, hasta] = diasDe(p)
      const abiertos = { hoy: 480, mismoDiaPasado: 480, semana: 4 * 480 + 240, semanaPasada: 5 * 480 + 240 }[p]
      const api = indicadoresDeApi(comoLaApi(reservas, { a: abiertos, b: abiertos }, sumarDias(HOY, desde), sumarDias(HOY, hasta)))
      expect(api, p).toEqual(indicadoresDeAgenda(local, [desde, hasta]))
    }
  })

  it('no cuenta lo cancelado ni lo vencido; una ausencia ocupa su lugar pero no suma plata', () => {
    const hoy = indicadoresDeAgenda(panel(reservas), [0, 0]).a
    expect(hoy).toMatchObject({ turnos: 5, ausentes: 1 })
    const soloAusente = indicadoresDeApi(comoLaApi([reserva('a', HOY, 540, 'AUSENTE', 9000, 60)], { a: 480 }, HOY, HOY)).a
    expect(soloAusente).toEqual({ turnos: 1, ausentes: 1, ingresos: 0, minutos: 60, abiertos: 480 })
  })

  it('avisa si entró, se movió o cambió algo hoy o en la semana; no si cambió solo el horario', () => {
    const local = panel(reservas)
    const iguales = resumenesDeAgenda(local)
    expect(mismosTurnos(iguales, local)).toBe(true)
    expect(mismosTurnos({ ...iguales, hoy: { ...iguales.hoy, a: { ...iguales.hoy.a, abiertos: 0 } } }, local)).toBe(true)
    for (const extra of [reserva('b', HOY, 1000, 'CONFIRMADA'), reserva('a', '2026-12-05', 600, 'PENDIENTE')]) {
      expect(mismosTurnos(iguales, panel([...reservas, extra]))).toBe(false)
    }
    // Mismo total, pero de una agenda a otra.
    const [mia, otra] = [panel([reserva('a', HOY, 600, 'CONFIRMADA')]), panel([reserva('b', HOY, 600, 'CONFIRMADA')])]
    expect(mismosTurnos(resumenesDeAgenda(mia), otra)).toBe(false)
  })
})

describe('sumar y ocupación', () => {
  it('suma solo las agendas que se ven, y lo que no figura es cero', () => {
    const por = indicadoresDeApi(comoLaApi([reserva('a', HOY, 540, 'CONFIRMADA', 100), reserva('b', HOY, 540, 'CONFIRMADA', 900)], { a: 480, b: 240 }, HOY, HOY))
    expect(sumar(por, ['a'])).toEqual({ turnos: 1, ausentes: 0, ingresos: 100, minutos: 30, abiertos: 480 })
    expect(sumar(por, ['a', 'b', 'nueva'])).toMatchObject({ turnos: 2, ingresos: 1000, abiertos: 720 })
    expect(sumar(por, [])).toMatchObject({ turnos: 0, abiertos: 0 })
  })

  it('los centavos no dejan restos, se cuente por donde se cuente', () => {
    const conCentavos = ['CONFIRMADA', 'PENDIENTE', 'COMPLETADA'].map((e, k) => reserva('a', HOY, 540 + k * 30, e as Estado, [0.1, 0.2, 0.3][k]))
    const deLaAgenda = indicadoresDeAgenda(panel(conCentavos), [0, 0])
    const deLaApi = indicadoresDeApi(comoLaApi(conCentavos, { a: 480, b: 480 }, HOY, HOY))
    expect([deLaAgenda.a.ingresos, deLaApi.a.ingresos]).toEqual([0.6, 0.6])
    const cero = { turnos: 0, ausentes: 0, minutos: 0, abiertos: 0 }
    expect(sumar({ a: { ...cero, ingresos: 0.1 }, b: { ...cero, ingresos: 0.2 } }, ['a', 'b']).ingresos).toBe(0.3)
  })

  it('sin horario de atención es 0, y nunca pasa de 1', () => {
    const base = { turnos: 1, ausentes: 0, ingresos: 0 }
    expect(ocupacion({ ...base, minutos: 120, abiertos: 480 })).toBe(0.25)
    expect(ocupacion({ ...base, minutos: 60, abiertos: 0 })).toBe(0)
    expect(ocupacion({ ...base, minutos: 600, abiertos: 480 })).toBe(1)
  })
})

describe('pedirlos a la API', () => {
  it('pide los cuatro períodos, y si uno falla no muestra la mitad', async () => {
    const pedir = vi.fn(async () => ({}))
    expect(Object.keys(await pedirResumenes(pedir) as Resumenes).sort()).toEqual(['hoy', 'mismoDiaPasado', 'semana', 'semanaPasada'])
    expect(pedir.mock.calls).toEqual([[0, 0], [-7, -7], [-1, 5], [-8, -2]])
    pedir.mockRejectedValueOnce(new Error('Sin conexión'))
    await expect(pedirResumenes(pedir)).rejects.toThrow('Sin conexión')
  })

  it('una API anterior, sin lo de cada agenda, es un error que se entiende: no ceros', () => {
    expect(() => indicadoresDeApi({ desde: HOY, hasta: HOY, porEstado: { CONFIRMADA: 3 }, ingresos: 1, cobrado: 0 })).toThrow(/se están actualizando/)
  })
})

describe('feriados, vacaciones y bloqueos', () => {
  const PARTIDO: Tramo[] = [[540, 780], [960, 1200]]

  it('restar saca lo bloqueado sin tocar lo demás', () => {
    expect(restar(PARTIDO, [])).toEqual(PARTIDO)
    expect(restar(PARTIDO, [[0, 1440]])).toEqual([])
    expect(restar(PARTIDO, [[600, 660], [700, 1000]])).toEqual([[540, 600], [660, 700], [1000, 1200]])
    expect(restar(PARTIDO, [[780, 960]])).toEqual(PARTIDO)
  })

  it('cada bloqueo cae en su día de Argentina y en su agenda', () => {
    const deA = { ...feriado, recursoId: 'a', inicio: '2026-12-02T13:00:00.000Z', fin: '2026-12-02T14:00:00.000Z' }
    const vacaciones = { ...feriado, inicio: '2026-12-10T03:00:00.000Z', fin: '2026-12-13T03:00:00.000Z' }
    const cerrado = cerradosPorDia([feriado, deA, vacaciones], HOY)
    expect(cerrado('a', 0)).toEqual([])
    expect(cerrado('a', 1)).toEqual([[600, 660]])
    expect(cerrado('b', 1)).toEqual([])
    expect(cerrado('b', 2)).toEqual([[0, 1440]])
    expect([8, 9, 10, 11, 12].map(d => cerrado('a', d).length)).toEqual([0, 1, 1, 1, 0])
  })

  it('en un feriado no se ofrece ningún horario', () => {
    const { jornada } = panel([], [feriado])
    expect(horariosLibres([], jornada('a', 2), 'a', 30, 2)).toEqual([])
    expect(horariosLibres([], jornada('a', 1), 'a', 30, 1).length).toBeGreaterThan(0)
  })
})

describe('la hora del panel', () => {
  const turno = (estado: TurnoAgenda['estado']) => ({ id: 't', inicio: 600, duracion: 30, estado }) as TurnoAgenda

  it('"En curso" empieza y termina con la hora, y no pisa los demás estados', () => {
    expect([599, 600, 629, 630].map(m => aEstaHora(turno('confirmado'), m).estado)).toEqual(['confirmado', 'en-curso', 'en-curso', 'confirmado'])
    expect(aEstaHora(turno('en-curso'), 700).estado).toBe('confirmado')
    for (const e of ['pendiente', 'completado', 'ausente', 'cancelado'] as const) expect(aEstaHora(turno(e), 610).estado).toBe(e)
  })

  it('el encabezado muestra el día y la hora de verdad; en la demo, los de siempre', () => {
    expect(ahoraCorto()).toBe('Mar 1 dic · 11:00')
    fijarReloj(null)
    expect(ahoraCorto()).toBe('Sáb 26 sep · 10:40')
  })
})
