import { analizarPagina, malUbicados, mensajeDelAnalisis, mensajeDelAnalisisDeReservas, pideAnalisisDeLaPagina, type DatosDelAnalisis } from '../../src/weekly-reports/analisis-de-la-pagina';

const CATEGORIAS = [{ id: 'c1', nombre: 'Relojes' }, { id: 'c2', nombre: 'Árboles de la vida' }, { id: 'c3', nombre: 'Cuadros ' }];
const producto = (nombre: string, categoriaId = 'c3', extra = {}) => ({ nombre, fotos: 3, descripcion: 'De cuarzo molido, 40 x 60 cm, con marco.', categoriaId, ...extra });
const datos = (extra: Partial<DatosDelAnalisis> = {}): DatosDelAnalisis => ({
  productos: Array.from({ length: 10 }, (_, i) => producto(`Cuadro ${i + 1}`)),
  tieneLogo: true, bannerConFoto: true, categorias: 3, promosActivas: 1, tieneInstagram: true, esTurismo: false,
  carteles: [{ titulo: 'Taller', conFoto: true }], enOferta: 0, nombresDeCategorias: CATEGORIAS, sinPagoOnline: false, panel: null,
  ...extra,
});

describe('análisis de la página', () => {
  it('dice lo que está bien, lo que mejoraría y cómo llegar a más gente, sin mandar a hablar con nadie', () => {
    const t = mensajeDelAnalisis(datos({ sinPagoOnline: true }));
    expect(t).toContain('ya tenés 10 productos publicados, la portada tiene una foto tuya y está ordenado por categorías');
    expect(t).toContain('1. Hoy no te pueden pagar con tarjeta');
    expect(t).toMatch(/publicidad en Instagram/);
    expect(t).toContain('*analizá mi página*');
    // El cierre no invita a que conteste el equipo: lo que quiera cambiar lo resuelve Orbi, o su panel si no lo tiene.
    expect(t).toContain('escribilo por acá y te ayudo en el momento');
    expect(t).not.toMatch(/persona del equipo|hablar con una persona|te ayudemos/);
    const sinOrbi = mensajeDelAnalisis(datos({ panel: 'https://sol.orbita.site/panel' }));
    expect(sinOrbi).toContain('desde tu panel:\nhttps://sol.orbita.site/panel');
    expect(sinOrbi).not.toContain('te ayudo en el momento');
    expect(t.length).toBeLessThan(4096);
  });

  it('avisa de los carteles de la portada sin foto, y del de ofertas si no hay ninguna', () => {
    const carteles = [{ titulo: 'Taller', conFoto: true }, { titulo: 'Recién llegados', conFoto: false }, { titulo: 'Ofertas flash', conFoto: false }];
    const t = mensajeDelAnalisis(datos({ carteles, promosActivas: 0 }));
    expect(t).toContain('3 carteles y 2 están sin foto («Recién llegados» y «Ofertas flash»)');
    expect(t).toContain('«Ofertas flash» no lleva a nada');
    expect(mensajeDelAnalisis(datos({ carteles, promosActivas: 0, enOferta: 2 }))).not.toContain('no lleva a nada');
    // Ninguno tiene foto: ya lo dice la revisión general, no se repite.
    expect(mensajeDelAnalisis(datos({ bannerConFoto: false, carteles: carteles.slice(1) }))).not.toContain('van pasando');
  });

  it('encuentra un producto en la categoría equivocada, sin opinar de cómo ordena cada uno', () => {
    const d = (productos: DatosDelAnalisis['productos']) => malUbicados({ productos, nombresDeCategorias: CATEGORIAS });
    expect(d([producto('Relojes personalizados', 'c2'), producto('Reloj de ágata', 'c1'), producto('Cuadro con reloj', 'c3'), producto('Árbol de la vida', 'c2')]))
      .toEqual([{ producto: 'Relojes personalizados', esta: 'Árboles de la vida', iria: 'Relojes' }]);
    expect(d(Array.from({ length: 4 }, () => producto('Reloj', 'c2')))).toEqual([]);
  });

  it('sin nada cargado dice solo eso; completa, que ahora falta que la vean', () => {
    expect(mensajeDelAnalisis(datos({ productos: [], sinPagoOnline: true }))).not.toContain('tarjeta');
    expect(mensajeDelAnalisis(datos())).toContain('está muy completa');
  });

  it('a Traslados le habla de destinos y a los de reservas de lo suyo', () => {
    const t = mensajeDelAnalisis(datos({ esTurismo: true, promosActivas: 0, categorias: 0, nombresDeCategorias: [] }));
    expect(t).toContain('10 destinos publicados');
    expect(t).not.toMatch(/tienda|producto|vend|stock/i);
    const r = mensajeDelAnalisisDeReservas({ cargados: 0, esTurnos: true, tieneLogo: false, tieneInstagram: false, panel: null });
    expect(r).toContain('ninguna agenda');
    expect(r).not.toMatch(/producto|tienda/i);
  });

  it('se puede escribir en vez de tocar', () => {
    for (const t of ['Analizá mi página', 'analiza mi pagina', 'analizar mi página', 'Miren mi página', 'podés revisar mi página?', 'analizá mi tienda']) expect([t, pideAnalisisDeLaPagina(t)]).toEqual([t, true]);
    for (const t of ['analizá mis ventas', 'cambiá la foto de la página', 'mirá la foto', 'hola', '', undefined]) expect([t, pideAnalisisDeLaPagina(t)]).toEqual([t, false]);
  });

  it('lee solo lo de ese negocio', async () => {
    const prisma = {
      business: { findFirst: jest.fn().mockResolvedValue({ mode: 'FULL', subdomain: 'sol', industry: 'Artesanías', reservasConfig: [], _count: { reservasRecursos: 0 } }), findUnique: jest.fn().mockResolvedValue({ industry: 'turnos' }) },
      subscription: { findUnique: jest.fn().mockResolvedValue({ origin: 'CHECKOUT', turnosPlan: 'independiente', turnosAvanzado: true }) },
      storefrontConfig: { findFirst: jest.fn().mockResolvedValue({ logoUrl: 'x', heroSlides: [{ titulo: 'A', img: 'x' }, { titulo: 'Recién llegados,\nlistos' }] }) },
      businessConfig: { findFirst: jest.fn().mockResolvedValue({ instagram: 'x', acceptsMercadopago: false, acceptsCard: false }) },
      product: { findMany: jest.fn().mockResolvedValue([{ name: 'Relojes personalizados', description: 'x', categoryId: 'c2', _count: { images: 1 } }]), count: jest.fn().mockResolvedValue(0) },
      category: { count: jest.fn().mockResolvedValue(2), findMany: jest.fn().mockResolvedValue(CATEGORIAS.map((c) => ({ id: c.id, name: c.nombre }))) },
      discount: { count: jest.fn().mockResolvedValue(0) },
      businessAddon: { findFirst: jest.fn().mockResolvedValue({ id: 'a1' }) },
    };
    const t = await analizarPagina(prisma as never, 'b1');
    expect(t).toContain('«Recién llegados, listos»');
    expect(t).toContain('pasarlo a «Relojes»');
    expect(t).toContain('te ayudo en el momento');
    prisma.businessAddon.findFirst.mockResolvedValue(null);
    expect(await analizarPagina(prisma as never, 'b1')).toContain('https://sol.orbita.site/panel');
    for (const m of [prisma.product.findMany, prisma.product.count, prisma.category.findMany, prisma.storefrontConfig.findFirst]) expect(m.mock.calls[0][0].where.businessId).toBe('b1');
    prisma.business.findFirst.mockResolvedValue({ mode: 'FULL', subdomain: 'sol', reservasConfig: [{ modulo: 'TURNOS' }], _count: { reservasRecursos: 2 } });
    const conAvanzado = await analizarPagina(prisma as never, 'b1');
    expect(conAvanzado).toContain('2 agendas para reservar');
    expect(conAvanzado).toContain('te ayudo en el momento');
    prisma.subscription.findUnique.mockResolvedValue({ origin: 'CHECKOUT', turnosPlan: 'independiente', turnosAvanzado: false });
    expect(await analizarPagina(prisma as never, 'b1')).toContain('desde tu panel');
  });
});
