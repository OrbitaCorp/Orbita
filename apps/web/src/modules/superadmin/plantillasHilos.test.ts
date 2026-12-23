import { describe, expect, it } from 'vitest'
import { escalaQueEntra, estaEnFoco, trazar } from './plantillasHilos'

const nodo = (id: string, columna: number, opciones: string[] = []) => ({ id, columna, opciones, tipo: 'mensaje' as const, titulo: id })
const flujo = {
  nodos: [nodo('a', 0, ['Sí', 'No']), nodo('b', 0), nodo('c', 1)],
  hilos: [{ de: 'a', opcion: 'No', a: 'c' }, { de: 'a', opcion: 'Sí', a: 'c' }, { de: 'a', a: 'b', cuando: '5 días' }],
}
const cajas = { a: { x: 0, y: 0, ancho: 200, alto: 100 }, b: { x: 0, y: 150, ancho: 200, alto: 60 }, c: { x: 300, y: 20, ancho: 200, alto: 80 } }
const salidas = { 'a·Sí': { x: 0, y: 40, ancho: 200, alto: 30 }, 'a·No': { x: 0, y: 70, ancho: 200, alto: 30 } }

describe('Los hilos del diagrama de plantillas', () => {
  it('cada botón sale de su fila y entra por la izquierda, sin cruzarse en la punta', () => {
    const t = trazar(flujo, cajas, salidas)
    const de = (opcion: string) => t.find((x) => x.hilo.opcion === opcion)!.d
    expect(de('Sí')).toMatch(/^M200 55C.* 295 54\.5$/)
    expect(de('No')).toMatch(/^M200 85C.* 295 65\.5$/)
  })
  it('lo que pasa con el tiempo baja derecho a la tarjeta de abajo', () => {
    expect(trazar(flujo, cajas, salidas).find((x) => x.baja)!.d).toBe('M22 100V145')
  })
  it('mientras no se midió una tarjeta, su hilo no se dibuja', () => {
    expect(trazar(flujo, { a: cajas.a }, salidas)).toEqual([])
  })
  it('señalar un botón resalta solo su hilo; señalar la tarjeta, los que entran y salen', () => {
    expect(flujo.hilos.filter((h) => estaEnFoco(h, { nodo: 'a', opcion: 'Sí' }))).toHaveLength(1)
    expect(flujo.hilos.filter((h) => estaEnFoco(h, { nodo: 'c' }))).toHaveLength(2)
  })

  it('se achica hasta entrar entero por el lado más justo, y nunca se agranda', () => {
    expect(escalaQueEntra({ ancho: 1200, alto: 1000, marcoAncho: 1200, marcoAlto: 600 })).toBe(0.6)
    expect(escalaQueEntra({ ancho: 1200, alto: 500, marcoAncho: 900, marcoAlto: 600 })).toBe(0.75)
    expect(escalaQueEntra({ ancho: 600, alto: 300, marcoAncho: 1200, marcoAlto: 600 })).toBe(1)
    expect(escalaQueEntra({ ancho: 0, alto: 0, marcoAncho: 1200, marcoAlto: 600 })).toBe(1)
  })
})
