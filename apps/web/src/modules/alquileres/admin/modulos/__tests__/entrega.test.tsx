// Entrega y devolución: qué hay que hacer con cada reserva y cuánto se devuelve.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { DatosDe, EstadoDe, Registro } from '../../../datos/registros'
import type { Reserva } from '../../../datos'
import Entrega, { aDevolver, conControl, filasDeEntrega, grupoDe, mensajeDevolucion, motivoDelControl, motivoDelInventario } from '../Entrega'
import { HOY, props } from './hojaPrueba'

const r = (id: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'c1', clienteId: 'k1', estado: 'confirmada', creada: '2026-10-01', entrada, salida, extras: [], total: 100, sena: 0, senaPagada: false, saldoPagado: true, ...c })
const datos: DatosDe['entrega'] = { deposito: 50000, metodo: 'EFECTIVO', recibidoEl: HOY, faltantes: [], descuento: 0 }
const e = (reservaId: string, estado: EstadoDe<'entrega'>, d: Partial<DatosDe['entrega']> = {}): Registro<'entrega'> => ({ id: `e-${reservaId}`, tipo: 'entrega', estado, reservaId, version: 1, creado: '', datos: { ...datos, ...d } })

describe('en qué está cada una', () => {
  const hoy = r('a', HOY, '2026-11-16'), sale = r('b', '2026-11-10', HOY), vieja = r('c', '2026-11-01', '2026-11-05'), futura = r('d', '2026-12-01', '2026-12-05')
  it('según el día y lo anotado', () => {
    expect(grupoDe(hoy, undefined, HOY)).toBe('entregar')
    expect(grupoDe(hoy, e('a', 'entregado'), HOY)).toBe('uso')
    expect(grupoDe(sale, e('b', 'entregado'), HOY)).toBe('recibir')
    expect(grupoDe(vieja, e('c', 'entregado'), HOY)).toBe('recibir')
    expect(grupoDe(vieja, undefined, HOY)).toBeNull()
    expect(grupoDe(futura, e('d', 'pendiente'), HOY)).toBe('proximas')
    expect(grupoDe(vieja, e('c', 'cerrado'), HOY)).toBe('cerradas')
    expect(grupoDe({ ...hoy, entrada: undefined, salida: undefined, fecha: HOY }, e('a', 'entregado'), HOY)).toBe('recibir')
  })
  it('un depósito recibido no se pierde de vista aunque se cancele o la reserva no esté', () => {
    expect(grupoDe({ ...futura, estado: 'cancelada' }, e('d', 'pendiente'), HOY)).toBe('recibir')
    expect(grupoDe(undefined, e('x', 'entregado'), HOY)).toBe('recibir')
    expect(grupoDe({ ...futura, estado: 'cancelada' }, undefined, HOY)).toBeNull()
  })
  it('lo de hoy va primero', () => {
    expect(filasDeEntrega([futura, hoy, sale, vieja], [e('b', 'entregado'), e('c', 'cerrado')], HOY).map(f => f.r?.id)).toEqual(['b', 'a', 'd', 'c'])
  })
})

describe('la devolución', () => {
  it('nunca más de lo recibido ni menos de cero', () => {
    expect([aDevolver(100, 30), aDevolver(100, 0), aDevolver(100, 500), aDevolver(100, -50), aDevolver(0, 0)]).toEqual([70, 100, 0, 100, 0])
  })
  it('un descuento pide motivo y no pasa del depósito', () => {
    expect(motivoDelControl({ deposito: 100, descuento: 0 })).toBeNull()
    expect(motivoDelControl({ deposito: 100, descuento: 10, motivo: ' ' })).toMatch('por qué')
    expect(motivoDelControl({ deposito: 100, descuento: 101, motivo: 'x' })).toMatch('más que el depósito')
  })
  it('al cerrar queda el día en que se devolvió, salvo que no haya nada para devolver', () => {
    const control = { faltantes: [{ nombre: ' Copas ', cantidad: 3 }, { nombre: '', cantidad: 1 }, { nombre: 'Platos', cantidad: 0 }], descuento: 9000, motivo: ' Copas rotas ' }
    expect(conControl(datos, control, HOY)).toEqual({ ...datos, faltantes: [{ nombre: 'Copas', cantidad: 3 }], descuento: 9000, motivo: 'Copas rotas', devueltoEl: HOY })
    expect(conControl(datos, control)).not.toHaveProperty('devueltoEl')
    expect(conControl(datos, { ...control, descuento: 50000 }, HOY)).not.toHaveProperty('devueltoEl')
  })
  it('el mensaje cuenta qué se descontó y cuánto vuelve', () => {
    const p = props('quincho', 'entrega')
    const t = mensajeDevolucion(p.negocio, { ...datos, faltantes: [{ nombre: 'Copas', cantidad: 3 }], descuento: 9000, motivo: 'Copas rotas.' }, 'Ana Ruiz')
    expect(t).toContain('3 Copas')
    expect(t).toContain('$9.000: Copas rotas. Te devolvemos $41.000.')
  })
})

describe('la pantalla', () => {
  it('no acepta dos renglones iguales en el inventario', () => {
    expect(motivoDelInventario([{ id: '1', nombre: 'Platos', cantidad: 1 }, { id: '2', nombre: ' platos ', cantidad: 2 }])).toMatch('dos veces')
    expect(motivoDelInventario([{ id: '1', nombre: 'Platos', cantidad: 1 }, { id: '2', nombre: '', cantidad: 2 }])).toBeNull()
  })
  it('se dibuja en los subrubros que la tienen y dice que el depósito no es un ingreso', () => {
    for (const rubro of ['quincho', 'casa', 'quinta', 'depto', 'cabana', 'salon-cumples', 'salon-eventos']) {
      const html = renderToStaticMarkup(<Entrega {...props(rubro, 'entrega')} />)
      expect(html, rubro).toContain('no es un ingreso')
      expect(html, rubro).toContain('Para hoy')
    }
  })
})
