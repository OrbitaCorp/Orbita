// Lo que el panel suma para arreglar un turno, un cobro, un horario o los precios.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fijarReloj } from '@/modules/turnos/horario'
import { horariosLibres, loHace, sinTapados, type TurnoAgenda } from '../../datos/agenda'
import { sinPagosHasta, type Persona } from '../../datos/equipo'
import { faltaCobrar, leerMonto, pagoDelTurno } from '../CobrosTurno'
import { precioAjustado } from '../CambiarPrecios'
import { cuandoCierra, errorCierre } from '../CerrarRato'

beforeEach(() => fijarReloj({ hoy: '2026-12-29', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))
const t = (p: Partial<TurnoAgenda>): TurnoAgenda => ({ id: 't', recursoId: 'r1', clienteId: 'c', servicio: 'Corte', inicio: 600, duracion: 30, precio: 10000, estado: 'confirmado', dia: 0, ...p }) as unknown as TurnoAgenda

describe('cobrar un turno', () => {
  it('lo que falta y cómo se lee', () => {
    expect(faltaCobrar(t({ pagado: 3000 }))).toBe(7000)
    expect(faltaCobrar(t({ pagado: 12000 }))).toBe(0)
    expect(faltaCobrar(t({ estado: 'ausente' }))).toBe(0)
    expect(pagoDelTurno(t({}))).toBe('Sin cobrar')
    expect(pagoDelTurno(t({ pagado: 3000 }))).toMatch(/^Pagó .*3\.000 de .*10\.000$/)
    expect(pagoDelTurno(t({ pagado: 10000 }))).toMatch(/^Pagado: /)
    expect(pagoDelTurno(t({ precio: 0 }))).toBe('')
  })
  it('entiende la plata como se escribe acá', () => {
    expect(['12500', '12.500', '1.250.000', '12500,50', ' 900 '].map(leerMonto)).toEqual([12500, 12500, 1250000, 12500.5, 900])
    expect(['', '0', '-5', 'mil'].map(leerMonto)).toEqual([null, null, null, null])
  })
})

describe('los horarios', () => {
  const jornada: [number, number][] = [[540, 780]]
  it('uno que no vino deja libre su lugar, y sin turno se ofrece lo que ya pasó', () => {
    const lista = [t({ id: 'a', inicio: 600, estado: 'ausente' }), t({ id: 'b', inicio: 540, estado: 'completado' })]
    expect(horariosLibres(lista, jornada, 'r1', 30, 0)).toEqual([660, 690, 720, 750])
    expect(horariosLibres(lista, jornada, 'r1', 30, 0, undefined, true)).toEqual([570, 600, 630, 660])
    expect(horariosLibres([], jornada, 'r1', 30, -2)).toEqual([])
    expect(horariosLibres([], jornada, 'r1', 30, -2, undefined, true)).toHaveLength(8)
    expect(horariosLibres([], jornada, 'r1', 30, 1, undefined, true)).toEqual([])
  })
  it('una ausencia no tapa al turno que tomó su lugar', () => {
    const ausente = t({ id: 'a', estado: 'ausente' })
    expect(sinTapados([ausente])).toHaveLength(1)
    expect(sinTapados([ausente, t({ id: 'b' })]).map(x => x.id)).toEqual(['b'])
    expect(sinTapados([ausente, t({ id: 'b', recursoId: 'r2' })])).toHaveLength(2)
  })
  it('qué se puede cerrar y cómo se lee', () => {
    expect(errorCierre({ dia: 0, diaFin: 0, rato: [720, 840] })).toBeNull()
    expect(errorCierre({ dia: -1, diaFin: 0, rato: null })).toMatch(/de hoy/)
    expect(errorCierre({ dia: 2, diaFin: 1, rato: null })).toMatch(/anterior/)
    expect(errorCierre({ dia: 0, diaFin: 0, rato: [840, 840] })).toMatch(/después/)
    expect(errorCierre({ dia: 0, diaFin: 60, rato: [720, 840] })).toMatch(/un mes/)
    expect(cuandoCierra({ dia: 0, diaFin: 0, inicio: 720, fin: 840 })).toBe('29/12, de 12:00 a 14:00')
    expect(cuandoCierra({ dia: 0, diaFin: 2, inicio: 0, fin: 1440 })).toBe('29/12 al 31/12')
  })
})

describe('los servicios', () => {
  it('quién lo hace: sin nadie marcado, todos', () => {
    expect(loHace({}, 'r1')).toBe(true)
    expect(loHace({ recursoIds: [] }, 'r1')).toBe(true)
    expect(loHace({ recursoIds: ['r2'] }, 'r1')).toBe(false)
  })
  it('el precio con porcentaje queda redondeado', () => {
    expect([precioAjustado(12000, 10), precioAjustado(12345, 15), precioAjustado(850, 10), precioAjustado(10000, -10), precioAjustado(5000, 0)]).toEqual([13200, 14200, 940, 9000, 5000])
  })
})

describe('a quien nunca se le registró un pago', () => {
  const p = (extra: Partial<Persona> = {}) => ({ id: 'p', nombre: 'Leo', rolId: 'x', email: '', telefono: '', color: '', recursoId: 'r1', pago: null, ...extra }) as Persona
  const el = (dia: number) => (d: number) => (d === dia ? [t({ estado: 'completado', dia })] : [])
  it('se le debe desde su primer turno atendido o desde que se lo sumó', () => {
    expect(sinPagosHasta(p(), el(-20))).toBe(-21)
    expect(sinPagosHasta(p({ desde: '2026-12-19' }), () => [])).toBe(-11)
    expect(sinPagosHasta(p({ desde: '2026-12-19' }), el(-20))).toBe(-21)
    expect(sinPagosHasta(p({ desde: '2026-12-19' }), el(-3))).toBe(-11)
  })
})
