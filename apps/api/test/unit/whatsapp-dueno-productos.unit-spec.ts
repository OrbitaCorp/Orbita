import { BadRequestException, ConflictException } from '@nestjs/common';
import { WhatsappDuenoProductosService } from '../../src/whatsapp/whatsapp-dueno-productos';
import { WhatsappMediosService } from '../../src/whatsapp/whatsapp-medios.service';
import { borradorVacio, type BorradorProducto } from '../../src/whatsapp/whatsapp-dueno-borrador';

// Crear el producto que el dueño armó por WhatsApp: con el MISMO servicio y la MISMA forma que el formulario del panel.

const BIZ = 'biz-1';
const CAT = '5a1c1a52-0f5e-4a39-9d5a-1b6f1f0f0a01';

const borrador = (extra: Partial<BorradorProducto> = {}): BorradorProducto => ({
  ...borradorVacio(), nombre: 'Zapatillas Nike', precio: 45000, categoria: { id: CAT, nombre: 'Calzado' }, stock: 3,
  fotos: [{ url: `https://x.supabase.co/storage/v1/object/public/whatsapp-media/${BIZ}/chats/a.jpg` }, { url: `https://x.supabase.co/storage/v1/object/public/whatsapp-media/${BIZ}/chats/b.jpg` }], ...extra,
});

function armar(o: { modo?: string; fallaCrear?: Error; fallaFoto?: number } = {}) {
  const prisma: any = { business: { findUnique: jest.fn().mockResolvedValue({ mode: o.modo ?? 'FULL' }) } };
  const productos: any = {
    create: o.fallaCrear ? jest.fn().mockRejectedValue(o.fallaCrear) : jest.fn().mockResolvedValue({ id: 'prod-1' }),
    addImage: jest.fn().mockImplementation(async (_b: string, _p: string, _d: unknown, file: { originalname: string }) => {
      if (o.fallaFoto !== undefined && file.originalname === `whatsapp-${o.fallaFoto + 1}.jpg`) throw new Error('storage caído');
      return {};
    }),
  };
  const categorias: any = { create: jest.fn().mockResolvedValue({ id: 'cat-nueva' }) };
  const medios = { leerFotoPropia: jest.fn().mockImplementation(async () => Buffer.from('jpeg')) } as unknown as WhatsappMediosService;
  return { svc: new WhatsappDuenoProductosService(prisma, productos, categorias, medios), prisma, productos, categorias, medios: medios as any };
}

describe('WhatsappDuenoProductosService.crear', () => {
  it('arma el producto como el formulario: una sola variante con el stock, categoría y precio de la tienda', async () => {
    const t = armar();
    const r = await t.svc.crear(BIZ, borrador({ descripcion: 'Livianas.', precioAnterior: 60000, costo: 20000 }), true);
    expect(r).toEqual({ ok: true, id: 'prod-1', estado: 'PUBLISHED', fotosSubidas: 2, fotosTotal: 2 });
    const [biz, dto] = t.productos.create.mock.calls[0];
    expect(biz).toBe(BIZ);
    expect(dto).toMatchObject({
      name: 'Zapatillas Nike', description: 'Livianas.', categoryId: CAT, basePrice: 45000, comparePrice: 60000, cost: 20000, status: 'PUBLISHED', byOrder: false, photoType: 'flat',
      variants: [{ price: 45000, comparePrice: 60000, optionValues: [], initialStock: 3, stockMin: 0 }],
    });
  });

  it('"Guardar borrador" crea el producto como borrador', async () => {
    const t = armar();
    const r = await t.svc.crear(BIZ, borrador(), false);
    expect(r).toMatchObject({ ok: true, estado: 'DRAFT' });
    expect(t.productos.create.mock.calls[0][1].status).toBe('DRAFT');
  });

  it('por pedido no manda stock', async () => {
    const t = armar();
    await t.svc.crear(BIZ, borrador({ porPedido: true, stock: undefined }), true);
    const dto = t.productos.create.mock.calls[0][1];
    expect(dto.byOrder).toBe(true);
    expect(dto.variants[0].initialStock).toBeUndefined();
  });

  it('en una vidriera: sin stock queda "sin stock cargado", con stock se muestra', async () => {
    const sin = armar({ modo: 'SHOWCASE' });
    await sin.svc.crear(BIZ, borrador({ stock: undefined }), true);
    expect(sin.productos.create.mock.calls[0][1].variants[0]).toMatchObject({ showStock: false });
    expect(sin.productos.create.mock.calls[0][1].variants[0].initialStock).toBeUndefined();
    const con = armar({ modo: 'SHOWCASE' });
    await con.svc.crear(BIZ, borrador({ stock: 5 }), true);
    expect(con.productos.create.mock.calls[0][1].variants[0]).toMatchObject({ initialStock: 5, showStock: true });
  });

  it('la primera foto es la principal y se leen solo de la carpeta del negocio', async () => {
    const t = armar();
    await t.svc.crear(BIZ, borrador(), true);
    expect(t.productos.addImage.mock.calls.map((c: any[]) => c[3].originalname)).toEqual(['whatsapp-1.jpg', 'whatsapp-2.jpg']);
    expect(t.productos.addImage.mock.calls.map((c: any[]) => c[2].isPrimary)).toEqual([true, false]);
    expect(t.productos.addImage.mock.calls[0][1]).toBe('prod-1');
    expect(t.medios.leerFotoPropia).toHaveBeenCalledWith(BIZ, expect.stringContaining(`/${BIZ}/chats/a.jpg`));
  });

  it('si una foto falla el producto queda creado y se cuenta cuántas entraron', async () => {
    const t = armar({ fallaFoto: 1 });
    expect(await t.svc.crear(BIZ, borrador(), true)).toMatchObject({ ok: true, fotosSubidas: 1, fotosTotal: 2 });
    const t2 = armar();
    t2.medios.leerFotoPropia.mockResolvedValueOnce(null); // una que no se puede leer
    expect(await t2.svc.crear(BIZ, borrador(), true)).toMatchObject({ ok: true, fotosSubidas: 1, fotosTotal: 2 });
  });

  it('sin fotos crea igual el producto', async () => {
    const t = armar();
    expect(await t.svc.crear(BIZ, borrador({ fotos: [] }), true)).toMatchObject({ ok: true, fotosSubidas: 0, fotosTotal: 0 });
    expect(t.productos.addImage).not.toHaveBeenCalled();
  });

  it('un error de las validaciones del formulario (nombre repetido, sin stock para publicar) se le dice al dueño y no se crea nada más', async () => {
    const t = armar({ fallaCrear: new ConflictException('Ya existe un producto con ese nombre') });
    expect(await t.svc.crear(BIZ, borrador(), true)).toEqual({ ok: false, error: 'Ya existe un producto con ese nombre' });
    expect(t.productos.addImage).not.toHaveBeenCalled();
    const sinStock = armar({ fallaCrear: new BadRequestException('No podés publicar un producto sin stock. Cargá stock inicial en alguna variante, o guardalo como borrador.') });
    expect(await sinStock.svc.crear(BIZ, borrador({ stock: 0 }), true)).toMatchObject({ ok: false, error: expect.stringContaining('sin stock') });
  });

  it('un error inesperado no se muestra tal cual', async () => {
    const t = armar({ fallaCrear: new Error('connection string postgres://secreto') });
    const r = await t.svc.crear(BIZ, borrador(), true);
    expect(r).toEqual({ ok: false, error: 'No se pudo crear el producto ahora.' });
  });

  it('antes de crear, valida con el DTO del formulario: un nombre de más de 150 caracteres ni llega al servicio', async () => {
    const t = armar();
    const r = await t.svc.crear(BIZ, borrador({ nombre: 'x'.repeat(151) }), true);
    expect(r.ok).toBe(false);
    expect(t.productos.create).not.toHaveBeenCalled();
  });

  it('con datos que faltan no crea nada', async () => {
    const t = armar();
    expect((await t.svc.crear(BIZ, borrador({ categoria: undefined }), true)).ok).toBe(false);
    expect(t.productos.create).not.toHaveBeenCalled();
  });
});

describe('WhatsappDuenoProductosService: variantes, ficha y fotos por color', () => {
  const conVariantes = (): BorradorProducto => borrador({
    stock: undefined,
    precioAnterior: 50000,
    opciones: [{ nombre: 'Talle', valores: ['38', '40'] }, { nombre: 'Color', valores: ['Negro', 'Blanco'] }],
    variantes: [
      { valores: ['38', 'Negro'], stock: 2 }, { valores: ['38', 'Blanco'], stock: 0 },
      { valores: ['40', 'Negro'], stock: 1, precio: 48000, costo: 21000 }, { valores: ['40', 'Blanco'], stock: 4, precio: 55000 },
    ],
    caracteristicas: [{ nombre: 'Material', valor: 'Cuero' }],
    fotos: [
      { url: `https://x.supabase.co/storage/v1/object/public/whatsapp-media/${BIZ}/chats/a.jpg` },
      { url: `https://x.supabase.co/storage/v1/object/public/whatsapp-media/${BIZ}/chats/b.jpg`, valor: 'Blanco' },
    ],
  });

  it('manda opciones (Color como visual), una variante por combinación y la ficha técnica', async () => {
    const t = armar();
    t.prisma.productOptionValue = { findMany: jest.fn().mockResolvedValue([{ id: 'ov-negro', value: 'Negro' }, { id: 'ov-blanco', value: 'Blanco' }]) };
    const r = await t.svc.crear(BIZ, conVariantes(), true);
    expect(r).toMatchObject({ ok: true, fotosSubidas: 2 });
    const dto = t.productos.create.mock.calls[0][1];
    expect(dto.options).toEqual([{ name: 'Talle', values: ['38', '40'], isVisual: false }, { name: 'Color', values: ['Negro', 'Blanco'], isVisual: true }]);
    expect(dto.specs).toEqual([{ label: 'Material', value: 'Cuero' }]);
    expect(dto.variants).toEqual([
      { price: 45000, comparePrice: 50000, optionValues: ['38', 'Negro'], initialStock: 2, stockMin: 0 },
      { price: 45000, comparePrice: 50000, optionValues: ['38', 'Blanco'], initialStock: 0, stockMin: 0 },
      { price: 48000, comparePrice: 50000, cost: 21000, optionValues: ['40', 'Negro'], initialStock: 1, stockMin: 0 },
      // El precio anterior no se tacha si no es mayor que el de la variante.
      { price: 55000, optionValues: ['40', 'Blanco'], initialStock: 4, stockMin: 0 },
    ]);
    // La general es la principal; la de Blanco va con su valor.
    expect(t.productos.addImage.mock.calls.map((c: any[]) => c[2])).toEqual([{ isPrimary: true }, { isPrimary: false, optionValueId: 'ov-blanco' }]);
    expect(t.prisma.productOptionValue.findMany.mock.calls[0][0].where.option.product).toEqual({ businessId: BIZ });
  });
});

describe('WhatsappDuenoProductosService.aplicarFotos', () => {
  const FOTO = (n: string) => ({ url: `https://x.supabase.co/storage/v1/object/public/whatsapp-media/${BIZ}/chats/${n}.jpg` });
  function conProducto(producto: any) {
    const t = armar();
    t.productos.removeImage = jest.fn().mockResolvedValue({});
    t.prisma.product = { findFirst: jest.fn().mockResolvedValue(producto) };
    t.prisma.productOption = { updateMany: jest.fn().mockResolvedValue({ count: 1 }) };
    return t;
  }
  const remera = (o: { visual?: boolean } = {}) => ({
    id: 'p1',
    images: [{ id: 'i1', optionValueId: null, isPrimary: true }, { id: 'i2', optionValueId: 'ov-rojo', isPrimary: false }],
    options: [{ id: 'o1', isVisual: o.visual ?? true, values: [{ id: 'ov-rojo', value: 'Rojo' }, { id: 'ov-azul', value: 'Azul' }] }],
  });

  it('agregar generales: no pisa la principal que ya tiene', async () => {
    const t = conProducto(remera());
    const r = await t.svc.aplicarFotos(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'agregar' }, [FOTO('a'), FOTO('b')]);
    expect(r).toEqual({ ok: true, subidas: 2, total: 2, borradas: 0 });
    expect(t.productos.addImage.mock.calls.map((c: any[]) => c[2])).toEqual([{ isPrimary: false }, { isPrimary: false }]);
    expect(t.prisma.product.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'p1', businessId: BIZ });
  });

  it('reemplazar las de Rojo: borra solo esas y sube las nuevas con su valor', async () => {
    const t = conProducto(remera());
    const r = await t.svc.aplicarFotos(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'reemplazar', valor: 'rojo' }, [FOTO('a')]);
    expect(r).toEqual({ ok: true, subidas: 1, total: 1, borradas: 1 });
    expect(t.productos.removeImage).toHaveBeenCalledWith(BIZ, 'p1', 'i2');
    expect(t.productos.addImage.mock.calls[0][2]).toEqual({ isPrimary: false, optionValueId: 'ov-rojo' });
  });

  it('reemplazar las generales: la primera nueva queda principal', async () => {
    const t = conProducto(remera());
    await t.svc.aplicarFotos(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'reemplazar' }, [FOTO('a'), FOTO('b')]);
    expect(t.productos.removeImage).toHaveBeenCalledTimes(1);
    expect(t.productos.removeImage).toHaveBeenCalledWith(BIZ, 'p1', 'i1');
    expect(t.productos.addImage.mock.calls.map((c: any[]) => c[2].isPrimary)).toEqual([true, false]);
  });

  it('si ninguna opción es visual, la del color pasa a serlo', async () => {
    const t = conProducto(remera({ visual: false }));
    await t.svc.aplicarFotos(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'agregar', valor: 'Azul' }, [FOTO('a')]);
    expect(t.prisma.productOption.updateMany).toHaveBeenCalledWith({ where: { id: 'o1', productId: 'p1', product: { businessId: BIZ } }, data: { isVisual: true } });
  });

  it('producto borrado o color que ya no está: no toca nada', async () => {
    const t = conProducto(null);
    expect(await t.svc.aplicarFotos(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'agregar' }, [FOTO('a')])).toMatchObject({ ok: false });
    const t2 = conProducto(remera());
    expect(await t2.svc.aplicarFotos(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'agregar', valor: 'Verde' }, [FOTO('a')])).toMatchObject({ ok: false });
    expect(t2.productos.addImage).not.toHaveBeenCalled();
  });
});
