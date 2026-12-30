import { MENU, OPCION, OPCIONES, TITULO_OPCION, enlacesDe, promptDeVentas, respuestaDe, textosAlDerivar, tiendaPropiaEn, type Opcion } from '../../src/marketing/instagram-ventas/contenido';
import { MOTIVO_ESCRIBIO_EL_EQUIPO } from '../../src/marketing/instagram-ventas/instagram-ventas.service';
import { DatosInternos, HERRAMIENTAS_DE_SOCIOS, promptDeSocios } from '../../src/marketing/whatsapp-ventas/datos-internos';
import { WhatsappVentasService, interactivoDe, mismoNumero, partirParaWhatsapp, sociosDe } from '../../src/marketing/whatsapp-ventas/whatsapp-ventas.service';
import { SABE_DE_TURISMO } from '../../src/marketing/whatsapp-ventas/alta/textos';
import { DESPEDIDA_NO, DESPEDIDA_NO_PUEDE, RESPUESTA_A_LA_BAJA } from '../../src/marketing/captacion/mensajes';

const NEGOCIO = 'neg-1';
const NUMERO = 'PN-EMPRESA';
const SOCIO = '5493757111222';
const CLIENTE = '5491155554444';

describe('Orbi en el WhatsApp de la empresa: piezas', () => {
  it('reconoce el número de un socio cargado con o sin 54, 9 o 15', () => {
    expect(mismoNumero('+54 9 3757 111222', SOCIO)).toBe(true);
    expect(mismoNumero('3757 111222', SOCIO)).toBe(true);
    expect(mismoNumero('543757111222', SOCIO)).toBe(true);
    expect(mismoNumero('3757 111223', SOCIO)).toBe(false);
    expect(mismoNumero('123', '123')).toBe(false);
  });

  it('guarda los socios con solo dígitos y descarta los que no son números', () => {
    expect(sociosDe([{ nombre: ' Ale ', numero: '+54 9 (3757) 11-1222' }, { nombre: 'x', numero: '12' }, null, 'otra cosa'])).toEqual([{ nombre: 'Ale', numero: '5493757111222' }]);
    expect(sociosDe(null)).toEqual([]);
  });

  it('respeta los límites de WhatsApp: hasta 3 botones de 20 caracteres, si no lista de hasta 10 filas de 24', () => {
    const botones = interactivoDe('Hola', [OPCION.DEMO, OPCION.PRECIOS, OPCION.PERSONA]) as { type: string; action: { buttons: { reply: { title: string } }[] } };
    expect(botones.type).toBe('button');
    for (const b of botones.action.buttons) expect(b.reply.title.length).toBeLessThanOrEqual(20);
    const lista = interactivoDe('Hola', MENU) as { type: string; action: { button: string; sections: { rows: { id: string; title: string }[] }[] } };
    expect(MENU.length).toBeGreaterThan(3);
    expect(lista.type).toBe('list');
    expect(lista.action.button.length).toBeLessThanOrEqual(20);
    expect(lista.action.sections[0].rows.map((r) => r.id)).toEqual(MENU);
    for (const o of OPCIONES) expect(TITULO_OPCION[o as Opcion].length).toBeLessThanOrEqual(20);
  });

  it('corta los textos largos en mensajes de WhatsApp, en saltos de línea', () => {
    const largo = Array.from({ length: 200 }, (_, i) => `Línea ${i} con algo de texto`).join('\n');
    const partes = partirParaWhatsapp(largo, 1000);
    expect(partes.length).toBeGreaterThan(1);
    for (const p of partes) expect(p.length).toBeLessThanOrEqual(1000);
    expect(partes.join('\n')).toBe(largo);
    expect(partirParaWhatsapp('corto')).toEqual(['corto']);
  });

  it('el alta que manda lleva el origen de WhatsApp y la IA sabe en qué canal está', () => {
    const enlaces = enlacesDe('https://orbita.site', 'whatsapp');
    const precios = { base: 16500, avanzado: 21700, campania: null };
    expect(JSON.stringify(respuestaDe(OPCION.EMPEZAR, enlaces, precios).piezas)).toContain('utm_source=whatsapp');
    expect(promptDeVentas(enlaces, precios, 'WhatsApp')).toContain('Sos el asistente de Órbita en WhatsApp');
    // Instagram sigue igual.
    expect(promptDeVentas(enlacesDe('https://orbita.site'), precios)).toContain('Sos el asistente de Órbita en Instagram');
  });

  it('las herramientas de socios son solo de lectura y el prompt lo dice', () => {
    for (const h of HERRAMIENTAS_DE_SOCIOS) expect(h.name).toMatch(/^(resumen|negocios|buscar|datos|charlas)_/);
    expect(promptDeSocios('Ale')).toContain('Ale');
    expect(promptDeSocios(null)).toContain('Solo leés');
  });
});

function armar(o: { cfg?: Record<string, unknown> | null; botEstado?: string; negocio?: string; numeroConectado?: string; textos?: string[]; tool?: { name: string; arguments: Record<string, unknown> } } = {}) {
  const cfg = o.cfg === null ? null : {
    businessId: NEGOCIO, activo: true, usarIa: true, correosAviso: ['equipo@orbita.test'], sociosActivo: true,
    socios: [{ nombre: 'Ale', numero: SOCIO }], numero: NUMERO,
    ...o.cfg,
  };
  const prisma = {
    business: { findFirst: jest.fn().mockResolvedValue({ id: o.negocio ?? NEGOCIO }), count: jest.fn().mockResolvedValue(42) },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue(cfg), upsert: jest.fn().mockResolvedValue({}) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', phoneNumberId: o.numeroConectado ?? NUMERO, displayPhone: '+54 9 3757 000000', createdAt: new Date() }) },
    platformAdminLog: { create: jest.fn().mockResolvedValue({}) },
    conversation: {
      findFirst: jest.fn().mockResolvedValue({ botEstado: o.botEstado ?? 'DEFAULT', customer: { whatsappId: CLIENTE } }),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    message: {
      create: jest.fn().mockResolvedValue({}), count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([{ sender: 'CUSTOMER', text: 'hola' }]),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue({ externalId: 'wamid-1', conversationId: 'conv-1' }),
    },
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Lu' }) },
  };
  const config = { get: jest.fn((k: string) => ({ FRONTEND_URL: 'https://orbita.site', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k]) };
  const whatsapp = {
    enviarTexto: jest.fn().mockResolvedValue('wamid-t'),
    enviarInteractivo: jest.fn().mockResolvedValue('wamid-i'),
    mostrarEscribiendo: jest.fn().mockResolvedValue(undefined),
  };
  const ruteo = { registrar: jest.fn() };
  const suscripciones = { ofertaPublica: jest.fn().mockResolvedValue({ list: { base: 16500, avanzado: 21700 }, campaign: null }) };
  const textos = [...(o.textos ?? ['Sí, podés vender por metro.'])];
  let vuelta = 0;
  const llm = {
    streamChat: jest.fn(async function* () {
      vuelta++;
      if (o.tool && vuelta === 1) {
        yield { type: 'tool_call', call: { id: 'c1', ...o.tool } };
        yield { type: 'done' };
        return;
      }
      yield { type: 'text', chunk: textos.shift() ?? '' };
      yield { type: 'done' };
    }),
  };
  const mail = { sendCustomEmail: jest.fn().mockResolvedValue(true) };
  const svc = new WhatsappVentasService(prisma as never, config as never, whatsapp as never, ruteo as never, suscripciones as never, llm as never, mail as never);
  return { svc, prisma, whatsapp, llm, mail };
}

/** El cambio de estado de la charla (las otras llamadas a updateMany solo tocan updatedAt). */
const estadoNuevo = (prisma: { conversation: { updateMany: jest.Mock } }) =>
  prisma.conversation.updateMany.mock.calls.map((c) => c[0].data.botEstado).find(Boolean);

const mensaje = (extra: Record<string, unknown> = {}) => ({ businessId: NEGOCIO, conversationId: 'conv-1', customerId: 'cli-1', messageId: 'm1', waId: CLIENTE, esTexto: true, texto: 'hola', ...extra });

describe('Orbi en el WhatsApp de la empresa: a quién atiende', () => {
  it('atiende el número de la empresa con el que se prendió, y nada más', async () => {
    expect(await armar().svc.atiende(mensaje())).toBe(true);
    expect(await armar({ negocio: 'otro' }).svc.atiende(mensaje())).toBe(false);
    expect(await armar({ numeroConectado: 'PN-OTRO' }).svc.atiende(mensaje())).toBe(false);
    expect(await armar({ cfg: { numero: null } }).svc.atiende(mensaje())).toBe(false);
    expect(await armar({ cfg: null }).svc.atiende(mensaje())).toBe(false);
  });

  it('con los clientes apagados atiende solo a los socios (el resto sigue con Orbi de la tienda)', async () => {
    const { svc } = armar({ cfg: { activo: false } });
    expect(await svc.atiende(mensaje({ waId: SOCIO }))).toBe(true);
    expect(await svc.atiende(mensaje())).toBe(false);
    const apagado = armar({ cfg: { activo: false, sociosActivo: false } }).svc;
    expect(await apagado.atiende(mensaje({ waId: SOCIO }))).toBe(false);
  });

  it('guardarlo prendido lo deja atendiendo el número conectado; pide número y socios para prender', async () => {
    const { svc, prisma } = armar({ numeroConectado: 'PN-NUEVO' });
    expect((await svc.estado())?.prendidoConOtroNumero).toBe(true);
    await svc.guardar('admin-1', { activo: true, usarIa: true, correosAviso: [], sociosActivo: true, socios: [{ nombre: 'Ale', numero: '+54 9 3757 111222' }] });
    const update = prisma.marketingWhatsappBot.upsert.mock.calls[0][0].update;
    expect(update.numero).toBe('PN-NUEVO');
    expect(update.socios).toEqual([{ nombre: 'Ale', numero: '5493757111222' }]);
    await expect(svc.guardar('admin-1', { activo: false, usarIa: true, correosAviso: [], sociosActivo: true, socios: [] })).rejects.toThrow('número de socio');
    prisma.whatsappConnection.findUnique.mockResolvedValue(null);
    await expect(svc.guardar('admin-1', { activo: true, usarIa: true, correosAviso: [], sociosActivo: false, socios: [] })).rejects.toThrow('conectá el número');
  });
});

describe('Orbi en el WhatsApp de la empresa: quién cambia los socios', () => {
  it('el rol MARKETING maneja lo de clientes pero no puede tocar los socios (dan acceso a los cobros)', async () => {
    const { svc, prisma } = armar();
    const base = { activo: false, usarIa: true, correosAviso: [], sociosActivo: true, socios: [{ nombre: 'Ale', numero: SOCIO }] };
    await svc.guardar('mkt-1', base, 'MARKETING');
    expect(prisma.marketingWhatsappBot.upsert).toHaveBeenCalledTimes(1);
    await expect(svc.guardar('mkt-1', { ...base, socios: [...base.socios, { nombre: 'Yo', numero: '5491100000000' }] }, 'MARKETING')).rejects.toThrow('solo un superadmin');
    await expect(svc.guardar('mkt-1', { ...base, sociosActivo: false }, 'MARKETING')).rejects.toThrow('solo un superadmin');
    await svc.guardar('admin-1', { ...base, socios: [...base.socios, { nombre: 'Juan', numero: '5491100000000' }] }, 'SUPERADMIN');
    expect(prisma.marketingWhatsappBot.upsert).toHaveBeenCalledTimes(2);
  });
});

describe('Orbi en el WhatsApp de la empresa: clientes', () => {
  it('un saludo recibe la bienvenida y el menú como lista, sin gastar IA', async () => {
    const { svc, whatsapp, llm, prisma } = armar();
    await svc.atender([mensaje({ texto: 'Hola!' })]);
    expect(llm.streamChat).not.toHaveBeenCalled();
    expect(whatsapp.enviarTexto).toHaveBeenCalledTimes(1);
    expect(whatsapp.enviarInteractivo).toHaveBeenCalledTimes(1);
    expect(whatsapp.enviarInteractivo.mock.calls[0][3].type).toBe('list');
    expect(prisma.message.create).toHaveBeenCalledTimes(2);
    expect(prisma.message.create.mock.calls[0][0].data).toMatchObject({ channel: 'WHATSAPP', viaOrbi: true, sender: 'STORE' });
  });

  it('una opción tocada manda sus mensajes con los botones al final (sin tarjetas: los links van en el texto)', async () => {
    const { svc, whatsapp } = armar();
    await svc.atender([mensaje({ texto: 'Ver la demo', opcionId: OPCION.DEMO })]);
    const enviados = [...whatsapp.enviarTexto.mock.calls.map((c) => c[3] as string), JSON.stringify(whatsapp.enviarInteractivo.mock.calls[0][3])].join(' ');
    expect(enviados).toContain('demo-moda.orbita.site');
    expect(whatsapp.enviarInteractivo.mock.calls[0][3].type).toBe('button');
  });

  it('pedir una persona deriva, avisa por correo y deja de contestar', async () => {
    const { svc, prisma, mail } = armar();
    await svc.atender([mensaje({ opcionId: OPCION.PERSONA, texto: 'Hablar con alguien' })]);
    expect(estadoNuevo(prisma)).toBe('DERIVADO');
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(1);
    expect(mail.sendCustomEmail.mock.calls[0][2]).toContain('WhatsApp Business del celular');

    const callado = armar({ botEstado: 'PAUSADO' });
    await callado.svc.atender([mensaje({ texto: '¿sirve para ferreterías?' })]);
    expect(callado.whatsapp.enviarTexto).not.toHaveBeenCalled();
  });

  it('una charla que atendió el equipo la retoma el bot si la persona vuelve a escribir 12 horas después', async () => {
    const horas = (n: number) => new Date(Date.now() - n * 3_600_000);
    for (const botEstado of ['PAUSADO', 'DERIVADO']) {
      const reciente = armar({ botEstado });
      reciente.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Te paso el link', createdAt: horas(3) });
      await reciente.svc.atender([mensaje({ texto: '¿sirve para ferreterías?' })]);
      expect(reciente.whatsapp.enviarTexto).not.toHaveBeenCalled();

      const otraConsulta = armar({ botEstado });
      otraConsulta.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Te paso el link', createdAt: horas(13) });
      await otraConsulta.svc.atender([mensaje({ texto: 'hola' })]);
      expect(otraConsulta.prisma.conversation.updateMany.mock.calls[0][0].data).toMatchObject({ botEstado: 'DEFAULT', botMotivo: null });
      expect(otraConsulta.whatsapp.enviarTexto).toHaveBeenCalled();
    }
  });

  it('una pregunta suelta la contesta la IA; si no sabe, deriva', async () => {
    const { svc, whatsapp } = armar({ textos: ['Sí, podés vender por metro.'] });
    await svc.atender([mensaje({ texto: '¿puedo vender telas por metro?' })]);
    expect(whatsapp.mostrarEscribiendo).toHaveBeenCalledWith(NEGOCIO, 'wamid-1');
    expect(JSON.stringify(whatsapp.enviarInteractivo.mock.calls[0][3])).toContain('por metro');

    const noSabe = armar({ textos: ['[DERIVAR]'] });
    await noSabe.svc.atender([mensaje({ texto: '¿me hacen factura A?' })]);
    expect(estadoNuevo(noSabe.prisma)).toBe('DERIVADO');
    expect(noSabe.whatsapp.enviarTexto.mock.calls.map((c: unknown[]) => c[3])).toEqual(textosAlDerivar('NO_SABE', null));

    const propuesta = armar({ textos: ['[PROPUESTA]'] });
    await propuesta.svc.atender([mensaje({ texto: 'Hola, los invitamos a un evento' })]);
    expect(estadoNuevo(propuesta.prisma)).toBe('DERIVADO');
    expect(propuesta.whatsapp.enviarTexto.mock.calls.map((c: unknown[]) => c[3])).toEqual(textosAlDerivar('PROPUESTA', null));
  });

  it('el contestador automático de un comercio no se contesta ni llega al equipo; si era la primera respuesta, vuelve a quedar sin respuesta', async () => {
    const suelto = armar({ textos: ['[AUTOMATICO]'] });
    await suelto.svc.atender([mensaje({ texto: 'Hola, unite a nuestras ofertas de la semana' })]);
    expect(suelto.whatsapp.enviarTexto).not.toHaveBeenCalled();
    expect(suelto.whatsapp.enviarInteractivo).not.toHaveBeenCalled();
    expect(suelto.prisma.conversation.updateMany).not.toHaveBeenCalled();

    const captada = armar({ textos: ['[AUTOMATICO]'] });
    const captacion = { alResponder: jest.fn().mockResolvedValue('primera'), noFueRespuesta: jest.fn().mockResolvedValue(undefined) };
    (captada.svc as unknown as { captacion: unknown }).captacion = captacion;
    // La plantilla explicativa: a la primera respuesta contesta Orbi (sin la presentación).
    (captada.prisma.message.findFirst as jest.Mock).mockResolvedValue({ id: 'm1', text: 'Hola, qué tal? Somos del equipo de Órbita. … Si les interesa, toquen "Quiero probar" y la armamos por acá, o escríbannos lo que quieran saber.', sender: 'STORE', viaOrbi: true, createdAt: new Date() });
    await captada.svc.atender([mensaje({ texto: 'Mirá las promos de esta semana en nuestra tienda' })]);
    expect(captacion.noFueRespuesta).toHaveBeenCalledWith(expect.any(String), captacion.alResponder.mock.calls[0][2]);
    expect(captada.whatsapp.enviarTexto).not.toHaveBeenCalled();
    expect(captada.whatsapp.enviarInteractivo).not.toHaveBeenCalled();
  });

  // 28/12/2026: a una franquicia que no puede vender por internet se le insistió, y un "Saludos" tras la baja recibió la bienvenida.
  describe('cuando dicen que no', () => {
    const tras = (texto: string, ultimo: string, o: { ia?: string; captada?: string; hace?: number } = {}) => {
      const a = armar({ textos: [o.ia ?? 'Contesta la IA'] });
      (a.svc as unknown as { captacion: unknown }).captacion = { alResponder: jest.fn().mockResolvedValue(o.captada ?? 'contactado') };
      (a.prisma.message.findFirst as jest.Mock).mockResolvedValue({ text: ultimo, viaOrbi: true, createdAt: new Date(Date.now() - (o.hace ?? 0)) });
      const textos = () => a.prisma.message.create.mock.calls.map((c) => (c[0] as { data: { text: string } }).data.text);
      return { a, textos, enviar: () => a.svc.atender([mensaje({ texto })]) };
    };

    it('si no puede, se despide con una frase, sin menú ni preguntas', async () => {
      const t = tras('No puedo vender por internet', 'Con 3 fotos armamos una muestra gratis.', { ia: '[CIERRE]' });
      await t.enviar();
      expect(t.textos()).toEqual([DESPEDIDA_NO_PUEDE]);
      expect(t.a.whatsapp.enviarInteractivo).not.toHaveBeenCalled();
      expect(estadoNuevo(t.a.prisma)).toBeUndefined();
    });

    it('un saludo de cierre después de la despedida no se contesta', async () => {
      for (const ultimo of [RESPUESTA_A_LA_BAJA, DESPEDIDA_NO_PUEDE, DESPEDIDA_NO]) {
        for (const texto of ['Saludos', 'Gracias!', 'Igualmente, buen día', '👍']) {
          const t = tras(texto, ultimo);
          await t.enviar();
          expect(t.textos()).toEqual([]);
          expect(t.a.llm.streamChat).not.toHaveBeenCalled();
        }
      }
    });

    it('un "Saludos" que llega antes de que salga nuestra despedida tampoco recibe la bienvenida', async () => {
      const ofrecimos = '¿Les gustaría que les armemos esa vidriera de muestra?';
      for (const o of [{ captada: 'despedida' }, { captada: 'contactado' }]) {
        const t = tras('Saludos', ofrecimos, o);
        await t.enviar();
        expect(t.textos()).toEqual([]);
      }
    });

    it('si vuelve con un hola, una pregunta o días después, se le contesta', async () => {
      for (const [texto, hace] of [['Hola', 0], ['¿cuánto sale?', 0], ['Buenas tardes', 3 * 86_400_000]] as const) {
        const t = tras(texto, RESPUESTA_A_LA_BAJA, { hace });
        await t.enviar();
        expect(t.textos().length).toBeGreaterThan(0);
      }
    });

    it('la IA tiene la regla en WhatsApp; en Instagram se despide sin la marca', () => {
      const p = { base: 16500, avanzado: 21700, campania: null };
      expect(promptDeVentas(enlacesDe('https://orbita.site', 'whatsapp'), p, 'WhatsApp')).toContain('[CIERRE]');
      const ig = promptDeVentas(enlacesDe('https://orbita.site'), p);
      expect(ig).not.toContain('[CIERRE]');
      expect(ig).toContain('sin ofrecerle otra opción');
    });
  });

  it('a quien pasa el link de su tienda la IA le contesta sabiendo que ya tiene una', async () => {
    expect(tiendaPropiaEn('https://unatienda.mitiendanube.com/')).toBe('Tiendanube');
    expect(tiendaPropiaEn('unatienda.mitiendanube.com')).toBe('Tiendanube');
    expect(tiendaPropiaEn('esta es la nuestra www.unatienda.com.ar')).toBeNull();
    for (const t of ['https://www.instagram.com/unatienda', 'https://wa.me/549', 'https://demo-moda.orbita.site/', 'hola, cuánto sale?', '', null]) expect(tiendaPropiaEn(t)).toBeUndefined();

    const sistemaCon = async (text: string) => {
      const a = armar({ textos: ['Buenísimo. ¿Qué te gustaría mejorar?'] });
      const stream = jest.spyOn((a.svc as unknown as { llm: { streamChat: (x: unknown) => unknown } }).llm, 'streamChat');
      (a.prisma.message.findMany as jest.Mock).mockResolvedValue([{ sender: 'CUSTOMER', text }]);
      await a.svc.atender([mensaje({ texto: text })]);
      return (stream.mock.calls[0][0] as { messages: { content: string }[] }).messages[0].content;
    };
    expect(await sistemaCon('https://unatienda.mitiendanube.com/')).toContain('ya tiene su tienda online propia en Tiendanube');
    expect(await sistemaCon('¿puedo vender telas por metro?')).not.toContain('ya tiene su tienda online propia');
  });

  it('cuando escribe el equipo desde el celular se calla en esa charla (aunque activo esté apagado), pero no en la de un socio', async () => {
    const { svc, prisma } = armar({ cfg: { activo: false, duenosActivo: true } });
    await svc.pausarPorPersona(NEGOCIO, 'conv-1');
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'conv-1', businessId: NEGOCIO, botEstado: { not: 'OFF' } },
      data: expect.objectContaining({ botEstado: 'PAUSADO', botMotivo: MOTIVO_ESCRIBIO_EL_EQUIPO }),
    }));

    const conSocio = armar();
    conSocio.prisma.conversation.findFirst.mockResolvedValue({ botEstado: 'DEFAULT', customer: { whatsappId: SOCIO } });
    await conSocio.svc.pausarPorPersona(NEGOCIO, 'conv-1');
    expect(conSocio.prisma.conversation.updateMany).not.toHaveBeenCalled();
  });

  it('si hay un mensaje humano reciente y botEstado quedó en DEFAULT, se calla y pausa; si el equipo reactivó la IA después, vuelve a contestar', async () => {
    const hace1h = new Date(Date.now() - 3_600_000);
    const hace5min = new Date(Date.now() - 300_000);
    const bloqueada = armar({ botEstado: 'DEFAULT' });
    bloqueada.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Hola, te escribe Mateo', createdAt: hace1h });
    await bloqueada.svc.atender([mensaje({ texto: 'Hola Mateo, todo bien!' })]);
    expect(bloqueada.whatsapp.enviarTexto).not.toHaveBeenCalled();
    expect(estadoNuevo(bloqueada.prisma)).toBe('PAUSADO');

    // Si alguien reactivó la IA manualmente después de ese mensaje humano (botCambiadoAt > createdAt), contesta.
    const reactivada = armar({ botEstado: 'DEFAULT' });
    reactivada.prisma.conversation.findFirst.mockResolvedValue({ botEstado: 'DEFAULT', botCambiadoAt: hace5min, customer: { whatsappId: CLIENTE } });
    reactivada.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Hola, te escribe Mateo', createdAt: hace1h });
    await reactivada.svc.atender([mensaje({ texto: 'Hola' })]);
    expect(reactivada.whatsapp.enviarTexto).toHaveBeenCalled();
  });

  it('una charla pausada manualmente (OFF) no se reactiva sola después de 12 h', async () => {
    const hace20h = new Date(Date.now() - 20 * 3_600_000);
    const apagada = armar({ botEstado: 'OFF' });
    apagada.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Te respondo luego', createdAt: hace20h });
    await apagada.svc.atender([mensaje({ texto: 'Hola' })]);
    expect(apagada.whatsapp.enviarTexto).not.toHaveBeenCalled();
    expect(await apagada.svc.estaEnManosDelEquipo(NEGOCIO, CLIENTE)).toBe(true);
  });

  it('estaEnManosDelEquipo detecta pausas de clientes/dueños y libera cuando pasan 12 h o se reactiva', async () => {
    const hace2h = new Date(Date.now() - 2 * 3_600_000);
    const hace15h = new Date(Date.now() - 15 * 3_600_000);

    const pausada = armar({ botEstado: 'PAUSADO' });
    pausada.prisma.conversation.findFirst.mockResolvedValue({ id: 'conv-1', botEstado: 'PAUSADO', botCambiadoAt: hace2h });
    pausada.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Hola', createdAt: hace2h });
    expect(await pausada.svc.estaEnManosDelEquipo(NEGOCIO, CLIENTE)).toBe(true);

    const vencida = armar({ botEstado: 'PAUSADO' });
    vencida.prisma.conversation.findFirst.mockResolvedValue({ id: 'conv-1', botEstado: 'PAUSADO', botCambiadoAt: hace15h });
    vencida.prisma.message.findFirst.mockResolvedValue({ viaOrbi: false, text: 'Hola', createdAt: hace15h });
    expect(await vencida.svc.estaEnManosDelEquipo(NEGOCIO, CLIENTE)).toBe(false);
    expect(estadoNuevo(vencida.prisma)).toBe('DEFAULT');
  });

  it('cambiarBotDeCharla pausa (creando la charla si no existía, ej. un dueño) y vuelve a activar por número', async () => {
    const { svc, prisma } = armar();
    const crearConv = jest.fn().mockResolvedValue({ id: 'conv-nueva' });
    const crearCliente = jest.fn().mockResolvedValue({ id: 'cli-nuevo' });
    Object.assign(prisma.conversation, { create: crearConv });
    Object.assign(prisma.customer, { create: crearCliente });
    prisma.conversation.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.customer.findFirst.mockResolvedValueOnce(null);

    const pausada = await svc.cambiarBotDeCharla(CLIENTE, false);
    expect(pausada).toMatchObject({ ok: true, waId: CLIENTE, botEstado: 'OFF' });
    expect(crearConv).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ businessId: NEGOCIO, botEstado: 'OFF' }),
    }));

    const activada = await svc.cambiarBotDeCharla(CLIENTE, true);
    expect(activada).toMatchObject({ ok: true, waId: CLIENTE, botEstado: 'DEFAULT', botMotivo: null });
    expect(prisma.conversation.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ botEstado: 'DEFAULT', botMotivo: null }),
    }));
  });
});

describe('Orbi en el WhatsApp de la empresa: socios', () => {
  it('a un socio le contesta con datos internos usando las herramientas', async () => {
    const { svc, whatsapp, llm, prisma } = armar({ tool: { name: 'buscar_negocio', arguments: { texto: 'venus' } }, textos: ['Hoy hay *42* negocios.'] });
    prisma.message.findMany.mockResolvedValue([]);
    Object.assign(prisma.business, { findMany: jest.fn().mockResolvedValue([{ id: 'b1', name: 'Venus', subdomain: 'venustyle', industry: 'Ropa', isActive: true, isPaused: false, isTest: false, isDemo: false }]) });
    await svc.atender([mensaje({ waId: SOCIO, texto: '@orbi cómo viene venus?' })]);
    expect(llm.streamChat).toHaveBeenCalledTimes(2);
    const primera = llm.streamChat.mock.calls[0] as unknown as [{ tools: { name: string }[]; messages: { role: string; content: string }[] }];
    expect(primera[0].tools.map((t) => t.name)).toContain('buscar_negocio');
    expect(primera[0].messages[0].content).toContain('Ale');
    // La segunda vuelta recibe el resultado de la herramienta.
    const segunda = llm.streamChat.mock.calls[1] as unknown as [{ messages: { role: string; content: string }[] }];
    expect(segunda[0].messages.some((m) => m.role === 'tool' && m.content.includes('venustyle'))).toBe(true);
    expect(whatsapp.enviarTexto).toHaveBeenCalledWith(NEGOCIO, 'conv-1', SOCIO, 'Hoy hay *42* negocios.');
    expect(whatsapp.enviarInteractivo).not.toHaveBeenCalled();
  });

  it('con las respuestas a socios apagadas, el socio es un cliente más', async () => {
    const { svc, llm } = armar({ cfg: { sociosActivo: false } });
    await svc.atender([mensaje({ waId: SOCIO, texto: 'Hola' })]);
    expect(llm.streamChat).not.toHaveBeenCalled();
  });

  it('si la IA falla, el socio recibe un aviso y no silencio', async () => {
    const { svc, whatsapp, llm } = armar();
    llm.streamChat.mockImplementation(async function* () {
      throw new Error('caído');
    });
    await svc.atender([mensaje({ waId: SOCIO, texto: 'ventas de ayer?' })]);
    expect(whatsapp.enviarTexto.mock.calls[0][3]).toContain('No pude armar la respuesta');
  });
});

describe('datos internos para socios', () => {
  it('valida los argumentos antes de leer la base', async () => {
    const datos = new DatosInternos({} as never, async () => NEGOCIO);
    expect(await datos.ejecutar('buscar_negocio', { texto: 'a' })).toMatchObject({ ok: false });
    expect(await datos.ejecutar('datos_de_un_negocio', { negocio_id: 'no-es-un-id' })).toMatchObject({ ok: false });
    expect(await datos.ejecutar('borrar_todo', {})).toMatchObject({ ok: false });
  });

  it('busca negocios por nombre o subdominio y marca los de prueba', async () => {
    const prisma = { business: { findMany: jest.fn().mockResolvedValue([{ id: 'b1', name: 'Venus', subdomain: 'venustyle', industry: 'Ropa', isActive: true, isPaused: false, isTest: false, isDemo: true }]) } };
    const r = await new DatosInternos(prisma as never, async () => NEGOCIO).ejecutar('buscar_negocio', { texto: 'Venus' });
    expect(r).toEqual({ ok: true, datos: [{ id: 'b1', nombre: 'Venus', subdominio: 'venustyle', rubro: 'Ropa', estado: 'activo', dePrueba: true }] });
    expect(JSON.stringify(prisma.business.findMany.mock.calls[0][0].where)).toContain('venus');
  });

  it('un error de la base vuelve como error de la herramienta, sin tirar', async () => {
    const prisma = { business: { findMany: jest.fn().mockRejectedValue(new Error('timeout')), count: jest.fn() } };
    const r = await new DatosInternos(prisma as never, async () => NEGOCIO).ejecutar('negocios_recientes', { dias: 7 });
    expect(r).toMatchObject({ ok: false });
  });
});

describe('Orbi en el WhatsApp de la empresa: el día que termina la prueba gratis', () => {
  const VENCE = new Date('2027-01-02T12:00:00Z');
  const DE_DIA = new Date('2027-01-02T15:00:00Z'); // 12:00 en Argentina

  function preparar(o: { estado?: string | null; nueva?: string; cfg?: Record<string, unknown>; botEstado?: string; pago?: Record<string, unknown>; conectados?: string[] } = {}) {
    const a = armar({ cfg: o.cfg, botEstado: o.botEstado });
    const fila = { id: 'alta-1', businessId: NEGOCIO, waId: CLIENTE, conversationId: 'conv-1' };
    const alta = {
      pruebasPorAvisar: jest.fn().mockResolvedValue([{ alta: fila, tiendaId: 'tienda-1', vence: VENCE }]),
      tomarAviso: jest.fn().mockResolvedValue(true),
      soltarAviso: jest.fn().mockResolvedValue(undefined),
      atenderPago: jest.fn().mockResolvedValue(true),
      atender: jest.fn().mockResolvedValue(false),
    };
    const suscripciones = {
      rescatarActivacionesPendientes: jest.fn().mockResolvedValue(0),
      comoPagar: jest.fn().mockResolvedValue({ nombre: 'Ropa Lucía', esPrueba: true, alDia: false, pausada: false, vence: VENCE, hasta: new Date('2027-01-09T12:00:00Z'), link: 'x', ...o.pago }),
    };
    const plantillas = {
      estadoPlantilla: jest.fn(async (_: string, nombre: string) => {
        if (nombre === 'orbita_pagar_plan') return o.nueva ? { estado: o.nueva, motivo: null } : null;
        return o.estado === null ? null : { estado: o.estado ?? 'APPROVED', motivo: null };
      }),
      asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }),
      enviarPlantilla: jest.fn().mockResolvedValue('wamid-p'),
    };
    Object.assign(a.whatsapp, plantillas);
    Object.assign(a.svc, { alta, suscripciones });
    Object.assign(a.prisma.whatsappConnection, { findMany: jest.fn().mockResolvedValue((o.conectados ?? []).map((displayPhone) => ({ displayPhone }))) });
    return { ...a, alta, plantillas };
  }

  it('manda un mensaje al número con que creó la tienda, con su nombre y hasta cuándo queda online, y lo guarda en la charla', async () => {
    const t = preparar();
    expect(await t.svc.avisarPruebasVencidas(DE_DIA)).toEqual({ enviados: 1, plantilla: 'APPROVED' });
    const [negocio, numero, nombre, componentes] = t.plantillas.enviarPlantilla.mock.calls[0];
    expect([negocio, numero, nombre]).toEqual([NEGOCIO, CLIENTE, 'orbita_prueba_vencida']);
    expect(componentes[0].parameters.map((p: { text: string }) => p.text)).toEqual(['Ropa Lucía', '9 de enero']);
    expect(t.prisma.message.create.mock.calls[0][0].data).toMatchObject({ conversationId: 'conv-1', externalId: 'wamid-p', viaOrbi: true });
  });

  it('a Traslados le sale su mensaje solo si Meta ya lo aprobó; si no, el de siempre. Si no se pidió nunca, lo pide', async () => {
    for (const [suya, nombre, dice] of [['APPROVED', 'orbita_prueba_vencida_traslados', 'tu página de traslados'], [null, 'orbita_prueba_vencida', 'tu tienda']] as const) {
      const t = preparar({ pago: { traslados: true } } as never);
      t.plantillas.estadoPlantilla.mockImplementation(async (_b: string, n: string) => (n.endsWith('_traslados') ? (suya ? { estado: suya, motivo: null } : null) : { estado: n === 'orbita_pagar_plan' ? 'PENDING' : 'APPROVED', motivo: null }));
      expect(await t.svc.avisarPruebasVencidas(DE_DIA)).toEqual({ enviados: 1, plantilla: 'APPROVED' });
      expect(t.plantillas.enviarPlantilla.mock.calls[0][2]).toBe(nombre);
      expect(t.prisma.message.create.mock.calls[0][0].data.text).toContain(dice);
      expect(t.plantillas.asegurarPlantilla.mock.calls.map((c) => c[1].name)).toEqual(suya ? [] : ['orbita_prueba_vencida_traslados']);
    }
  });

  it('si Meta no deja pedir la de Traslados, el aviso sale igual con la de siempre', async () => {
    const t = preparar({ pago: { traslados: true } } as never);
    t.plantillas.estadoPlantilla.mockImplementation(async (_b: string, n: string) => (n.endsWith('_traslados') ? null : { estado: n === 'orbita_pagar_plan' ? 'PENDING' : 'APPROVED', motivo: null }));
    t.plantillas.asegurarPlantilla.mockRejectedValue(new Error('Meta no responde'));
    expect(await t.svc.avisarPruebasVencidas(DE_DIA)).toEqual({ enviados: 1, plantilla: 'APPROVED' });
    expect(t.plantillas.enviarPlantilla.mock.calls[0][2]).toBe('orbita_prueba_vencida');
  });

  it('cuando Meta aprueba la de "Pagar ahora" esta no sale más; mientras la revisa, sigue', async () => {
    const t = preparar({ nueva: 'APPROVED' });
    expect(await t.svc.avisarPruebasVencidas(DE_DIA)).toEqual({ enviados: 0, plantilla: null });
    expect(t.plantillas.enviarPlantilla).not.toHaveBeenCalled();
    expect((await preparar({ nueva: 'PENDING' }).svc.avisarPruebasVencidas(DE_DIA)).enviados).toBe(1);
  });

  it('la primera vez pide la plantilla a Meta y no manda nada hasta que la aprueban', async () => {
    const t = preparar({ estado: null });
    expect(await t.svc.avisarPruebasVencidas(DE_DIA)).toEqual({ enviados: 0, plantilla: 'PENDING' });
    expect(t.plantillas.asegurarPlantilla.mock.calls[0][1].name).toBe('orbita_prueba_vencida');
    expect(t.plantillas.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('no le escribe a quien ya pagó, de noche, con el bot apagado, ni si ese número es el de una tienda conectada', async () => {
    const casos = [
      { t: preparar({ pago: { esPrueba: false, alDia: true } }), cuando: DE_DIA },
      { t: preparar({ pago: { vence: new Date('2027-02-01T12:00:00Z') } }), cuando: DE_DIA },
      { t: preparar(), cuando: new Date('2027-01-02T06:00:00Z') },
      { t: preparar({ cfg: { activo: false } }), cuando: DE_DIA },
      { t: preparar({ conectados: ['+54 9 11 5555-4444'] }), cuando: DE_DIA },
    ];
    for (const { t, cuando } of casos) {
      expect((await t.svc.avisarPruebasVencidas(cuando)).enviados).toBe(0);
      expect(t.plantillas.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  it('si otra corrida ya lo tomó no lo repite, y si el envío falla lo suelta para reintentar', async () => {
    const t = preparar();
    t.alta.tomarAviso.mockResolvedValueOnce(false);
    expect((await t.svc.avisarPruebasVencidas(DE_DIA)).enviados).toBe(0);
    t.plantillas.enviarPlantilla.mockRejectedValueOnce(new Error('Meta caído'));
    expect((await t.svc.avisarPruebasVencidas(DE_DIA)).enviados).toBe(0);
    expect(t.alta.soltarAviso).toHaveBeenCalledTimes(1);
  });

  it('"Quiero pagar" se contesta aunque la charla la tenga el equipo', async () => {
    const t = preparar({ botEstado: 'PAUSADO' });
    await t.svc.atender([mensaje({ texto: 'Quiero pagar' })]);
    expect(t.alta.atenderPago).toHaveBeenCalled();
    await t.svc.atender([mensaje({ texto: '¿cómo pago?' })]);
    expect(t.alta.atenderPago).toHaveBeenCalledTimes(1);
  });
});

describe('Orbi en el WhatsApp de la empresa: responde una tienda contactada (captación)', () => {
  const conCaptacion = (resultado: string) => {
    const a = armar();
    (a.svc as unknown as { captacion: unknown }).captacion = { alResponder: jest.fn().mockResolvedValue(resultado) };
    return a;
  };
  const enviados = (a: ReturnType<typeof armar>) => a.prisma.message.create.mock.calls.map((c) => (c[0] as { data: { text: string } }).data.text);

  it('a la primera respuesta se presenta de a un mensaje, con la tienda de ejemplo', async () => {
    const a = conCaptacion('primera');
    await a.svc.atender([mensaje({ texto: 'hola, por ahora solo whatsapp' })]);
    expect(enviados(a)[0]).toBe('Genial, gracias por responder 🙌');
    expect(enviados(a).join(' ')).toContain('demo-moda');
    expect(enviados(a).length).toBe(5);
  });

  describe('a una plantilla explicativa (E, F, G)', () => {
    const EXPLICATIVA = 'Hola, qué tal? Somos del equipo de Órbita. … Si les interesa, respondan "Quiero probar" y la armamos por acá.';
    const tras = (texto: string, altaActiva = true) => {
      const a = armar({ cfg: { altaActiva } });
      (a.svc as unknown as { captacion: unknown }).captacion = { alResponder: jest.fn().mockResolvedValue('primera') };
      (a.prisma.message.findFirst as jest.Mock).mockResolvedValue({ text: EXPLICATIVA, sender: 'STORE', viaOrbi: true, createdAt: new Date() });
      const alta = { atender: jest.fn().mockResolvedValue(false), empezar: jest.fn().mockResolvedValue(undefined) };
      (a.svc as unknown as { alta: unknown }).alta = alta;
      return { a, alta, enviar: () => a.svc.atender([mensaje({ texto })]) };
    };

    it('"Quiero probar" arranca el alta, sin la presentación', async () => {
      const t = tras('Quiero probar');
      await t.enviar();
      expect(t.alta.empezar).toHaveBeenCalledTimes(1);
      expect(enviados(t.a).join(' ')).not.toContain('Genial, gracias por responder');
    });

    it('con el alta por chat apagada, "Quiero probar" lleva a la web', async () => {
      const t = tras('Quiero probar', false);
      await t.enviar();
      expect(t.alta.empezar).not.toHaveBeenCalled();
      expect(enviados(t.a)[0]).toMatch(/^Genial! La arman en unos minutos desde .+, con 25 días gratis/);
    });

    it('cualquier otra cosa la contesta Orbi (sin la presentación)', async () => {
      const t = tras('cuánto sale?');
      await t.enviar();
      expect(t.alta.empezar).not.toHaveBeenCalled();
      expect(enviados(t.a).join(' ')).not.toContain('Genial, gracias por responder');
    });

    it('"lo voy a pensar" se despide sin volver a pasar el Instagram', async () => {
      const t = tras('lo voy a pensar');
      await t.enviar();
      expect(enviados(t.a)).toEqual(['Dale, sin apuro. Cuando quieran, nos escriben por acá y la armamos.']);
    });

    it('un "no" se despide', async () => {
      const t = tras('no');
      await t.enviar();
      expect(enviados(t.a)).toEqual(['Dale, sin problema. Que anden muy bien!']);
    });
  });

  describe('los botones de H, I y J', () => {
    const CON_BOTONES = 'Hola, qué tal? Somos del equipo de Órbita. … Si les interesa, toquen "Quiero probar" y la armamos por acá, o escríbannos lo que quieran saber.';
    const tras = (texto: string, captada: 'primera' | 'contactado' = 'primera') => {
      const a = armar({ cfg: { altaActiva: true } });
      (a.svc as unknown as { captacion: unknown }).captacion = { alResponder: jest.fn().mockResolvedValue(captada) };
      (a.prisma.message.findFirst as jest.Mock).mockResolvedValue({ id: 'm1', text: CON_BOTONES, sender: 'STORE', viaOrbi: true, createdAt: new Date() });
      const alta = { atender: jest.fn().mockResolvedValue(false), empezar: jest.fn().mockResolvedValue(undefined) };
      (a.svc as unknown as { alta: unknown }).alta = alta;
      return { a, alta, enviar: () => a.svc.atender([mensaje({ texto })]) };
    };

    it('el botón «Quiero probar» arranca el alta', async () => {
      const t = tras('Quiero probar');
      await t.enviar();
      expect(t.alta.empezar).toHaveBeenCalledTimes(1);
    });

    it('«Quiero probar» tocado después de haber escrito otra cosa también arranca el alta', async () => {
      const t = tras('Quiero probar', 'contactado');
      await t.enviar();
      expect(t.alta.empezar).toHaveBeenCalledTimes(1);
    });

    it('«Contame más» lo contesta Orbi, sin la presentación ni el alta', async () => {
      const t = tras('Contame más');
      await t.enviar();
      expect(t.alta.empezar).not.toHaveBeenCalled();
      expect(enviados(t.a).join(' ')).not.toContain('Genial, gracias por responder');
    });
  });

  describe('los botones de K a N (19/12)', () => {
    const PLANTILLA = 'Hola! Somos de Órbita, de Misiones. … Toquen "Quiero mi tienda" y arrancamos, o miren antes una demo o una tienda real.';
    const tienda = (name: string, domain: string | null) => ({ name, subdomain: name.toLowerCase(), domain, description: null, logoUrl: null });
    const tras = (texto: string, o: { captada?: 'primera' | 'contactado' | null; ultimo?: string; stores?: unknown[]; falla?: boolean; demo?: string } = {}) => {
      const a = armar({ cfg: { altaActiva: true } });
      const svc = a.svc as unknown as Record<string, unknown>;
      svc.captacion = { alResponder: jest.fn().mockResolvedValue(o.captada === undefined ? 'primera' : o.captada), demoPara: jest.fn().mockResolvedValue(o.demo ?? 'demo-moda') };
      svc.tiendas = { getDirectory: o.falla ? jest.fn().mockRejectedValue(new Error('base')) : jest.fn().mockResolvedValue({ stores: o.stores ?? [] }) };
      (a.prisma.message.findFirst as jest.Mock).mockResolvedValue({ id: 'm1', text: o.ultimo ?? PLANTILLA, sender: 'STORE', viaOrbi: true, createdAt: new Date() });
      const alta = { atender: jest.fn().mockResolvedValue(false), empezar: jest.fn().mockResolvedValue(undefined), diasDePrueba: 25 };
      svc.alta = alta;
      return { a, alta, enviar: () => a.svc.atender([mensaje({ texto })]) };
    };

    it('«Quiero mi tienda» arranca el alta, también después de haber escrito otra cosa', async () => {
      for (const captada of ['primera', 'contactado'] as const) {
        const t = tras('Quiero mi tienda', { captada });
        await t.enviar();
        expect(t.alta.empezar).toHaveBeenCalledTimes(1);
      }
    });

    it('«Ver demo» manda la tienda y el panel de ejemplo, sin que el alta lo tome como una respuesta', async () => {
      const t = tras('Ver demo');
      await t.enviar();
      const textos = enviados(t.a).join('\n');
      expect(textos).toContain('https://demo-moda.orbita.site/');
      expect(textos).toContain('https://demo.orbita.site/panel');
      expect(textos).toContain('¿Les armo la de ustedes?');
      expect(t.alta.atender).not.toHaveBeenCalled();
    });

    it('«Ver demo» abre la tienda de ejemplo que más se parece a la suya', async () => {
      const t = tras('Ver demo', { demo: 'demo-regalos' });
      await t.enviar();
      expect(enviados(t.a).join('\n')).toContain('https://demo-regalos.orbita.site/');
      expect(enviados(t.a).join('\n')).not.toContain('demo-moda');
    });

    it('«Ver tienda real» manda una del directorio, primero las de dominio propio', async () => {
      const t = tras('Ver tienda real', { stores: [tienda('Una', null), tienda('Dos', 'dos.test')] });
      await t.enviar();
      expect(enviados(t.a)[0]).toBe('Esta es una tienda real hecha con Órbita, Dos: https://dos.test/');
      const sin = tras('Ver tienda real', { stores: [tienda('Una', null)] });
      await sin.enviar();
      expect(enviados(sin.a)[0]).toContain('https://una.orbita.site/');
    });

    it('sin tiendas, o si falla el directorio, contesta igual', async () => {
      for (const o of [{}, { falla: true }]) {
        const t = tras('Ver tienda real', o);
        await t.enviar();
        expect(enviados(t.a)[0]).toContain('https://orbita.site/tiendas');
      }
    });

    it('un «sí» después de verla arranca el alta', async () => {
      const t = tras('sí', { captada: 'contactado', ultimo: 'Son 25 días gratis, sin tarjeta. ¿Les armo la de ustedes?' });
      await t.enviar();
      expect(t.alta.empezar).toHaveBeenCalledTimes(1);
    });

    it('a quien no le escribimos nosotros, «Ver demo» lo atiende Orbi como siempre', async () => {
      const t = tras('Ver demo', { captada: null });
      await t.enviar();
      expect(t.alta.atender).toHaveBeenCalled();
    });
  });

  it('confirma la baja y no contesta un saludo automático', async () => {
    const baja = conCaptacion('baja');
    await baja.svc.atender([mensaje({ texto: 'BAJA' })]);
    expect(enviados(baja)).toEqual(['Listo, no te escribimos más. ¡Que te vaya muy bien!']);
    const auto = conCaptacion('automatica');
    await auto.svc.atender([mensaje({ texto: 'Gracias por comunicarte' })]);
    expect(enviados(auto)).toEqual([]);
  });
});

describe('aviso a los dueños: sale solo cuando Meta lo aprueba', () => {
  const MARTES_10 = new Date('2026-12-15T13:00:00.000Z');
  const conAviso = (o: Parameters<typeof armar>[0] = {}, estado: string | null = 'APPROVED') => {
    const a = armar({ ...o, cfg: { duenosActivo: true, ...o?.cfg } });
    const whatsapp = (a.svc as unknown as { whatsapp: Record<string, jest.Mock> }).whatsapp;
    whatsapp.estadoPlantilla = jest.fn().mockResolvedValue(estado === null ? null : { estado });
    whatsapp.asegurarPlantilla = jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null });
    whatsapp.enviarPlantilla = jest.fn().mockResolvedValue('wamid-a');
    const prisma = a.prisma as unknown as Record<string, Record<string, jest.Mock>>;
    prisma.business.findMany = jest.fn().mockResolvedValue([
      { name: 'Tienda Uno', businessConfig: { whatsapp: '3757 400001' } },
      { name: 'Tienda Dos', businessConfig: { whatsapp: '3757 400002' } },
    ]);
    prisma.whatsappConnection.findMany = jest.fn().mockResolvedValue([]);
    prisma.whatsappPlantillaEnviada = { findMany: jest.fn().mockResolvedValue([]) };
    return { ...a, whatsapp, prisma };
  };

  it('espera a que esté aprobado, a que sea de día y a que Orbi atienda a los dueños', async () => {
    expect(await conAviso().svc.avisoListoParaSalir(MARTES_10)).toBe(true);
    expect(await conAviso({}, 'PENDING').svc.avisoListoParaSalir(MARTES_10)).toBe(false);
    expect(await conAviso().svc.avisoListoParaSalir(new Date('2026-12-15T05:00:00.000Z'))).toBe(false); // 02:00
    expect(await conAviso({ cfg: { duenosActivo: false } }).svc.avisoListoParaSalir(MARTES_10)).toBe(false);
  });

  it('si la cuenta conectada no tiene la plantilla, la pide (a cualquier hora) y no manda nada todavía', async () => {
    const a = conAviso({}, null);
    expect(await a.svc.avisoListoParaSalir(new Date('2026-12-15T05:00:00.000Z'))).toBe(false); // 02:00
    expect(a.whatsapp.asegurarPlantilla).toHaveBeenCalledTimes(1);
    expect(a.whatsapp.asegurarPlantilla.mock.calls[0][1].name).toBe('orbita_tienda_por_whatsapp');
    // Con la plantilla ya pedida no la vuelve a pedir; apagado, ni la pide.
    const pedida = conAviso({}, 'PENDING');
    await pedida.svc.avisoListoParaSalir(MARTES_10);
    expect(pedida.whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
    const apagado = conAviso({ cfg: { duenosActivo: false } }, null);
    await apagado.svc.avisoListoParaSalir(MARTES_10);
    expect(apagado.whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });

  it('no le repite el mensaje a quien ya lo recibió', async () => {
    const a = conAviso();
    await a.svc.enviarAviso();
    expect(a.whatsapp.enviarPlantilla).toHaveBeenCalledTimes(2);
    const primero = a.whatsapp.enviarPlantilla.mock.calls[0][1] as string;
    a.prisma.whatsappPlantillaEnviada.findMany.mockResolvedValue([{ waId: primero }]);
    expect(await a.svc.enviarAviso()).toMatchObject({ enviados: 1, yaLoTenian: 1 });
  });
});

describe('derivarDuenoAHumano: pausa a Orbi y avisa por mail a contacto@orbita-corp.com', () => {
  it('pausa la charla existente y manda mail sin repetir destinatarios', async () => {
    const a = armar({ cfg: { correosAviso: ['equipo@orbita.test'] } });
    const prisma = a.prisma as unknown as Record<string, Record<string, jest.Mock>>;
    prisma.conversation.findFirst.mockResolvedValue({ id: 'conv-dueno' });
    prisma.business.findUnique = jest.fn().mockResolvedValue({ name: 'Destino Iguazú', subdomain: 'destino-iguazu' });
    prisma.member = { findFirst: jest.fn().mockResolvedValue({ name: 'Damaris', email: 'damariscura005@gmail.com' }) };

    const ok = await a.svc.derivarDuenoAHumano(NEGOCIO, 'tienda-1', CLIENTE, 'Damaris', 'Consulta humana');
    expect(ok).toBe(true);
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'conv-dueno', businessId: NEGOCIO },
        data: expect.objectContaining({ botEstado: 'PAUSADO', isUnread: true }),
      }),
    );
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ conversationId: 'conv-dueno', sender: 'CUSTOMER', text: 'Consulta humana' }),
      }),
    );
    expect(a.mail.sendCustomEmail).toHaveBeenCalledWith(
      'contacto@orbita-corp.com',
      'WhatsApp: Destino Iguazú pidió consulta humana',
      expect.stringContaining('destino-iguazu.orbita.site'),
    );
    expect(a.mail.sendCustomEmail).toHaveBeenCalledWith(
      'equipo@orbita.test',
      'WhatsApp: Destino Iguazú pidió consulta humana',
      expect.stringContaining('damariscura005@gmail.com'),
    );
  });

  it('si no existía charla en la empresa, crea contacto y conversación ya en PAUSADO', async () => {
    const a = armar({ cfg: { correosAviso: [] } });
    const prisma = a.prisma as unknown as Record<string, Record<string, jest.Mock>>;
    prisma.conversation.findFirst.mockResolvedValue(null);
    prisma.customer.findFirst.mockResolvedValue(null);
    prisma.customer.create = jest.fn().mockResolvedValue({ id: 'cust-nuevo' });
    prisma.conversation.create = jest.fn().mockResolvedValue({ id: 'conv-nueva' });
    prisma.business.findUnique = jest.fn().mockResolvedValue({ name: 'Destino Iguazú', subdomain: 'destino-iguazu' });
    prisma.member = { findFirst: jest.fn().mockResolvedValue({ name: 'Damaris', email: 'damariscura005@gmail.com' }) };

    const ok = await a.svc.derivarDuenoAHumano(NEGOCIO, 'tienda-1', '5493757367481', 'Damaris', 'Quiero hablar con una persona');
    expect(ok).toBe(true);
    expect(prisma.conversation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ businessId: NEGOCIO, customerId: 'cust-nuevo', botEstado: 'PAUSADO', isUnread: true }),
      }),
    );
    expect(a.mail.sendCustomEmail).toHaveBeenCalledTimes(1);
    expect(a.mail.sendCustomEmail).toHaveBeenCalledWith(
      'contacto@orbita-corp.com',
      'WhatsApp: Destino Iguazú pidió consulta humana',
      expect.stringContaining('Quiero hablar con una persona'),
    );
  });
});

// Turismo / Traslados: quien trabaja en eso no arma una tienda. El bot lo sabe por lo que escribe, por la lista de
// números del super panel o por lo que dejó su alta anterior, y desde ahí la charla va en ese contexto.
describe('Orbi en el WhatsApp de la empresa: turismo y traslados', () => {
  const TURISTA = '5493757602000';
  const conAlta = (o: { cfg?: Record<string, unknown>; previo?: { es: boolean; descartado: boolean; creada?: boolean }; textos?: string[] } = {}) => {
    const a = armar({ cfg: { altaActiva: true, ...o.cfg }, textos: o.textos });
    const alta = {
      atender: jest.fn().mockResolvedValue(false),
      empezar: jest.fn().mockResolvedValue(undefined),
      turismoDe: jest.fn().mockResolvedValue(o.previo ?? { es: false, descartado: false }),
      turnosAbierto: jest.fn().mockResolvedValue(false),
      diasDePrueba: 25,
    };
    (a.svc as unknown as { alta: unknown }).alta = alta;
    return { ...a, alta };
  };
  const conTurismo = (llamada: unknown[]) => (llamada[2] as { turismo?: boolean } | undefined)?.turismo === true;

  it('si nombra turismo o traslados, le presenta la página de su rubro en vez de la bienvenida de tiendas', async () => {
    const t = conAlta();
    await t.svc.atender([mensaje({ texto: 'Hola, tengo una empresa de traslados en Iguazú' })]);
    expect(t.alta.empezar).toHaveBeenCalledTimes(1);
    expect(conTurismo(t.alta.empezar.mock.calls[0])).toBe(true);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarTexto).not.toHaveBeenCalled();
  });

  it('un número cargado en la lista de turismo recibe esa presentación desde el primer mensaje, diga lo que diga', async () => {
    const t = conAlta({ cfg: { numerosTurismo: [{ nombre: 'Agencia', numero: '3757 602000' }] } });
    await t.svc.atender([mensaje({ waId: TURISTA, texto: 'Hola, buenas' })]);
    expect(conTurismo(t.alta.empezar.mock.calls[0])).toBe(true);

    // El resto de los números sigue como siempre: saludo, bienvenida y menú de tiendas.
    const otro = conAlta({ cfg: { numerosTurismo: [{ nombre: 'Agencia', numero: '3757 602000' }] } });
    await otro.svc.atender([mensaje({ texto: 'Hola, buenas' })]);
    expect(otro.alta.empezar).not.toHaveBeenCalled();
    expect(JSON.stringify(otro.whatsapp.enviarInteractivo.mock.calls[0][3])).toContain('Crear mi tienda');
  });

  it('una vez que se sabe, la IA contesta en contexto de turismo y el menú ofrece crear la página', async () => {
    const t = conAlta({ previo: { es: true, descartado: false }, textos: ['Sí, podés cargar cada excursión con sus fotos.'] });
    await t.svc.atender([mensaje({ texto: '¿puedo cargar excursiones con fotos?' })]);
    expect(t.alta.empezar).not.toHaveBeenCalled();
    const sistema = (t.llm.streamChat.mock.calls[0] as unknown as [{ messages: { role: string; content: string }[] }])[0].messages[0].content;
    expect(sistema).toContain(SABE_DE_TURISMO);
    const menu = JSON.stringify(t.whatsapp.enviarInteractivo.mock.calls[0][3]);
    expect(menu).toContain('Crear mi página');
    expect(menu).not.toContain('Crear mi tienda');
    expect(menu).not.toContain(OPCION.DEMO);

    // Sin turismo, el prompt no lo menciona.
    const tienda = conAlta();
    await tienda.svc.atender([mensaje({ texto: '¿sirve para ferreterías?' })]);
    const comun = (tienda.llm.streamChat.mock.calls[0] as unknown as [{ messages: { content: string }[] }])[0].messages[0].content;
    expect(comun).not.toContain(SABE_DE_TURISMO);
  });

  it('en ese contexto, un saludo o "crear mi página" vuelven al alta de turismo (no a la bienvenida de tiendas)', async () => {
    for (const texto of ['Hola!', 'quiero crear mi página']) {
      const t = conAlta({ previo: { es: true, descartado: false } });
      await t.svc.atender([mensaje({ texto })]);
      expect(conTurismo(t.alta.empezar.mock.calls[0])).toBe(true);
      expect(t.whatsapp.enviarTexto).not.toHaveBeenCalled();
    }
  });

  it('quien ya creó su página de turismo no vuelve al alta con un saludo: recibe el menú, con la IA en su contexto', async () => {
    const t = conAlta({ previo: { es: true, descartado: false, creada: true } });
    await t.svc.atender([mensaje({ texto: 'Hola!' })]);
    expect(t.alta.empezar).not.toHaveBeenCalled();
    expect(JSON.stringify(t.whatsapp.enviarInteractivo.mock.calls[0][3])).toContain('Crear mi página');
  });

  it('a quien dijo que vende productos (o ya tiene su tienda) no se le vuelve a ofrecer, aunque nombre turismo o esté en la lista', async () => {
    const t = conAlta({ previo: { es: false, descartado: true }, cfg: { numerosTurismo: [{ nombre: 'Agencia', numero: TURISTA }] } });
    await t.svc.atender([mensaje({ waId: TURISTA, texto: 'vendo souvenirs para el turismo' })]);
    expect(t.alta.empezar).not.toHaveBeenCalled();
    expect(t.llm.streamChat).toHaveBeenCalledTimes(1);
  });

  it('si lo dice ahora, entra aunque antes haya dicho que vendía productos: "Turismo es", "Traslados"', async () => {
    for (const texto of ['Turismo es', 'Traslados', 'tengo una agencia de viajes']) {
      const t = conAlta({ previo: { es: false, descartado: true, creada: false } });
      await t.svc.atender([mensaje({ texto })]);
      expect(conTurismo(t.alta.empezar.mock.calls[0])).toBe(true);
      expect(t.llm.streamChat).not.toHaveBeenCalled();
    }
  });

  it('con un espacio ya hecho con ese número, le dice que sí se puede y lo pasa al equipo', async () => {
    const t = conAlta({ previo: { es: false, descartado: true, creada: true } });
    await t.svc.atender([mensaje({ texto: 'Traslados' })]);
    expect(t.alta.empezar).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarTexto.mock.calls.map((c) => c[3]).join(' ')).toContain('para turismo y traslados también armamos tu página');
    expect(estadoNuevo(t.prisma)).toBe('DERIVADO');
  });

  it('si lo cuenta con otras palabras, lo marca la IA y arranca la página; la marca nunca llega al chat', async () => {
    const t = conAlta({ textos: ['[TURISMO]'] });
    await t.svc.atender([mensaje({ texto: 'hago viajes a las cataratas en mi camioneta' })]);
    expect(conTurismo(t.alta.empezar.mock.calls[0])).toBe(true);
    const sistema = (t.llm.streamChat.mock.calls[0] as unknown as [{ messages: { content: string }[] }])[0].messages[0].content;
    expect(sistema).toContain('[TURISMO]');

    const vende = conAlta({ textos: ['[TURISMO]'] });
    await vende.svc.atender([mensaje({ texto: 'vendo valijas para viajar' })]);
    expect(vende.alta.empezar).not.toHaveBeenCalled();
    expect(JSON.stringify([vende.whatsapp.enviarTexto.mock.calls, vende.whatsapp.enviarInteractivo.mock.calls])).not.toContain('[TURISMO]');
  });

  it('"Hola! Quiero crear mi espacio" arranca el alta, sin pedirle que escriba otra cosa', async () => {
    const t = conAlta();
    await t.svc.atender([mensaje({ texto: 'Hola! Quiero crear mi espacio' })]);
    expect(t.alta.empezar).toHaveBeenCalledTimes(1);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
  });

  it('con el alta por chat apagada no cambia nada, y si no se puede consultar el alta la charla sigue como siempre', async () => {
    const apagada = conAlta({ cfg: { altaActiva: false } });
    await apagada.svc.atender([mensaje({ texto: 'hago traslados' })]);
    expect(apagada.alta.empezar).not.toHaveBeenCalled();
    expect(apagada.alta.turismoDe).not.toHaveBeenCalled();

    const rota = conAlta();
    rota.alta.turismoDe.mockRejectedValue(new Error('base caída'));
    await rota.svc.atender([mensaje({ texto: 'Hola!' })]);
    expect(rota.alta.empezar).not.toHaveBeenCalled();
    expect(rota.whatsapp.enviarInteractivo).toHaveBeenCalledTimes(1);
  });

  it('la lista de números de turismo se guarda con solo dígitos y se devuelve en el estado', async () => {
    const { svc, prisma } = armar({ cfg: { numerosTurismo: [{ nombre: 'Agencia', numero: TURISTA }] } });
    expect((await svc.estado())?.numerosTurismo).toEqual([{ nombre: 'Agencia', numero: TURISTA }]);
    const base = { activo: true, usarIa: true, correosAviso: [], sociosActivo: true, socios: [{ nombre: 'Ale', numero: SOCIO }] };
    await svc.guardar('admin-1', { ...base, numerosTurismo: [{ nombre: 'Traslados Sol', numero: '+54 9 3757 60-2000' }, { nombre: 'Mal', numero: 'abc' }] });
    expect(prisma.marketingWhatsappBot.upsert.mock.calls[0][0].update.numerosTurismo).toEqual([{ nombre: 'Traslados Sol', numero: TURISTA }]);
    // Si la pantalla no la manda, no se pisa.
    await svc.guardar('admin-1', base);
    expect(prisma.marketingWhatsappBot.upsert.mock.calls[1][0].update).not.toHaveProperty('numerosTurismo');
  });
});

// Rubros que el alta por WhatsApp no crea (turnos, gimnasio, alquileres): en vez de ofrecer crear una tienda de productos,
// Orbi dice qué hay hoy, la charla pasa al equipo y llega un correo con el pedido (pedido de Mateo, 18/12/2026).
describe('Orbi en el WhatsApp de la empresa: piden un rubro que no se crea por WhatsApp', () => {
  const conAlta = (o: { cfg?: Record<string, unknown>; textos?: string[]; previo?: { es: boolean; descartado: boolean }; turnosAbierto?: boolean } = {}) => {
    const a = armar({ cfg: { altaActiva: true, ...o.cfg }, textos: o.textos });
    const alta = {
      atender: jest.fn().mockResolvedValue(false),
      empezar: jest.fn().mockResolvedValue(undefined),
      turismoDe: jest.fn().mockResolvedValue(o.previo ?? { es: false, descartado: false }),
      // Turnos cerrado en Superadmin → Wizard, salvo que el test diga lo contrario.
      turnosAbierto: jest.fn().mockResolvedValue(o.turnosAbierto ?? false),
      diasDePrueba: 25,
    };
    (a.svc as unknown as { alta: unknown }).alta = alta;
    return { ...a, alta };
  };
  const enviados = (w: { enviarTexto: jest.Mock }) => w.enviarTexto.mock.calls.map((c) => String(c[3])).join('\n');

  it('si lo nombra, no arranca una tienda: avisa qué hay hoy, pasa la charla al equipo y le manda el pedido por correo', async () => {
    const t = conAlta();
    await t.svc.atender([mensaje({ texto: 'Hola, quiero crearme una página de turnos para mi barbería' })]);
    expect(t.alta.empezar).not.toHaveBeenCalled();
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(enviados(t.whatsapp)).toContain('tiendas online');
    expect(enviados(t.whatsapp)).toContain('constante expansión');
    expect(estadoNuevo(t.prisma)).toBe('DERIVADO');
    expect(t.mail.sendCustomEmail).toHaveBeenCalledTimes(1);
    const [para, asunto, html] = t.mail.sendCustomEmail.mock.calls[0];
    expect(para).toBe('equipo@orbita.test');
    expect(asunto).toContain('Turnos');
    expect(html).toContain(CLIENTE);
    expect(html).toContain('barbería');
  });

  it('con Turnos abierto, a quien da turnos le arranca el alta de su página de reservas en vez de pasarlo al equipo', async () => {
    const t = conAlta({ turnosAbierto: true });
    await t.svc.atender([mensaje({ texto: 'Hola, quiero crearme una página de turnos para mi barbería' })]);
    expect(t.alta.empezar).toHaveBeenCalledWith(expect.anything(), expect.anything(), { turnos: true });
    expect(estadoNuevo(t.prisma)).not.toBe('DERIVADO');
    expect(t.mail.sendCustomEmail).not.toHaveBeenCalled();
  });

  it('si lo detecta la IA, hace lo mismo con el rubro que marcó', async () => {
    const t = conAlta({ textos: ['[OTRO_RUBRO:gimnasio]'] });
    await t.svc.atender([mensaje({ texto: '¿Me sirve para manejar los planes de mis alumnos de funcional?' })]);
    expect(enviados(t.whatsapp)).toContain('la página de tu gimnasio');
    expect(estadoNuevo(t.prisma)).toBe('DERIVADO');
    expect(t.mail.sendCustomEmail.mock.calls[0][1]).toContain('Gimnasio');
    const sistema = (t.llm.streamChat.mock.calls[0] as unknown as [{ messages: { content: string }[] }])[0].messages[0].content;
    expect(sistema).toContain('[OTRO_RUBRO:gimnasio]');
  });

  it('el alta lo usa cuando lo cuenta en el paso de qué vende', async () => {
    const t = conAlta();
    const canal = (t.svc as unknown as { canalDeAlta: (cfg: unknown) => { otroRubro: (m: unknown, r: string, n?: string) => Promise<void> } }).canalDeAlta({
      correosAviso: ['equipo@orbita.test'],
    });
    await canal.otroRubro(mensaje({ texto: 'alquilo cabañas' }), 'alquileres', 'Cabañas del Sol');
    expect(estadoNuevo(t.prisma)).toBe('DERIVADO');
    expect(t.mail.sendCustomEmail.mock.calls[0][2]).toContain('Cabañas del Sol');
  });

  it('no se mete con quien vende productos de ese rubro, con turismo ni con el alta apagada', async () => {
    const tienda = conAlta();
    await tienda.svc.atender([mensaje({ texto: 'vendo ropa para el gimnasio' })]);
    expect(tienda.mail.sendCustomEmail).not.toHaveBeenCalled();
    expect(tienda.llm.streamChat).toHaveBeenCalledTimes(1);

    const turismo = conAlta({ previo: { es: true, descartado: false } });
    await turismo.svc.atender([mensaje({ texto: 'también alquilo cabañas a los turistas' })]);
    expect(turismo.mail.sendCustomEmail).not.toHaveBeenCalled();

    const apagada = conAlta({ cfg: { altaActiva: false } });
    await apagada.svc.atender([mensaje({ texto: 'tengo un gimnasio' })]);
    expect(apagada.mail.sendCustomEmail).not.toHaveBeenCalled();
    const sinAlta = (apagada.llm.streamChat.mock.calls[0] as unknown as [{ messages: { content: string }[] }])[0].messages[0].content;
    expect(sinAlta).not.toContain('OTRO_RUBRO');
  });
});
