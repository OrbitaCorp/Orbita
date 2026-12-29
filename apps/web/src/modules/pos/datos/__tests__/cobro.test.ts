import { describe, expect, it } from 'vitest'
import { SIN_COBRAR, cobrar, falta, quitarPago } from '../cobro'
import { htmlDelPapel, vueltoDe, type DatosDelPapel } from '../papel'
import { base } from './base'

describe('cobrar', () => {
  it('justo en efectivo: sin vuelto', () => {
    const { cobro } = cobrar(3000, SIN_COBRAR, 'CASH', null)
    expect(cobro).toEqual({ pagos: [{ metodo: 'CASH', monto: 3000 }], fiado: 0, recibido: 3000 })
    expect(vueltoDe(cobro!)).toBe(0)
  })
  it('paga con un billete más grande: entra el total y lo demás es vuelto', () => {
    const { cobro } = cobrar(3000, SIN_COBRAR, 'CASH', 5000)
    expect(cobro?.pagos).toEqual([{ metodo: 'CASH', monto: 3000 }])
    expect(vueltoDe(cobro!)).toBe(2000)
  })
  it('parte transferencia, parte efectivo y el resto fiado', () => {
    const a = cobrar(3000, SIN_COBRAR, 'TRANSFER', 1000).cobro!
    const b = cobrar(3000, a, 'CASH', 500).cobro!
    expect(falta(3000, b)).toBe(1500)
    const c = cobrar(3000, b, 'FIADO', null).cobro!
    expect(falta(3000, c)).toBe(0)
    expect(c).toMatchObject({ fiado: 1500, recibido: 500 })
    expect(falta(3000, quitarPago(c, 'CASH'))).toBe(500)
  })
  it('dos veces efectivo es un solo pago, y el vuelto sale de todo lo que entregó', () => {
    const a = cobrar(3000, SIN_COBRAR, 'CASH', 1000).cobro!
    const b = cobrar(3000, a, 'CASH', 2500).cobro!
    expect(b).toEqual({ pagos: [{ metodo: 'CASH', monto: 3000 }], fiado: 0, recibido: 3500 })
    expect(vueltoDe(b)).toBe(500)
  })
  it('por transferencia no puede entrar de más', () => {
    expect(cobrar(3000, SIN_COBRAR, 'TRANSFER', 5000).error).toBeTruthy()
    expect(cobrar(3000, SIN_COBRAR, 'CASH', 0).error).toBeTruthy()
  })
})

describe('el ticket', () => {
  const datos: DatosDelPapel = {
    numero: 12, fecha: '2026-12-28T15:00:00.000Z', vendedor: 'Ana', cliente: 'Marta', renglones: [{ varianteId: null, nombre: '<b>Varios</b> & más', detalle: null, cantidad: 2, precio: 1500 }],
    descuento: 0, total: 3000, pagos: [{ metodo: 'CASH', monto: 2000 }], fiado: 1000, recibido: 5000, saldo: 4000,
  }
  const { negocio, config } = base()
  it('dice lo cobrado, el vuelto, lo fiado y que no es factura', () => {
    const h = htmlDelPapel(datos, negocio, { ...config, leyendaTicket: 'Gracias\nVuelva' })
    for (const t of ['Nº 12', '2 x $1.500', '$3.000', '$5.000', 'Vuelto', 'Queda fiado', 'Debe en total', 'Gracias<br>Vuelva', 'No válido como factura', 'size:80mm']) expect(h, t).toContain(t)
  })
  it('un nombre con código adentro no se ejecuta', () => { expect(htmlDelPapel(datos, negocio, config)).not.toContain('<b>Varios') })
  it('en 58 mm achica el papel', () => { expect(htmlDelPapel(datos, negocio, { ...config, anchoTicket: 58 })).toContain('size:58mm') })
})
