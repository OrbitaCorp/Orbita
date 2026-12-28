// Los avisos al teléfono del equipo sobre la captación por WhatsApp: el lote del día (18), que se frenó sola (19), que Meta
// rechazó una plantilla (20) y que bajó la calidad del número (21). Qué dicen, cuándo salen y que no se repiten.
import { avisoDeCalidad, avisoDeFreno, avisoDeLote, CLAVE_CALIDAD, motivoDelRechazo } from '../../src/marketing/captacion/avisos-de-captacion';
import { CaptacionService } from '../../src/marketing/captacion/captacion.service';
import type { AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import type { AvisoOComoArmarlo } from '../../src/notificaciones-app/notificaciones-equipo.service';
import { avisoDePlantillaRechazada } from '../../src/whatsapp/aviso-de-plantilla';
import { WhatsappService } from '../../src/whatsapp/whatsapp.service';

/** El servicio de avisos, de mentira: guarda lo que se habría mandado. */
function telefono() {
  const avisos: AvisoAlEquipo[] = [];
  const equipo = {
    avisar: jest.fn(async (como: AvisoOComoArmarlo) => {
      const aviso = typeof como === 'function' ? await como() : como;
      if (aviso) avisos.push(aviso);
    }),
  };
  return { avisos, equipo };
}

/** La tabla avisos_equipo_estado, en memoria. */
function memoria(inicial: Record<string, unknown> = {}) {
  let reloj = 1_000;
  const filas = new Map(Object.entries(inicial).map(([clave, valor]) => [clave, { clave, valor, actualizadoEn: new Date(reloj) }]));
  const tabla = {
    findUnique: jest.fn(async ({ where }: { where: { clave: string } }) => filas.get(where.clave) ?? null),
    upsert: jest.fn(async ({ where, update }: { where: { clave: string }; update: { valor: unknown } }) => {
      filas.set(where.clave, { clave: where.clave, valor: update.valor, actualizadoEn: new Date((reloj += 1_000)) });
    }),
  };
  return { filas, tabla };
}

// Martes 12/1/2027 a las 10:00 de Argentina, en plena tanda de la mañana.
const AHORA = new Date('2027-01-12T13:00:00.000Z');

function captacion(o: { ultimos?: { bajaAt: Date | null }[]; calidad?: string | null; vista?: string; contados?: Partial<Record<'envioAt' | 'recordatorioAt' | 'respondioAt' | 'bajaAt', number>>; leidos?: number; rechazo?: number } = {}) {
  const { avisos, equipo } = telefono();
  const estado = memoria(o.vista ? { [CLAVE_CALIDAD]: { calidad: o.vista } } : {});
  const lista = (x: unknown[] = []) => jest.fn().mockResolvedValue(x);
  const cfg = { activo: true, numero: 'pn-1', captacionActiva: true, captacionPorDia: 10, captacionPausa: null, captacionDesde: null, correosAviso: [], socios: [] };
  const lead = { id: 'l1', negocio: 'Tienda Uno', localidad: 'Puerto Iguazú', telefono: '03757 40-0001', whatsappUrl: null, permisoAt: new Date() };
  const prisma = {
    business: { findFirst: jest.fn().mockResolvedValue({ id: 'emp' }) },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue(cfg), update: jest.fn().mockResolvedValue({}) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', phoneNumberId: 'pn-1' }), findMany: lista() },
    businessConfig: { findMany: lista() },
    whatsappOwnerNumber: { findMany: lista() },
    altaWhatsapp: { findMany: lista(), count: jest.fn().mockResolvedValue(0) },
    customer: { findMany: lista(), findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'c1' }) },
    conversation: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'conv1' }), count: jest.fn().mockResolvedValue(0) },
    message: { create: jest.fn().mockResolvedValue({}) },
    whatsappPlantillaEnviada: { findMany: lista(), count: jest.fn().mockResolvedValue(o.leidos ?? 0) },
    marketingLead: {
      findMany: jest.fn(({ where, select }: { where?: { estado?: string }; select?: Record<string, boolean> }) =>
        Promise.resolve(where?.estado === 'NUEVO' ? [lead] : select?.bajaAt ? (o.ultimos ?? []) : [])),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn(({ where }: { where: Record<string, unknown> }) => {
        const que = (['envioError', 'respondioAt', 'bajaAt', 'recordatorioAt', 'envioAt'] as const).find((c) => c in where);
        return Promise.resolve(que && que !== 'envioError' ? (o.contados?.[que] ?? 0) : 0);
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    avisoEquipoEstado: estado.tabla,
  };
  const whatsapp = {
    estadoPlantilla: jest.fn(async (_n: string, nombre: string) => ({ estado: nombre.includes('muestra') ? 'PENDING' : 'APPROVED' })),
    asegurarPlantilla: jest.fn(),
    calidadDelNumero: jest.fn().mockResolvedValue(o.calidad === undefined ? 'GREEN' : o.calidad),
    enviarPlantilla: o.rechazo ? jest.fn().mockRejectedValue(Object.assign(new Error('Meta dijo que no'), { code: o.rechazo })) : jest.fn().mockResolvedValue('wamid.1'),
  };
  const svc = new CaptacionService(prisma as never, { get: () => undefined } as never, whatsapp as never, undefined, undefined, equipo as never);
  (svc as unknown as { logger: unknown }).logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { svc, prisma, avisos, estado };
}

describe('18. Terminó el lote del día', () => {
  it('dice cuántos salieron, los que lo leyeron, las respuestas y las bajas, en singular o en plural', () => {
    expect(avisoDeLote('2027-01-12', { enviados: 40, leidos: 28, respondieron: 6, bajas: 1 })).toMatchObject({
      evento: 'captacion_lote', titulo: 'Captación de hoy: 40 mensajes enviados', cuerpo: '28 leídos, 6 respuestas y 1 baja.', unaVez: 'captacion-lote:2027-01-12',
    });
    expect(avisoDeLote('2027-01-12', { enviados: 1, leidos: 1, respondieron: 1, bajas: 0 })).toMatchObject({
      titulo: 'Captación de hoy: 1 mensaje enviado', cuerpo: '1 leído, 1 respuesta y 0 bajas.',
    });
  });

  it('sale con el resumen de las 20, y cuenta también los segundos mensajes', async () => {
    const { svc, avisos, prisma } = captacion({ contados: { envioAt: 12, recordatorioAt: 8, respondioAt: 3, bajaAt: 2 }, leidos: 15 });
    await svc.resumenDelDia(new Date('2027-01-12T23:00:00.000Z'));
    expect(avisos.map((a) => [a.titulo, a.cuerpo])).toEqual([['Captación de hoy: 20 mensajes enviados', '15 leídos, 3 respuestas y 2 bajas.']]);
    // Los leídos, de hoy y solo de las plantillas de la captación.
    const { where } = prisma.whatsappPlantillaEnviada.count.mock.calls[0][0];
    expect(where).toMatchObject({ businessId: 'emp', estado: 'read', createdAt: { gte: new Date('2027-01-12T03:00:00.000Z') } });
    expect(where.plantilla.in.length).toBeGreaterThan(5);
  });

  it('un día sin envíos no sale, aunque alguien haya respondido', async () => {
    const { svc, avisos } = captacion({ contados: { respondioAt: 2 } });
    await svc.resumenDelDia(new Date('2027-01-12T23:00:00.000Z'));
    expect(avisos).toEqual([]);
  });
});

describe('19. La captación se frenó', () => {
  it('con el motivo que calculó el sistema', async () => {
    const baja = { bajaAt: new Date() };
    const { svc, avisos, prisma } = captacion({ ultimos: [baja, { bajaAt: null }, baja] });
    await expect(svc.enviarTanda(AHORA)).resolves.toMatchObject({ motivo: 'pausada' });
    expect(prisma.marketingWhatsappBot.update).toHaveBeenCalled();
    expect(avisos).toEqual([avisoDeFreno('Hubo más bajas de lo normal: 2 de los últimos 3 pidieron la baja')]);
    expect(avisos[0]).toMatchObject({ evento: 'captacion_frenada', titulo: 'Captación en pausa' });
  });

  it('si Meta rechaza el envío, dice por qué; uno que solo es de ese número no frena nada', async () => {
    const cuenta = captacion({ rechazo: 131042 });
    await cuenta.svc.enviarTanda(AHORA);
    expect(cuenta.avisos.map((a) => a.cuerpo)).toEqual(['Meta no pudo cobrar los mensajes: hay que revisar el medio de pago.']);
    const numero = captacion({ rechazo: 131026 });
    await numero.svc.enviarTanda(AHORA);
    expect(numero.avisos).toEqual([]);
    expect(motivoDelRechazo(190)).toBe('Se cortó la conexión con WhatsApp');
    expect(motivoDelRechazo(999)).toBe('Meta rechazó un envío (código 999)');
  });

  it('una tanda normal no avisa nada', async () => {
    const { svc, avisos } = captacion();
    await expect(svc.enviarTanda(AHORA)).resolves.toMatchObject({ enviados: 1 });
    expect(avisos).toEqual([]);
  });
});

describe('21. Bajó la calidad del número', () => {
  const mirar = (tabla: unknown, calidad: string | null, frenada = false) => avisoDeCalidad({ avisoEquipoEstado: tabla } as never, calidad, { frenada });

  it('avisa solo cuando baja, y se acuerda de la última', async () => {
    const { tabla, filas } = memoria();
    // La primera vez no hay con qué comparar, aunque ya esté baja.
    expect(await mirar(tabla, 'GREEN')).toBeNull();
    expect(await mirar(tabla, 'GREEN')).toBeNull();
    expect(await mirar(tabla, 'YELLOW')).toMatchObject({ evento: 'calidad_del_numero', titulo: 'Bajó la calidad del número de WhatsApp', cuerpo: 'Pasó a amarilla. Conviene pausar los envíos.' });
    expect(await mirar(tabla, 'YELLOW')).toBeNull();
    expect((await mirar(tabla, 'RED'))?.cuerpo).toBe('Pasó a roja. Conviene pausar los envíos.');
    // Mejora: no se avisa, pero desde ahí se compara.
    expect(await mirar(tabla, 'GREEN')).toBeNull();
    expect(filas.get(CLAVE_CALIDAD)?.valor).toEqual({ calidad: 'GREEN' });
    expect(await mirar(tabla, 'YELLOW')).not.toBeNull();
  });

  it('dos corridas a la vez son el mismo aviso; si sube y vuelve a bajar, es otro', async () => {
    const { tabla } = memoria({ [CLAVE_CALIDAD]: { calidad: 'GREEN' } });
    const [una, otra] = await Promise.all([mirar(tabla, 'YELLOW'), mirar(tabla, 'YELLOW')]);
    expect(una?.unaVez).toBeDefined();
    expect(otra?.unaVez).toBe(una?.unaVez);
    await mirar(tabla, 'GREEN');
    expect((await mirar(tabla, 'YELLOW'))?.unaVez).not.toBe(una?.unaVez);
  });

  it('lo que Meta todavía no calificó, o no contestó, no cuenta ni borra la anterior', async () => {
    const { tabla, filas } = memoria({ [CLAVE_CALIDAD]: { calidad: 'YELLOW' } });
    for (const c of ['UNKNOWN', '', null]) expect(await mirar(tabla, c)).toBeNull();
    expect(filas.get(CLAVE_CALIDAD)?.valor).toEqual({ calidad: 'YELLOW' });
  });

  it('en la captación baja y frena: es un solo aviso, el de la calidad', async () => {
    const { svc, avisos } = captacion({ calidad: 'YELLOW', vista: 'GREEN' });
    await expect(svc.enviarTanda(AHORA)).resolves.toMatchObject({ motivo: 'pausada' });
    expect(avisos.map((a) => [a.evento, a.cuerpo])).toEqual([['calidad_del_numero', 'Pasó a amarilla. La captación ya quedó en pausa.']]);
  });

  it('si de la calidad ya se había avisado, al frenar sale el del freno', async () => {
    const { svc, avisos } = captacion({ calidad: 'YELLOW', vista: 'YELLOW' });
    await svc.enviarTanda(AHORA);
    expect(avisos.map((a) => [a.evento, a.cuerpo])).toEqual([['captacion_frenada', 'Meta bajó la calidad del número (amarilla).']]);
  });
});

describe('20. Meta rechazó una plantilla', () => {
  const deVerdad = global.fetch;
  afterEach(() => {
    global.fetch = deVerdad;
  });

  /** WhatsappService con la cuenta de `negocio` conectada y lo que Meta contesta por sus plantillas. */
  function whatsapp(o: { negocio?: string; enMeta: { status: string; rejected_reason?: string }; guardada?: string | null }) {
    const { avisos, equipo } = telefono();
    const negocio = o.negocio ?? 'emp';
    const fila = o.guardada === null ? null : { id: 'p1', businessId: negocio, wabaId: 'waba', nombre: 'orbita_ejemplo', metaId: 'meta-1', estado: o.guardada ?? 'PENDING', motivo: null, revisadaEn: new Date(0) };
    const prisma = {
      business: { findFirst: jest.fn().mockResolvedValue({ id: 'emp' }) },
      whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }), findMany: jest.fn().mockResolvedValue([]) },
      whatsappPlantilla: {
        findUnique: jest.fn().mockResolvedValue(fila), findFirst: jest.fn().mockResolvedValue(fila), findMany: jest.fn().mockResolvedValue(fila ? [fila] : []),
        update: jest.fn().mockResolvedValue({}), upsert: jest.fn().mockResolvedValue({}),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ phone_number_id: 'pn-1', waba_id: 'waba', access_token: 'permiso-de-prueba' }]),
    };
    // Meta, de mentira: contesta lo mismo si se la busca por su id o por su nombre.
    const deMeta = { id: 'meta-1', name: 'orbita_ejemplo', ...o.enMeta };
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ ...deMeta, data: [deMeta] }), { status: 200 })) as never;
    const config = { get: (k: string) => (k === 'WHATSAPP_TOKEN_KEY' ? 'clave-de-prueba' : undefined) };
    const svc = new WhatsappService(prisma as never, config as never, undefined, undefined, undefined, equipo as never);
    (svc as unknown as { logger: unknown }).logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    return { svc, avisos, prisma };
  }

  it('cuando pasa a rechazada, con el motivo en palabras', async () => {
    const { svc, avisos } = whatsapp({ enMeta: { status: 'REJECTED', rejected_reason: 'PROMOTIONAL' } });
    await svc.revisarPlantillaAhora('emp', 'orbita_ejemplo');
    expect(avisos).toEqual([avisoDePlantillaRechazada('orbita_ejemplo', 'PROMOTIONAL')]);
    expect(avisos[0]).toMatchObject({ evento: 'plantilla_rechazada', titulo: 'Plantilla rechazada por Meta', cuerpo: 'orbita_ejemplo: el contenido es publicitario. Hay que corregirla para poder usarla.' });
  });

  it('si Meta la rechaza en el momento en que se la pide', async () => {
    const { svc, avisos } = whatsapp({ enMeta: { status: 'REJECTED' }, guardada: null });
    await svc.asegurarPlantilla('emp', { name: 'orbita_ejemplo' });
    expect(avisos.map((a) => a.cuerpo)).toEqual(['orbita_ejemplo: hay que corregirla para poder usarla.']);
  });

  it('no sale por la de un negocio, ni si la aprueban, ni otra vez por la misma', async () => {
    const deUnNegocio = whatsapp({ negocio: 'otro', enMeta: { status: 'REJECTED' } });
    await deUnNegocio.svc.revisarPlantillaAhora('otro', 'orbita_ejemplo');
    const aprobada = whatsapp({ enMeta: { status: 'APPROVED' } });
    await aprobada.svc.revisarPlantillaAhora('emp', 'orbita_ejemplo');
    const yaEstaba = whatsapp({ enMeta: { status: 'REJECTED' }, guardada: 'REJECTED' });
    await yaEstaba.svc.revisarPlantillaAhora('emp', 'orbita_ejemplo');
    await yaEstaba.svc.asegurarPlantilla('emp', { name: 'orbita_ejemplo' });
    expect([...deUnNegocio.avisos, ...aprobada.avisos, ...yaEstaba.avisos]).toEqual([]);
  });

  it('un motivo en inglés que no conocemos no se muestra, y varias en una hora se juntan', () => {
    const a = avisoDePlantillaRechazada('orbita_ejemplo', 'ALGO_NUEVO_DE_META');
    expect(a.cuerpo).toBe('orbita_ejemplo: hay que corregirla para poder usarla.');
    expect(a).toMatchObject({ asunto: 'plantillas', agrupa: 'plantillas rechazadas', esperaMs: 3_600_000 });
  });
});
