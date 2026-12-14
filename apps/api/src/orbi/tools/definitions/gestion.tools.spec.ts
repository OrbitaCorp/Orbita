import { AdjustPricesTool, DeleteProductPhotoTool, DeleteProductTool, SetDiscountStatusTool, UpdateProductTool } from './gestion.tools';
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
  const armar = (actualizar = jest.fn().mockResolvedValue({ cambios: [{ productId: P1 }, { productId: 'p2' }] })) =>
    ({ tool: new AdjustPricesTool(prismaFalso() as any, { actualizar } as any), actualizar });

  it('la confirmación dice qué operación, dónde, a cuántos productos y el redondeo', async () => {
    const { tool } = armar();
    expect(await tool.describirAccion({ operacion: 'porcentaje', valor: 10, categoria: 'remeras' }, ctx)).toBe('Subir 10% el precio de la categoría "Remeras" (2 productos), redondeado al peso');
    expect(await tool.describirAccion({ operacion: 'porcentaje', valor: -5 }, ctx)).toBe('Bajar 5% el precio de toda la tienda (2 productos), redondeado al peso');
    expect(await tool.describirAccion({ operacion: 'multiplicar', valor: 2, redondear_a: 100 }, ctx)).toBe('Multiplicar por 2 el precio de toda la tienda (2 productos), redondeado a $100');
    expect(await tool.describirAccion({ operacion: 'sumar', valor: 500, productos: ['remera lisa'] }, ctx)).toBe('Sumar $500 al precio de el producto "Remera Lisa" (2 productos), redondeado al peso');
    expect(await tool.describirAccion({ operacion: 'fijar', valor: 3000 }, ctx)).toBe('Poner en $3000 el precio de toda la tienda (2 productos), redondeado al peso');
  });

  it('rechaza valores absurdos y redondeos raros', async () => {
    const { tool } = armar();
    expect((await tool.validarArgs({ operacion: 'porcentaje', valor: 0 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'porcentaje', valor: -95 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'multiplicar', valor: 50 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'multiplicar', valor: 1 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'multiplicar', valor: 1, redondear_a: 100 }, ctx)).ok).toBe(true);
    expect((await tool.validarArgs({ operacion: 'fijar', valor: 0 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'porcentaje', valor: 10, redondear_a: 7 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'dividir', valor: 2 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ operacion: 'porcentaje', valor: 10 }, ctx)).ok).toBe(true);
  });

  it('porcentaje: redondea al peso y manda todo junto a precios en lote', async () => {
    const { tool, actualizar } = armar();
    const r = await tool.execute({ operacion: 'porcentaje', valor: 10 }, ctx);
    expect(actualizar).toHaveBeenCalledWith('biz-1', 'user-1', { items: [{ variantId: 'v1', price: 1100 }, { variantId: 'v2', price: 2749 }] });
    expect(r).toMatchObject({ success: true, label: 'Cambié 2 productos' });
  });

  it('multiplicar, sumar y fijar, con redondeo', async () => {
    const casos: [Record<string, unknown>, number[]][] = [
      [{ operacion: 'multiplicar', valor: 1.5, redondear_a: 100 }, [1500, 3700]],
      [{ operacion: 'sumar', valor: 250 }, [1250, 2749]],
      [{ operacion: 'sumar', valor: -2000 }, [1, 499]],
      [{ operacion: 'multiplicar', valor: 1, redondear_a: 1000 }, [2000]],
    ];
    for (const [args, precios] of casos) {
      const { tool, actualizar } = armar();
      await tool.execute(args, ctx);
      expect(actualizar.mock.calls[0][2].items.map((i: { price: number }) => i.price)).toEqual(precios);
    }
    // Fijar: los dos quedan iguales.
    const { tool, actualizar } = armar();
    await tool.execute({ operacion: 'fijar', valor: 3000 }, ctx);
    expect(actualizar.mock.calls[0][2].items).toEqual([{ variantId: 'v1', price: 3000 }, { variantId: 'v2', price: 3000 }]);
  });

  it('si ningún precio cambia, no escribe', async () => {
    const { tool, actualizar } = armar();
    const r = await tool.execute({ operacion: 'multiplicar', valor: 1, redondear_a: 1 }, ctx);
    expect(actualizar).not.toHaveBeenCalled();
    expect(r).toMatchObject({ success: true, label: 'Los precios ya estaban así' });
  });
});

describe('UpdateProductTool con variantes y descripción', () => {
  const talles = [
    { id: 'v-m', price: 1000, stock: [{ branchId: 'b1', quantity: 2 }], optionValues: [{ optionValue: { value: 'Rojo', option: { position: 0 } } }, { optionValue: { value: 'M', option: { position: 1 } } }] },
    { id: 'v-l', price: 1000, stock: [{ branchId: 'b1', quantity: 0 }], optionValues: [{ optionValue: { value: 'Rojo', option: { position: 0 } } }, { optionValue: { value: 'L', option: { position: 1 } } }] },
    { id: 'v-az', price: 1000, stock: [], optionValues: [{ optionValue: { value: 'Azul', option: { position: 0 } } }, { optionValue: { value: 'M', option: { position: 1 } } }] },
  ];
  function armar() {
    const prisma = prismaFalso({ variantes: talles as any });
    const precios = { actualizar: jest.fn().mockResolvedValue({ cambios: [] }) };
    const productos = { updateStatus: jest.fn(), actualizarDescripcion: jest.fn().mockResolvedValue({ ok: true }) };
    const inventario = { adjustment: jest.fn().mockResolvedValue({}) };
    return { tool: new UpdateProductTool(prisma as any, precios as any, productos as any, inventario as any), precios, productos, inventario };
  }

  it('el stock de una variante: ajusta la diferencia', async () => {
    const { tool, inventario } = armar();
    expect((await tool.validarArgs({ producto: 'Remera Lisa', variante: 'rojo / m', stock: 5 }, ctx)).ok).toBe(true);
    await tool.execute({ producto: 'Remera Lisa', variante: 'rojo m', stock: 5 }, ctx);
    expect(inventario.adjustment).toHaveBeenCalledWith('biz-1', 'user-1', expect.objectContaining({ variantId: 'v-m', quantity: 3 }));
  });

  it('"M" son todas las M: sirve para el precio, no para el stock', async () => {
    const { tool, precios } = armar();
    expect((await tool.validarArgs({ producto: 'Remera Lisa', variante: 'M', stock: 5 }, ctx)).ok).toBe(false);
    await tool.execute({ producto: 'Remera Lisa', variante: 'M', precio: 1500 }, ctx);
    expect(precios.actualizar.mock.calls[0][2].items.map((i: { variantId: string }) => i.variantId)).toEqual(['v-m', 'v-az']);
  });

  it('una variante que no existe se rechaza con las que hay', async () => {
    const { tool } = armar();
    const r = await tool.validarArgs({ producto: 'Remera Lisa', variante: 'Verde', precio: 10 }, ctx);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).toContain('Rojo / M');
  });

  it('la descripción se muestra entera y se guarda con el servicio', async () => {
    const { tool, productos } = armar();
    const texto = 'Remera de algodón peinado, corte recto. Ideal para todos los días.';
    expect(await tool.describirAccion({ producto: 'Remera Lisa', descripcion: texto }, ctx)).toBe(`Cambiar "Remera Lisa": descripción: "${texto}"`);
    expect((await tool.validarArgs({ producto: 'Remera Lisa', descripcion: 'x'.repeat(900) }, ctx)).ok).toBe(false);
    await tool.execute({ producto: 'Remera Lisa', descripcion: texto }, ctx);
    expect(productos.actualizarDescripcion).toHaveBeenCalledWith('biz-1', P1, texto, 'user-1');
  });
});

describe('DeleteProductTool', () => {
  it('confirma con el nombre real y borra con el servicio', async () => {
    const productos = { remove: jest.fn().mockResolvedValue({}) };
    const tool = new DeleteProductTool(prismaFalso() as any, productos as any);
    expect(await tool.describirAccion({ producto: 'remera lisa' }, ctx)).toContain('Borrar el producto "Remera Lisa"');
    expect((await tool.validarArgs({ producto: 'Pantalón' }, ctx)).ok).toBe(false);
    const r = await tool.execute({ producto: 'remera lisa' }, ctx);
    expect(productos.remove).toHaveBeenCalledWith('biz-1', P1, 'user-1');
    expect(r).toMatchObject({ success: true });
  });
});

describe('DeleteProductPhotoTool', () => {
  function armar() {
    const prisma = { ...prismaFalso(), productImage: { findMany: jest.fn().mockResolvedValue([{ id: 'img-1' }, { id: 'img-2' }]) } };
    const productos = { removeImage: jest.fn().mockResolvedValue({}) };
    return { tool: new DeleteProductPhotoTool(prisma as any, productos as any), productos };
  }

  it('saca la foto por su número, y valida que exista', async () => {
    const { tool, productos } = armar();
    expect(await tool.describirAccion({ producto: 'Remera Lisa', foto: 2 }, ctx)).toBe('Sacar la foto 2 de "Remera Lisa"');
    expect((await tool.validarArgs({ producto: 'Remera Lisa', foto: 3 }, ctx)).ok).toBe(false);
    expect((await tool.validarArgs({ producto: 'Remera Lisa', foto: 2 }, ctx)).ok).toBe(true);
    await tool.execute({ producto: 'Remera Lisa', foto: 2 }, ctx);
    expect(productos.removeImage).toHaveBeenCalledWith('biz-1', P1, 'img-2');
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

describe('UpdateProductTool: nombre, categoría, costo, oferta y variantes (guardando el producto entero)', () => {
  const V1 = '22222222-2222-4222-8222-222222222221';
  const V2 = '22222222-2222-4222-8222-222222222222';
  const C2 = '44444444-4444-4444-8444-444444444445';
  const detalle = (extra: Record<string, unknown> = {}) => ({
    id: P1, name: 'Remera Lisa', description: 'De algodón', categoryId: C1, basePrice: 4000, comparePrice: null, cost: 1500, status: 'PUBLISHED',
    photoType: 'flat', byOrder: false, specs: [], videoUrl: null, tags: [],
    options: [{ id: 'o1', name: 'Talle', position: 0, isVisual: false, values: [{ id: 'ov-s', value: 'S', position: 0 }, { id: 'ov-m', value: 'M', position: 1 }] }],
    variants: [
      { id: V1, sku: 'REM-S', price: 4000, comparePrice: null, cost: null, isDefault: false, isActive: true, showStock: true, optionValues: [{ optionValueId: 'ov-s', value: 'S' }], stock: [{ branchId: 'b1', quantity: 3 }] },
      { id: V2, sku: 'REM-M', price: 4000, comparePrice: null, cost: null, isDefault: false, isActive: true, showStock: true, optionValues: [{ optionValueId: 'ov-m', value: 'M' }], stock: [{ branchId: 'b1', quantity: 1 }] },
    ],
    ...extra,
  });
  function armar(det = detalle(), repetido = false) {
    const prisma: any = {
      ...prismaFalso({ variantes: [{ id: V1, price: 4000, stock: [{ branchId: 'b1', quantity: 3 }] }, { id: V2, price: 4000, stock: [{ branchId: 'b1', quantity: 1 }] }] }),
      category: { findMany: jest.fn().mockResolvedValue([{ id: C1, name: 'Remeras' }, { id: C2, name: 'Ofertas' }]) },
    };
    prisma.product.findFirst = jest.fn().mockResolvedValue(repetido ? { id: 'otro' } : null);
    const productos = { findOne: jest.fn().mockResolvedValue(det), update: jest.fn().mockResolvedValue({}), updateStatus: jest.fn(), actualizarDescripcion: jest.fn() };
    const precios = { actualizar: jest.fn() };
    const inventario = { adjustment: jest.fn() };
    return { tool: new UpdateProductTool(prisma, precios as any, productos as any, inventario as any), productos, precios, inventario };
  }

  it('sumar un talle: las variantes que ya están van con su id y sin stock; la nueva, con el stock pedido', async () => {
    const t = armar();
    const args = { producto: 'Remera Lisa', opcionVariante: 'talle', agregarValores: ['XL'], stockDeLosNuevos: 2 };
    expect(await t.tool.describirAccion(args, ctx)).toBe('Cambiar "Remera Lisa": sumar de "talle": XL (2 unidades de cada una)');
    expect((await t.tool.validarArgs(args, ctx)).ok).toBe(true);
    expect((await t.tool.execute(args, ctx)).success).toBe(true);
    const dto = t.productos.update.mock.calls[0][3];
    expect(dto.options).toEqual([{ name: 'Talle', values: ['S', 'M', 'XL'] }]);
    expect(dto.variants.map((v: any) => [v.id ?? 'nueva', v.optionValues, v.initialStock])).toEqual([[V1, ['S'], undefined], [V2, ['M'], undefined], ['nueva', ['XL'], 2]]);
    expect(dto).toMatchObject({ name: 'Remera Lisa', categoryId: C1, cost: 1500, status: 'PUBLISHED', description: 'De algodón' });
    expect(t.precios.actualizar).not.toHaveBeenCalled();
  });

  it('sacar un talle deja afuera sus variantes (el service archiva las que tienen ventas)', async () => {
    const t = armar();
    await t.tool.execute({ producto: 'Remera Lisa', quitarValores: ['M'] }, ctx);
    const dto = t.productos.update.mock.calls[0][3];
    expect(dto.options[0].values).toEqual(['S']);
    expect(dto.variants.map((v: any) => v.id)).toEqual([V1]);
  });

  it('nombre, categoría, costo y precio anterior van juntos en un solo guardado', async () => {
    const t = armar();
    const args = { producto: 'Remera Lisa', nuevoNombre: 'Remera Básica', categoria: 'ofertas', costo: 1800, precioAnterior: 5000 };
    expect(await t.tool.describirAccion(args, ctx)).toBe('Cambiar "Remera Lisa": nombre a "Remera Básica", categoría a "ofertas", costo $1800, precio anterior (tachado) $5000');
    await t.tool.execute(args, ctx);
    const dto = t.productos.update.mock.calls[0][3];
    expect(dto).toMatchObject({ name: 'Remera Básica', categoryId: C2, cost: 1800, comparePrice: 5000 });
    expect(dto.variants.every((v: any) => v.comparePrice === 5000)).toBe(true);
  });

  it('el precio anterior tiene que ser mayor al precio; 0 lo saca', async () => {
    const t = armar();
    expect((await t.tool.validarArgs({ producto: 'Remera Lisa', precioAnterior: 3000 }, ctx)).ok).toBe(false);
    expect((await t.tool.validarArgs({ producto: 'Remera Lisa', precioAnterior: 3000, precio: 2500 }, ctx)).ok).toBe(true);
    const conOferta = armar(detalle({ comparePrice: 6000 }));
    await conOferta.tool.execute({ producto: 'Remera Lisa', precioAnterior: 0 }, ctx);
    expect(conOferta.productos.update.mock.calls[0][3].comparePrice).toBeUndefined();
  });

  it('un nombre que ya usa otro producto de la categoría, o una categoría que no existe, no pasan', async () => {
    expect((await armar(detalle(), true).tool.validarArgs({ producto: 'Remera Lisa', nuevoNombre: 'Buzo' }, ctx)).ok).toBe(false);
    const r = await armar().tool.validarArgs({ producto: 'Remera Lisa', categoria: 'Zapatillas' }, ctx);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('createCategory') });
  });

  it('a un producto sin variantes se le pueden sumar, pero pide cuántas hay de cada una', async () => {
    const sinVariantes = detalle({
      options: [],
      variants: [{ id: V1, sku: 'REM', price: 4000, comparePrice: null, cost: null, isDefault: true, isActive: true, showStock: true, optionValues: [], stock: [{ branchId: 'b1', quantity: 3 }] }],
    });
    const t = armar(sinVariantes);
    const sinStock = await t.tool.validarArgs({ producto: 'Remera Lisa', opcionVariante: 'Talle', agregarValores: ['S', 'M'] }, ctx);
    expect(sinStock).toMatchObject({ ok: false, error: expect.stringContaining('cuántas unidades') });
    await t.tool.execute({ producto: 'Remera Lisa', opcionVariante: 'Talle', agregarValores: ['S', 'M'], stockDeLosNuevos: 2 }, ctx);
    const dto = t.productos.update.mock.calls[0][3];
    expect(dto.options).toEqual([{ name: 'Talle', values: ['S', 'M'] }]);
    expect(dto.variants.map((v: any) => [v.id, v.optionValues, v.initialStock])).toEqual([[undefined, ['S'], 2], [undefined, ['M'], 2]]);
  });
});
