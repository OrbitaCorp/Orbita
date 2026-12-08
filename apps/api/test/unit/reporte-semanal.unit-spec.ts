import { consejosPara, lunesDe } from '../../src/weekly-reports/weekly-reports.service';
import type { ReporteSemanalData } from '../../src/weekly-reports/reporte-semanal.types';

const producto = (nombre: string) => ({ id: nombre, nombre, foto: null, precio: 1000 });

function reporte(cambios: Partial<ReporteSemanalData> = {}): ReporteSemanalData {
  return {
    version: 1,
    negocio: { nombre: 'Tienda', logoUrl: null, colorPrimario: null, urlTienda: 'https://tienda.orbita.site' },
    semana: { desde: '2026-11-30', hasta: '2026-12-06' },
    ventas: { total: 0, pedidos: 0, ticketPromedio: null, anterior: { total: 0, pedidos: 0 } },
    visitas: { total: 100, anterior: 80 },
    vistasProductos: { total: 0, anterior: 0 },
    clientesNuevos: 0,
    conversion: null,
    mejorDia: null,
    masVistos: [],
    masVendidos: [],
    miranNoCompran: [],
    sinStockConVistas: [],
    consejos: [],
    ...cambios,
  };
}

describe('lunesDe', () => {
  it('da el lunes de la semana en hora de Argentina', () => {
    // Domingo 6/12 a las 23:30 de Argentina (ya es lunes en UTC).
    expect(lunesDe(new Date('2026-12-07T02:30:00Z'))).toBe('2026-11-30');
    // Lunes 7/12 a las 00:30 de Argentina.
    expect(lunesDe(new Date('2026-12-07T03:30:00Z'))).toBe('2026-12-07');
    // Miércoles 9/12.
    expect(lunesDe(new Date('2026-12-09T15:00:00Z'))).toBe('2026-12-07');
  });
});

describe('consejosPara', () => {
  it('prioriza el producto sin stock que la gente mira, después el que miran y no compran', () => {
    const consejos = consejosPara(
      reporte({
        sinStockConVistas: [{ ...producto('Campera'), vistas: 12 }],
        miranNoCompran: [{ ...producto('Remera'), vistas: 9 }],
        masVendidos: [{ ...producto('Jean'), unidades: 4, importe: 4000 }],
      }),
    );
    expect(consejos).toHaveLength(3);
    expect(consejos[0]).toContain('«Campera» está sin stock');
    expect(consejos[1]).toContain('«Remera» tuvo 9 visitas y ninguna venta');
    expect(consejos[2]).toContain('«Jean» fue lo más vendido');
  });

  it('con pocas visitas sugiere difundir la tienda', () => {
    const consejos = consejosPara(reporte({ visitas: { total: 5, anterior: 3 } }));
    expect(consejos).toEqual([expect.stringContaining('Compartí el link')]);
  });

  it('nunca queda vacío', () => {
    expect(consejosPara(reporte())).toHaveLength(1);
  });
});
