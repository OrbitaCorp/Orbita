// Las promociones por cantidad. Los casos son los mismos que corre la API: las dos copias del cálculo dicen lo mismo.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aplicar } from '../aplicar'
import { htmlDelPapel } from '../papel'
import { aplicarPromos, cuandoVale, estadoDe, estaVigente, terminosDe, type Promo } from '../promos'
import { VACIO, agregar, totales, totalVendido } from '../ticket'
import type { Caja, OpVenta } from '../tipos'
import { base, producto } from './base'

interface Caso { nombre: string; renglones: [string | null, number, number, string?, boolean?][]; promos: Partial<Promo>[]; escalas?: [string, number, number][]; porRenglon: number[]; aplicadas?: number[] }
const { casos, dias } = JSON.parse(readFileSync('../api/src/pos/dominio/promos.casos.json', 'utf8')) as { casos: Caso[]; dias: { nombre: string; promo: Partial<Promo>; fecha: string; semana: number; vale: boolean }[] }
const promo = (p: Partial<Promo> = {}, i = 0): Promo => ({ id: `p${i}`, nombre: `Promo ${i}`, lleva: 2, paga: 1, descuento: 100, combina: false, variantes: [], categorias: [], desde: null, hasta: null, dias: [], activa: true, ...p })

describe('los mismos casos que la API', () => {
  it.each(casos.map(c => [c.nombre, c] as const))('%s', (_n, c) => {
    const categoria = new Map(c.renglones.map(([id, , , cat]) => [id, cat ?? 'k']))
    const r = aplicarPromos(c.renglones.map(([varianteId, cantidad, precio, , medida]) => ({ varianteId, cantidad, precio, medida })), c.promos.map(promo), id => categoria.get(id) ?? null, (c.escalas ?? []).map(([varianteId, unidades, precio]) => ({ varianteId, unidades, precio, nombre: `x${unidades}` })))
    expect(r.porRenglon).toEqual(c.porRenglon)
    if (c.aplicadas) expect(r.promos.map(p => p.id)).toEqual(c.aplicadas.map(i => `p${i}`))
  })
  it.each(dias.map(d => [d.nombre, d] as const))('días: %s', (_n, d) => { expect(estaVigente(promo(d.promo), d)).toBe(d.vale) })
})

describe('en la venta', () => {
  const ticket = agregar(VACIO, producto('cola', { nombre: 'Cola', precio: 1000 }), 3)
  const dos = [promo({ variantes: ['cola'], nombre: '2x1 en Cola' })]
  it('el porcentaje a mano va sobre lo que queda después de las promociones', () => {
    expect(totales({ ...ticket, descuento: { tipo: 'porciento', valor: 10 } }, dos)).toMatchObject({ subtotal: 3000, conPromos: 2000, descuento: 200, total: 1800, porRenglon: [1000] })
  })
  it('un descuento a mano no pasa de lo que queda', () => {
    expect(totales({ ...ticket, descuento: { tipo: 'monto', valor: 2500 } }, dos)).toMatchObject({ descuento: 2000, total: 0 })
  })
  it('hecha: la caja suma lo cobrado y el ticket dice qué promoción entró', () => {
    const t = totales(ticket, dos)
    const op: OpVenta = {
      tipo: 'venta', id: 'v', fecha: '2026-12-29T15:00:00.000Z', miembroId: null, sinConexion: false, cajaId: 'c', clienteId: null, fiado: 0, recibido: null,
      renglones: ticket.renglones.map((r, i) => ({ varianteId: r.varianteId, nombre: r.nombre, detalle: null, cantidad: r.cantidad, precio: r.precio, promo: t.porRenglon[i] })),
      promos: t.promos, descuento: t.descuento, pagos: [{ metodo: 'QR', monto: t.total }],
    }
    expect(totalVendido(op)).toBe(2000)
    const caja = { id: 'c', ventas: { cantidad: 0, total: 0, fiado: 0, anuladas: 0 }, porMedio: [], efectivoVentas: 0, esperado: 0 } as unknown as Caja
    expect(aplicar(base({ caja }), op).caja?.ventas.total).toBe(2000)
    const papel = htmlDelPapel({ ...op, numero: 1, vendedor: null, cliente: null, total: 2000 }, base().negocio, base().config)
    for (const x of ['Subtotal', '$3.000', '2x1 en Cola', '−$1.000', '$2.000']) expect(papel, x).toContain(x)
    expect(papel).not.toContain('Descuento')
  })
})

describe('cómo se dicen', () => {
  it('los términos y los días', () => {
    expect([terminosDe(promo()), terminosDe(promo({ lleva: 3, paga: 2 })), terminosDe(promo({ descuento: 50 }))]).toEqual(['2x1', '3x2', '50% en la 2.ª'])
    expect(cuandoVale(promo())).toBe('')
    expect(cuandoVale(promo({ dias: [0, 3, 1] }))).toBe('lunes, miércoles y domingo')
    expect(cuandoVale(promo({ desde: '2027-01-05', hasta: '2027-01-12' }))).toMatch(/^Del 5.*al 12/)
  })
  it('en qué está', () => {
    const hoy = { fecha: '2026-12-29', semana: 2 }
    const de = (p: Partial<Promo>) => estadoDe(promo(p), hoy)
    expect([de({}), de({ activa: false }), de({ desde: '2027-01-01' }), de({ hasta: '2026-12-01', activa: false }), de({ dias: [5] })]).toEqual(['activa', 'pausada', 'por_empezar', 'terminada', 'otro_dia'])
  })
})
