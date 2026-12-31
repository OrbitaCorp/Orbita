// Forma de los números que se congelan en WeeklyReport.data y que lee la
// página pública del reporte (apps/web/src/pages/reporte/[token].tsx, que
// tiene una copia de este tipo: si cambiás algo acá, cambialo allá).
// `version` sube si la forma cambia de manera incompatible, para que la
// página sepa leer reportes viejos que siguen vigentes por link.

export interface ProductoDelReporte {
  id: string;
  nombre: string;
  foto: string | null;
  precio: number;
}

export interface ReporteSemanalData {
  version: 1;
  negocio: {
    nombre: string;
    logoUrl: string | null;
    colorPrimario: string | null;
    urlTienda: string;
  };
  // Días de Argentina, "YYYY-MM-DD", los dos incluidos (lunes a domingo).
  semana: { desde: string; hasta: string };
  ventas: {
    total: number;
    pedidos: number;
    ticketPromedio: number | null;
    anterior: { total: number; pedidos: number };
  };
  // Visitas a la tienda (una por sesión, ver StoreVisit).
  visitas: { total: number; anterior: number };
  // Aperturas de fichas de producto (ver ProductViewDaily).
  vistasProductos: { total: number; anterior: number };
  clientesNuevos: number;
  // Pedidos online cada 100 visitas. null sin visitas.
  conversion: number | null;
  // El día de la semana con más pedidos ("jueves"). null sin pedidos.
  mejorDia: { nombre: string; pedidos: number } | null;
  masVistos: (ProductoDelReporte & { vistas: number; vendidos: number })[];
  masVendidos: (ProductoDelReporte & { unidades: number; importe: number })[];
  // Los abrieron varias veces y no tuvieron ni una venta.
  miranNoCompran: (ProductoDelReporte & { vistas: number })[];
  // Los miraron y están sin stock: venta que se pierde.
  sinStockConVistas: (ProductoDelReporte & { vistas: number })[];
  consejos: string[];
  // Detalles de la tienda para mejorar (fotos, descripciones, logo, banner…), ver mejoras-de-la-tienda.ts. Opcional: los
  // reportes generados antes del 18/12/2026 no lo tienen.
  mejoras?: string[];
  // Solo en Traslados, que no vende online: cuántos tocaron Llamar o WhatsApp en su página. Con esto, el reporte habla de
  // visitas y contactos en vez de ventas.
  traslados?: { contactos: number; anterior: number };
  // Solo en el punto de venta, que no tiene tienda online: con esto el reporte habla de ganancia, medios de pago y stock en
  // vez de visitas. `ventas.pedidos` son las ventas de la caja.
  pos?: {
    /** null: ningún producto vendido tiene costo cargado. */
    ganancia: number | null;
    /** Lo vendido de lo que no se sabe la ganancia. */
    sinCosto: number;
    gastos: number;
    fiado: number;
    medios: { metodo: string; monto: number }[];
    masVendidos: { nombre: string; cantidad: number; unidad: string | null; total: number }[];
    /** Cuánto faltó (en negativo) o sobró en cada una. */
    cajasConDiferencia: number[];
    faltan: { cuantos: number; primero: string | null };
  };
}
