import { CaptacionService, numeroDelLead, ordenDe, pasoDeInstagram } from '../../src/marketing/captacion/captacion.service';
import {
  VARIANTES, bloquesDeRespuesta, enlaceDeInstagram, mensajeDeInstagram, esBaja, esElUltimoBloque, esOfertaDeTienda, esRespuestaAutomatica, loVaAPensar, mensajeDeVariante, plantillaDeVariante, plantillaRecordatorioCaptacion, preguntaElPrecio,
} from '../../src/marketing/captacion/mensajes';

// Martes 15/12/2026 a las 10:00 de Argentina.
const AHORA = new Date('2026-12-15T13:00:00.000Z');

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
    platformAdminLog: { create: jest.fn().mockResolvedValue({}) },
    marketingLead: {
      findMany: jest.fn(({ where }: { where?: { rubro?: string } }) => Promise.resolve(where?.rubro ? (o.leads ?? [lead()]) : (o.ultimos ?? []))),
      findFirst: jest.fn().mockResolvedValue(o.aRecordar ?? null),
      findUnique: jest.fn().mockResolvedValue(null),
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
  it('van sin botones, sin nombres propios y sin variables en las puntas (Meta las rechaza)', () => {
    for (const p of [...VARIANTES.map(plantillaDeVariante), plantillaRecordatorioCaptacion()]) {
      expect(p.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER']);
      const cuerpo = p.components[0].text as string;
      expect(cuerpo).not.toMatch(/^\{\{|\}\}[?!.]*$|Mateo/);
    }
  });

  it('cada variante se completa con los datos del comercio', () => {
    for (const v of VARIANTES) {
      const { texto, componentes } = mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' });
      // La que no lleva variables no manda componente de cuerpo (WhatsApp lo rechaza vacío).
      if (v.variables.length) expect(texto).toContain('Tienda Uno');
      else expect(componentes).toEqual([]);
      expect(texto).not.toContain('{{');
    }
  });

  it('a la oferta de tienda un "no" es un no; a las preguntas de charla no', () => {
    const [a, b, c, d] = VARIANTES.map((v) => mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' }).texto);
    expect([a, b].map(esOfertaDeTienda)).toEqual([false, false]);
    expect([c, d].map(esOfertaDeTienda)).toEqual([true, true]);
  });

  it('no suena a algo hecho a medida', () => {
    for (const v of VARIANTES) expect(v.cuerpo).not.toMatch(/armando|a medida|cómo quedaría/i);
  });

  it('las plantillas sin variables no llevan ejemplo (Meta lo rechaza)', () => {
    for (const v of VARIANTES) {
      const cuerpo = plantillaDeVariante(v).components[0] as { example?: unknown };
      expect('example' in cuerpo).toBe(v.variables.length > 0);
    }
  });

  it('a la respuesta van mensajes cortos; sin alta por chat no la ofrece', () => {
    const con = bloquesDeRespuesta({ demo: 'https://demo', sitio: 'https://www.orbita.site/', dias: 25, alta: true });
    expect(con).toHaveLength(5);
    expect(con[3]).toContain('quiero crear mi tienda');
    expect(esElUltimoBloque(con[4])).toBe(true);
    expect(con[4]).toContain('orbita.site. En los dos casos tienen 25 días gratis');
    expect(bloquesDeRespuesta({ demo: 'x', sitio: 'x', dias: 25, alta: false }).join(' ')).not.toContain('quiero crear');
  });

  it('distingue el saludo automático, el precio y el "lo pienso"', () => {
    expect(esRespuestaAutomatica('¡Gracias por comunicarte con Friki! En breve te respondemos')).toBe(true);
    expect(esRespuestaAutomatica('sí, todo el día preguntan precios')).toBe(false);
    expect(preguntaElPrecio('¿cuánto sale?')).toBe(true);
    expect(preguntaElPrecio('sí, preguntan precios todo el día')).toBe(false);
    expect(loVaAPensar('lo voy a pensar')).toBe(true);
    expect(loVaAPensar('dale, mostrame')).toBe(false);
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
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400001', 'orbita_captacion_a', expect.anything());
    expect(prisma.message.create).toHaveBeenCalled();
  });

  it('a la tarde hay otra tanda y no sale el "Buen día"', async () => {
    const tarde = new Date('2026-12-15T20:30:00.000Z'); // 17:30
    const { svc, whatsapp } = armar({ nuevosHoy: 1 });
    await svc.enviarTanda(tarde);
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', expect.anything(), 'orbita_captacion_c2', expect.anything());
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
      [{}, new Date('2026-12-15T11:00:00.000Z')], // 08:00
      [{}, new Date('2026-12-15T17:00:00.000Z')], // 14:00
      [{}, new Date('2026-12-15T22:00:00.000Z')], // 19:00
      [{}, new Date('2026-12-13T13:00:00.000Z')], // domingo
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

  it('el saludo automático del comercio no cuenta como respuesta', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('5493757400001', 'Gracias por escribirnos, a la brevedad te contestamos', AHORA)).toBe('automatica');
    expect(prisma.marketingLead.updateMany).not.toHaveBeenCalled();
  });

  it('la primera respuesta lo marca como respondido', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('543757400001', 'contame más', AHORA)).toBe('primera');
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'RESPONDIO' }) }));
  });
});

// ── Instagram ───────────────────────────────────────────────────────────────

const HORAS = 3_600_000;
const hace = (h: number) => new Date(AHORA.getTime() - h * HORAS);
const paso = (extra: Record<string, unknown> = {}, tieneWhatsApp = true) =>
  pasoDeInstagram({ envioAt: null, envioError: null, instagramEnvioAt: null, instagramRecordatorioAt: null, ...extra }, tieneWhatsApp, AHORA);

describe('Captación por Instagram: qué toca y cuándo', () => {
  it('con WhatsApp y sin enviar todavía, primero va el WhatsApp', () => {
    expect(paso()).toBeNull();
  });

  it('con WhatsApp enviado, al día siguiente toca Instagram, y no antes', () => {
    expect(paso({ envioAt: hace(5) })).toBeNull();
    expect(paso({ envioAt: hace(25) })).toBe('despues-de-whatsapp');
    // Pasada la semana ya no se insiste.
    expect(paso({ envioAt: hace(24 * 8) })).toBeNull();
  });

  it('sin WhatsApp, Instagram arranca ya y a los 3 días va un recordatorio, una sola vez', () => {
    expect(paso({}, false)).toBe('primero');
    expect(paso({ instagramEnvioAt: hace(10) }, false)).toBeNull();
    expect(paso({ instagramEnvioAt: hace(73) }, false)).toBe('recordatorio');
    expect(paso({ instagramEnvioAt: hace(73), instagramRecordatorioAt: hace(1) }, false)).toBeNull();
  });

  it('si el WhatsApp no les llegó, Instagram es el único canal', () => {
    expect(paso({ envioAt: hace(30), envioError: 'sin WhatsApp' })).toBe('primero');
    expect(paso({ envioAt: hace(30), envioError: 'sin WhatsApp', instagramEnvioAt: hace(80) })).toBe('recordatorio');
  });

  it('si ya recibió el WhatsApp, el recordatorio es el de WhatsApp: Instagram no repite', () => {
    expect(paso({ envioAt: hace(100), instagramEnvioAt: hace(80) })).toBeNull();
  });
});

describe('Captación por Instagram: la cola del día', () => {
  const instagramLead = (extra: Record<string, unknown> = {}) => lead({
    rubro: 'TIENDA', instagram: '@tienda.uno', telefono: null, estado: 'NUEVO', contactado: false, envioAt: null, envioError: null,
    instagramEnvioAt: null, instagramRecordatorioAt: null, createdAt: new Date('2026-12-01'), ...extra,
  });
  const cola = async (leads: unknown[], hechasHoy = 0, ahora = AHORA) => {
    const { svc, prisma } = armar({ leads, nuevosHoy: hechasHoy });
    return svc.instagramParaHoy({ businessId: 'emp', cfg: await prisma.marketingWhatsappBot.findUnique() }, ahora);
  };

  it('arma la tarea con el enlace al chat y el texto completo', async () => {
    const r = await cola([instagramLead()]);
    expect(r.tareas).toHaveLength(1);
    expect(r.tareas[0]).toMatchObject({ tipo: 'primero', usuario: '@tienda.uno', enlace: 'https://ig.me/m/tienda.uno' });
    expect(r.tareas[0].texto).not.toMatch(/\{\{/);
  });

  it('primero a quienes ya recibieron el WhatsApp, después a los que solo tienen Instagram', async () => {
    const r = await cola([
      instagramLead({ id: 'a', negocio: 'Solo IG' }),
      instagramLead({ id: 'b', negocio: 'Con WA', telefono: '03757 40-0002', envioAt: hace(30), instagram: '@con.wa' }),
    ]);
    expect(r.tareas.map((t) => [t.id, t.tipo])).toEqual([['b', 'despues-de-whatsapp'], ['a', 'primero']]);
    expect(r.tareas[0].texto).toContain('por WhatsApp');
  });

  it('respeta el cupo del día y el domingo', async () => {
    const muchos = Array.from({ length: 15 }, (_, i) => instagramLead({ id: `x${i}`, negocio: `N${i}`, instagram: `@n${i}` }));
    expect((await cola(muchos)).tareas).toHaveLength(10);
    expect((await cola(muchos, 4)).tareas).toHaveLength(6);
    expect((await cola(muchos, 10)).tareas).toHaveLength(0);
    // Domingo 13/12/2026.
    expect((await cola(muchos, 0, new Date('2026-12-13T13:00:00.000Z'))).tareas).toHaveLength(0);
  });

  it('no incluye a quien ya es cliente (su número es conocido)', async () => {
    const { svc, prisma } = armar({ leads: [instagramLead({ telefono: '03757 40-0001' })], conocidos: ['543757400001'] });
    const r = await svc.instagramParaHoy({ businessId: 'emp', cfg: await prisma.marketingWhatsappBot.findUnique() }, AHORA);
    expect(r.tareas).toHaveLength(0);
  });

  it('los textos de Instagram siguen el tono: sin "a medida", sin nombres propios, completos', () => {
    for (const tipo of ['primero', 'despues-de-whatsapp', 'recordatorio'] as const) {
      for (const turno of [0, 1, 2, 3]) {
        const t = mensajeDeInstagram(tipo, { negocio: 'Nébula Moda', localidad: 'Puerto Iguazú' }, { turno, manana: false });
        expect(t).not.toMatch(/\{\{|armando|a medida|Mateo|undefined/);
      }
    }
    expect(mensajeDeInstagram('primero', { negocio: 'X', localidad: 'Y' }, { turno: 1, manana: false })).not.toMatch(/Buen día/);
    expect(enlaceDeInstagram('@@abc')).toBe('https://ig.me/m/abc');
  });
});

describe('Captación por Instagram: lo que anota la persona y lo que contestan', () => {
  it('"enviado" anota el primer mensaje y marca la tienda como contactada', async () => {
    const { svc, prisma } = armar();
    prisma.marketingLead.findUnique = jest.fn().mockResolvedValue({ id: 'l1', rubro: 'TIENDA', estado: 'NUEVO', contactado: false, telefono: null, whatsappUrl: null, envioAt: null, envioError: null, instagramEnvioAt: null, instagramRecordatorioAt: null });
    prisma.marketingLead.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    jest.spyOn(svc, 'estado').mockResolvedValue(null);
    await svc.marcarInstagram('adm', 'l1', 'enviado', AHORA);
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'l1', instagramEnvioAt: null },
      data: expect.objectContaining({ instagramEnvioAt: AHORA, estado: 'CONTACTADO', contactadoPor: 'Instagram' }),
    }));
  });

  it('un doble clic en "enviado" no cuenta dos veces', async () => {
    const { svc, prisma } = armar();
    prisma.marketingLead.findUnique = jest.fn().mockResolvedValue({ id: 'l1', rubro: 'TIENDA', estado: 'CONTACTADO', contactado: true, telefono: null, whatsappUrl: null, envioAt: null, envioError: null, instagramEnvioAt: null, instagramRecordatorioAt: null });
    prisma.marketingLead.updateMany = jest.fn().mockResolvedValue({ count: 0 });
    await expect(svc.marcarInstagram('adm', 'l1', 'enviado', AHORA)).rejects.toThrow(/ya estaba anotado/);
  });

  it('una respuesta por Instagram corta los recordatorios; una baja, todo', async () => {
    const { svc, prisma } = armar();
    prisma.marketingLead.findMany = jest.fn().mockResolvedValue([{ id: 'l1', negocio: 'Nébula Moda', estado: 'CONTACTADO' }]);
    prisma.marketingLead.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    expect(await svc.alResponderInstagram('Nebula Moda', 'hola, cuánto sale?', AHORA)).toBe(true);
    expect(prisma.marketingLead.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ respondioAt: AHORA, estado: 'RESPONDIO' }) }));
    expect(await svc.alResponderInstagram('Nebula Moda', 'baja', AHORA)).toBe(true);
    expect(prisma.marketingLead.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ bajaAt: AHORA, estado: 'NO_CONTACTAR' }) }));
    expect(await svc.alResponderInstagram('Otra Tienda', 'hola', AHORA)).toBe(false);
  });
});
