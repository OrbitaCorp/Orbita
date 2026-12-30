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
}

export type RespuestaReporte = { data: ReporteSemanalData; generadoEl: string }
