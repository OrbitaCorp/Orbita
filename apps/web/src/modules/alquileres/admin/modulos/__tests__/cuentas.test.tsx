import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, type CambioReserva, type Cliente, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { Registro } from '../../../datos/registros'
import Cuentas, { cobrarCuenta, cuantosPagos, cuentasDelMes, resumenDeCuenta, soloLoUsado } from '../Cuentas'
import type { PropsModulo } from '../comunes'

const HOY = '2026-11-14'
const clientes: Cliente[] = [{ id: 'ana', nombre: 'Ana Duarte', telefono: '3757 55-1205' }, { id: 'leo', nombre: 'Leo Vera', telefono: '' }]
const r = (id: string, fecha: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'u1', clienteId: 'ana', estado: 'confirmada', creada: fecha, fecha, inicio: 540, fin: 630, extras: [], total: 10000, sena: 0, senaPagada: false, saldoPagado: false, pagado: 0, ...c })
const reg = (tipo: 'cargo' | 'pack', datos: unknown, reservaId?: string) => ({ id: `g${reservaId}${tipo}`, tipo, estado: tipo === 'cargo' ? 'abierto' : 'activo', reservaId, version: 1, creado: '2026-11-01T00:00:00Z', datos }) as unknown as Registro
const agua = (reservaId: string, pagado = false) => reg('cargo', { concepto: 'Agua', cantidad: 2, precio: 500, pagado }, reservaId)

const reservas = [r('2', '2026-11-20', { total: 20000, pagado: 5000 }), r('1', '2026-11-03', { pagado: 10000 }), r('3', '2026-11-10'), r('x', '2026-11-11', { estado: 'cancelada' }), r('oct', '2026-10-31'), r('leo1', '2026-11-05', { clienteId: 'leo', pagado: 10000 })]
const registros = [agua('1'), agua('2', true), agua('oct'), agua('x'), reg('pack', { clienteNombre: 'Ana Duarte', telefono: '', nombre: '10', horas: 10, precio: 1, pagado: true, usos: [{ id: 'h', fecha: '2026-11-10', horas: 1.5, reservaId: '3' }] })]
const [ana, leo] = cuentasDelMes(reservas, registros, clientes, '2026-11-01', HOY, 640)

describe('la cuenta del mes', () => {
  it('suma las reservas del mes y sus consumos; ni canceladas ni otros meses', () => {
    expect(ana.lineas.map(l => l.reserva.id)).toEqual(['1', '3', '2'])
    expect(ana).toMatchObject({ horas: 4.5, horasUsadas: 3, total: 32000, pagado: 16000, debe: 16000 })
    expect(ana.total).toBe(ana.pagado + ana.debe)
    expect(leo).toMatchObject({ nombre: 'Leo Vera', debe: 0, total: 10000 })
  })
  it('la que cubre un pack no suma deuda; si había pagado algo, cuenta solo eso', () => {
    expect(ana.lineas[1]).toMatchObject({ conPack: true, debe: 0, total: 0 })
    const [c] = cuentasDelMes([r('3', '2026-11-10', { pagado: 4000 })], registros, clientes, '2026-11-01', HOY, 0)
    expect(c).toMatchObject({ total: 4000, pagado: 4000, debe: 0 })
  })
  it('el resumen dice lo mismo que la pantalla', () => {
    const t = resumenDeCuenta(ana, '2026-11-01', negocioDeEjemplo('boxes'))
    expect(t).toContain('Hola Ana, este es tu resumen de noviembre 2026 en Consultorios del Centro')
    expect(t).toContain('Box 1: con pack')
    expect(t).toContain('2 × Agua: $1.000')
    expect(t).toContain('Horas: 4,5 horas\nTotal: $32.000\nPagado: $16.000\nFalta pagar: $16.000\nAlias para transferir:')
    expect(resumenDeCuenta(leo, '2026-11-01', negocioDeEjemplo('boxes'))).toContain('Está todo pago')
  })
})

describe('cobrar todo', () => {
  it('paga cada reserva por lo que le falta y después los consumos, sin tocar la del pack', async () => {
    const orden: string[] = []
    const enReserva = vi.fn(async (id: string, c: CambioReserva) => { orden.push(`${id}:${c.pago?.monto}`); return null })
    const enRegistro = vi.fn(async (x: Registro<'cargo'>) => { orden.push(`cargo:${x.reservaId}`); return null })
    expect(cuantosPagos(ana)).toBe(2)
    expect(await cobrarCuenta(ana, 'TRANSFERENCIA', enReserva, enRegistro as unknown as PropsModulo['cambiar'])).toBeNull()
    expect(orden).toEqual(['2:15000', 'cargo:1'])
    expect(enReserva.mock.calls[0][1]).toMatchObject({ pagado: 20000, saldoPagado: true, pagoMetodo: 'TRANSFERENCIA' })
  })
  it('si el consumo falla, dice que la reserva ya quedó cobrada', async () => {
    const m = await cobrarCuenta(ana, 'EFECTIVO', async () => null, (async () => 'Sin conexión.') as unknown as PropsModulo['cambiar'])
    expect(m).toMatch(/Quedó cobrado 1 de 2.*Sin conexión/)
  })
})

it.each(['boxes', 'cowork', 'canchas'])('%s: la pantalla se dibuja', rubro => {
  const nada = async () => null
  const html = renderToStaticMarkup(<Cuentas negocio={negocioDeEjemplo(rubro)} reservas={reservasDeEjemplo(rubro)} clientes={CLIENTES} real={false} modulo={infoDeModulo(rubro, 'cuentas')} registros={registrosDeEjemplo(rubro)}
    crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).toContain('Noviembre 2026')
  expect(html).toContain('Cobrar todo')
})

it('se puede cobrar solo lo ya usado: sin los turnos que no fueron ni sus consumos', () => {
  const usado = soloLoUsado(ana)
  expect(usado.lineas.map(l => l.reserva.id)).toEqual(['1', '3'])
  expect(usado.cargos.map(x => x.reservaId)).toEqual(['1'])
  expect(usado.debe).toBe(1000)
})
