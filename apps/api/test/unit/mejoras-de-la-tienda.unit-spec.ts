import { esPedidoDeConsejos, mejorasPara, mensajeDeMejoras, revisarTienda, type DatosDeLaTienda } from '../../src/weekly-reports/mejoras-de-la-tienda';

const producto = (nombre: string, extra: Partial<DatosDeLaTienda['productos'][number]> = {}) => ({
  nombre,
  fotos: 3,
  descripcion: 'Una descripción con medidas, material y talles.',
  categoriaId: 'c1',
  ...extra,
});

const completa = (extra: Partial<DatosDeLaTienda> = {}): DatosDeLaTienda => ({
  productos: Array.from({ length: 12 }, (_, i) => producto(`Producto ${i + 1}`, { categoriaId: `c${i % 3}` })),
  tieneLogo: true,
  bannerConFoto: true,
  categorias: 3,
  promosActivas: 1,
  tieneInstagram: true,
  esTurismo: false,
  ...extra,
});

describe('mejoras de la tienda: las reglas', () => {
  it('una tienda completa no tiene nada para mejorar, y el mensaje lo dice', () => {
    expect(mejorasPara(completa())).toEqual([]);
    expect(mensajeDeMejoras([])).toContain('compartirla');
  });

  it('sin productos, solo eso', () => {
    expect(mejorasPara(completa({ productos: [], tieneLogo: false }))).toEqual([expect.stringContaining('no tenés productos publicados')]);
  });

  it('lo que más pesa va primero: productos sin foto, después sin descripción, después el logo', () => {
    const d = completa({
      tieneLogo: false,
      productos: [producto('Termo'), producto('Mate', { fotos: 0 }), producto('Bombilla', { descripcion: 'linda' }), ...completa().productos],
    });
    const m = mejorasPara(d);
    expect(m).toHaveLength(3);
    expect(m[0]).toBe('«Mate» no tiene foto. Sin foto casi nadie compra: subile una desde Catálogo en el panel.');
    expect(m[1]).toContain('«Bombilla» no tiene descripción');
    expect(m[2]).toContain('logo');
  });

  it('nombra hasta dos productos y cuenta el resto', () => {
    const sinFoto = ['A', 'B', 'C', 'D'].map((n) => producto(n, { fotos: 0 }));
    expect(mejorasPara(completa({ productos: [...sinFoto, ...completa().productos] }))[0]).toMatch(/^«A», «B» y 2 más no tienen foto/);
  });

  it('una sola foto avisa solo cuando es lo común en la tienda', () => {
    const pocas = completa({ productos: [producto('X', { fotos: 1 }), ...completa().productos] });
    expect(mejorasPara(pocas).join(' ')).not.toContain('una sola foto');
    const muchas = completa({ productos: completa().productos.map((p) => ({ ...p, fotos: 1 })) });
    expect(mejorasPara(muchas)[0]).toContain('tienen una sola foto');
  });

  it('banner, categorías, pocos productos, promos e Instagram', () => {
    const d = completa({
      bannerConFoto: false,
      categorias: 1,
      promosActivas: 0,
      tieneInstagram: false,
      productos: completa().productos.map((p) => ({ ...p, categoriaId: null })),
    });
    const m = mejorasPara(d, 10);
    expect(m.some((x) => x.includes('banner'))).toBe(true);
    expect(m.some((x) => x.includes('categorías'))).toBe(true);
    expect(m.some((x) => x.includes('promo activa'))).toBe(true);
    expect(m.some((x) => x.includes('Instagram'))).toBe(true);
    expect(mejorasPara(completa({ productos: [producto('Uno')] }), 10)).toContain(
      'Tenés 1 producto. Con más variedad la tienda se ve más completa y la gente vuelve a mirar.',
    );
  });

  it('en Turismo no habla de banner, categorías, promos ni cantidad de productos', () => {
    const m = mejorasPara(completa({ esTurismo: true, bannerConFoto: false, categorias: 0, promosActivas: 0, productos: [producto('Cataratas', { fotos: 0 })] }), 10);
    expect(m).toEqual(['«Cataratas» no tiene foto. Sin foto casi nadie consulta: subile una desde Destinos en el panel.']);
  });

  it('el mensaje de WhatsApp las numera', () => {
    expect(mensajeDeMejoras(['Uno.', 'Dos.'])).toContain('1. Uno.\n\n2. Dos.');
  });
});

describe('mejoras de la tienda: el pedido por WhatsApp', () => {
  it('reconoce cuando piden consejos para la tienda', () => {
    for (const t of [
      '¿Cómo mejoro mi tienda?',
      'Qué consejos me das para mejorar la tienda?',
      'tips para vender más',
      'qué le falta a mi página?',
      'alguna sugerencia para el catálogo?',
    ])
      expect(esPedidoDeConsejos(t)).toBe(true);
  });

  it('no confunde un cambio ni otra cosa con un pedido de consejos', () => {
    for (const t of ['mejorá la foto del termo en la tienda', 'cambiá el precio del mate', 'hola', 'me pasás el link de la tienda', 'consejos'])
      expect(esPedidoDeConsejos(t)).toBe(false);
  });
});

describe('mejoras de la tienda: la lectura', () => {
  it('lee solo productos a la vista del negocio y detecta el banner con foto', async () => {
    const prisma = {
      product: { findMany: jest.fn().mockResolvedValue([{ name: 'Termo', description: null, categoryId: null, _count: { images: 2 } }]) },
      storefrontConfig: { findFirst: jest.fn().mockResolvedValue({ logoUrl: ' ', heroSlides: [{ titulo: 'Hola', img: 'https://x/y.jpg' }] }) },
      category: { count: jest.fn().mockResolvedValue(2) },
      discount: { count: jest.fn().mockResolvedValue(0) },
      businessConfig: { findFirst: jest.fn().mockResolvedValue(null) },
      business: { findFirst: jest.fn().mockResolvedValue({ industry: 'Indumentaria' }) },
    };
    const d = await revisarTienda(prisma as never, 'b1');
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { businessId: 'b1', deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } } }),
    );
    expect(d).toEqual({
      productos: [{ nombre: 'Termo', fotos: 2, descripcion: null, categoriaId: null, foto: null }],
      tieneLogo: false,
      bannerConFoto: true,
      categorias: 2,
      promosActivas: 0,
      tieneInstagram: false,
      esTurismo: false,
    });

    // «Sumá tu Instagram» no sale si lo cargó, ni si conectó la cuenta para los mensajes.
    const loPide = async (instagram: string | null, status?: string) => {
      prisma.businessConfig.findFirst.mockResolvedValue({ instagram });
      prisma.business.findFirst.mockResolvedValue({ industry: null, instagramConnection: status ? { status } : null });
      return mejorasPara(await revisarTienda(prisma as never, 'b1'), 20).some((m) => m.includes('Sumá tu Instagram'));
    };
    expect(await loPide('mi_tienda')).toBe(false);
    expect(await loPide(null, 'ACTIVE')).toBe(false);
    expect(await loPide(' ')).toBe(true);
    expect(await loPide(null, 'DISCONNECTED')).toBe(true);
  });
});
