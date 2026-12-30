import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, HOY, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { DatosDe, Registro } from '../../../datos/registros'
import Consumos, { SIN_RESERVA, cobroAMedias, cuentasDeConsumos, faltaDeCargos, pasosDeCargos, renglonDelProducto, unoPorUno, vendidoEn } from '../Consumos'
import type { PropsModulo } from '../comunes'

const reserva = (id: string, fecha: string): Reserva => ({ id, unidadId: 'u1', clienteId: 'k1', estado: 'confirmada', creada: fecha, fecha, inicio: 600, fin: 660, extras: [], total: 1000, sena: 0, senaPagada: false, saldoPagado: false })
const cargo = (id: string, reservaId: string | undefined, d: Partial<DatosDe['cargo']> = {}, fecha = '2026-11-14'): Registro<'cargo'> =>
  ({ id, tipo: 'cargo', estado: 'abierto', reservaId, fecha, version: 1, creado: `${fecha}T12:00:00Z`, datos: { concepto: 'Agua', cantidad: 2, precio: 1000, pagado: false, ...d } })

describe('las cuentas de consumos', () => {
  it('una por reserva, primero las que deben y la más nueva arriba', () => {
    const rs = [reserva('a', '2026-11-10'), reserva('b', '2026-11-12'), reserva('c', '2026-11-13')]
    const cs = cuentasDeConsumos([cargo('1', 'a'), cargo('2', 'c', { pagado: true }), cargo('3', 'b'), cargo('4', 'b', { pagado: true, precio: 500 }), cargo('5', undefined, {}, '2026-11-01'), cargo('6', 'vieja', {}, '2026-10-01')], rs)
    expect(cs.map(c => [c.id, c.total, c.falta])).toEqual([['b', 3000, 2000], ['a', 2000, 2000], [SIN_RESERVA, 2000, 2000], ['vieja', 2000, 2000], ['c', 2000, 0]])
    expect(cs[3].reserva).toBeUndefined()
  })
  it('lo vendido por día y por mes; por medio de pago, solo lo cobrado', () => {
    const l = [cargo('1', 'a', { pagado: true, metodo: 'EFECTIVO' }), cargo('2', 'a'), cargo('3', 'a', { pagado: true, metodo: 'TARJETA', precio: 5000 }, '2026-11-02'), cargo('4', 'a', { pagado: true }, '2026-10-30')]
    expect(vendidoEn(l, '2026-11-14')).toEqual({ total: 4000, sinCobrar: 2000, porMetodo: { EFECTIVO: 2000 } })
    expect(vendidoEn(l, '2026-11')).toEqual({ total: 14000, sinCobrar: 2000, porMetodo: { EFECTIVO: 2000, TARJETA: 10000 } })
    expect(vendidoEn(l, '2026-10').porMetodo).toEqual({ OTRO: 2000 })
  })
  it('el mismo producto se suma al renglón de hoy sin pagar y al mismo precio', () => {
    const p: Registro<'producto'> = { id: 'p', tipo: 'producto', estado: 'activo', version: 1, creado: '', datos: { nombre: 'Agua', precio: 1000 } }
    const de = (d: Partial<DatosDe['cargo']>, fecha?: string) => renglonDelProducto([cargo('1', 'a', { productoId: 'p', ...d }, fecha)], p, '2026-11-14')?.id
    expect(de({})).toBe('1')
    expect(de({ pagado: true })).toBeUndefined()
    expect(de({ precio: 900 })).toBeUndefined()
    expect(de({}, '2026-11-13')).toBeUndefined()
  })
})

describe('cobrar varios', () => {
  it('cobra solo los pendientes, de a uno, y avisa con el último', async () => {
    const cambiar = vi.fn(async () => null)
    const l = [cargo('1', 'a'), cargo('2', 'a', { pagado: true }), cargo('3', 'a')]
    const r = await unoPorUno(pasosDeCargos(l, 'EFECTIVO', cambiar as unknown as PropsModulo['cambiar'], 'Cobrado'))
    expect(r).toEqual({ hechos: 2, motivo: null })
    expect(cambiar.mock.calls).toEqual([[l[0], { datos: { ...l[0].datos, pagado: true, metodo: 'EFECTIVO' } }, undefined], [l[2], { datos: { ...l[2].datos, pagado: true, metodo: 'EFECTIVO' } }, 'Cobrado']])
  })
  it('si falla en el medio, corta y dice cuántos quedaron', async () => {
    const pasos = [async () => null, async () => 'Sin conexión.', vi.fn(async () => null)]
    const r = await unoPorUno(pasos)
    expect(r).toEqual({ hechos: 1, motivo: 'Sin conexión.' })
    expect(pasos[2]).not.toHaveBeenCalled()
    expect(cobroAMedias(r, 3)).toMatch(/^Quedó cobrado 1 de 3\. .*Sin conexión\. .*no se vuelve a cobrar/)
    expect(cobroAMedias({ hechos: 0, motivo: 'Sin conexión.' }, 3)).toBe('Sin conexión.')
    expect(cobroAMedias({ hechos: 3, motivo: null }, 3)).toBeNull()
  })
})

describe('la pantalla', () => {
  const nada = async () => null
  const dibujar = (rubro: string, o: Partial<PropsModulo> = {}) => renderToStaticMarkup(<Consumos negocio={negocioDeEjemplo(rubro)} reservas={reservasDeEjemplo(rubro)} clientes={CLIENTES} real={false} modulo={infoDeModulo(rubro, 'consumos')} registros={registrosDeEjemplo(rubro)}
    crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} {...o} />)
  it.each(['canchas', 'cabana', 'hostel', 'camping', 'pelotero', 'sala-reuniones'])('%s: se dibuja con su nombre y dice que va aparte', rubro => {
    const html = dibujar(rubro)
    expect(html).toContain(infoDeModulo(rubro, 'consumos').label)
    expect(html).toContain('aparte del alquiler')
    expect(html).not.toContain('role="dialog"')
  })
  it('viniendo de una reserva abre su cuenta, tenga algo o no', () => {
    const regs = registrosDeEjemplo('canchas')
    const con = regs.find(r => r.tipo === 'cargo')!.reservaId!
    const html = dibujar('canchas', { reservaInicial: con })
    expect(html).toContain('role="dialog"')
    expect(html).toMatch(/\$8\.400<.*3 × \$2\.800/)
    const sin = reservasDeEjemplo('canchas').find(r => r.fecha === HOY && r.id !== con)!.id
    expect(dibujar('canchas', { reservaInicial: sin })).toContain('Todavía no hay nada anotado.')
    expect(faltaDeCargos(regs.filter(r => r.tipo === 'cargo') as unknown as Registro<'cargo'>[])).toBe(8400)
  })
  it('sin nada cargado no se rompe', () => { expect(dibujar('canchas', { registros: [], reservas: [] })).toContain('Todavía no hay productos') })
})
