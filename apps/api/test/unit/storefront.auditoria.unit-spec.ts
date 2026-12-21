import { NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { StorefrontService } from '../../src/storefront/storefront.service';
import { StorefrontProductsQueryDto } from '../../src/storefront/dto/storefront-products-query.dto';
import { ValidateCartDto } from '../../src/storefront/dto/validate-cart.dto';

// Auditoría interna 2026-09-10, ítem `api.storefront`.
//
// El frontend esconde las tiendas nunca publicadas o pausadas, pero la API
// servía igual su catálogo (productos, precios, stock, categorías, cupones)
// a quien lo pidiera por el slug.

const UUID = '8b1f0f1e-3b8a-4f7e-9d6e-1f2a3b4c5d6e';

function tienda(estado: { isActive: boolean; isPaused: boolean }) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'biz-1', name: 'T', subdomain: 't', mode: 'FULL', ...estado }) },
    storefrontConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    businessConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    branch: { findFirst: jest.fn().mockResolvedValue(null) },
    category: { findMany: jest.fn().mockResolvedValue([]) },
    discount: { findMany: jest.fn().mockResolvedValue([]) },
  };
  return { svc: new StorefrontService(prisma as any, {} as any, {} as any, { pixelPublico: async () => null } as any), prisma };
}

describe('Catálogo de una tienda no publicada o pausada', () => {
  it.each([
    ['nunca publicada', { isActive: false, isPaused: false }],
    ['pausada o suspendida', { isActive: true, isPaused: true }],
  ])('%s: productos, detalle, categorías, cupones, links y carrito dan 404', async (_c, estado) => {
    const { svc, prisma } = tienda(estado);
    await expect(svc.listProducts('t', {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.getProduct('t', UUID)).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.listCategories('t')).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.listCoupons('t')).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.exclusiveDiscount('t', 'PROMO')).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.discountLanding('t', UUID)).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.validateCart('t', [{ variantId: UUID, quantity: 1 }])).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.category.findMany).not.toHaveBeenCalled();
  });

  it('la config sigue respondiendo (el frontend la usa para mostrar "tienda pausada")', async () => {
    const { svc } = tienda({ isActive: true, isPaused: true });
    const cfg = await svc.getConfig('t');
    expect(cfg.business).toMatchObject({ isActive: true, isPaused: true });
  });

  it('una tienda publicada y en línea sirve su catálogo', async () => {
    const { svc, prisma } = tienda({ isActive: true, isPaused: false });
    await expect(svc.listCategories('t')).resolves.toEqual([]);
    expect(prisma.category.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { businessId: 'biz-1', isActive: true } }));
  });

  it('no devuelve categorías sin productos publicados (productCount === 0)', async () => {
    const { svc, prisma } = tienda({ isActive: true, isPaused: false });
    prisma.category.findMany.mockResolvedValue([
      { id: 'cat-1', name: 'Con productos', slug: 'con-prod', icon: null, color: null, imageUrl: null, parentId: null, _count: { products: 3 } },
      { id: 'cat-2', name: 'Sin productos', slug: 'sin-prod', icon: null, color: null, imageUrl: null, parentId: null, _count: { products: 0 } },
    ]);
    const res = await svc.listCategories('t');
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('cat-1');
    expect(res[0].productCount).toBe(3);
  });

  it('conserva las madres sin productos propios cuando alguna hija sí tiene (para armar el árbol)', async () => {
    const { svc, prisma } = tienda({ isActive: true, isPaused: false });
    const c = (id: string, parentId: string | null, products: number) =>
      ({ id, name: id, slug: id, icon: null, color: null, imageUrl: null, parentId, _count: { products } });
    prisma.category.findMany.mockResolvedValue([
      c('mujer', null, 0), c('mujer-jeans', 'mujer', 3), c('mujer-tops', 'mujer', 0),
      c('hombre', null, 0), c('hombre-vacia', 'hombre', 0),
      c('nieta-madre', 'mujer-tops', 0), c('nieta', 'nieta-madre', 2),
    ]);
    const res = await svc.listCategories('t');
    // 'mujer-tops' no tiene productos pero es ancestra de 'nieta'; 'hombre' y su hija vacía no entran.
    expect(res.map((x) => x.id)).toEqual(['mujer', 'mujer-jeans', 'mujer-tops', 'nieta-madre', 'nieta']);
    expect(res.find((x) => x.id === 'mujer')).toMatchObject({ parentId: null, productCount: 0 });
  });

  it('el resto de los negocios que resuelven por slug (seguimiento, arrepentimiento) no pasan por el filtro', async () => {
    const { svc } = tienda({ isActive: true, isPaused: true });
    await expect(svc.resolveBusinessId('t')).resolves.toBe('biz-1');
  });
});

// Cartelitos "Envíos"/"Cambios" de la ficha de producto (antes "24-72 hs" /
// "30 días gratis" fijos en ProductoDetalle.tsx) — el dueño los carga en
// Configuración → Envíos/Devoluciones y getConfig() los tiene que pasar tal
// cual al storefront, null incluido (el frontend cae a su propio default).
describe('getConfig expone los cartelitos configurables de Envíos/Cambios', () => {
  it('pasa shippingEstimateText y returnsWindowText tal cual vienen de BusinessConfig', async () => {
    const { svc, prisma } = tienda({ isActive: true, isPaused: false });
    (prisma.businessConfig.findUnique as jest.Mock).mockResolvedValue({
      shippingEstimateText: '48-72 hs', returnsWindowText: '15 días gratis',
      acceptsMercadopago: false, acceptsCash: false, acceptsTransfer: false, acceptsPickup: false,
      acceptsCoordinateLater: false, ivaDisabled: true, enabledCarriers: [], pickupPaymentMethods: [],
    });
    const cfg = await svc.getConfig('t');
    expect(cfg.shipping).toMatchObject({ shippingEstimateText: '48-72 hs' });
    expect(cfg.payment).toMatchObject({ returnsWindowText: '15 días gratis' });
  });

  it('sin cargar (null): getConfig los pasa igual en null, no inventa un default acá', async () => {
    const { svc, prisma } = tienda({ isActive: true, isPaused: false });
    (prisma.businessConfig.findUnique as jest.Mock).mockResolvedValue({
      shippingEstimateText: null, returnsWindowText: null,
      acceptsMercadopago: false, acceptsCash: false, acceptsTransfer: false, acceptsPickup: false,
      acceptsCoordinateLater: false, ivaDisabled: true, enabledCarriers: [], pickupPaymentMethods: [],
    });
    const cfg = await svc.getConfig('t');
    expect(cfg.shipping?.shippingEstimateText).toBeNull();
    expect(cfg.payment?.returnsWindowText).toBeNull();
  });
});

describe('DTOs públicos', () => {
  const errores = async (cls: any, body: object) => (await validate(plainToInstance(cls, body))).map((e) => e.property);

  it('la búsqueda y el código de descuento tienen tope', async () => {
    expect(await errores(StorefrontProductsQueryDto, { search: 'x'.repeat(101) })).toContain('search');
    expect(await errores(StorefrontProductsQueryDto, { discountCode: 'x'.repeat(65) })).toContain('discountCode');
    expect(await errores(StorefrontProductsQueryDto, { search: 'remera' })).toEqual([]);
  });

  it('el carrito tiene los mismos topes que el checkout', async () => {
    expect(await errores(ValidateCartDto, { items: [{ variantId: UUID, quantity: 1_000_000 }] })).toContain('items');
    expect(await errores(ValidateCartDto, { items: Array.from({ length: 101 }, () => ({ variantId: UUID, quantity: 1 })) })).toContain('items');
    expect(await errores(ValidateCartDto, { items: [{ variantId: UUID, quantity: 2 }], couponCode: 'x'.repeat(65) })).toContain('couponCode');
  });
});
