import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, HOY, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { EstadoDe, Registro } from '../../../datos/registros'
import Equipos, { pedidosPorReserva, quedanCortas, quedanPara } from '../Equipos'

const r = (id: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'u1', clienteId: 'k1', estado: 'confirmada', creada: HOY, fecha: HOY, inicio: 1200, fin: 1320, extras: [], total: 45000, sena: 0, senaPagada: false, saldoPagado: false, pagado: 0, ...c })
const equipo = { id: 'e1', tipo: 'equipo', estado: 'activo', datos: { nombre: 'Micrófono', cantidad: 4, precio: 1500 }, version: 1, creado: '' } as Registro
const uso = (id: string, reservaId: string, cantidad: number, estado: EstadoDe<'uso'> = 'pedido') => ({ id, tipo: 'uso', estado, reservaId, datos: { equipoId: 'e1', cantidad }, version: 1, creado: '' }) as Registro
const a = r('a'), b = r('b', { unidadId: 'u2', inicio: 1260, fin: 1380 }), c = r('c', { inicio: 1320, fin: 1380 })

describe('cuántos quedan', () => {
  it('descuenta lo de otras a la misma hora y lo que esa reserva ya tiene', () => {
    const regs = [equipo, uso('1', 'a', 1), uso('2', 'b', 2)]
    expect(quedanPara(regs, [a, b, c], 'e1', a)).toBe(1)
    expect(quedanPara(regs, [a, b, c], 'e1', c)).toBe(2)
  })
  it('un roto no se ofrece, tampoco a la que lo rompió; devuelto, sí', () => {
    expect(quedanPara([equipo, uso('1', 'a', 1, 'roto')], [a, c], 'e1', c)).toBe(3)
    expect(quedanPara([equipo, uso('1', 'a', 1, 'roto')], [a, c], 'e1', a)).toBe(3)
    expect(quedanPara([equipo, uso('1', 'a', 1, 'devuelto')], [a, c], 'e1', a)).toBe(4)
  })
  it('avisa a quién no le alcanza si hay menos', () => {
    const regs = [equipo, uso('1', 'a', 2), uso('2', 'b', 2)]
    expect(quedanCortas(regs, [a, b], 'e1', 4, HOY)).toEqual([])
    expect(quedanCortas(regs, [a, b], 'e1', 3, HOY).map(x => x.id)).toEqual(['a', 'b'])
  })
})

it('los pedidos van por fecha, con la que se vino a ver primero y sin canceladas', () => {
  const vieja = r('v', { fecha: '2026-11-10' })
  const regs = [equipo, uso('1', 'a', 1), uso('2', 'v', 1), uso('3', 'x', 1), uso('4', 'b', 1, 'devuelto')]
  const todas = [a, b, c, vieja, r('x', { estado: 'cancelada' })]
  expect(pedidosPorReserva(regs, todas).map(p => p.reserva.id)).toEqual(['v', 'a'])
  expect(pedidosPorReserva(regs, todas, 'c').map(p => p.reserva.id)).toEqual(['c', 'v', 'a'])
})

describe('la pantalla', () => {
  const nada = () => Promise.resolve(null)
  const ver = (rubro: string, modulos?: Record<string, boolean>, registros = registrosDeEjemplo(rubro)) => renderToStaticMarkup(<Equipos negocio={{ ...negocioDeEjemplo(rubro), modulos }} reservas={reservasDeEjemplo(rubro)} clientes={CLIENTES} real={false} modulo={infoDeModulo(rubro, 'equipos')} registros={registros} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  it('muestra lo pedido y dice dónde se cobra según los módulos prendidos', () => {
    expect(ver('salas-ensayo')).toContain('Equipos e instrumentos')
    expect(ver('salas-ensayo')).toContain('Amplificador de bajo')
    expect(ver('salas-ensayo')).toContain('ni se cobra desde acá')
    expect(ver('estudio', { consumos: true })).toContain('cargalo en Cargos extra')
  })
  it('sin equipos invita a cargar', () => {
    expect(ver('salas-ensayo', undefined, [])).toContain('Todavía no cargaste equipos')
  })
})
