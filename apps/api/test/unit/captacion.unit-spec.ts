import { CaptacionService, numeroDelLead, ordenDe } from '../../src/marketing/captacion/captacion.service';
import { esBaja, mensajeCaptacion, plantillaPrimero } from '../../src/marketing/captacion/mensajes';
import { OFRECE_DEMO } from '../../src/marketing/instagram-ventas/contenido';

// Martes 15/12/2026 a las 11:00 de Argentina.
const AHORA = new Date('2026-12-15T14:00:00.000Z');

const lead = (extra: Record<string, unknown> = {}) => ({
  id: 'l1', negocio: 'Tienda Uno', localidad: 'Puerto Iguazú', telefono: '03757 40-0001', whatsappUrl: null, permisoAt: new Date(), ...extra,
});

function armar(o: { cfg?: Record<string, unknown>; leads?: unknown[]; nuevosHoy?: number; ultimos?: { bajaAt: Date | null }[]; calidad?: string; aRecordar?: unknown; conocidos?: string[] } = {}) {
  const cfg = { activo: true, numero: 'pn-1', captacionActiva: true, captacionPorDia: 10, captacionPausa: null, captacionDesde: null, correosAviso: ['aviso@ejemplo.com'], socios: [], ...o.cfg };
  const lista = (x: unknown[] = []) => jest.fn().mockResolvedValue(x);
  const prisma = {
    business: { findFirst: jest.fn().mockResolvedValue({ id: 'emp' }) },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue(cfg), update: jest.fn().mockResolvedValue({}) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', phoneNumberId: 'pn-1' }), findMany: lista() },
    businessConfig: { findMany: lista((o.conocidos ?? []).map((whatsapp) => ({ whatsapp }))) },
    whatsappOwnerNumber: { findMany: lista() },
    altaWhatsapp: { findMany: lista() },
    customer: { findMany: lista(), findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'c1' }) },
    conversation: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'conv1' }) },
    message: { create: jest.fn().mockResolvedValue({}) },
    whatsappPlantillaEnviada: { findMany: lista() },
    marketingLead: {
      findMany: jest.fn(({ where }: { where?: { rubro?: string } }) => Promise.resolve(where?.rubro ? (o.leads ?? [lead()]) : (o.ultimos ?? []))),
      findFirst: jest.fn().mockResolvedValue(o.aRecordar ?? null),
      count: jest.fn().mockResolvedValue(o.nuevosHoy ?? 0),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const whatsapp = {
    estadoPlantilla: jest.fn().mockResolvedValue({ estado: 'APPROVED' }),
    asegurarPlantilla: jest.fn(),
    calidadDelNumero: jest.fn().mockResolvedValue(o.calidad ?? 'GREEN'),
    enviarPlantilla: jest.fn().mockResolvedValue('wamid.1'),
  };
  const mail = { sendCustomEmail: jest.fn().mockResolvedValue(undefined) };
  const config = { get: jest.fn().mockReturnValue(undefined) };
  const svc = new CaptacionService(prisma as never, config as never, whatsapp as never, mail as never);
  return { svc, prisma, whatsapp, mail };
}

describe('Captación: los mensajes', () => {
  it('terminan ofreciendo la demo, para que un "sí" la reciba, y la baja va en el pie sin botones', () => {
    expect(mensajeCaptacion('primero', 'Tienda Uno', 25).texto.endsWith(OFRECE_DEMO)).toBe(true);
    expect(mensajeCaptacion('recordatorio', 'Tienda Uno', 25).texto.endsWith(OFRECE_DEMO)).toBe(true);
    const tipos = plantillaPrimero(25).components.map((c) => c.type);
    expect(tipos).toEqual(['BODY', 'FOOTER']);
  });

  it('reconoce la baja y no confunde otras respuestas', () => {
    for (const t of ['BAJA', 'baja.', 'Dar de baja', 'no me escriban más', 'No, gracias', 'no me interesa', 'stop']) expect(esBaja(t)).toBe(true);
    for (const t of ['no', 'si', 'bajame los precios', 'no tengo tienda', '¿cuánto sale?']) expect(esBaja(t)).toBe(false);
  });

  it('arma el número de un celular cargado con 15 y ordena Iguazú primero', () => {
    expect(numeroDelLead({ telefono: '03757 15-40-0001', whatsappUrl: 'https://wa.me/5493757400001' })).toBe('5493757400001');
    expect(numeroDelLead({ telefono: 'sin número', whatsappUrl: null })).toBeNull();
    expect(ordenDe('Puerto Iguazú')).toBeLessThan(ordenDe('Posadas'));
    expect(ordenDe('Apóstoles')).toBeGreaterThan(ordenDe('Oberá'));
  });
});

describe('Captación: la tanda', () => {
  it('manda un mensaje y deja la charla guardada', async () => {
    const { svc, prisma, whatsapp } = armar();
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400001', 'orbita_captacion_tienda', expect.anything());
    expect(prisma.message.create).toHaveBeenCalled();
  });

  it('no escribe a quien no tiene permiso cargado', async () => {
    const { svc, whatsapp } = armar({ leads: [lead({ permisoAt: null })] });
    await svc.enviarTanda(AHORA);
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('no escribe a un número que ya es cliente', async () => {
    const { svc, whatsapp } = armar({ conocidos: ['+54 9 3757 40-0001'] });
    await svc.enviarTanda(AHORA);
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('apagada no le pide ninguna plantilla a Meta', async () => {
    const { svc, whatsapp } = armar({ cfg: { captacionActiva: false } });
    whatsapp.estadoPlantilla.mockResolvedValue(null);
    await svc.enviarTanda(AHORA);
    expect(whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });

  it('respeta el cupo del día, el horario, el domingo, el apagado y la pausa', async () => {
    for (const [o, cuando] of [
      [{ nuevosHoy: 10 }, AHORA],
      [{}, new Date('2026-12-15T12:00:00.000Z')], // 09:00
      [{}, new Date('2026-12-15T22:00:00.000Z')], // 19:00
      [{}, new Date('2026-12-13T14:00:00.000Z')], // domingo
      [{ cfg: { captacionActiva: false } }, AHORA],
      [{ cfg: { captacionPausa: 'algo' } }, AHORA],
      [{ cfg: { activo: false } }, AHORA],
    ] as const) {
      const { svc, whatsapp } = armar(o);
      await svc.enviarTanda(cuando);
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  it('se frena sola si piden la baja 2 de los últimos o si Meta baja la calidad', async () => {
    for (const o of [{ ultimos: [{ bajaAt: new Date() }, { bajaAt: new Date() }, { bajaAt: null }] }, { calidad: 'YELLOW' }]) {
      const { svc, prisma, whatsapp, mail } = armar(o);
      expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'pausada' });
      expect(prisma.marketingWhatsappBot.update).toHaveBeenCalled();
      expect(mail.sendCustomEmail).toHaveBeenCalled();
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  it('manda el recordatorio cuando ya no quedan nuevas', async () => {
    const { svc, whatsapp } = armar({ leads: [], aRecordar: { id: 'l2', negocio: 'Tienda Dos', waId: '5493757400002' } });
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400002', 'orbita_captacion_recordatorio', expect.anything());
  });

  it('un rechazo general de Meta frena; uno del número solo lo anota', async () => {
    const general = armar();
    general.whatsapp.enviarPlantilla.mockRejectedValue(Object.assign(new Error('pago'), { code: 131042 }));
    await general.svc.enviarTanda(AHORA);
    expect(general.prisma.marketingWhatsappBot.update).toHaveBeenCalled();

    const delNumero = armar();
    delNumero.whatsapp.enviarPlantilla.mockRejectedValue(Object.assign(new Error('no entregable'), { code: 131026 }));
    await delNumero.svc.enviarTanda(AHORA);
    expect(delNumero.prisma.marketingWhatsappBot.update).not.toHaveBeenCalled();
    expect(delNumero.prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { envioError: 'no entregable' } }));
  });
});

describe('Captación: las respuestas', () => {
  it('una baja deja el lead en "no contactar"', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('5493757400001', 'BAJA', AHORA)).toBe('baja');
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'NO_CONTACTAR' }) }));
  });

  it('cualquier otra respuesta lo marca como respondido y no frena a Orbi', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('543757400001', 'contame más', AHORA)).toBeNull();
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'RESPONDIO' }) }));
  });
});
