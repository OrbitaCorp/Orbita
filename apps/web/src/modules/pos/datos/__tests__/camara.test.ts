// La cámara: que cuente una vez cada código y que lea de verdad los que imprime Órbita.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { SIN_VERSE, porQueNo, unaVez } from '../camara'

const AGUA = '7790895000997', ALFAJOR = '7790040133402'

describe('unaVez', () => {
  /** Los códigos que cuenta mirando un cuadro cada 100 ms. */
  const mirar = (cuadros: (string | null)[], filtro = unaVez()) => cuadros.map((c, i) => filtro(c, i * 100)).filter(Boolean)
  const nada = (ms: number) => Array<null>(ms / 100).fill(null)

  it('el mismo a la vista cuenta una sola vez', () => {
    expect(mirar(Array(50).fill(AGUA))).toEqual([AGUA])
  })
  it('una lectura suelta no alcanza', () => {
    expect(mirar([AGUA, null, ALFAJOR, null])).toEqual([])
  })
  it('para sumar otro igual, se aleja y se vuelve a mostrar', () => {
    expect(mirar([AGUA, AGUA, ...nada(SIN_VERSE + 100), AGUA, AGUA])).toEqual([AGUA, AGUA])
  })
  it('un cuadro movido no lo cuenta de nuevo', () => {
    expect(mirar([AGUA, AGUA, ...nada(500), AGUA, AGUA])).toEqual([AGUA])
  })
  it('pasar a otro producto es enseguida', () => {
    expect(mirar([AGUA, AGUA, ALFAJOR, ALFAJOR])).toEqual([AGUA, ALFAJOR])
  })
  it('si la cámara vuelve con el mismo adelante, no lo repite', () => {
    expect(mirar(Array(10).fill(AGUA), unaVez(AGUA, 0))).toEqual([])
    expect(mirar([AGUA, AGUA, ...nada(SIN_VERSE + 100), AGUA, AGUA], unaVez(AGUA, 0))).toEqual([AGUA])
  })
})

describe('porQueNo', () => {
  it('dice qué hacer en cada caso', () => {
    expect(porQueNo({ name: 'NotAllowedError' })).toContain('permiso')
    expect(porQueNo({ name: 'NotFoundError' })).toContain('no tiene una cámara')
    expect(porQueNo({ name: 'NotReadableError' })).toContain('ocupada')
    expect(porQueNo(new TypeError('Failed to fetch'))).toContain('internet')
  })
})

describe('el decodificador', () => {
  it('lee un EAN-13 dibujado con el mismo dibujo de las etiquetas', async () => {
    const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader')
    await prepareZXingModule({ overrides: { wasmBinary: readFileSync(createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm')).buffer as ArrayBuffer }, fireImmediately: true })
    const { barrasDe } = await import('../barras')
    const barras = barrasDe('2000001001486')!
    const [modulo, margen, alto] = [3, 30, 80]
    const ancho = barras.length * modulo + margen * 2
    const data = new Uint8ClampedArray(ancho * alto * 4).fill(255)
    for (let y = 8; y < alto - 8; y++) for (let x = 0; x < barras.length * modulo; x++) if (barras[Math.floor(x / modulo)] === '1') data.set([0, 0, 0, 255], (y * ancho + x + margen) * 4)
    const [r] = await readBarcodes({ data, width: ancho, height: alto } as ImageData, { formats: ['EAN13'] })
    expect(r?.text).toBe('2000001001486')
  })
})
