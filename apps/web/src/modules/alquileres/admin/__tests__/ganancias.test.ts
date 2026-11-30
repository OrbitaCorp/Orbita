import { describe, expect, it } from 'vitest'
import { decodificar, importadoPorAviso, totalesTxt, unionesListas, unionesPropuestas } from '../configuracion/ganancias'

describe('importar ganancias de Airbnb: a qué propiedad va cada aviso', () => {
  it('unionesListas: con todos decididos devuelve la lista; si falta uno, undefined', () => {
    expect(unionesListas([{ nombre: 'A' }, { nombre: 'B' }], { A: 'p1', B: null })).toEqual([{ nombre: 'A', recursoId: 'p1' }, { nombre: 'B', recursoId: null }])
    expect(unionesListas([{ nombre: 'A' }, { nombre: 'B' }], { A: 'p1' })).toBeUndefined()
    expect(unionesListas([], {})).toEqual([])
  })

  it('unionesPropuestas: respeta la unión guardada; con un solo aviso y una sola propiedad propone esa; si no, no adivina', () => {
    expect(unionesPropuestas([{ nombre: 'A', recursoId: 'p2' }], [{ id: 'p1' }, { id: 'p2' }])).toEqual({ A: 'p2' })
    expect(unionesPropuestas([{ nombre: 'A', recursoId: null }], [{ id: 'p1' }])).toEqual({ A: 'p1' })
    expect(unionesPropuestas([{ nombre: 'A', recursoId: null }], [{ id: 'p1' }, { id: 'p2' }])).toEqual({})
  })

  it('con dos avisos y una sola propiedad cargada no manda los dos a esa: uno puede no ser de este negocio', () => {
    expect(unionesPropuestas([{ nombre: 'A', recursoId: null }, { nombre: 'B', recursoId: null }], [{ id: 'p1' }])).toEqual({})
    // La unión guardada de uno se respeta igual.
    expect(unionesPropuestas([{ nombre: 'A', recursoId: 'p1' }, { nombre: 'B', recursoId: null }], [{ id: 'p1' }])).toEqual({ A: 'p1' })
  })

  it('una unión guardada a una propiedad que ya no está en la lista no se propone', () => {
    expect(unionesPropuestas([{ nombre: 'A', recursoId: 'borrada' }], [{ id: 'p1' }, { id: 'p2' }])).toEqual({})
  })
})

describe('lo que ya se importó, por aviso', () => {
  const propiedades = [{ id: 'p1', nombre: 'Cabaña del Monte' }, { id: 'p2', nombre: 'Depto Centro' }]

  it('cada aviso con el nombre de su propiedad y cuántas estadías', () => {
    expect(importadoPorAviso([{ nombre: 'Depto céntrico', recursoId: 'p2', estadias: 3 }, { nombre: 'Cabaña con pileta', recursoId: 'p1', estadias: 12 }], propiedades)).toEqual([
      { nombre: 'Depto céntrico', propiedad: 'Depto Centro', estadias: 3 },
      { nombre: 'Cabaña con pileta', propiedad: 'Cabaña del Monte', estadias: 12 },
    ])
  })

  it('un aviso unido a una propiedad que el panel ya no trae (pausada o borrada) se muestra igual, sin nombre de propiedad', () => {
    expect(importadoPorAviso([{ nombre: 'Casa vieja', recursoId: 'borrada', estadias: 2 }], propiedades)).toEqual([{ nombre: 'Casa vieja', propiedad: null, estadias: 2 }])
  })

  it('si un aviso quedó repartido entre dos propiedades, es una sola fila con todas sus estadías', () => {
    expect(importadoPorAviso([{ nombre: 'A', recursoId: 'p1', estadias: 2 }, { nombre: 'A', recursoId: 'p2', estadias: 1 }], propiedades)).toEqual([{ nombre: 'A', propiedad: 'Cabaña del Monte', estadias: 3 }])
  })

  it('una API que todavía no manda los avisos (el front sale unos minutos antes) no rompe: no hay lista', () => {
    expect(importadoPorAviso(undefined, propiedades)).toEqual([])
  })
})

describe('importar ganancias de Airbnb: el total de la vista previa', () => {
  it('cada moneda por separado, los pesos con su signo y lo demás con su código', () => {
    expect(totalesTxt([{ moneda: 'ARS', neto: 2340000, estadias: 12 }, { moneda: 'USD', neto: 300.5, estadias: 2 }])).toBe('$2.340.000 · USD 300,5')
    expect(totalesTxt([])).toBe('')
  })
})

describe('importar ganancias de Airbnb: abrir el archivo', () => {
  const ENCABEZADO = 'Código de confirmación;Huésped'

  it('un archivo en UTF-8 se lee tal cual', () => {
    expect(decodificar(new TextEncoder().encode(ENCABEZADO))).toBe(ENCABEZADO)
  })

  it('uno regrabado en Excel (ANSI) no pierde los acentos de los encabezados', () => {
    // "ó" es 0xF3 y "é" es 0xE9 en Windows-1252: sueltos no son UTF-8 válido.
    const ansi = Uint8Array.from([...ENCABEZADO].map(c => (c === 'ó' ? 0xf3 : c === 'é' ? 0xe9 : c.charCodeAt(0))))
    expect(decodificar(ansi)).toBe(ENCABEZADO)
  })
})
