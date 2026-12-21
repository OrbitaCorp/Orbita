import { OrbiSurface } from '../../dto/orbi-chat.dto';
import { GetVistasDeProductosTool } from './vistas.tools';

const ctx = { businessId: 'biz-1', userId: 'm', surface: OrbiSurface.PANEL, permissions: ['reports.view'] };
// 15/12/2026 a las 01:00 UTC = 14/12 22:00 en Argentina: "hoy" es el 14/12.
const AHORA = new Date('2026-12-15T01:00:00.000Z');

const producto = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  status: 'ACTIVE',
  byOrder: false,
  deletedAt: null,
  variants: [{ showStock: true, stock: [{ quantity: 5 }] }],
  ...extra,
});

function armar() {
  const prisma = {
    productViewDaily: {
      groupBy: jest.fn().mockResolvedValue([
        { productId: 'p1', _sum: { views: 12 } },
        { productId: 'p2', _sum: { views: 30 } },
        { productId: 'p3', _sum: { views: 8 } },
        { productId: 'p4', _sum: { views: 6 } },
        { productId: 'p5', _sum: { views: 50 } },
      ]),
    },
    orderItem: {
      findMany: jest.fn().mockResolvedValue([
        { quantity: 2, variant: { productId: 'p1' } },
        { quantity: 1, variant: { productId: 'p1' } },
      ]),
    },
    product: {
      findMany: jest.fn().mockResolvedValue([
        producto('p1', 'Mate'),
        producto('p2', 'Bombilla'),
        producto('p3', 'Termo', { variants: [{ showStock: true, stock: [{ quantity: 0 }] }] }),
        producto('p4', 'Yerba'),
        producto('p5', 'Borrador', { status: 'DRAFT' }),
      ]),
    },
  };
  return { tool: new GetVistasDeProductosTool(prisma as never, () => AHORA), prisma };
}

describe('getVistasDeProductos', () => {
  it('ordena por vistas, cruza con lo vendido y deja afuera lo que no está en la tienda', async () => {
    const { tool, prisma } = armar();
    const r = await tool.execute({ periodo: 'ultimos_7_dias' }, ctx);
    expect(r.success).toBe(true);
    const data = r.data as any;
    expect(data.periodo).toEqual({ desde: '2026-12-08', hasta: '2026-12-14' });
    expect(data.notaDelPeriodo).toBeUndefined();
    expect(data.masVistos.map((p: any) => p.nombre)).toEqual(['Bombilla', 'Mate', 'Termo', 'Yerba']);
    expect(data.masVistos[1]).toEqual({ nombre: 'Mate', vistas: 12, unidadesVendidas: 3 });
    expect(data.masVistos[2]).toEqual({ nombre: 'Termo', vistas: 8, unidadesVendidas: 0, sinStock: true });
    expect(data.miranPeroNoCompran).toEqual([{ nombre: 'Bombilla', vistas: 30 }, { nombre: 'Yerba', vistas: 6 }]);
    expect(data.sinStockYLosMiran).toEqual([{ nombre: 'Termo', vistas: 8 }]);
    expect(data.totalDeVistas).toBe(106);
    // Solo pedidos no cancelados del negocio, días de Argentina.
    const where = prisma.orderItem.findMany.mock.calls[0][0].where;
    expect(where.order).toMatchObject({ businessId: 'biz-1', status: { not: 'CANCELLED' }, deletedAt: null });
    expect(prisma.productViewDaily.groupBy.mock.calls[0][0].where.businessId).toBe('biz-1');
  });

  it('avisa que antes del 8/12 no se contaban las vistas', async () => {
    const { tool } = armar();
    const r = await tool.execute({ periodo: 'ultimos_30_dias' }, ctx);
    expect((r.data as any).notaDelPeriodo).toContain('2026-12-08');
    const viejo = await tool.execute({ periodo: 'rango', desde: '2026-11-01', hasta: '2026-11-30' }, ctx);
    expect(viejo.success).toBe(false);
    expect(viejo.error).toContain('2026-12-08');
  });

  it('rechaza un período inválido y no tira si falla la base', async () => {
    const { tool, prisma } = armar();
    expect((await tool.execute({ periodo: 'siempre' }, ctx)).success).toBe(false);
    prisma.productViewDaily.groupBy.mockRejectedValueOnce(new Error('boom'));
    const r = await tool.execute({ periodo: 'hoy' }, ctx);
    expect(r).toMatchObject({ success: false, error: expect.stringContaining('No pude') });
  });
});
