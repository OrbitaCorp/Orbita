import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, NEGOCIOS_DEMO, type IngresoExterno, type NegocioAlquiler, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { Registro } from '../../../datos/registros'
import Gastos, { CATEGORIAS, categoriasDe, nivel, resumenDelMes } from '../Gastos'

const r = (id: string, unidadId: string, entrada: string, pagado: number, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId, clienteId: 'k1', estado: 'confirmada', creada: '2026-10-01', entrada, salida: '2026-12-30', extras: [], total: 100000, sena: 0, senaPagada: false, saldoPagado: false, pagado, ...c })
const g = (id: string, fecha: string, monto: number, categoria: string, recursoId?: string) => ({ id, tipo: 'gasto', estado: 'activo', recursoId, fecha, datos: { concepto: id, categoria, monto }, version: 1, creado: '' }) as unknown as Registro
const externo = (c: Partial<IngresoExterno>): IngresoExterno => ({ id: 'x', unidadId: 'c2', canal: 'airbnb', codigo: 'H', entrada: '2026-11-06', salida: '2026-11-09', noches: 3, neto: 5000, bruto: 5000, comision: 0, moneda: 'ARS', ...c })
const negocio: NegocioAlquiler = { ...NEGOCIOS_DEMO.estadia, ingresosExternos: [externo({}), externo({ neto: 90, moneda: 'USD' }), externo({ neto: -700 }), externo({ entrada: '2026-10-31' })] }

describe('resumenDelMes', () => {
  const reservas = [r('1', 'c1', '2026-11-03', 40000), r('2', 'c1', '2026-12-01', 9999), r('3', 'c1', '2026-11-05', 8000, { estado: 'cancelada' }), r('4', 'c2', '2026-11-30', 0), r('5', 'borrada', '2026-11-10', 1000)]
  const registros = [g('Luz', '2026-11-02', 10000, 'Servicios', 'c1'), g('Contador', '2026-11-30', 7000, 'Impuestos'), g('Agua', '2026-11-09', 3000, 'Servicios', 'c2'), g('Viejo', '2026-10-31', 500, 'Servicios', 'c1')]
  const m = resumenDelMes(negocio, reservas, registros, '2026-11')
  it('suma lo cobrado de las reservas del mes y lo de Airbnb en pesos, sin canceladas ni devoluciones', () => {
    expect(m.ingresos).toBe(40000 + 5000 + 1000)
    expect(m.otrasMonedas).toEqual([{ moneda: 'USD', monto: 90 }])
  })
  it('una cabaña alquilada por mes también suma lo que pagó ese mes; el frasco no baja de vacío', () => {
    const c = { id: 'c', tipo: 'contrato', estado: 'vigente', recursoId: 'c3', version: 1, creado: '', datos: { pagos: [{ id: 'a', periodo: '2026-11', monto: 520000, metodo: 'EFECTIVO', fecha: '2026-11-10' }, { id: 'b', periodo: '2026-10', monto: 1, metodo: 'EFECTIVO', fecha: '2026-10-10' }] } } as unknown as Registro
    expect(resumenDelMes(negocio, [], [c], '2026-11').filas.find(x => x.id === 'c3')?.ingresos).toBe(520000)
    expect([nivel(100, 80), nivel(100, -5), nivel(0, 0)]).toEqual([0.8, 0, 0])
  })
  it('resta los gastos de cada unidad, y las filas suman el total', () => {
    const f = Object.fromEntries(m.filas.map(x => [x.id, [x.ingresos, x.gastos, x.queda]]))
    expect(f).toEqual({ c1: [40000, 10000, 30000], c2: [5000, 3000, 2000], c3: [0, 0, 0], '': [0, 7000, -7000], otras: [1000, 0, 1000] })
    expect(m.filas.reduce((s, x) => s + x.queda, 0)).toBe(m.queda)
    expect(m.queda).toBe(26000)
  })
  it('agrupa por categoría, de mayor a menor, y lista lo más nuevo primero', () => {
    expect(m.categorias).toEqual([{ nombre: 'Servicios', monto: 13000 }, { nombre: 'Impuestos', monto: 7000 }])
    expect(m.lista.map(x => x.id)).toEqual(['Contador', 'Agua', 'Luz'])
  })
  it('en los rubros por mes cuenta los pagos de los contratos por su fecha', () => {
    const n = negocioDeEjemplo('depto-mes')
    const nov = resumenDelMes(n, [], registrosDeEjemplo('depto-mes'), '2026-11')
    // El depto 1 pagó noviembre; el 2 lo debe.
    expect(nov.filas.map(x => [x.id, x.ingresos, x.gastos])).toEqual([['c1', 480000, 45000], ['c2', 0, 0], ['c3', 0, 0]])
  })
})

it('suma las categorías propias a las sugeridas', () => {
  expect(categoriasDe([g('a', '2026-11-01', 1, 'Pileta'), g('b', '2026-11-01', 1, 'Limpieza')])).toEqual([...CATEGORIAS, 'Pileta'])
})

it('la pantalla dice con qué hace la cuenta y muestra lo negativo con su signo', () => {
  const nada = async () => null
  const html = renderToStaticMarkup(<Gastos negocio={{ ...negocio, ingresosExternos: [] }} reservas={[]} clientes={CLIENTES} real modulo={infoDeModulo('cabana', 'gastos')} registros={[g('Luz', '2026-11-02', 10000, 'Servicios', 'c1')]} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).toContain('Cómo se hace la cuenta')
  expect(html).toContain('−$10.000')
  expect(html).toContain('Noviembre 2026')
})
