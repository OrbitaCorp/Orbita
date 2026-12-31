import type { CierreDeCaja, Reporte, ReporteDeStock } from './api'
import type { Hoja } from './excel'
import { UNIDADES, type Unidad } from './medida'
import { nombreMedio } from './plata'
import { nombreCompleto } from './producto'

// Lo que se baja de Reportes: lo mismo que está en pantalla, entero, para seguir la cuenta en una planilla.

const plata = (titulo: string) => ({ titulo, ancho: 16, es: 'plata' as const })
const cantidad = (titulo: string) => ({ titulo, ancho: 13, es: 'cantidad' as const })
const texto = (titulo: string, ancho = 26) => ({ titulo, ancho, es: 'texto' as const })
const enQue = (u: Unidad | null) => (u ? UNIDADES[u].corto : 'u.')
const cuando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : null)

export function hojasDeVentas(r: Reporte, queda: number | null): Hoja[] {
  const hojas: Hoja[] = [
    { nombre: 'Resumen', columnas: [texto('Del ' + r.desde + ' al ' + r.hasta, 40), plata('Total')], filas: [
      ['Vendido', r.total], ['Cantidad de ventas', r.ventas], ['Volvió en devoluciones y cambios', r.devuelto], ['Ganancia de lo vendido', r.ganancia], ['Merma, al costo', r.merma], ['Gastos', r.gastos], ['Te queda', queda], ['Compras de mercadería', r.compras], ['Vendido sin costo cargado', r.sinCosto], ['Fiado', r.fiado],
      ...r.medios.map(m => [`Cobrado con ${nombreMedio(m.metodo)}`, m.monto]),
    ] },
    { nombre: 'Por día', columnas: [texto('Día', 14), plata('Vendido')], filas: r.dias.map(d => [d.dia, d.total]) },
    { nombre: 'Productos', columnas: [texto('Producto', 38), texto('Categoría', 20), texto('Marca', 20), cantidad('Cantidad'), texto('En', 8), plata('Vendido'), plata('Ganancia')], filas: r.productos.map(p => [nombreCompleto(p), p.categoria, p.marca, p.cantidad, enQue(p.unidad), p.total, p.ganancia]) },
    { nombre: 'Categorías', columnas: [texto('Categoría'), plata('Vendido')], filas: r.categorias.map(c => [c.nombre, c.total]) },
    { nombre: 'Marcas', columnas: [texto('Marca'), plata('Vendido')], filas: r.marcas.map(c => [c.nombre, c.total]) },
    { nombre: 'Clientes', columnas: [texto('Cliente'), cantidad('Ventas'), plata('Compró'), plata('De eso, fiado')], filas: r.clientes.map(c => [c.nombre, c.ventas, c.total, c.fiado]) },
    { nombre: 'Quién vendió', columnas: [texto('Quién'), cantidad('Ventas'), plata('Vendido')], filas: r.vendedores.map(v => [v.nombre, v.ventas, v.total]) },
    { nombre: 'Sucursales', columnas: [texto('Sucursal'), cantidad('Ventas'), plata('Vendido')], filas: r.sucursales.map(s => [s.nombre, s.ventas, s.total]) },
    { nombre: 'Proveedores', columnas: [texto('Proveedor'), cantidad('Compras'), plata('Total'), plata('Falta pagar')], filas: r.proveedores.map(p => [p.nombre, p.compras, p.total, p.debe]) },
    { nombre: 'Gastos', columnas: [texto('En qué'), plata('Total')], filas: r.porGasto.map(g => [g.nombre, g.total]) },
  ]
  return hojas.filter(h => h.filas.length > 0)
}

export const hojaDeCajas = (cajas: CierreDeCaja[]): Hoja => ({
  nombre: 'Cajas', columnas: [texto('Caja', 18), texto('Sucursal', 20), texto('Abrió', 18), texto('Cerró', 18), texto('Quién', 22), cantidad('Ventas'), plata('Vendido'), plata('Tenía que haber'), plata('Se contó'), plata('Diferencia')],
  filas: cajas.map(c => [c.puesto || 'Caja principal', c.sucursal ?? null, cuando(c.abiertaEn), cuando(c.cerradaEn), c.quien, c.ventas, c.total, c.esperado, c.contado, c.diferencia]),
})

export const hojasDeStock = (r: ReporteDeStock): Hoja[] => [
  { nombre: 'Por categoría', columnas: [texto('Categoría'), plata('Al costo'), plata('A la venta')], filas: r.categorias.map(c => [c.nombre, c.costo, c.venta]) },
  { nombre: 'Sin vender', columnas: [texto('Producto', 38), texto('Categoría', 20), cantidad('Hay'), texto('En', 8), plata('Al costo'), plata('A la venta')], filas: r.quietos.map(p => [nombreCompleto(p), p.categoria, p.cantidad, enQue(p.unidad), p.costo, p.venta]) },
]
