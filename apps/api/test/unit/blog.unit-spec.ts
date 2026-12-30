import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { BlogBorradorService, leFaltanTildes, leerBorrador } from '../../src/blog/blog-borrador.service';
import { BlogService, direccionDeNota } from '../../src/blog/blog.service';
import { GuardarNotaDto } from '../../src/blog/dto/blog.dto';
import * as generacion from '../../src/orbi/llm/text-generation';

const nota = (over: Partial<GuardarNotaDto> = {}): GuardarNotaDto => ({
  title: 'Cómo ir del aeropuerto al centro', excerpt: '', sections: [{ titulo: '', texto: 'Son 25 minutos.' }],
  imageUrl: null, productId: null, status: 'DRAFT', ...over,
});

function armar(industry = 'turismo') {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ industry, name: 'Traslados X' }), findFirst: jest.fn().mockResolvedValue({ id: 'b1', industry }) },
    product: { findFirst: jest.fn().mockResolvedValue({ id: 'p1' }), findMany: jest.fn().mockResolvedValue([{ name: 'Aeropuerto' }]) },
    branch: { findFirst: jest.fn().mockResolvedValue({ address: 'Puerto Iguazú' }) },
    blogPost: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue({ id: 'n1', publishedAt: null }),
      create: jest.fn(({ data }) => Promise.resolve(data)),
      update: jest.fn(({ data }) => Promise.resolve(data)),
      delete: jest.fn().mockResolvedValue({}),
    },
  };
  return { prisma, blog: new BlogService(prisma as never) };
}

describe('BlogService', () => {
  it('la dirección sale del título, y con dos iguales la segunda suma un número', async () => {
    const { prisma, blog } = armar();
    expect(direccionDeNota('¿Qué llevar a Cataratas?')).toBe('que-llevar-a-cataratas');
    expect(direccionDeNota('¡¡!!')).toBe('nota');
    prisma.blogPost.findMany.mockResolvedValue([{ slug: 'como-ir-del-aeropuerto-al-centro' }]);
    expect(await blog.crear('b1', nota())).toMatchObject({ slug: 'como-ir-del-aeropuerto-al-centro-2', publishedAt: null });
  });

  it('si otra nota gana la misma dirección en el mismo momento, prueba con la siguiente', async () => {
    const { prisma, blog } = armar();
    prisma.blogPost.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'x' }));
    expect(await blog.crear('b1', nota())).toMatchObject({ slug: 'como-ir-del-aeropuerto-al-centro-2' });
  });

  it('ya publicada, cambiar el título no cambia la dirección', async () => {
    const { prisma, blog } = armar();
    const publicada = new Date('2026-12-01');
    prisma.blogPost.findFirst.mockResolvedValue({ id: 'n1', publishedAt: publicada });
    const guardada = await blog.editar('b1', 'n1', nota({ title: 'Otro título', status: 'PUBLISHED' }));
    expect(guardada).not.toHaveProperty('slug');
    expect(guardada).not.toHaveProperty('publishedAt');
  });

  it('no publica con datos por completar ni sin texto, pero sí los guarda como borrador', async () => {
    const { blog } = armar();
    const conMarca = [{ titulo: '', texto: 'La entrada cuesta [COMPLETAR: precio].' }];
    await expect(blog.crear('b1', nota({ sections: conMarca, status: 'PUBLISHED' }))).rejects.toThrow(/por completar/);
    await expect(blog.crear('b1', nota({ sections: [{ titulo: 'Solo título', texto: ' ' }], status: 'PUBLISHED' }))).rejects.toThrow(/texto/);
    await expect(blog.crear('b1', nota({ sections: conMarca }))).resolves.toMatchObject({ status: 'DRAFT' });
  });

  it('no toca notas ni destinos de otro negocio', async () => {
    const { prisma, blog } = armar();
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(blog.crear('b1', nota({ productId: 'ajeno' }))).rejects.toThrow(/destino/);
    prisma.blogPost.findFirst.mockResolvedValue(null);
    await expect(blog.borrar('b1', 'ajena')).rejects.toThrow(/No encontramos/);
    expect(prisma.blogPost.findFirst.mock.calls[0][0].where).toEqual({ id: 'ajena', businessId: 'b1' });
    expect(prisma.blogPost.delete).not.toHaveBeenCalled();
  });

  it('es solo de Traslados', async () => {
    const { blog } = armar('indumentaria');
    await expect(blog.listar('b1')).rejects.toThrow(/Traslados/);
    await expect(blog.listarPublicas('ropa')).resolves.toEqual({ items: [] });
  });

  it('el sitio muestra solo lo publicado', async () => {
    const { prisma, blog } = armar();
    await blog.listarPublicas('x');
    expect(prisma.blogPost.findMany.mock.calls[0][0].where).toEqual({ businessId: 'b1', status: 'PUBLISHED' });
    prisma.blogPost.findFirst.mockResolvedValue(null);
    await expect(blog.verPublica('x', 'borrador')).rejects.toThrow(/No encontramos/);
    expect(prisma.blogPost.findFirst.mock.calls[0][0].where).toMatchObject({ status: 'PUBLISHED' });
  });
});

describe('GuardarNotaDto', () => {
  const errores = (x: object) => validateSync(plainToInstance(GuardarNotaDto, x)).map((e) => e.property);
  it('acepta sin foto ni destino, y rechaza una foto que no es https', () => {
    expect(errores(nota())).toEqual([]);
    expect(errores(nota({ imageUrl: 'javascript:alert(1)' }))).toEqual(['imageUrl']);
    expect(errores({ ...nota(), sections: [{ titulo: 1, texto: 'x' }] })).toEqual(['sections']);
  });
});

describe('leerBorrador', () => {
  it('limpia el formato que el modelo agrega y descarta partes vacías', () => {
    expect(leerBorrador('```json\n{"title":"**Hola**","excerpt":"x","sections":[{"titulo":"## Sub","texto":"- **uno**"},{"titulo":"nada"},{"titulo":"","texto":"b"},{"titulo":"","texto":"c"}]}\n```'))
      .toEqual({ title: 'Hola', excerpt: 'x', sections: [{ titulo: 'Sub', texto: '- uno' }, { titulo: '', texto: 'b' }, { titulo: '', texto: 'c' }] });
  });
  it.each(['no es json', '{}', '{"title":"x","sections":[]}', '{"title":"x","sections":[{"titulo":"","texto":"todo junto"}]}', 'null'])('no sirve: %s', (x) => expect(leerBorrador(x)).toBeNull());
});

describe('BlogBorradorService', () => {
  const BUENO = JSON.stringify({ title: 'T', excerpt: '', sections: ['a', 'b', 'c'].map((texto) => ({ titulo: '', texto })) });
  const generar = jest.spyOn(generacion, 'generarTexto');
  afterAll(() => generar.mockRestore());
  const servicio = (entra = true) => {
    const { prisma, blog } = armar();
    const cuota = { consumir: jest.fn().mockResolvedValue(entra), devolver: jest.fn() };
    const metering = { track: jest.fn() };
    const svc = new BlogBorradorService(prisma as never, blog, { get: () => undefined } as never, cuota as never, metering as never);
    return { svc, cuota, metering, prisma };
  };

  it('le pasa al modelo lo que el dueño cargó y mide el consumo', async () => {
    const { svc, metering, prisma } = servicio();
    prisma.product.findFirst.mockResolvedValue({ name: 'Cataratas', description: null, specs: [{ label: 'Distancia', value: '18 km' }, 'roto'] });
    generar.mockResolvedValueOnce({ text: BUENO, viaFallback: false, provider: 'gemini', model: 'm', promptTokens: 10, completionTokens: 5 });
    await expect(svc.escribir('b1', { tema: 'Qué llevar', productId: 'p1' })).resolves.toMatchObject({ title: 'T' });
    const { user } = generar.mock.calls[0][1];
    for (const dato of ['Qué llevar', 'Traslados X', 'Puerto Iguazú', 'Aeropuerto', 'Distancia: 18 km']) expect(user).toContain(dato);
    expect(metering.track).toHaveBeenCalledTimes(2);
  });

  it('si el modelo falla o contesta algo ilegible, no descuenta la ayuda del día', async () => {
    const { svc, cuota } = servicio();
    generar.mockRejectedValueOnce(new Error('caído'));
    await expect(svc.escribir('b1', { tema: 'Qué llevar' })).rejects.toThrow(/no pudo escribir/);
    generar.mockResolvedValueOnce({ text: 'perdón', viaFallback: false }).mockResolvedValueOnce({ text: '{}', viaFallback: false });
    await expect(svc.escribir('b1', { tema: 'Qué llevar' })).rejects.toThrow(/no pudo escribir/);
    expect(cuota.devolver).toHaveBeenCalledTimes(2);
  });

  it('si el primero no sirve, prueba una vez más con la misma ayuda', async () => {
    const { svc, cuota } = servicio();
    generar.mockResolvedValueOnce({ text: 'perdón', viaFallback: false }).mockResolvedValueOnce({ text: BUENO, viaFallback: false });
    await expect(svc.escribir('b1', { tema: 'Qué llevar' })).resolves.toMatchObject({ title: 'T' });
    expect(cuota.consumir).toHaveBeenCalledTimes(1);
    expect(cuota.devolver).not.toHaveBeenCalled();
  });

  it('un texto sin tildes se vuelve a pedir, y si no sale mejor se entrega igual', async () => {
    const con = (texto: string) => JSON.stringify({ title: 'T', excerpt: '', sections: [1, 2, 3].map(() => ({ titulo: '', texto: texto.repeat(6) })) });
    const mal = con('Tambien conviene ir con calzado comodo. ');
    const bien = con('También conviene ir con calzado cómodo. ');
    expect([mal, bien].map((t) => leFaltanTildes(leerBorrador(t)!))).toEqual([true, false]);

    const { svc, cuota } = servicio();
    generar.mockResolvedValueOnce({ text: mal, viaFallback: false }).mockResolvedValueOnce({ text: bien, viaFallback: false });
    expect((await svc.escribir('b1', { tema: 'Qué llevar' })).sections[0].texto).toContain('También');
    generar.mockResolvedValueOnce({ text: mal, viaFallback: false }).mockRejectedValueOnce(new Error('caído'));
    expect((await svc.escribir('b1', { tema: 'Qué llevar' })).sections[0].texto).toContain('Tambien');
    expect(cuota.devolver).not.toHaveBeenCalled();
  });

  it('pasado el tope del día no llama al modelo', async () => {
    const { svc } = servicio(false);
    generar.mockClear();
    await expect(svc.escribir('b1', { tema: 'Qué llevar' })).rejects.toThrow(/máximo/);
    expect(generar).not.toHaveBeenCalled();
  });
});
