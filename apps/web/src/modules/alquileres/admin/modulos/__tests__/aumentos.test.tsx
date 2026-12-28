import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { negocioDeEjemplo, registrosDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import { cuotasDe, proximoAumento, type DatosDe, type Registro } from '../../../datos/registros'
import Aumentos, { primerMes } from '../Aumentos'
import { conAumento, conPorcentaje, historialDePrecios, leToca, leerPorcentaje, mensajeAumento, motivoDeNoAumentar, sePuedeQuitar, sinUltimoPrecio, variacion } from '../contratoCuentas'

type D = DatosDe['contrato']
const datos = (c: Partial<D> = {}): D => ({ inquilino: 'Ana', telefono: '3757 550101', inicio: '2026-09-01', diaPago: 10, precios: [{ desde: '2026-09', monto: 700000 }], cadaMeses: 4, indice: 'IPC', deposito: 0, pagos: [], ...c })
const pago = (periodo: string) => ({ id: periodo, periodo, monto: 700000, metodo: 'EFECTIVO' as const, fecha: `${periodo}-05` })
const contrato = (d: D): Registro<'contrato'> => ({ id: 'a', tipo: 'contrato', estado: 'vigente', recursoId: 'c1', datos: d, version: 1, creado: '' })

describe('proximoAumento', () => {
  it('cuenta desde el último precio y cruza el año', () => {
    expect(proximoAumento(datos())).toBe('2027-01')
    expect(proximoAumento(datos({ precios: [{ desde: '2026-12', monto: 2 }, { desde: '2026-09', monto: 1 }] }))).toBe('2027-04')
  })
  it('sin aumento pactado o sin precio, no hay', () => {
    expect(proximoAumento(datos({ cadaMeses: 0 }))).toBeNull()
    expect(proximoAumento(datos({ precios: [] }))).toBeNull()
  })
  it('no le toca si el contrato termina antes', () => {
    expect(leToca(contrato(datos({ fin: '2027-01-01' })))).toBeNull()
    expect(leToca(contrato(datos({ fin: '2027-01-02' })))).toBe('2027-01')
  })
})

describe('la cuenta', () => {
  it('lee el porcentaje con coma y descarta lo que no es un número', () => {
    expect(leerPorcentaje('8,14')).toBe(8.14)
    expect(leerPorcentaje(' 8.14 % ')).toBe(8.14)
    expect(leerPorcentaje('-5')).toBe(-5)
    for (const x of ['', 'IPC', '8,1,4', '1.200,5']) expect(leerPorcentaje(x)).toBeNull()
  })
  it('redondea al peso', () => {
    expect(conPorcentaje(700000, 8.14)).toBe(756980)
    expect(variacion(100, 125)).toBe(25)
    expect(variacion(0, 125)).toBe(0)
  })
})

describe('desde qué mes', () => {
  it('nunca toca un mes con algo cobrado', () => {
    const d = datos({ pagos: [pago('2026-11')] })
    expect(motivoDeNoAumentar(d, '2026-11')).toContain('Elegí desde diciembre 2026')
    expect(motivoDeNoAumentar(d, '2026-12')).toBeNull()
    const antes = cuotasDe(d, '2026-12-01', '2026-11')
    expect(cuotasDe(conAumento(d, '2026-12', 800000), '2026-12-01').slice(0, 3)).toEqual(antes)
  })
  it('aplicar dos veces el mismo no se puede', () => {
    expect(motivoDeNoAumentar(conAumento(datos(), '2026-12', 1), '2026-12')).toContain('Ya tiene un precio cargado')
    expect(motivoDeNoAumentar(conAumento(datos(), '2027-02', 1), '2026-12')).toContain('febrero 2027')
  })
  it('ni antes de empezar ni después de terminar; sin aumento pactado, sí', () => {
    expect(motivoDeNoAumentar(datos(), '2026-08')).toBeTruthy()
    expect(motivoDeNoAumentar(datos({ fin: '2026-12-01' }), '2026-12')).toBeTruthy()
    expect(motivoDeNoAumentar(datos({ cadaMeses: 0 }), '2026-12')).toBeNull()
  })
})

describe('historial', () => {
  const d = conAumento(conAumento(datos(), '2026-11', 800000), '2027-01', 900000)
  it('el más nuevo primero, sin contar el precio inicial', () => expect(historialDePrecios(d).map(x => [x.desde, x.antes, x.despues, x.ultimo])).toEqual([['2027-01', 800000, 900000, true], ['2026-11', 700000, 800000, false]]))
  it('se quita solo el último y si no se cobró con ese precio', () => {
    const [ultimo, otro] = historialDePrecios(d)
    expect(sePuedeQuitar(d, ultimo)).toBe(true)
    expect(sePuedeQuitar(d, otro)).toBe(false)
    expect(sePuedeQuitar({ ...d, pagos: [pago('2027-01')] }, ultimo)).toBe(false)
    expect(sinUltimoPrecio(d).precios.at(-1)?.desde).toBe('2026-11')
  })
})

it('el mensaje dice desde cuándo, cuánto y las expensas', () => {
  const m = mensajeAumento({ nombre: 'Benítez' }, datos({ expensas: [{ desde: '2026-10', monto: 5000 }] }), 'Depto 2', { desde: '2026-12', antes: 700000, despues: 756980 })
  expect(m).toContain('Desde diciembre 2026 el alquiler pasa de $700.000 a $756.980 por mes (+8,14 %), más $5.000 de expensas')
})

it.each(['depto-mes', 'cochera', 'oficina-mes'])('se dibuja en %s y aclara que el índice no viene solo', rubro => {
  const n = negocioDeEjemplo(rubro), nada = async () => null
  const html = renderToStaticMarkup(<Aumentos negocio={n} reservas={[]} clientes={[]} real={false} modulo={infoDeModulo(rubro, 'aumentos')} registros={registrosDeEjemplo(n.rubro)} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).toContain('no trae el índice')
  expect(html).toContain('Le tocaba en')
})

it('el primer mes que se le puede aumentar es el que sigue al último cobrado', () => {
  expect(primerMes(contrato(datos()))).toBe('2026-11')
  expect(primerMes(contrato(datos({ pagos: [pago('2026-11')] })))).toBe('2026-12')
  expect(primerMes(contrato(datos({ fin: '2026-11-01' })))).toBeUndefined()
})
