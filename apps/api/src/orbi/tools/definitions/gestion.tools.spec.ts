import { AdjustPricesTool, SetDiscountStatusTool, UpdateProductTool } from './gestion.tools';
import { OrbiSurface } from '../../dto/orbi-chat.dto';
import type { ToolExecutionContext } from '../tool.interface';

const ctx: ToolExecutionContext = {
  businessId: 'biz-1',
  userId: 'user-1',
  surface: OrbiSurface.PANEL,
  permissions: ['catalog.manage', 'inventory.manage', 'discounts.manage'],
};

const P1 = '11111111-1111-4111-8111-111111111111';
const C1 = '44444444-4444-4444-8444-444444444444';

function prismaFalso(o: { variantes?: { id: string; price: number; stock: { branchId: string; quantity: number }[] }[]; promos?: any[] } = {}) {
  const variantes = o.variantes ?? [{ id: 'v1', price: 4000, stock: [{ branchId: 'b1', quantity: 3 }] }];
  return {
    product: {
      findMany: jest.fn().mockImplementation(async ({ select }: any) =>
        select?.name ? [{ id: P1, name: 'Remera Lisa' }] : [{ id: P1 }, { id: 'p2' }]),
    },
    category: { findMany: jest.fn().mockResolvedValue([{ id: C1, name: 'Remeras' }]) },
    productVariant: {
      findMany: jest.fn().mockImplementation(async ({ select }: any) =>
        select?.stock ? variantes : [{ id: 'v1', price: 1000 }, { id: 'v2', price: 2499 }]),
    },
    discount: {
      findMany: jest.fn().mockResolvedValue(o.promos ?? [
        { id: 'd1', name: 'Promo Invierno', code: null, isActive: true },
        { id: 'c1', name: 'Cupón verano', code: 'VERANO', isActive: false },
      ]),
    },
  };
}

describe('UpdateProductTool', () => {
  function armar(o: Parameters<typeof prismaFalso>[0] = {}) {
    const prisma = prismaFalso(o);
    const precios = { actualizar: jest.fn().mockResolvedValue({ cambios: [] }) };
    const productos = { updateStatus: jest.fn().mockResolvedValue({}) };
    const inventario = { adjustment: jest.fn().mockResolvedValue({}) };
    return { tool: new UpdateProductTool(prisma as any, precios as any, productos as any, inventario as any), precios, productos, inventario };
  }

  it('la confirmación nombra el producto real y cada cambio', async () => {
    const { tool } = armar();
    const r = await tool.describirAccion({ producto: 'remera lisa', precio: 5000, stock: 8, estado: 'DRAFT' }, ctx);
    expect(r).toBe('Cambiar "Remera Lisa": precio a $5000, stock a 8 unidades, oculto (como borrador)');
  });

  it('sin nada que cambiar, o con un precio inválido, no pasa la validación', async () => {
    const { tool } = armar();
    expect((await tool.validarArgs({ producto: 'Remera Lisa' }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ producto: 'Remera Lisa', precio: -3 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ producto: 'Remera Lisa', precio: 5000 }, ctx)).ok).toBe(true);
  });

  it('el stock pide el permiso de inventario y un producto sin variantes', async () => {
    const { tool } = armar();
    expect((await tool.validarArgs({ producto: 'Remera Lisa', stock: 4 }, { ...ctx, permissions: ['catalog.manage'] })).ok).toBe(false);
    const conTalles = armar({ variantes: [{ id: 'v1', price: 1, stock: [] }, { id: 'v2', price: 1, stock: [] }] });
    expect((await conTalles.tool.validarArgs({ producto: 'Remera Lisa', stock: 4 }, ctx)).ok).toBe(false);
  });

  it('aplica el precio con precios en lote, el stock como ajuste (la diferencia) y después el estado', async () => {
    const { tool, precios, inventario, productos } = armar();
    const r = await tool.execute({ producto: 'Remera Lisa', precio: 5000, stock: 8, estado: 'PUBLISHED' }, ctx);
    expect(r.success).toBe(true);
    expect(precios.actualizar).toHaveBeenCalledWith('biz-1', 'user-1', { items: [{ variantId: 'v1', price: 5000 }] });
    expect(inventario.adjustment).toHaveBeenCalledWith('biz-1', 'user-1', expect.objectContaining({ variantId: 'v1', quantity: 5 }));
    expect(productos.updateStatus).toHaveBeenCalledWith('biz-1', P1, { status: 'PUBLISHED' });
    expect(inventario.adjustment.mock.invocationCallOrder[0]).toBeLessThan(productos.updateStatus.mock.invocationCallOrder[0]);
  });
});

describe('AdjustPricesTool', () => {
  it('la confirmación dice cuánto, dónde y a cuántos productos', async () => {
    const tool = new AdjustPricesTool(prismaFalso() as any, { actualizar: jest.fn() } as any);
    expect(await tool.describirAccion({ porcentaje: 10, categoria: 'remeras' }, ctx)).toBe('Subir 10% los precios de la categoría "Remeras" (2 productos), redondeados al peso');
    expect(await tool.describirAccion({ porcentaje: -5 }, ctx)).toBe('Bajar 5% los precios de toda la tienda (2 productos), redondeados al peso');
  });

  it('rechaza 0% y porcentajes absurdos', async () => {
    const tool = new AdjustPricesTool(prismaFalso() as any, { actualizar: jest.fn() } as any);
    expect((await tool.validarArgs({ porcentaje: 0 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ porcentaje: -95 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ porcentaje: 10 }, ctx)).ok).toBe(true);
  });

  it('redondea al peso y manda todo junto a precios en lote', async () => {
    const actualizar = jest.fn().mockResolvedValue({ cambios: [{ productId: P1 }, { productId: 'p2' }] });
    const tool = new AdjustPricesTool(prismaFalso() as any, { actualizar } as any);
    const r = await tool.execute({ porcentaje: 10 }, ctx);
    expect(actualizar).toHaveBeenCalledWith('biz-1', 'user-1', { items: [{ variantId: 'v1', price: 1100 }, { variantId: 'v2', price: 2749 }] });
    expect(r).toMatchObject({ success: true, label: 'Cambié 2 productos' });
  });
});

describe('SetDiscountStatusTool', () => {
  function armar() {
    const descuentos = { toggle: jest.fn().mockResolvedValue({}) };
    const cupones = { toggle: jest.fn().mockResolvedValue({}) };
    return { tool: new SetDiscountStatusTool(prismaFalso() as any, descuentos as any, cupones as any), descuentos, cupones };
  }

  it('un cupón se nombra por su código y un descuento por su nombre', async () => {
    const { tool } = armar();
    expect(await tool.describirAccion({ nombre: 'verano', activo: true }, ctx)).toBe('Activar el cupón "VERANO"');
    expect(await tool.describirAccion({ nombre: 'promo invierno', activo: false }, ctx)).toBe('Pausar el descuento "Promo Invierno"');
  });

  it('usa el interruptor de cada pantalla, y no lo toca si ya estaba así', async () => {
    const { tool, descuentos, cupones } = armar();
    await tool.execute({ nombre: 'VERANO', activo: true }, ctx);
    expect(cupones.toggle).toHaveBeenCalledWith('biz-1', 'c1', 'user-1');
    const r = await tool.execute({ nombre: 'Promo Invierno', activo: true }, ctx);
    expect(descuentos.toggle).not.toHaveBeenCalled();
    expect(r.label).toContain('ya estaba activo');
  });
});
