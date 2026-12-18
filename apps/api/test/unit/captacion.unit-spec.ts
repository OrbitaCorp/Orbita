import { CaptacionService, numeroDelLead, ordenDe } from '../../src/marketing/captacion/captacion.service';
import {
  BOTONES_CAPTACION, VARIANTES, VARIANTES_ANTERIORES, variantesParaEnviar, esExplicativa, quiereProbar, bloquesDeRespuesta, esBaja, esElUltimoBloque, esOfertaDeTienda, esRespuestaAutomatica, loVaAPensar, mensajeDeVariante, plantillaDeVariante, plantillaRecordatorioCaptacion, preguntaElPrecio,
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
  it('sin nombres propios y sin variables en las puntas (Meta las rechaza); H, I y J con los tres botones', () => {
    for (const v of VARIANTES) {
      const p = plantillaDeVariante(v);
      if (v.botones) {
        expect(p.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER', 'BUTTONS']);
        expect(p.components[2]).toEqual({ type: 'BUTTONS', buttons: BOTONES_CAPTACION.map((text) => ({ type: 'QUICK_REPLY', text })) });
      } else expect(p.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER']);
    }
    expect(VARIANTES.filter((v) => v.botones).map((v) => v.nombre)).toEqual(['orbita_captacion_h', 'orbita_captacion_i', 'orbita_captacion_j']);
    expect(plantillaRecordatorioCaptacion().components.map((c) => c.type)).toEqual(['BODY', 'FOOTER']);
    for (const p of [...VARIANTES.map(plantillaDeVariante), plantillaRecordatorioCaptacion()]) {
      const cuerpo = (p.components[0] as { text: string }).text;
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

  it('las que se mandan explican qué es, cuánto sale y dónde vernos, y piden un «Quiero probar»', () => {
    for (const v of VARIANTES) {
      const texto = mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' }).texto;
      expect(texto).toMatch(/WhatsApp/);
      expect(texto).toContain('panel en orbita.site');
      expect(texto).toMatch(/cupones/);
      expect(texto).toMatch(/plantillas/);
      expect(texto).toContain('instagram.com/orbita.site');
      expect(texto).toContain('25 días gratis');
      expect(texto).toContain('$10.000 por mes los primeros 3 meses');
      expect(esExplicativa(texto)).toBe(true);
      expect(esOfertaDeTienda(texto)).toBe(true);
      expect(v.cuerpo.length).toBeLessThanOrEqual(1024);
    }
    expect(VARIANTES.map((v) => v.nombre)).toEqual(['orbita_captacion_h', 'orbita_captacion_i', 'orbita_captacion_j', 'orbita_captacion_e', 'orbita_captacion_f', 'orbita_captacion_g']);
    // Con botones, el cierre dice "toquen" y deja escribir; el resto del texto es el mismo.
    const [h, , , e] = VARIANTES;
    expect(h.cuerpo).toContain('toquen "Quiero probar"');
    expect(h.cuerpo).toContain('escríbannos');
    expect(h.cuerpo.slice(0, h.cuerpo.lastIndexOf('\n\n'))).toBe(e.cuerpo.slice(0, e.cuerpo.lastIndexOf('\n\n')));
    expect(VARIANTES_ANTERIORES.map((v) => mensajeDeVariante(v, { negocio: 'X', localidad: 'Y' }).texto).some(esExplicativa)).toBe(false);
  });

  it('a una explicativa, "quiero probar" o un sí corto arrancan; una frase con un si suelto o un no, no', () => {
    for (const t of ['Quiero probar', 'quiero probar!', 'Sí', 'dale', 'me interesa, cómo sigo?', 'Si quiero']) expect(quiereProbar(t)).toBe(true);
    for (const t of ['si me pasan el precio', 'no, gracias', 'no me interesa', 'cuánto sale?', 'ya tenemos página']) expect(quiereProbar(t)).toBe(false);
  });

  it('a la oferta de tienda un "no" es un no; a las preguntas de charla no', () => {
    const [a, b, c, d] = VARIANTES_ANTERIORES.map((v) => mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' }).texto);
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

describe('Captación: qué variantes salen', () => {
  it('las de botones apenas hay alguna aprobada; si no, las demás', () => {
    const [h, i, , e, f] = VARIANTES;
    expect(variantesParaEnviar([e, f])).toEqual([e, f]);
    expect(variantesParaEnviar([i, e, f])).toEqual([i]);
    expect(variantesParaEnviar([h, i, e])).toEqual([h, i]);
  });
});

describe('Captación: la tanda', () => {
  it('manda un mensaje y deja la charla guardada', async () => {
    const { svc, prisma, whatsapp } = armar();
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400001', 'orbita_captacion_h', expect.anything());
    expect(prisma.message.create).toHaveBeenCalled();
  });

  it('a la tarde hay otra tanda y las variantes se turnan', async () => {
    const tarde = new Date('2026-12-15T20:30:00.000Z'); // 17:30
    const { svc, whatsapp } = armar({ nuevosHoy: 1 });
    await svc.enviarTanda(tarde);
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', expect.anything(), 'orbita_captacion_i', expect.anything());
  });

  it('si Meta no deja crear una de botones, la tanda sale igual con las demás', async () => {
    const { svc, whatsapp } = armar();
    whatsapp.estadoPlantilla.mockImplementation(async (_biz: string, nombre: string) => (/_[hij]$/.test(nombre) ? null : { estado: 'APPROVED' }));
    whatsapp.asegurarPlantilla.mockRejectedValue(new Error('Meta: (#100) Invalid parameter'));
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', expect.anything(), 'orbita_captacion_e', expect.anything());
  });

  it('mientras Meta revisa las de botones, siguen saliendo E, F y G (no se frena la tanda)', async () => {
    const { svc, whatsapp } = armar();
    whatsapp.estadoPlantilla.mockImplementation(async (_biz: string, nombre: string) => ({ estado: /_[hij]$/.test(nombre) ? 'PENDING' : 'APPROVED' }));
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', expect.anything(), 'orbita_captacion_e', expect.anything());
  });

  it('el 18/12 hay tandas de recuperación a las 8 y a las 16, con su propio cupo; otro día a esa hora no sale nada', async () => {
    for (const hora of ['2026-12-18T11:30:00.000Z', '2026-12-18T19:30:00.000Z']) { // 8:30 y 16:30
      const { svc, whatsapp } = armar();
      expect(await svc.enviarTanda(new Date(hora))).toEqual({ enviados: 1 });
      expect(whatsapp.enviarPlantilla).toHaveBeenCalled();
    }
    const { svc, whatsapp } = armar();
    expect(await svc.enviarTanda(new Date('2026-12-19T11:30:00.000Z'))).toEqual({ enviados: 0, motivo: 'fuera-de-horario' });
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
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
