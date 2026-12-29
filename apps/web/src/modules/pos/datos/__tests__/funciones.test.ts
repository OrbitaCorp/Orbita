// Lo de cada rubro, sin pantallas: precios por cantidad, mayorista, cambios, serie, encargos, etiquetas, vencimientos y
// costos del desposte.
import { describe, expect, it } from 'vitest'
import { aplicar } from '../aplicar'
import { barrasDe, controlEan, svgDeBarras } from '../barras'
import { costosPorKilo } from '../desposte'
import { htmlDeEtiquetas } from '../etiquetas'
import { cuandoVence, diasHasta, porVencer, precioSugerido } from '../mercaderia'
import { htmlDelPapel } from '../papel'
import { agrupar, escalasDe, precioNuevo } from '../producto'
import { VACIO, agregar, agregarSerie, cambiarCantidad, cambiarLista, paraGuardar, ponerEnvase, ticketDe, totales, type Ticket } from '../ticket'
import type { Caja, Documento, OpVenta, Operacion } from '../tipos'
import { base, producto } from './base'

const caja = { id: 'c', ventas: { cantidad: 0, total: 0, fiado: 0, anuladas: 0 }, porMedio: [], efectivoVentas: 0, efectivoFiado: 0, efectivoSenas: 0, ingresos: 0, retiros: 0, esperado: 1000, movimientos: [] } as unknown as Caja
const pie = { fecha: '2026-12-29T15:00:00.000Z', miembroId: null, sinConexion: false } as const
const encargo: Documento = {
  id: 'd1', clase: 'ENCARGO', estado: 'PENDIENTE', clienteId: null, nombre: 'Marta', telefono: null, nota: null, renglones: [{ varianteId: 'torta', nombre: 'Torta', detalle: null, cantidad: 1, precio: 20000 }],
  descuento: 2000, total: 18000, sena: { metodo: 'CASH', monto: 5000 }, entrega: '2027-01-02T13:00:00.000Z', vence: null, fecha: pie.fecha, quien: 'Ana', venta: null,
}

describe('precios', () => {
  it('la docena y el bulto entran al llegar a la cantidad, y se dicen con su nombre', () => {
    const p = producto('m', { nombre: 'Medialuna', precio: 500, docena: 5000, bulto: { unidades: 24, precio: 9000 } })
    expect(escalasDe(p).map(e => [e.unidades, e.precio])).toEqual([[12, 5000], [24, 9000]])
    const cuenta = (n: number) => totales(agregar(VACIO, p, n), [], undefined, escalasDe(p))
    expect([11, 12, 13, 24].map(n => cuenta(n).total)).toEqual([5500, 5000, 5500, 9000])
    expect(cuenta(12).promos[0].nombre).toBe('Docena de Medialuna')
  })
  it('mayorista cambia toda la venta y vuelve; lo que no tiene precio mayorista queda igual', () => {
    const lista = [producto('a', { precio: 1000, mayor: 800 }), producto('b', { precio: 300 })]
    const t = agregar(agregar(VACIO, lista[0], 2), lista[1])
    const m = cambiarLista(t, true, lista)
    expect([totales(m).total, m.mayor]).toEqual([1900, true])
    // Uno más del mismo, con la lista puesta, va al mismo renglón.
    expect(agregar(m, { ...lista[0], precio: 800 }).renglones).toHaveLength(2)
    expect(cambiarLista(m, false, lista).renglones).toEqual(t.renglones)
  })
  it('subir o bajar un porcentaje, redondeado, sin llegar nunca a cero', () => {
    expect([precioNuevo(1234, 10, 10), precioNuevo(1234, -10, 50), precioNuevo(3, -90, 1), precioNuevo(99.5, 0, 1)]).toEqual([1360, 1100, 1, 100])
  })
  it('si cambia el costo, el precio que deja el mismo margen', () => {
    expect(precioSugerido({ costo: 1000, precio: 1500 }, 1200)).toBe(1800)
    expect([precioSugerido({ costo: null, precio: 1500 }, 1200), precioSugerido({ costo: 1000, precio: 1500 }, 1000), precioSugerido({ costo: 1000, precio: 1500 }, null)]).toEqual([null, null, null])
  })
})

describe('en la venta', () => {
  it('el envase se suma aparte, no lleva descuento y se guarda en su renglón', () => {
    const cerveza = producto('c', { nombre: 'Cerveza', precio: 2000, envase: 500 })
    const t: Ticket = { ...agregar(VACIO, cerveza, 2), descuento: { tipo: 'porciento', valor: 10 } }
    expect(totales(t)).toMatchObject({ subtotal: 4000, descuento: 400, envases: 1000, total: 4600 })
    expect(paraGuardar(t.renglones, [0])).toMatchObject([{ varianteId: 'c', cantidad: 2, precio: 2000 }, { varianteId: null, nombre: 'Envase de Cerveza', cantidad: 2, precio: 500 }])
    const trajo = ponerEnvase(t, t.renglones[0].clave, null)
    expect([totales(trajo).total, paraGuardar(trajo.renglones, [0]).length]).toEqual([3600, 1])
  })
  it('con número de serie, cada unidad es un renglón y se puede corregir', () => {
    const cel = producto('x', { nombre: 'Celular', precio: 100, pideSerie: true })
    const t = agregarSerie(agregarSerie(VACIO, 'k1', cel, '111'), 'k2', cel, null)
    expect(t.renglones.map(r => r.serie)).toEqual(['111', null])
    expect(agregarSerie(t, 'k2', cel, '222').renglones.map(r => r.serie)).toEqual(['111', '222'])
    // Uno sin número tampoco se junta con otro.
    expect(agregar(t, cel).renglones).toHaveLength(3)
    expect(paraGuardar(t.renglones, []).map(r => r.serie)).toEqual(['111', undefined])
  })
  it('un cambio: si falta se cobra, si sobra se devuelve', () => {
    const nueva = producto('n', { precio: 3000 })
    const con = (precio: number): Ticket => ({ ...agregar(VACIO, nueva), devueltos: [{ clave: 'd', varianteId: 'v', nombre: 'Remera', detalle: null, cantidad: 1, precio }] })
    expect(totales(con(1000))).toMatchObject({ total: 3000, cambio: 1000, aCobrar: 2000, aFavor: 0 })
    expect(totales(con(5000))).toMatchObject({ total: 3000, cambio: 3000, aCobrar: 0, aFavor: 2000 })
    expect(totales({ ...VACIO, devueltos: con(5000).devueltos })).toMatchObject({ total: 0, cambio: 0, aFavor: 5000 })
  })
  it('un encargo se cobra con sus precios y la seña ya descontada', () => {
    const t = ticketDe(encargo, [producto('torta', { precio: 99999 })])
    expect(totales(t)).toMatchObject({ total: 18000, sena: 5000, aCobrar: 13000, aFavor: 0 })
    // Si al final lleva menos de lo que señó, se le devuelve la diferencia.
    expect(totales({ ...t, renglones: [], descuento: null })).toMatchObject({ sena: 0, aFavor: 5000 })
    expect(cambiarCantidad(t, t.renglones[0].clave, 2).documento?.id).toBe('d1')
  })
  it('un presupuesto de algo con serie la pide al cobrarlo', () => {
    const t = ticketDe({ ...encargo, clase: 'PRESUPUESTO', sena: null }, [producto('torta', { pideSerie: true })])
    expect(t.renglones[0]).toHaveProperty('serie', null)
    expect(ticketDe(encargo, []).renglones[0]).not.toHaveProperty('serie')
  })
})

describe('lo que se ve antes de que llegue a la API', () => {
  const remeras = [producto('nueva', { stock: 5 }), producto('vieja', { stock: 1 })]
  it('un cambio baja lo que sale y sube lo que vuelve', () => {
    const op = { ...pie, tipo: 'venta', id: 'v', cajaId: 'c', clienteId: null, renglones: [{ varianteId: 'nueva', nombre: 'N', detalle: null, cantidad: 1, precio: 3000 }], devueltos: [{ varianteId: 'vieja', nombre: 'V', detalle: null, cantidad: 1, precio: 1000 }], cambio: 1000, descuento: 0, pagos: [{ metodo: 'CASH', monto: 2000 }], fiado: 0, recibido: null } as OpVenta
    const b = aplicar(base({ productos: remeras, caja }), op)
    expect(b.productos.map(p => p.stock)).toEqual([4, 2])
    expect(b.caja).toMatchObject({ esperado: 3000, ventas: { total: 3000 } })
  })
  it('un encargo aparece con su seña en la caja, y al cobrarlo o cancelarlo se va', () => {
    const { ...datos } = encargo
    const op = { ...datos, ...pie, tipo: 'documento', cajaId: 'c' } as Operacion
    const con = aplicar(base({ caja }), op, 'Ana')
    expect(con.documentos).toMatchObject([{ id: 'd1', estado: 'PENDIENTE', quien: 'Ana' }])
    expect(con.caja).toMatchObject({ efectivoSenas: 5000, esperado: 6000 })
    expect(aplicar(con, op).documentos).toHaveLength(1)
    expect(aplicar(con, { ...pie, tipo: 'cancelar_documento', id: 'x', documentoId: 'd1' } as Operacion).documentos).toEqual([])
  })
})

describe('talles', () => {
  it('un producto con talles es uno solo en la lista, con todos los suyos', () => {
    const m = producto('m', { productoId: 'r', detalle: 'M' }), l = producto('l', { productoId: 'r', detalle: 'L' }), otro = producto('o')
    expect(agrupar([l, otro, m], [m, l, otro]).map(f => [f.producto.id, f.variantes.map(v => v.id)])).toEqual([['l', ['m', 'l']], ['o', ['o']]])
  })
})

describe('códigos de barras', () => {
  // Un lector de verdad en miniatura: si lo que se dibuja no se puede leer, falla.
  const IZQ: Record<string, string> = {}
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
  const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
  const inv = (s: string) => [...s].map(b => (b === '1' ? '0' : '1')).join('')
  L.forEach((s, n) => { IZQ[s] = `L${n}`; IZQ[[...inv(s)].reverse().join('')] = `G${n}` })
  const leerEan = (bits: string) => {
    expect([bits.length, bits.slice(0, 3), bits.slice(45, 50), bits.slice(-3)]).toEqual([95, '101', '01010', '101'])
    const izq = Array.from({ length: 6 }, (_, i) => IZQ[bits.slice(3 + i * 7, 10 + i * 7)])
    const der = Array.from({ length: 6 }, (_, i) => L.indexOf(inv(bits.slice(50 + i * 7, 57 + i * 7))))
    return `${PAR.indexOf(izq.map(x => x[0]).join(''))}${izq.map(x => x[1]).join('')}${der.join('')}`
  }
  it('el control de un EAN', () => { expect([controlEan('779123456789'), controlEan('400638133393')]).toEqual([controlEan('779123456789'), 1]) })
  it.each(['4006381333931', '7790895000997', '0400000000015', '9780201379624'])('lo que se dibuja se lee igual: %s', c => { expect(controlEan(c.slice(0, 12))).toBe(Number(c[12])); expect(leerEan(barrasDe(c)!)).toBe(c) })
  it('uno de 12 es el mismo con un cero adelante', () => { expect(barrasDe('036000291452')).toBe(barrasDe('0036000291452')) })
  it('lo que no es un EAN va como Code 128', () => {
    // 11 por símbolo (inicio, cinco letras y control) y 13 del final.
    expect(barrasDe('AB-12')).toHaveLength(7 * 11 + 13)
    expect(barrasDe('AB-12')!.startsWith('11010010000')).toBe(true)
    expect([barrasDe('ñ'), barrasDe(''), svgDeBarras('ñ')]).toEqual([null, null, null])
  })
  it('las etiquetas: el precio, el nombre sin que rompa la página y tantas como se pidan', () => {
    const h = htmlDeEtiquetas([{ producto: producto('q', { nombre: 'Queso <b>', precio: 9900, unidad: 'KG' }), copias: 1 }, { producto: producto('y', { codigo: '4006381333931' }), copias: 3 }], 'a4')
    expect(h).toContain('Queso &#60;b&#62;')
    expect(h).toContain('$9.900<i>/kg</i>')
    expect(h.match(/<svg/g)).toHaveLength(3)
  })
})

describe('mercadería', () => {
  it('cuánto falta para que venza', () => {
    const d = (v: string) => cuandoVence(v, '2026-12-29')
    expect([d('2026-12-20'), d('2026-12-28'), d('2026-12-29'), d('2026-12-30'), d('2027-01-05')]).toEqual(['Venció hace 9 días', 'Venció ayer', 'Vence hoy', 'Vence mañana', 'Vence en 7 días'])
    expect(diasHasta('2027-03-01', '2027-02-28')).toBe(1)
    const v = (vence: string) => ({ id: vence, varianteId: 'x', nombre: 'x', unidad: null, vence, queda: 1 })
    expect(porVencer([v('2026-12-01'), v('2027-01-13'), v('2027-01-14')], '2026-12-29').map(x => x.vence)).toEqual(['2026-12-01', '2027-01-13'])
  })
  it('el costo del desposte se reparte según lo que vale cada corte y suma lo que costó', () => {
    const cortes = [{ milesimas: 10_000, precio: 12000 }, { milesimas: 20_000, precio: 6000 }]
    const c = costosPorKilo(120000, cortes)
    expect(c).toEqual([6000, 3000])
    expect(costosPorKilo(1000, [{ milesimas: 0, precio: 5 }])).toEqual([0])
  })
})

it('el papel de un encargo dice para cuándo es y cuánto falta', () => {
  const h = htmlDelPapel({ titulo: 'Encargo', numero: null, fecha: encargo.fecha, vendedor: 'Ana', cliente: 'Marta', renglones: encargo.renglones, descuento: 2000, total: 18000, pagos: [], fiado: 0, recibido: null, pie: [['Seña', '$5.000'], ['Falta pagar', '$13.000']] }, base().negocio, base().config)
  for (const t of ['Encargo', 'Marta', 'Torta', '$18.000', 'Falta pagar', '$13.000']) expect(h, t).toContain(t)
})
