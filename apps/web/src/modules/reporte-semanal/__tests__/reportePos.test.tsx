// La página que abre el dueño desde WhatsApp, cuando el negocio es un punto de venta: ventas y ganancia, no visitas ni tienda.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReporteSemanal } from '../ReporteSemanal'
import type { ReporteSemanalData } from '../tipos'

const pos: NonNullable<ReporteSemanalData['pos']> = {
  ganancia: 400_000, sinCosto: 50_000, gastos: 120_000, fiado: 30_000, medios: [{ metodo: 'CASH', monto: 900_000 }, { metodo: 'QR', monto: 320_000 }],
  masVendidos: [{ nombre: 'Yerba', cantidad: 40, unidad: null, total: 200_000 }, { nombre: 'Queso', cantidad: 2.5, unidad: 'KG', total: 30_000 }], cajasConDiferencia: [], faltan: { cuantos: 0, primero: null },
}
const data = (mas: Partial<typeof pos> = {}, ventas = {}): ReporteSemanalData => ({
  negocio: { nombre: 'Kiosco Sol', logoUrl: null, urlTienda: 'https://sol.orbita.site/panel/pos' }, semana: { desde: '2026-12-21', hasta: '2026-12-27' },
  ventas: { total: 1_250_000, pedidos: 412, ticketPromedio: 3034, anterior: { total: 1_000_000, pedidos: 380 }, ...ventas },
  mejorDia: { nombre: 'sábado', pedidos: 90 }, consejos: ['Todo en orden.'], pos: { ...pos, ...mas },
} as unknown as ReporteSemanalData)
const dibujar = (d: ReporteSemanalData) => renderToStaticMarkup(<ReporteSemanal data={d} />).replace(/<!-- -->/g, '').replace(/\u00a0/g, '')

describe('el reporte de la semana del punto de venta', () => {
  it('cuenta ventas, ganancia y medios, y lleva a la caja', () => {
    const h = dibujar(data())
    for (const t of ['$1.250.000', '412 ventas', 'Ganaste', '$400.000', '$120.000 de gastos', 'Efectivo', 'Fiado', 'Yerba', '2,5 kg', 'Todo en orden.', 'href="https://sol.orbita.site/panel/pos"']) expect(h, t).toContain(t)
    expect(h).not.toMatch(/tienda|visita|pedido/i)
  })
  it('sin costos cargados no inventa la ganancia, y una pérdida se dice', () => {
    expect(dibujar(data({ ganancia: null }))).toContain('falta cargar cuánto te cuestan')
    expect(dibujar(data({ ganancia: -5000 }))).toContain('Perdiste')
  })
})
