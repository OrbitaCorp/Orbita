// Por kilo y por metro, y las etiquetas de la balanza.
import { describe, expect, it } from 'vitest'
import { aplicar } from '../aplicar'
import { aprender, leerEtiqueta, medirEtiqueta, pareceEtiqueta, type FormatoBalanza } from '../balanza'
import { enTexto, importeDe, leerMilesimas, milesimasDe, stockEnTexto, type Medida } from '../medida'
import { htmlDelPapel } from '../papel'
import { VACIO, agregar, agregarMedida, buscarCodigo, indexar, totales, totalVendido } from '../ticket'
import type { OpVenta } from '../tipos'
import { base, producto } from './base'

const asado = producto('asado', { nombre: 'Asado', precio: 9876, unidad: 'KG', stock: 10.5, codigo: '12' })
const kilo: Medida = { unidad: 'KG', milesimas: 1250, precio: 9876 }
/** Arma el código con su cifra de control. */
const ean = (doce: string) => { const s = [...doce].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0); return doce + String((10 - (s % 10)) % 10) }

describe('medir', () => {
  it('lo que se escribe', () => {
    expect(['1,250', '1.25', '0,5', ',5', '2', '', '0', 'abc', '1.250,5', '12345'].map(leerMilesimas)).toEqual([1250, 1250, 500, 500, 2000, null, null, null, null, null])
  })
  it('las mismas cuentas que la API', () => {
    expect([importeDe(9876, 1250), importeDe(9999.99, 333), milesimasDe(5000, 9876), milesimasDe(0.01, 99999), milesimasDe(5000, 0)]).toEqual([12345, 3330, 506, 1, null])
    expect([enTexto(kilo), enTexto({ unidad: 'M', milesimas: 2500 }), enTexto({ unidad: 'M', milesimas: 10000 }), stockEnTexto(8.744, 'KG'), stockEnTexto(12, null)]).toEqual(['1,250 kg', '2,5 m', '10 m', '8,744 kg', '12'])
  })
})

describe('en la venta', () => {
  const dos = agregarMedida(agregarMedida(VACIO, 'a', asado, kilo), 'b', asado, { ...kilo, milesimas: 506 }, 5000)
  it('cada pesada es un renglón, y por importe se cobra justo lo pedido', () => {
    expect(dos.renglones.map(r => [r.cantidad, r.precio, r.medida?.milesimas])).toEqual([[1, 12345, 1250], [1, 5000, 506]])
    expect(totales(dos)).toMatchObject({ total: 17345, unidades: 2 })
  })
  it('cambiarla no la mueve de lugar', () => {
    expect(agregarMedida(dos, 'a', asado, { ...kilo, milesimas: 1000 }).renglones.map(r => r.precio)).toEqual([9876, 5000])
  })
  it('hecha: baja el stock en kilos y el ticket dice cuánto pesó', () => {
    const b = base({ productos: [asado, producto('cola', { stock: 5 })] })
    const op: OpVenta = {
      tipo: 'venta', id: 'v', fecha: '2026-12-29T15:00:00.000Z', miembroId: null, sinConexion: false, cajaId: 'c', clienteId: null, fiado: 0, recibido: null, descuento: 0, pagos: [{ metodo: 'QR', monto: 18345 }],
      renglones: [...dos.renglones, ...agregar(VACIO, producto('cola')).renglones],
    }
    expect(aplicar(b, op).productos.map(p => p.stock)).toEqual([8.744, 4])
    expect(totalVendido(op)).toBe(18345)
    const papel = htmlDelPapel({ ...op, numero: 1, vendedor: null, cliente: null, total: 18345 }, b.negocio, b.config)
    expect(papel).toContain('1,250 kg x $9.876')
    expect(papel).toContain('0,506 kg x $9.876')
  })
})

describe('la etiqueta de la balanza', () => {
  // Los dos formatos de peso más comunes (número de 4 y de 5 cifras) y uno con el importe.
  const cuatro = ean('200012001250'), cinco = ean('210001201250'), plata = ean('220012012345')
  it('reconoce las de balanza y no las de los envases ni las mal leídas', () => {
    expect([cuatro, '7790001000019', cuatro.slice(0, 12) + String((Number(cuatro[12]) + 1) % 10), '12'].map(pareceEtiqueta)).toEqual([true, false, false, false])
  })
  it('aprende el formato de lo que dice impreso', () => {
    expect(aprender(cuatro, { numero: '12', peso: '1,250', importe: '' })).toEqual({ prefijo: '20', codigo: 4, dato: 'peso', decimales: 3 })
    expect(aprender(cinco, { numero: '0012', peso: '1,25', importe: '12345' })).toEqual({ prefijo: '21', codigo: 5, dato: 'peso', decimales: 3 })
    expect(aprender(plata, { numero: '12', peso: '1,250', importe: '12.345' })).toEqual({ prefijo: '22', codigo: 4, dato: 'importe', decimales: 0 })
    expect(aprender(ean('220012123450'), { numero: '12', peso: '', importe: '1234,50' })).toMatchObject({ dato: 'importe', decimales: 2 })
    expect(aprender(cuatro, { numero: '13', peso: '1,250', importe: '' })).toBeNull()
    expect(aprender(cuatro, { numero: '12', peso: '1,300', importe: '' })).toBeNull()
  })
  const formatos: FormatoBalanza[] = [{ prefijo: '20', codigo: 4, dato: 'peso', decimales: 3 }, { prefijo: '22', codigo: 4, dato: 'importe', decimales: 0 }]
  it('lee otra del mismo tipo, y la que no conoce la deja pasar', () => {
    expect(leerEtiqueta(ean('200045000840'), formatos)).toEqual({ numero: '45', dato: 'peso', valor: 0.84 })
    expect(leerEtiqueta(cinco, formatos)).toBeNull()
  })
  it('con el peso manda el precio de acá; con el importe, el de la etiqueta', () => {
    expect(medirEtiqueta(leerEtiqueta(cuatro, formatos)!, asado)).toEqual({ importe: 12345, medida: kilo })
    expect(medirEtiqueta(leerEtiqueta(ean('220012005000'), formatos)!, asado)).toEqual({ importe: 5000, medida: { ...kilo, milesimas: 506 } })
    expect(medirEtiqueta(leerEtiqueta(ean('200012000000'), formatos)!, asado)).toBeNull()
    expect(medirEtiqueta(leerEtiqueta(cuatro, formatos)!, producto('x'))).toBeNull()
  })
  it('el número de la balanza encuentra el producto con ceros o sin ellos', () => {
    const i = indexar([asado, producto('b', { codigo: '0045' })])
    expect([buscarCodigo(i, '0012')?.id, buscarCodigo(i, '45')?.id]).toEqual(['asado', 'b'])
  })
})
