import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HOY, NEGOCIOS_DEMO, type Bloqueo, type NegocioAlquiler, type Reserva } from '../../../datos'
import { infoDeModulo } from '../../../datos/modulos'
import type { DatosDe, Registro } from '../../../datos/registros'
import { sumarDias } from '@/lib/reservas/fechas'
import Limpieza, { mensajeDeLimpieza, personasConocidas, porPersona, tareasEntre } from '../Limpieza'

const dia = (n: number) => sumarDias(HOY, n)
const base = NEGOCIOS_DEMO.estadia
const negocio: NegocioAlquiler = { ...base, bloqueos: [], calendariosExternos: [], propiedades: ['a', 'b', 'c'].map(id => ({ ...base.propiedades[0], id, nombre: `Cabaña ${id}`, checkIn: 15 * 60, checkOut: 10 * 60 })) }
const r = (id: string, unidadId: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId, clienteId: 'k1', estado: 'confirmada', creada: HOY, entrada, salida, extras: [], total: 1000, sena: 0, senaPagada: false, saldoPagado: false, ...c })
const ical = (unidadId: string, desde: string, hasta: string, externoTipo?: Bloqueo['externoTipo']): Bloqueo => ({ id: `${unidadId}${desde}`, unidadId, desde, hasta, motivo: 'Airbnb', origen: 'ical', ...(externoTipo ? { externoTipo } : {}) })
const g = (recursoId: string, fecha: string, datos: DatosDe['limpieza'] = {}, c: Partial<Registro<'limpieza'>> = {}) => ({ id: `g${recursoId}${fecha}`, tipo: 'limpieza', estado: 'pendiente', recursoId, fecha, datos, version: 1, creado: `${HOY}T10:00:00Z`, ...c }) as unknown as Registro

describe('tareasEntre', () => {
  it('sale de las salidas propias y de Airbnb, no de lo que el dueño cerró allá', () => {
    const t = tareasEntre({ ...negocio, bloqueos: [ical('b', dia(-2), HOY, 'RESERVADO'), ical('c', dia(-2), HOY, 'CERRADO'), { ...ical('c', dia(-2), HOY), origen: 'dueno' }] }, [r('1', 'a', dia(-3), HOY), r('x', 'c', dia(-3), HOY, { estado: 'cancelada' })], [], HOY, dia(7))
    expect(t.map(x => [x.unidadId, x.origen])).toEqual([['a', 'reserva'], ['b', 'airbnb']])
  })
  it('dice para qué hora si entra alguien ese día (de acá o de Airbnb) y si no, cuándo entra el próximo', () => {
    const t = tareasEntre({ ...negocio, bloqueos: [ical('b', HOY, dia(2))] }, [r('1', 'a', dia(-3), HOY), r('2', 'a', dia(4), dia(6)), r('3', 'b', dia(-3), HOY)], [], HOY, HOY)
    expect(t.map(x => [x.unidadId, x.para, x.proxima])).toEqual([['b', 900, undefined], ['a', undefined, dia(4)]])
  })
  it('una reserva y un bloqueo que terminan el mismo día son una sola limpieza', () => {
    expect(tareasEntre({ ...negocio, bloqueos: [ical('a', dia(-2), HOY)] }, [r('1', 'a', dia(-3), HOY)], [], HOY, HOY)).toHaveLength(1)
  })
  it('avisa si lo asignado era de una cancelada o de una que cambió, y no lo confunde con lo agregado a mano', () => {
    const reservas = [r('1', 'a', dia(-3), HOY, { estado: 'cancelada' }), r('2', 'b', dia(-3), dia(2))]
    const t = tareasEntre(negocio, reservas, [g('a', HOY, {}, { reservaId: '1' }), g('b', HOY, {}, { reservaId: '2' }), g('c', HOY)], HOY, HOY)
    expect(Object.fromEntries(t.map(x => [x.unidadId, x.origen]))).toEqual({ a: 'cancelada', b: 'movida', c: 'mano' })
    // Sin la reserva anotada también se reconoce por el día y la unidad.
    expect(tareasEntre(negocio, reservas, [g('a', HOY)], HOY, HOY)[0].origen).toBe('cancelada')
  })
  it('si otra reserva termina ese día, la asignación le sirve', () => {
    const t = tareasEntre(negocio, [r('1', 'a', dia(-3), HOY, { estado: 'cancelada' }), r('2', 'a', dia(-1), HOY)], [g('a', HOY, { quien: 'Rosa' }, { reservaId: '1' })], HOY, HOY)
    expect(t).toHaveLength(1)
    expect(t[0]).toMatchObject({ origen: 'reserva', registro: { datos: { quien: 'Rosa' } } })
  })
})

describe('el mensaje a quien limpia', () => {
  const rosa = { quien: 'Rosa Paz', telefono: '3757 55-0177', hora: 660, nota: 'Toallas' }
  const tareas = tareasEntre(negocio, [r('1', 'a', dia(-3), HOY), r('2', 'a', HOY, dia(2)), r('3', 'b', dia(-3), HOY), r('4', 'c', dia(-3), HOY)], [g('a', HOY, rosa), g('b', HOY, { quien: 'Rosa', telefono: '3757550177' }), g('c', HOY, rosa, { estado: 'lista' })], HOY, HOY)
  it('junta lo pendiente de la misma persona por su teléfono', () => {
    expect(porPersona(tareas).map(p => p.tareas.map(t => t.unidadId))).toEqual([['a', 'b']])
  })
  it('lleva unidades y horas', () => {
    const m = mensajeDeLimpieza('Rosa Paz', HOY, porPersona(tareas)[0].tareas, 'Mi negocio')
    expect(m).toContain('Hola Rosa,')
    expect(m).toContain('- Cabaña a · se desocupa a las 10:00 · te esperamos a las 11:00 · tiene que estar para las 15:00 · Toallas')
    expect(m).toContain('- Cabaña b · se desocupa a las 10:00 · ese día no entra nadie')
  })
  it('recuerda a la gente una sola vez', () => {
    expect(personasConocidas([g('a', HOY, rosa), g('b', HOY, rosa)])).toEqual([{ quien: 'Rosa Paz', telefono: '3757 55-0177' }])
  })
})

it('la pantalla no muestra a los huéspedes y ofrece quitar lo de una cancelada', () => {
  const nada = async () => null
  const html = renderToStaticMarkup(<Limpieza negocio={negocio} reservas={[r('1', 'a', dia(-3), HOY), r('2', 'b', dia(-3), HOY, { estado: 'cancelada' })]} clientes={[{ id: 'k1', nombre: 'Sofía Secreta', telefono: '1' }]} real modulo={infoDeModulo('cabana', 'limpieza')} registros={[g('b', HOY, { quien: 'Rosa', telefono: '3757550177' }, { reservaId: '2' })]} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).not.toContain('Sofía')
  expect(html).toContain('para una reserva que se canceló o cambió')
  expect(html).toContain('Quitar')
  expect(html).not.toContain('wa.me')
})
