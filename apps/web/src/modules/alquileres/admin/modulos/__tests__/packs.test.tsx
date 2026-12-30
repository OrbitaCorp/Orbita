import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, type Cliente, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { DatosDe, Registro } from '../../../datos/registros'
import Packs, { esDeLaPersona, estadoDePack, leerHoras, motivoDeNoUsar, quedanDe, reservasParaUsar, sueltasDesde, unidadesDePack, usadasDe } from '../Packs'

const HOY = '2026-11-14'
const pack = (d: Partial<DatosDe['pack']> = {}, id = 'p'): Registro<'pack'> => ({ id, tipo: 'pack', estado: 'activo', version: 1, creado: '', datos: { clienteNombre: 'Camila López', telefono: '3757 55-1105', nombre: '10 horas', horas: 10, precio: 1000, pagado: true, usos: [], ...d } })
const uso = (horas: number, reservaId?: string) => ({ id: `u${horas}${reservaId}`, fecha: HOY, horas, reservaId })
const r = (id: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'u1', clienteId: 'cami', estado: 'confirmada', creada: HOY, fecha: HOY, inicio: 600, fin: 690, extras: [], total: 1000, sena: 0, senaPagada: false, saldoPagado: false, ...c })
const clientes: Cliente[] = [{ id: 'cami', nombre: 'camila lopez', telefono: '' }, { id: 'otro', nombre: 'Otro', telefono: '3757 55-9999' }]
const h = unidadesDePack('cowork')

describe('lo que queda', () => {
  it('sale de restar los usos, sin arrastrar decimales ni quedar en negativo', () => {
    expect(usadasDe({ usos: [uso(0.1), uso(0.2)] })).toBe(0.3)
    expect(quedanDe({ horas: 10, usos: [uso(1.5), uso(6)] })).toBe(2.5)
    expect(quedanDe({ horas: 1, usos: [uso(2)] })).toBe(0)
  })
  it('el estado: al día, por vencer, vencido (el último día todavía sirve) y usado entero', () => {
    const e = (d: Partial<DatosDe['pack']>) => estadoDePack(pack(d).datos, HOY).label
    expect(e({})).toBe('Al día')
    expect(e({ vence: '2026-11-17' })).toBe('Vence en 3 días')
    expect(e({ vence: HOY })).toBe('Vence hoy')
    expect(e({ vence: '2026-11-13' })).toBe('Vencido')
    expect(e({ vence: '2026-11-13', usos: [uso(10)] })).toBe('Usado entero')
  })
})

describe('usar horas', () => {
  it('no deja pasarse, ni usar cero, ni la misma reserva dos veces aunque sea en otro pack', () => {
    const p = pack({ usos: [uso(9)] })
    const otro = pack({ usos: [uso(1, 'r1')] }, 'q')
    expect(motivoDeNoUsar(p, [p, otro], 1, h)).toBeNull()
    expect(motivoDeNoUsar(p, [p, otro], 1.5, h)).toBe('Le queda 1 hora: no alcanza para 1,5 horas.')
    expect(motivoDeNoUsar(p, [p, otro], 0, h)).toBe('Escribí cuántas horas usa.')
    expect(motivoDeNoUsar(p, [p, otro], 1, h, 'r1')).toMatch(/ya se descontó/)
    expect(motivoDeNoUsar(p, [p], 0, unidadesDePack('pelotero'))).toBe('Escribí cuántos usos usa.')
  })
  it('ofrece solo las reservas de esa persona que se pueden cubrir', () => {
    const p = pack({ usos: [uso(1, 'usada')] })
    const rs = [r('b', { inicio: 900, fin: 960 }), r('a'), r('usada'), r('paga', { saldoPagado: true }), r('cancel', { estado: 'cancelada' }), r('ajena', { clienteId: 'otro' }), r('vieja', { fecha: '2026-08-01' }), r('gratis', { total: 0, fecha: '2026-11-20' })]
    expect(reservasParaUsar(p, [p], rs, clientes, HOY).map(x => x.id)).toEqual(['a', 'b', 'gratis'])
  })
  it('es de esa persona por teléfono (con o sin prefijo) o por nombre, sin mirar acentos', () => {
    const d = pack().datos
    expect(esDeLaPersona(d, { nombre: 'Cami', telefono: '+54 9 3757 551105' })).toBe(true)
    expect(esDeLaPersona(d, clientes[0])).toBe(true)
    expect(esDeLaPersona(d, clientes[1])).toBe(false)
    expect(esDeLaPersona({ clienteNombre: '', telefono: '' }, { nombre: '', telefono: '' })).toBe(false)
    expect(esDeLaPersona(d, undefined)).toBe(false)
  })
  it('las horas se escriben con coma o con punto', () => { expect(['1,5', '1.5', ' 2 ', 'x', '-1', ''].map(leerHoras)).toEqual([1.5, 1.5, 2, 0, 0, 0]) })
})

it('lo que saldrían sueltas, solo donde se cobra por hora', () => {
  expect(sueltasDesde(negocioDeEjemplo('salas-ensayo'), 10)).toBe(110000)
  expect(sueltasDesde(negocioDeEjemplo('pelotero'), 10)).toBe(0)
})

describe('la pantalla', () => {
  const nada = async () => null
  const dibujar = (rubro: string, registros = registrosDeEjemplo(rubro)) => renderToStaticMarkup(<Packs negocio={negocioDeEjemplo(rubro)} reservas={reservasDeEjemplo(rubro)} clientes={CLIENTES} real={false} modulo={infoDeModulo(rubro, 'packs')} registros={registros}
    crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  it('cowork: lo que queda de cada uno y quién no pagó', () => {
    const html = dibujar('cowork')
    expect(html).toContain('Planes y packs')
    expect(html).toContain('Quedan 9 horas')
    expect(html).toContain('Queda 1 hora')
    expect(html).toContain('Sin pagar')
  })
  it('en un pelotero son pases y usos, no horas', () => {
    const html = dibujar('pelotero')
    expect(html).toContain('Pases')
    expect(html).toContain('Nuevo pase')
    expect(html).not.toMatch(/horas/i)
  })
})
