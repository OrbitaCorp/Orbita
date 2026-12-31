import { analizarPagina, analizarReservas, analizarTienda, contestarElAnalisis, linkDelAnalisis, malUbicados, mensajeDelAnalisis, negocioDelAnalisis, pideAnalisisDeLaPagina, type DatosDelAnalisis } from '../../src/weekly-reports/analisis-de-la-pagina';

const CATEGORIAS = [{ id: 'c1', nombre: 'Relojes' }, { id: 'c2', nombre: 'Árboles de la vida' }, { id: 'c3', nombre: 'Cuadros ' }];
const producto = (nombre: string, categoriaId = 'c3', extra = {}) => ({ nombre, fotos: 3, descripcion: 'De cuarzo molido, 40 x 60 cm, con marco.', categoriaId, foto: 'https://x/f.jpg', ...extra });
const datos = (extra: Partial<DatosDelAnalisis> = {}): DatosDelAnalisis => ({
  productos: Array.from({ length: 10 }, (_, i) => producto(`Cuadro ${i + 1}`)),
  tieneLogo: true, bannerConFoto: true, categorias: 3, promosActivas: 1, tieneInstagram: true, esTurismo: false,
  carteles: [{ titulo: 'Taller', foto: 'https://x/t.jpg' }], enOferta: 0, nombresDeCategorias: CATEGORIAS, sinPagoOnline: false,
  ...extra,
});
const ID = '11111111-2222-4333-8444-555555555555';
const config = (o: Record<string, string> = {}) => ({ get: (k: string) => ({ JWT_SECRET: 'secreto', FRONTEND_URL: 'https://orbita.site/', ...o })[k] });
const titulos = (d: DatosDelAnalisis) => analizarTienda(d).mejoras.map((m) => m.titulo);

describe('análisis de la página', () => {
  it('dice lo que está bien y lo que mejoraría', () => {
    const a = analizarTienda(datos({ sinPagoOnline: true }));
    expect(a.bien).toEqual(['Ya tenés 10 productos publicados', 'La portada tiene una foto tuya', 'Está ordenada por categorías', 'Casi todo tiene su descripción', 'Tiene tu logo']);
    expect(a.mejoras.map((m) => [m.titulo, m.donde])).toEqual([['Cobrá con tarjeta', ['configuracion', 'pagos']]]);
    expect(analizarTienda(datos()).mejoras).toEqual([]);
  });

  it('avisa de los carteles de la portada sin foto, y del de ofertas si no hay ninguna', () => {
    const carteles = [{ titulo: 'Taller', foto: 'https://x/t.jpg' }, { titulo: 'Recién llegados', foto: null }, { titulo: 'Ofertas flash', foto: null }];
    const [m] = analizarTienda(datos({ carteles, promosActivas: 0 })).mejoras;
    expect(m.detalle).toContain('Van pasando 3 y 2 no tienen foto');
    expect(m.detalle).toContain('«Ofertas flash» no lleva a nada');
    expect(m.muestras).toEqual(carteles.map((c) => ({ nombre: c.titulo, foto: c.foto })));
    expect(analizarTienda(datos({ carteles, promosActivas: 0, enOferta: 2 })).mejoras[0].detalle).not.toContain('no lleva a nada');
    // Ninguno tiene foto: ya lo dice la revisión general, no se repite.
    expect(titulos(datos({ bannerConFoto: false, carteles: carteles.slice(1) }))).toEqual(['Poné una foto tuya en la portada']);
  });

  it('encuentra un producto en la categoría equivocada, sin opinar de cómo ordena cada uno', () => {
    const d = (productos: DatosDelAnalisis['productos']) => malUbicados({ productos, nombresDeCategorias: CATEGORIAS });
    expect(d([producto('Relojes personalizados', 'c2'), producto('Reloj de ágata', 'c1'), producto('Cuadro con reloj', 'c3'), producto('Árbol de la vida', 'c2')]))
      .toEqual([{ producto: 'Relojes personalizados', esta: 'Árboles de la vida', iria: 'Relojes' }]);
    expect(d(Array.from({ length: 4 }, () => producto('Reloj', 'c2')))).toEqual([]);
  });

  it('muestra los productos de los que habla, y sin nada cargado dice solo eso', () => {
    const [m] = analizarTienda(datos({ productos: [producto('Mate', 'c3', { fotos: 0, foto: null }), ...datos().productos] })).mejoras;
    expect(m).toMatchObject({ titulo: 'Ponele foto a 1 producto', donde: ['catalogo'], muestras: [{ nombre: 'Mate', foto: null }] });
    expect(titulos(datos({ productos: [], sinPagoOnline: true }))).toEqual(['Cargá tus primeros productos']);
  });

  it('a Traslados le habla de destinos y a los de reservas de lo suyo', () => {
    const t = JSON.stringify(analizarTienda(datos({ esTurismo: true, promosActivas: 0, categorias: 0, nombresDeCategorias: [], tieneInstagram: false, productos: [producto('Cataratas', 'x', { descripcion: null }), ...datos().productos] })));
    expect(t).toContain('11 destinos publicados');
    expect(t).toContain('Describí 1 destino');
    expect(t.replace(/"muestras":\[.*?\]/g, '')).not.toMatch(/tienda|producto|vend|stock/i);
    const r = JSON.stringify(analizarReservas({ cargados: 0, esTurnos: true, tieneLogo: false, tieneInstagram: false }));
    expect(r).toContain('Cargá tu primera agenda');
    expect(r).not.toMatch(/producto|tienda/i);
    expect(analizarReservas({ cargados: 2, esTurnos: false, tieneLogo: true, tieneInstagram: true }).bien[0]).toBe('Ya tenés 2 espacios para reservar');
  });

  it('por WhatsApp va corto, con el link, y no invita a que conteste el equipo', () => {
    const link = 'https://orbita.site/analisis/x';
    const t = mensajeDelAnalisis({ mejoras: 4, conOrbi: true, link });
    expect(t).toContain(`Te dejé acá 4 cosas para mejorar y cómo llegar a más gente:\n${link}`);
    expect(t).toContain('escribilo por acá y te ayudo en el momento');
    expect(t.length).toBeLessThan(260);
    const sinOrbi = mensajeDelAnalisis({ mejoras: 1, conOrbi: false, link });
    expect(sinOrbi).toContain('una cosa para mejorar');
    expect(sinOrbi).toContain('en tu panel');
    expect(sinOrbi).not.toContain('te ayudo en el momento');
    expect(mensajeDelAnalisis({ mejoras: 0, conOrbi: false, link })).toContain('Está muy completa');
    for (const x of [t, sinOrbi]) expect(x).not.toMatch(/persona|equipo|te ayudemos|tienda|producto/);
  });

  it('el link va firmado: con otro id, otra firma u otro secreto no abre', () => {
    const link = linkDelAnalisis(ID, config());
    expect(link).toMatch(/^https:\/\/orbita\.site\/analisis\/[\w-]{46}$/);
    const token = link.split('/').pop()!;
    expect(negocioDelAnalisis(token, config())).toBe(ID);
    const otro = linkDelAnalisis(ID.replace('11', '12'), config()).split('/').pop()!;
    expect(negocioDelAnalisis(otro.slice(0, 22) + token.slice(22), config())).toBeNull();
    expect(negocioDelAnalisis(token, config({ JWT_SECRET: 'otro' }))).toBeNull();
    for (const x of ['', 'x', `${token}a`, '../../etc']) expect(negocioDelAnalisis(x, config())).toBeNull();
  });

  it('se puede escribir en vez de tocar', () => {
    for (const t of ['Analizá mi página', 'analiza mi pagina', 'analizar mi página', 'Miren mi página', 'podés revisar mi página?', 'analizá mi tienda']) expect([t, pideAnalisisDeLaPagina(t)]).toEqual([t, true]);
    for (const t of ['analizá mis ventas', 'cambiá la foto de la página', 'mirá la foto', 'hola', '', undefined]) expect([t, pideAnalisisDeLaPagina(t)]).toEqual([t, false]);
  });

  it('lee solo lo de ese negocio, y cada mejora lleva a su pantalla del panel', async () => {
    const negocio = { name: 'Sol', mode: 'FULL', subdomain: 'sol', customDomains: [], industry: 'Artesanías', reservasConfig: [] as { modulo: string }[], _count: { reservasRecursos: 0 } };
    const prisma = {
      business: { findFirst: jest.fn().mockResolvedValue(negocio), findUnique: jest.fn().mockResolvedValue({ industry: 'turnos' }) },
      subscription: { findUnique: jest.fn().mockResolvedValue({ origin: 'CHECKOUT', turnosPlan: 'independiente', turnosAvanzado: true }) },
      storefrontConfig: { findFirst: jest.fn().mockResolvedValue({ logoUrl: 'x', heroSlides: [{ titulo: 'A', img: 'https://x/a.jpg' }, { titulo: 'Recién llegados,\nlistos' }] }) },
      businessConfig: { findFirst: jest.fn().mockResolvedValue({ instagram: 'x', acceptsMercadopago: false, acceptsCard: false }) },
      product: { findMany: jest.fn().mockResolvedValue([{ name: 'Relojes personalizados', description: 'x', categoryId: 'c2', _count: { images: 1 }, images: [{ url: 'https://x/r.jpg' }] }]), count: jest.fn().mockResolvedValue(0) },
      category: { count: jest.fn().mockResolvedValue(2), findMany: jest.fn().mockResolvedValue(CATEGORIAS.map((c) => ({ id: c.id, name: c.nombre }))) },
      discount: { count: jest.fn().mockResolvedValue(0) },
      businessAddon: { findFirst: jest.fn().mockResolvedValue({ id: 'a1' }) },
    };
    const a = (await analizarPagina(prisma as never, ID))!;
    expect(a.negocio).toEqual({ nombre: 'Sol', logoUrl: 'x', foto: 'https://x/a.jpg', url: 'https://sol.orbita.site' });
    expect(a.conOrbi).toBe(true);
    expect(a.mejoras[0]).toMatchObject({ link: 'https://sol.orbita.site/admin/ventas/configuracion?vista=apariencia', muestras: [{ nombre: 'A' }, { nombre: 'Recién llegados, listos', foto: null }] });
    expect(a.mejoras.find((m) => m.titulo.startsWith('Cambiá'))).toMatchObject({ link: 'https://sol.orbita.site/admin/ventas/catalogo', muestras: [{ foto: 'https://x/r.jpg' }] });
    for (const m of [prisma.product.findMany, prisma.product.count, prisma.category.findMany, prisma.storefrontConfig.findFirst]) expect(m.mock.calls[0][0].where.businessId).toBe(ID);
    expect(await contestarElAnalisis(prisma as never, config(), ID)).toContain(linkDelAnalisis(ID, config()));

    // La foto de ejemplo del diseño no es «una foto tuya».
    prisma.storefrontConfig.findFirst.mockResolvedValue({ logoUrl: 'x', heroSlides: [{ titulo: 'A', img: '/plantillas/vidriera.jpg' }] });
    const deEjemplo = (await analizarPagina(prisma as never, ID))!;
    expect(deEjemplo.bien).not.toContain('La portada tiene una foto tuya');
    expect(deEjemplo.mejoras.map((m) => m.titulo)).toContain('Poné una foto tuya en la portada');

    prisma.businessAddon.findFirst.mockResolvedValue(null);
    expect((await analizarPagina(prisma as never, ID))!.conOrbi).toBe(false);
    prisma.business.findFirst.mockResolvedValue({ ...negocio, reservasConfig: [{ modulo: 'TURNOS' }], _count: { reservasRecursos: 2 } });
    const t = (await analizarPagina(prisma as never, ID))!;
    expect(t.bien[0]).toBe('Ya tenés 2 agendas para reservar');
    expect(t.conOrbi).toBe(true);
    expect(t.mejoras[0].link).toBe('https://sol.orbita.site/panel');
    // De baja: no hay nada que mostrar.
    prisma.business.findFirst.mockResolvedValue(null);
    expect(await analizarPagina(prisma as never, ID)).toBeNull();
    expect(prisma.business.findFirst.mock.calls.every(([q]) => q.where.id === ID)).toBe(true);
  });
});
