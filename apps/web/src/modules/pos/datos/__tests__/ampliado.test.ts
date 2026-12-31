// Las cuentas de lo que se agregó a la base: cupones, devolver una parte, la planilla de productos, los roles y las sucursales.
import { describe, expect, it } from 'vitest'
import { TAREAS, permisosCon, queHace } from '../tareas'
import { codigoDeCupon, descuentoDelCupon, estadoDeCupon, porQueNoVale, type Cupon } from '../cupones'
import { fiadoSinDevolver, importeDeVuelta, sinDevolver, type RenglonDeVenta } from '../devolucion'
import { armarExcel, leerFilas } from '../excel'
import { claveDeCaja } from '../motor'
import { comoCosto, hojaDeProductos, leerPlanilla, revisar, traeUnSoloPrecio } from '../planilla'
import { VACIO, agregar, totales } from '../ticket'
import type { Venta } from '../tipos'
import { producto } from './base'

const cupon = (cambio: Partial<Cupon> = {}): Cupon => ({ id: 'c', codigo: 'VUELVO', porcentaje: 10, monto: null, minimo: null, desde: null, hasta: null, usosMax: null, usos: 0, activo: true, ...cambio })

describe('cupones', () => {
  it('cuánto descuenta: nunca más que la cuenta', () => {
    expect([descuentoDelCupon(cupon(), 999.99), descuentoDelCupon(cupon({ porcentaje: null, monto: 500 }), 300), descuentoDelCupon(cupon(), -5)]).toEqual([100, 300, 0])
    expect(codigoDeCupon(' vuelvo 10 ')).toBe('VUELVO10')
  })
  it('cuándo no vale y cómo está', () => {
    const c = cupon({ desde: '2026-12-10', hasta: '2026-12-20', usosMax: 2, minimo: 1000 })
    const por = (cambio: Partial<Cupon>, dia = '2026-12-15', base = 5000) => porQueNoVale({ ...c, ...cambio }, { dia, base })
    expect([por({}), por({}, '2026-12-20')]).toEqual([null, null])
    expect(por({}, '2026-12-09')).toContain('no empezó')
    expect(por({}, '2026-12-21')).toContain('venció')
    expect(por({ usos: 2 })).toContain('ya se usó')
    expect(por({ activo: false })).toContain('pausado')
    expect(por({}, '2026-12-15', 999)).toContain('$1.000')
    expect(['2026-12-09', '2026-12-15', '2026-12-21'].map(d => estadoDeCupon(c, d))).toEqual(['por_empezar', 'activo', 'vencido'])
  })
  it('va sobre lo que queda después del descuento a mano, y si no vale no toca la cuenta', () => {
    const t = { ...agregar(VACIO, producto('a', { precio: 1000 }), 2), descuento: { tipo: 'monto' as const, valor: 500 }, cupon: 'VUELVO' }
    const con = (c: Cupon) => totales(t, [], () => null, [], { lista: [c], dia: '2026-12-15' })
    expect([con(cupon()).cupon?.monto, con(cupon()).total]).toEqual([150, 1350])
    expect([con(cupon({ activo: false })).cupon, con(cupon({ activo: false })).total]).toEqual([null, 1500])
  })
})

describe('devolver una parte', () => {
  const r = (cambio: Partial<RenglonDeVenta> = {}) => ({ id: 'r', nombre: 'Lata', detalle: null, cantidad: 3, precio: 100, vale: 100, devuelto: 0, ...cambio }) as RenglonDeVenta
  it('de a una por vez suma justo lo que se cobró', () => {
    const partes = [0, 1, 2].map(devuelto => importeDeVuelta(r({ devuelto }), 1))
    expect(partes.reduce((s, x) => s + Math.round(x * 100), 0)).toBe(10000)
    expect(importeDeVuelta(r(), 3)).toBe(100)
  })
  it('lo que queda de la venta y de lo fiado', () => {
    const v = { total: 1000, fiado: 600, devoluciones: [{ monto: 300, fiado: 300 }] } as unknown as Venta
    expect([sinDevolver(v), fiadoSinDevolver(v)]).toEqual([700, 300])
  })
})

describe('la planilla de productos', () => {
  it('la lista de un proveedor: con el título más abajo y un solo precio, que puede ser el costo', () => {
    const { buenas } = leerPlanilla([{ fila: 1, celdas: ['Distribuidora Norte'] }, { fila: 2, celdas: ['Vigente desde el 1/1'] }, { fila: 4, celdas: ['Código', 'Producto', 'Precio'] }, { fila: 5, celdas: ['779', 'Yerba 1 kg', 2500] }])
    expect(buenas).toHaveLength(1)
    expect(buenas[0]).toMatchObject({ fila: 5, datos: { nombre: 'Yerba 1 kg', precio: 2500 } })
    expect(traeUnSoloPrecio(buenas)).toBe(true)
    expect(comoCosto(buenas)[0].datos).toMatchObject({ costo: 2500, precio: null })
  })
  const hoja = (...filas: unknown[][]) => filas.map((celdas, i) => ({ fila: i + 1, celdas }))
  it('entiende los títulos como los escriban y los números de acá', () => {
    const { buenas, problemas } = leerPlanilla(hoja(['PRECIO', 'nombre ', 'Código', 'Se vende por', 'Stock'], ['$ 1.500,50', 'Yerba', 779, '', '3'], ['15.000', 'Asado', 12, 'kg', '2,5']))
    expect(problemas).toEqual([])
    expect(buenas.map(b => [b.fila, b.datos.nombre, b.datos.precio, b.datos.codigo, b.datos.unidad, b.datos.stock])).toEqual([[2, 'Yerba', 1500.5, '779', null, 3], [3, 'Asado', 15000, '12', 'KG', 2.5]])
  })
  it('lo que no se entiende queda con su fila, y sin la columna del nombre no se lee', () => {
    const { buenas, problemas } = leerPlanilla(hoja(['Nombre', 'Precio'], ['', 100], ['Pan', 'mil'], ['Leche', 900]))
    expect([buenas.length, problemas.map(p => p.fila)]).toEqual([1, [2, 3]])
    expect(() => leerPlanilla(hoja(['Producto raro'], ['x']))).toThrow('Nombre')
  })
  it('separa los nuevos de los que cambian', () => {
    const productos = [producto('a', { nombre: 'Yerba', codigo: '0779' }), producto('b', { nombre: 'Remera', detalle: 'M / Negro' })]
    const { buenas } = leerPlanilla(hoja(['Nombre', 'Precio', 'Código'], ['Yerba 1 kg', 100, 779], ['Pan', 50, ''], ['Remera M / Negro', 900, ''], ['Remera', 900, ''], ['Pan', 60, '']))
    const r = revisar(buenas, productos)
    expect([r.nuevos.map(f => f.datos.nombre), r.cambian.map(f => f.datos.nombre), r.problemas.map(p => p.fila)]).toEqual([['Pan'], ['Yerba 1 kg', 'Remera M / Negro'], [5, 6]])
  })
  it('lo que se baja se puede volver a subir igual', async () => {
    const productos = [producto('a', { nombre: 'Yerba', codigo: '00779', precio: 1500.5, costo: 900, marca: 'Playadito', categoriaId: 'k', stock: 4 }), producto('b', { nombre: 'Asado', unidad: 'KG', precio: 9000, stock: 2.5 })]
    const { buenas, problemas } = leerPlanilla(await leerFilas(await armarExcel([hojaDeProductos(productos, [{ id: 'k', nombre: 'Almacén' }])])))
    expect(problemas).toEqual([])
    expect(buenas.map(b => b.datos)).toMatchObject([{ nombre: 'Yerba', codigo: '00779', precio: 1500.5, costo: 900, marca: 'Playadito', categoria: 'Almacén', stock: 4 }, { nombre: 'Asado', unidad: 'KG', precio: 9000, stock: 2.5 }])
    expect(revisar(buenas, productos)).toMatchObject({ nuevos: [], problemas: [] })
  })
})

describe('los roles', () => {
  it('cambiar los de la caja no toca los de otros módulos', () => {
    const antes = ['sales.orders.view', 'pos.sell', 'pos.reports']
    expect(permisosCon(antes, { todo: false, tareas: ['descuentos'] })).toEqual(['sales.orders.view', 'pos.sell', 'pos.discount'])
    expect(permisosCon(antes, { todo: true, tareas: [] })).toEqual(['sales.orders.view', 'pos.sell', 'pos.manage'])
  })
  it('lo dice en palabras', () => {
    expect(queHace(['pos.sell'])).toContain('No cambia precios')
    expect(queHace(['pos.sell', 'pos.discount', 'pos.reports'])).toBe('Vende y maneja la caja. También puede hacer descuentos; y ver reportes y cierres.')
    expect([queHace(['pos.manage']), queHace([])]).toEqual(['Puede todo: precios, costos, anular y la configuración.', 'No entra a la caja.'])
    expect(new Set(TAREAS.map(t => t.codigo)).size).toBe(6)
  })
})

it('dos sucursales con cajas del mismo nombre no comparten el posnet, y la principal sigue como estaba', () => {
  expect([claveDeCaja({ puesto: 'Caja 2' }), claveDeCaja({ puesto: 'Caja 2', sucursal: '' }), claveDeCaja({ puesto: 'Caja 2', sucursal: '12345678-9' })]).toEqual(['Caja 2', 'Caja 2', '12345678/Caja 2'])
})
