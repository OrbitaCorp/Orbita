import { describe, expect, it } from 'vitest'
import { billetes, leerImporte, paraCampo, pesos, sumar } from '../plata'
import { VACIO, agregar, agregarLibre, buscar, buscarCodigo, cambiarCantidad, indexar, leerEntrada, pareceCodigo, quitar, totales } from '../ticket'
import { producto } from './base'

describe('la plata', () => {
  it('suma en centavos: no junta decimales', () => { expect(sumar(0.1, 0.2)).toBe(0.3) })
  it('muestra los centavos solo si hay', () => {
    expect(pesos(1500)).toBe('$1.500')
    expect(pesos(1500.5)).toBe('$1.500,50')
    expect(pesos(-200)).toBe('−$200')
  })
  it('lee lo que la gente escribe', () => {
    for (const [t, n] of [['1500', 1500], ['1.500', 1500], ['$ 1.500,50', 1500.5], ['1500,5', 1500.5], ['1500.50', 1500.5], ['1.500.000', 1500000], ['0', 0], [',5', 0.5]] as const) expect(leerImporte(t), t).toBe(n)
  })
  it('lo que no es un importe da null, nunca cero', () => {
    for (const t of ['', 'abc', '-5', '1,5,0', '1,500.5', '1.50.00', '12a']) expect(leerImporte(t), t).toBeNull()
  })
  it('lo que pone en un campo se vuelve a leer igual', () => { for (const n of [0, 1500, 1500.5, 0.25]) expect(leerImporte(paraCampo(n))).toBe(n) })
  it('sugiere billetes mayores al total, sin repetir', () => {
    expect(billetes(2300)).toEqual([2500, 3000, 4000, 5000])
    expect(billetes(10000)).toEqual([20000])
  })
})

describe('la venta', () => {
  const coca = producto('coca', { precio: 1500 })
  it('leer dos veces lo mismo suma, no agrega otro renglón', () => {
    const t = agregar(agregar(VACIO, coca), coca, 3)
    expect(t.renglones).toHaveLength(1)
    expect(totales(t)).toMatchObject({ subtotal: 6000, promos: [], descuento: 0, total: 6000, unidades: 4 })
  })
  it('si el precio cambió mientras se vendía, va en otro renglón', () => {
    expect(agregar(agregar(VACIO, coca), { ...coca, precio: 1600 }).renglones).toHaveLength(2)
  })
  it('bajar de uno lo saca', () => {
    const t = agregar(VACIO, coca)
    expect(cambiarCantidad(t, t.renglones[0].clave, 0).renglones).toEqual([])
    expect(quitar(t, t.renglones[0].clave).renglones).toEqual([])
  })
  it('un importe libre sin nombre es "Varios"', () => {
    expect(agregarLibre(VACIO, 'x', '  ', 350).renglones[0]).toMatchObject({ varianteId: null, nombre: 'Varios', precio: 350, cantidad: 1 })
  })
  it('el descuento nunca pasa del total', () => {
    const t = agregar(VACIO, coca, 2)
    expect(totales({ ...t, descuento: { tipo: 'porciento', valor: 10 } })).toMatchObject({ descuento: 300, total: 2700 })
    expect(totales({ ...t, descuento: { tipo: 'monto', valor: 9999 } })).toMatchObject({ descuento: 3000, total: 0 })
  })
})

describe('el buscador y el lector', () => {
  const i = indexar([
    producto('a', { nombre: 'Gaseosa cola', detalle: '1,5 L', codigo: '7790001000012' }),
    producto('b', { nombre: 'Azúcar', detalle: '1 kg', codigo: '012345678905' }),
    producto('c', { nombre: 'Alfajor de cola de caballo' }),
  ])
  it('3*código son tres', () => {
    expect(leerEntrada('3*7790001000012')).toEqual({ cantidad: 3, texto: '7790001000012' })
    expect(leerEntrada(' 2 x 7790001000012')).toEqual({ cantidad: 2, texto: '7790001000012' })
    expect(leerEntrada('7790001000012')).toEqual({ cantidad: 1, texto: '7790001000012' })
  })
  it('una promo "2x1" se busca como nombre', () => { expect(leerEntrada('2x1 galletitas')).toEqual({ cantidad: 1, texto: '2x1 galletitas' }) })
  it('encuentra el código con o sin el cero de adelante', () => {
    expect(buscarCodigo(i, '0012345678905')?.id).toBe('b')
    expect(buscarCodigo(i, '12345678905')?.id).toBe('b')
    expect(buscarCodigo(i, '7790001000012')?.id).toBe('a')
    expect(buscarCodigo(i, '7790001000013')).toBeNull()
  })
  it('busca sin acentos, con las palabras en cualquier orden, y primero lo que empieza así', () => {
    expect(buscar(i, 'azucar').map(p => p.id)).toEqual(['b'])
    expect(buscar(i, 'cola gas').map(p => p.id)).toEqual(['a'])
    expect(buscar(i, 'alf').map(p => p.id)).toEqual(['c'])
    expect(buscar(i, '')).toEqual([])
  })
  it('distingue un código de un nombre', () => {
    expect(pareceCodigo('7790001000012')).toBe(true)
    expect(pareceCodigo('coca 500')).toBe(false)
    expect(pareceCodigo('500')).toBe(false)
  })
})
