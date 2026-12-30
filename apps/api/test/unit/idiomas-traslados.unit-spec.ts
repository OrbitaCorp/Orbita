const generarTexto = jest.fn();
jest.mock('../../src/orbi/llm/text-generation', () => ({ generarTexto: (...a: unknown[]) => generarTexto(...a) }));
import { IdiomasService } from '../../src/idiomas/idiomas.service';
import { textosDelSitio } from '../../src/idiomas/textos-del-sitio';
import { enTandas, leerTraduccion, traduccionSirve } from '../../src/idiomas/traducir';

const DESTINO = { name: 'Cataratas del Iguazú', description: 'Te esperamos 3 horas.', specs: [{ label: 'Distancia', value: '18 km' }, { label: 'Cuota', value: '18' }] };
const APARIENCIA = {
  tagline: null, heroSlides: [],
  homeTemplateData: { secciones: {
    turismoHero: { titulo: 'Viajá tranquilo', imagen: 'https://x/foto.jpg' },
    turismoVehiculo_0: { nombre: 'Toyota Corolla', foto: 'https://x/a.jpg', detalle: 'Baúl grande', aire: 'true' },
    turismoChofer_0: { nombre: 'Laura', descripcion: 'Maneja hace 10 años', whatsapp: '549' },
  } },
};

/** Una base de mentira que guarda de verdad las dos tablas. */
function armar({ avanzado = true, prendidos = ['en'], industry = 'turismo' } = {}) {
  const idiomas = new Set(prendidos);
  const guardadas: { language: string; hash: string; translated: string }[] = [];
  const prisma: any = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', industry, deletedAt: null }) },
    businessAddon: { findFirst: jest.fn().mockResolvedValue(avanzado ? { id: 'a' } : null) },
    siteLanguage: {
      findMany: jest.fn().mockImplementation(async () => [...idiomas].map((language) => ({ language }))),
      deleteMany: jest.fn().mockImplementation(({ where }) => { for (const i of [...idiomas]) if (!where.language.notIn.includes(i)) idiomas.delete(i); }),
      createMany: jest.fn().mockImplementation(({ data }) => data.forEach((d: any) => idiomas.add(d.language))),
    },
    siteTranslation: {
      findMany: jest.fn().mockImplementation(async ({ where }) => guardadas.filter((g) => g.language === where.language)),
      createMany: jest.fn().mockImplementation(async ({ data }) => { guardadas.push(...data); }),
    },
    storefrontConfig: { findUnique: jest.fn().mockResolvedValue(APARIENCIA) },
    businessConfig: { findUnique: jest.fn().mockResolvedValue({ scheduleText: null }) },
    category: { findMany: jest.fn().mockResolvedValue([]) },
    product: { findMany: jest.fn().mockResolvedValue([DESTINO]) },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const cuota = { consumir: jest.fn().mockResolvedValue(true) };
  const metering = { record: jest.fn(), registrar: jest.fn() };
  return { prisma, cuota, guardadas, svc: new IdiomasService(prisma, { get: () => undefined } as never, cuota as never, metering as never) };
}
const conLaIA = (traducir: (t: string) => string) =>
  generarTexto.mockImplementation(async (_c, o) => ({ text: JSON.stringify({ t: Object.fromEntries(Object.entries(JSON.parse(o.user)).map(([k, v]) => [k, traducir(v as string)])) }), viaFallback: false, provider: 'gemini', model: 'm' }));

beforeEach(() => { generarTexto.mockReset(); conLaIA((t) => `[en] ${t}`); });

describe('qué se traduce', () => {
  it('lo que escribió el dueño y ve el pasajero: ni nombres de autos o personas, ni links, ni números sueltos', () => {
    expect(textosDelSitio({ ...APARIENCIA, zonas: ['Puerto Iguazú'], destinos: [DESTINO, DESTINO] })).toEqual([
      'Viajá tranquilo', 'Puerto Iguazú', 'Cataratas del Iguazú', 'Baúl grande', 'Maneja hace 10 años', 'Te esperamos 3 horas.', 'Distancia', '18 km', 'Cuota',
    ]);
  });
  it('aguanta datos raros', () => {
    expect(textosDelSitio({ homeTemplateData: 'x', heroSlides: {}, zonas: [], destinos: [{ name: 'Foz', description: null, specs: [null, 'x'] }] })).toEqual(['Foz']);
  });
});

describe('una traducción con otro número no se publica', () => {
  it.each([
    ['Desde $5.000 por persona', 'From ARS 5,000 per person', true],
    ['Desde $5.000 por persona', 'From ARS 50,000 per person', false],
    ['Salimos a las 8 y volvemos a las 18', 'We leave at 8 and return at 18', true],
    ['Salimos a las 8 y volvemos a las 18', 'We leave at 8 and return at 6 pm', false],
    ['Hola', '', false],
  ])('%s → %s: %s', (a, b, sirve) => { expect(traduccionSirve(a, b)).toBe(sirve); });
  it('lee la respuesta aunque venga entre comillas de código, y descarta lo que no sirve', () => {
    expect([...leerTraduccion('```json\n{"t":{"0":"Airport","1":"20 km","2":5}}\n```', ['Aeropuerto', '18 km', 'Foz'])]).toEqual([['Aeropuerto', 'Airport']]);
    expect(leerTraduccion('no pude', ['a']).size).toBe(0);
  });
  it('arma tandas que no se pasan de largo', () => {
    expect(enTandas(Array(65).fill('ab')).map((t) => t.length)).toEqual([30, 30, 5]);
    expect(enTandas(['a'.repeat(3000), 'b'.repeat(3000)])).toHaveLength(2);
    expect(enTandas([])).toEqual([]);
  });
});

describe('IdiomasService', () => {
  it('traduce una sola vez: lo guardado no se vuelve a pedir y mirar la página nunca llama a la IA', async () => {
    const { svc } = armar();
    expect(await svc.publico('viajes', 'en', false)).toMatchObject({ textos: {}, faltan: 8 });
    expect(generarTexto).not.toHaveBeenCalled();
    expect(await svc.ponerAlDia('b1')).toEqual({ disponible: true, idiomas: ['en'], faltan: 0 });
    await svc.ponerAlDia('b1');
    expect(generarTexto).toHaveBeenCalledTimes(1);
    expect((await svc.publico('viajes', 'en', true)).textos['Cataratas del Iguazú']).toBe('[en] Cataratas del Iguazú');
    expect(generarTexto).toHaveBeenCalledTimes(1);
  });
  it('dos visitas a la vez pagan una sola traducción', async () => {
    const { svc } = armar();
    await Promise.all([svc.publico('viajes', 'en', true), svc.publico('viajes', 'en', true)]);
    expect(generarTexto).toHaveBeenCalledTimes(1);
  });
  it('si la IA falla o se llegó al tope del día, la página sigue y queda en español', async () => {
    const { svc, cuota } = armar();
    generarTexto.mockRejectedValue(new Error('caída'));
    expect((await svc.publico('viajes', 'en', true)).faltan).toBe(8);
    cuota.consumir.mockResolvedValue(false);
    generarTexto.mockClear();
    expect((await svc.publico('viajes', 'en', true)).faltan).toBe(8);
    expect(generarTexto).not.toHaveBeenCalled();
  });
  it('sin Avanzado no se prende, y si se vence la página en otro idioma deja de existir', async () => {
    const { svc } = armar({ avanzado: false });
    await expect(svc.elegir('b1', ['pt'])).rejects.toThrow('plan Avanzado');
    await expect(svc.publico('viajes', 'en', false)).rejects.toMatchObject({ status: 404 });
    // Apagarlo se puede siempre.
    expect(await svc.elegir('b1', [])).toEqual({ disponible: false, idiomas: [], faltan: 0 });
  });
  it('un idioma sin prender no se sirve ni se traduce', async () => {
    const { svc } = armar({ prendidos: ['en'] });
    await expect(svc.publico('viajes', 'pt', true)).rejects.toMatchObject({ status: 404 });
    expect(generarTexto).not.toHaveBeenCalled();
  });
  it('es solo de Traslados', async () => {
    await expect(armar({ industry: 'indumentaria' }).svc.estado('b1')).rejects.toMatchObject({ status: 403 });
  });
});
