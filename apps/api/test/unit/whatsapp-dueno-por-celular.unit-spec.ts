import { MAX_NUMEROS_DEL_DUENO, WhatsappDuenosService, mismoCelular } from '../../src/whatsapp/whatsapp-duenos';
import { esSoloSaludo } from '../../src/whatsapp/whatsapp.service';

// El dueño le escribe al WhatsApp de Órbita desde el celular que cargó al crear la tienda (el "Teléfono" del alta, que
// queda en BusinessConfig.whatsapp): se lo reconoce solo, sin el código de VINCULAR. Pedido de Mateo, 14/12.

const WA = '5493757314451'; // como lo manda Meta: 549 + área + número

describe('mismoCelular', () => {
  it.each([
    '3757314451',
    '3757 31-4451',
    '+54 9 3757 314451',
    '54 3757 314451',
    '03757 314451',
    '03757 15 314451',
    '3757-15-314451',
    '5493757314451',
  ])('reconoce "%s"', (guardado) => {
    expect(mismoCelular(guardado, WA)).toBe(true);
  });

  it('con el 15 y área de 2 dígitos (Buenos Aires)', () => {
    expect(mismoCelular('011 15 2345-6789', '5491123456789')).toBe(true);
  });

  it.each([
    '3757314452', // otro número
    '314451', // incompleto
    '3764 314451', // otra área
    '',
  ])('no confunde "%s"', (guardado) => {
    expect(mismoCelular(guardado, WA)).toBe(false);
  });

  it('sin teléfono cargado, nunca', () => {
    expect(mismoCelular(null, WA)).toBe(false);
    expect(mismoCelular(undefined, WA)).toBe(false);
  });

  it('fuera de Argentina compara el número entero', () => {
    expect(mismoCelular('+55 11 98765-4321', '5511987654321')).toBe(true);
    expect(mismoCelular('11 98765-4321', '5511987654321')).toBe(false);
  });
});

describe('esSoloSaludo', () => {
  it.each(['Hola', 'hola!', 'Buenas tardes', 'buen día', 'Hola Orbi', 'holaaa', '¿Qué tal?'])('"%s" es un saludo', (t) => {
    expect(esSoloSaludo({ type: 'text', text: { body: t } })).toBe(true);
  });
  it.each(['Hola, quiero ver mis pedidos', 'Ver pedidos', 'subí 10% las remeras'])('"%s" es un pedido', (t) => {
    expect(esSoloSaludo({ type: 'text', text: { body: t } })).toBe(false);
  });
  it('una foto no es un saludo', () => {
    expect(esSoloSaludo({ type: 'image' })).toBe(false);
  });
});

function armar(filas: { business_id: string; whatsapp: string; quitado: string | null; name: string; industry?: string | null }[], vinculados = 0) {
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue(filas),
    whatsappOwnerNumber: {
      count: jest.fn().mockResolvedValue(vinculados),
      upsert: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    businessConfig: { findUnique: jest.fn(), update: jest.fn().mockResolvedValue({}) },
  };
  return { svc: new WhatsappDuenosService(prisma as any), prisma };
}

describe('vincularPorCelular', () => {
  it('vincula la tienda cuyo celular coincide, sin código', async () => {
    const { svc, prisma } = armar([{ business_id: 'b-1', whatsapp: '03757 15 314451', quitado: null, name: 'Venus' }]);
    await expect(svc.vincularPorCelular(WA, 'Mateo')).resolves.toEqual([{ businessId: 'b-1', tienda: 'Venus' }]);
    expect(prisma.whatsappOwnerNumber.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { businessId_waId: { businessId: 'b-1', waId: WA } },
      create: expect.objectContaining({ businessId: 'b-1', waId: WA, nombre: 'Mateo', createdBy: null }),
    }));
  });

  it('el filtro de SQL es solo una primera pasada: la que no coincide de verdad no se vincula', async () => {
    const { svc, prisma } = armar([{ business_id: 'b-2', whatsapp: '3764 314451', quitado: null, name: 'Otra' }]);
    await expect(svc.vincularPorCelular(WA)).resolves.toEqual([]);
    expect(prisma.whatsappOwnerNumber.upsert).not.toHaveBeenCalled();
  });

  it('no vuelve a vincular el número que el dueño quitó a propósito', async () => {
    const { svc, prisma } = armar([{ business_id: 'b-1', whatsapp: '3757314451', quitado: WA, name: 'Venus' }]);
    await expect(svc.vincularPorCelular(WA)).resolves.toEqual([]);
    expect(prisma.whatsappOwnerNumber.upsert).not.toHaveBeenCalled();
  });

  it('respeta el máximo de números por tienda', async () => {
    const { svc, prisma } = armar([{ business_id: 'b-1', whatsapp: '3757314451', quitado: null, name: 'Venus' }], MAX_NUMEROS_DEL_DUENO);
    await expect(svc.vincularPorCelular(WA)).resolves.toEqual([]);
    expect(prisma.whatsappOwnerNumber.upsert).not.toHaveBeenCalled();
  });

  it('un número corto no busca nada', async () => {
    const { svc, prisma } = armar([]);
    await expect(svc.vincularPorCelular('123')).resolves.toEqual([]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  // Orbi maneja tiendas y turnos por este chat; Alquileres y Gimnasio, todavía no. Una tienda sin rubro (industry null)
  // tiene que entrar: por eso el SQL usa COALESCE, que con NULL y NOT IN la descartaría.
  it('vincula tiendas (con o sin rubro) y negocios de Turnos, y saltea los módulos que Orbi no maneja', async () => {
    const { svc, prisma } = armar([
      { business_id: 'b-turnos', whatsapp: '3757 314451', quitado: null, name: 'Barbería Lucho', industry: 'turnos' },
      { business_id: 'b-sin-rubro', whatsapp: '3757 314451', quitado: null, name: 'Sin rubro', industry: null },
      { business_id: 'b-alquiler', whatsapp: '3757 314451', quitado: null, name: 'Cabañas', industry: 'alquileres' },
      { business_id: 'b-tienda', whatsapp: '3757 314451', quitado: null, name: 'Venus', industry: 'tienda' },
    ]);
    await expect(svc.vincularPorCelular(WA)).resolves.toEqual([
      { businessId: 'b-turnos', tienda: 'Barbería Lucho' },
      { businessId: 'b-sin-rubro', tienda: 'Sin rubro' },
      { businessId: 'b-tienda', tienda: 'Venus' },
    ]);
    const sql = (prisma.$queryRaw.mock.calls[0][0] as string[]).join('?');
    expect(sql).toContain("COALESCE(b.industry, '') NOT IN ('alquileres', 'gimnasio')");
    expect(sql).not.toMatch(/industry\s*<>/);
  });
});

describe('enTiendas', () => {
  it('dice de qué es cada negocio, y no trae los de los módulos que Orbi no maneja', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 'n1', businessId: 'b1', business: { name: 'Lucho', industry: 'turnos', subrubros: ['barberia'] } },
      { id: 'n2', businessId: 'b2', business: { name: 'Venus', industry: 'tienda', subrubros: [] } },
    ]);
    const svc = new WhatsappDuenosService({ whatsappOwnerNumber: { findMany } } as any);
    expect(await svc.enTiendas(WA)).toEqual([
      { id: 'n1', businessId: 'b1', tienda: 'Lucho', rubro: 'Barbería', esTurnos: true },
      { id: 'n2', businessId: 'b2', tienda: 'Venus', rubro: 'Tienda', esTurnos: false },
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { waId: WA, business: { deletedAt: null, industry: { notIn: ['alquileres', 'gimnasio', 'pos'] } } },
    }));
  });
});

describe('quitar', () => {
  it('si era el celular de la tienda, lo anota para no vincularlo solo de nuevo', async () => {
    const { svc, prisma } = armar([]);
    prisma.whatsappOwnerNumber.findFirst.mockResolvedValue({ waId: WA });
    prisma.businessConfig.findUnique.mockResolvedValue({ whatsapp: '3757 314451' });
    await svc.quitar('b-1', 'n-1');
    expect(prisma.businessConfig.update).toHaveBeenCalledWith({ where: { businessId: 'b-1' }, data: { whatsappDuenoQuitado: WA } });
  });

  it('otro número (un empleado) se quita sin anotar nada', async () => {
    const { svc, prisma } = armar([]);
    prisma.whatsappOwnerNumber.findFirst.mockResolvedValue({ waId: '5491122223333' });
    prisma.businessConfig.findUnique.mockResolvedValue({ whatsapp: '3757 314451' });
    await svc.quitar('b-1', 'n-1');
    expect(prisma.businessConfig.update).not.toHaveBeenCalled();
  });
});
