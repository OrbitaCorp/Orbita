import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY, NEGOCIOS_DEMO, type Reserva } from '../../../datos'
import { infoDeModulo } from '../../../datos/modulos'
import type { DatosDe, Registro } from '../../../datos/registros'
import Huespedes, { buscarFilas, csvDe, motivoDeHuesped, planillaDe, porMomento } from '../Huespedes'

const dia = (n: number) => sumarDias(HOY, n)
const negocio = NEGOCIOS_DEMO.estadia
const r = (id: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({ id, codigo: id.toUpperCase(), unidadId: 'c1', clienteId: 'k1', estado: 'confirmada', creada: HOY, entrada, salida, huespedes: 2, extras: [], total: 1, sena: 0, senaPagada: false, saldoPagado: false, ...c })
const h = (id: string, reservaId: string | undefined, c: Partial<DatosDe['huesped']> = {}) => ({ id, tipo: 'huesped', estado: 'activo', reservaId, datos: { nombre: 'José Núñez', documento: '30.111.222', nacionalidad: 'Argentina', ...c }, version: 1, creado: '' }) as unknown as Registro

const reservas = [r('lejos', dia(20), dia(22)), r('esta', dia(-2), dia(1)), r('hoy', HOY, dia(2)), r('pronto', dia(3), dia(5)), r('fue', dia(-9), dia(-5)), r('cancel', dia(1), dia(3), { estado: 'cancelada' })]
const registros = [h('1', 'hoy'), h('2', 'fue'), h('3', 'cancel'), h('4', 'noexiste')]

describe('porMomento', () => {
  const m = porMomento(reservas, registros, HOY)
  it('separa las llegadas cercanas, los que están, lo lejano y los que se fueron', () => {
    expect([m.llegan, m.estan, m.adelante, m.fueron].map(x => x.map(f => f.r.id))).toEqual([['hoy', 'pronto'], ['esta'], ['lejos'], ['fue']])
    expect(m.llegan.map(f => f.huespedes.length)).toEqual([1, 0])
  })
  it('no deja escondidos los datos de una cancelada o de una reserva que ya no está', () => {
    expect(m.sueltos.map(x => x.id)).toEqual(['3', '4'])
  })
  it('busca sin tildes y el documento sin puntos', () => {
    const ids = (q: string) => buscarFilas(m.llegan, q, negocio, CLIENTES).map(f => f.r.id)
    expect(ids('jose nunez')).toEqual(['hoy'])
    expect(ids('30111222')).toEqual(['hoy'])
    expect(ids('PRONTO')).toEqual(['pronto'])
    expect(ids('.')).toEqual(['hoy'])
    expect(ids('zzz')).toEqual([])
  })
})

describe('la planilla', () => {
  it('lleva una fila por persona', () => {
    expect(planillaDe(porMomento(reservas, [h('1', 'hoy', { nacimiento: '1990-03-05', vehiculo: 'AB 123 CD' })], HOY).llegan, negocio)).toEqual([['Cabaña Arrayán', '14/11/2026', '16/11/2026', 'José Núñez', '30.111.222', 'Argentina', '05/03/1990', '', 'AB 123 CD', 'HOY']])
  })
  it('el CSV no deja pasar fórmulas ni rompe con comillas, punto y coma o renglones', () => {
    const csv = csvDe([['=HYPERLINK("x")', '+1', '-1', '@a', ' =1', 'di "hola"; chau\nsí', '\t=1', 'normal', '', '1-2']])
    const [, ...resto] = csv.split('\r\n')
    expect(resto.join('\r\n')).toBe(`"'=HYPERLINK(""x"")";"'+1";"'-1";"'@a";"' =1";"di ""hola""; chau\nsí";"'\t=1";"normal";"";"1-2"`)
    expect(csv.startsWith('\uFEFF"Unidad"')).toBe(true)
  })
})

it('pide lo mínimo y una fecha posible', () => {
  const d = { nombre: 'A', documento: '1', nacionalidad: 'Argentina' }
  expect(motivoDeHuesped(d, HOY)).toBeNull()
  expect(motivoDeHuesped({ ...d, documento: '' }, HOY)).toMatch('documento')
  expect(motivoDeHuesped({ ...d, nacimiento: dia(1) }, HOY)).toMatch('nacimiento')
})

it('la pantalla dice cuántos hay de cuántos vienen, y para qué se guardan', () => {
  const nada = async () => null
  const html = renderToStaticMarkup(<Huespedes negocio={negocio} reservas={reservas} clientes={CLIENTES} real modulo={infoDeModulo('camping', 'huespedes')} registros={registros} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).toContain('Registro de acampantes')
  expect(html).toContain('1 de 2')
  expect(html).toContain('datos personales')
  expect(html).toContain('No son reservas tuyas'.toLowerCase())
})
