// Copia de apps/api/src/weekly-reports/reporte-semanal.types.ts: lo que la
// API congela en cada reporte. Si cambia allá, cambia acá.

export interface ProductoDelReporte {
  id: string
  nombre: string
  foto: string | null
  precio: number
}

export interface ReporteSemanalData {
  version: 1
  negocio: { nombre: string; logoUrl: string | null; colorPrimario: string | null; urlTienda: string }
  semana: { desde: string; hasta: string }
  ventas: { total: number; pedidos: number; ticketPromedio: number | null; anterior: { total: number; pedidos: number } }
  visitas: { total: number; anterior: number }
  vistasProductos: { total: number; anterior: number }
  clientesNuevos: number
  conversion: number | null
  mejorDia: { nombre: string; pedidos: number } | null
  masVistos: (ProductoDelReporte & { vistas: number; vendidos: number })[]
  masVendidos: (ProductoDelReporte & { unidades: number; importe: number })[]
  miranNoCompran: (ProductoDelReporte & { vistas: number })[]
  sinStockConVistas: (ProductoDelReporte & { vistas: number })[]
  consejos: string[]
  // Detalles de la tienda para mejorar. Los reportes de antes del 18/12/2026 no lo tienen.
  mejoras?: string[]
  // Solo en Traslados, que no vende online: cuántos tocaron Llamar o WhatsApp en su página. Con esto, el reporte habla de
  // visitas y contactos en vez de ventas.
  traslados?: { contactos: number; anterior: number }
  // Solo en el punto de venta, que no tiene tienda online: con esto el reporte habla de ganancia, medios de pago y stock en
  // vez de visitas. `ventas.pedidos` son las ventas de la caja.
  pos?: {
    /** null: ningún producto vendido tiene costo cargado. */
    ganancia: number | null
    /** Lo vendido de lo que no se sabe la ganancia. */
    sinCosto: number
    gastos: number
    fiado: number
    medios: { metodo: string; monto: number }[]
    masVendidos: { nombre: string; cantidad: number; unidad: string | null; total: number }[]
    /** Cuánto faltó (en negativo) o sobró en cada una. */
    cajasConDiferencia: number[]
    faltan: { cuantos: number; primero: string | null }
  }
}

export type RespuestaReporte = { data: ReporteSemanalData; generadoEl: string }
