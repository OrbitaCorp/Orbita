// El aviso 17 al teléfono del equipo: alguien preguntó el precio, quiere la muestra o quiere crear su tienda por el
// WhatsApp de Órbita (src/marketing/whatsapp-ventas/interesado.ts). Qué se entiende de un mensaje, cuándo sale, y que vaya
// en lugar del aviso de siempre.
import { avisarInteresado, queQuiere } from '../../src/marketing/whatsapp-ventas/interesado';
import { WhatsappVentasService } from '../../src/marketing/whatsapp-ventas/whatsapp-ventas.service';
import { BOTON_MUESTRA } from '../../src/marketing/whatsapp-ventas/muestra/muestra';
import { OPCION } from '../../src/marketing/instagram-ventas/contenido';
import type { AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import type { AvisoOComoArmarlo } from '../../src/notificaciones-app/notificaciones-equipo.service';

describe('qué quiere', () => {
  const dice = (texto: string) => queQuiere({ texto });

  it.each([
    '¿Cuánto sale?', 'cuanto cuesta', 'Hola! cuánto me sale por mes?', '¿Qué precio tiene?', 'cuál es el costo', 'precio', 'Precios por favor', 'pasame los precios',
    'y después de los 25 días cuánto hay que pagar?', '¿cuánto es por mes?', 'tiene algún costo?', '¿cuánto sale crear una tienda?', 'quería saber el precio del plan avanzado',
  ])('pregunta el precio: «%s»', (t) => expect(dice(t)).toBe('precio'));

  it.each(['Quiero mi tienda', 'Quiero probar', 'Sí, armala', 'Dejarla funcionando', 'quiero crear mi tienda', 'Quiero crear mi tienda, ¿cuánto sale?', 'crear mi agenda'])(
    'quiere crear: «%s»', (t) => expect(dice(t)).toBe('crear'));

  it.each(['Les mando fotos', 'quiero la muestra', 'me armás una muestra?'])('quiere la muestra: «%s»', (t) => expect(dice(t)).toBe('muestra'));

  it.each(['sí', 'dale', 'me interesa', 'ahora les paso unas fotos'])('solo, «%s» no alcanza: depende de lo que Orbi haga con eso', (t) => expect(dice(t)).toBe('quizas'));

  it.each([
    'hola', 'Contame más', 'No me interesa', 'gracias', '¿cuánto sale el envío a Posadas?', '¿qué precio le pongo a una remera?', '¿cuánto tarda?', 'no quiero crear una tienda', '¿hacen factura?', '',
  ])('ni una cosa ni la otra: «%s»', (t) => expect(dice(t)).toBeNull());

  it('por el botón que tocó, diga lo que diga', () => {
    expect(queQuiere({ texto: 'Precios', opcionId: OPCION.PRECIOS })).toBe('precio');
    expect(queQuiere({ texto: 'Crear mi página', opcionId: OPCION.EMPEZAR })).toBe('crear');
    expect(queQuiere({ texto: 'x', opcionId: BOTON_MUESTRA.QUIERO })).toBe('muestra');
    expect(queQuiere({ texto: 'x', opcionId: BOTON_MUESTRA.DEJARLA })).toBe('crear');
    expect(queQuiere({ texto: '[Imagen]', conFotos: true })).toBe('quizas');
  });
});

describe('el aviso', () => {
  const LLEGO = new Date('2027-01-12T17:30:00.000Z');
  const despues = (segundos: number) => new Date(LLEGO.getTime() + segundos * 1_000);
  const deOrbi = { id: 'o1', sender: 'STORE', viaOrbi: true, text: 'Sale…', createdAt: despues(8) };

  function armar(o: {
    texto?: string; nombre?: string | null; botEstado?: string; mensajes?: unknown[]; alta?: unknown; muestra?: unknown; lead?: string; enviados?: string[]; sinEste?: number; falla?: boolean;
  } = {}) {
    const avisos: AvisoAlEquipo[] = [];
    const equipo = {
      avisar: jest.fn(async (como: AvisoOComoArmarlo) => {
        // Como el de verdad: si algo falla al armarlo, no tira.
        const aviso = await (typeof como === 'function' ? Promise.resolve().then(como) : como);
        if (aviso) avisos.push(aviso);
      }),
    };
    const seguro = { avisar: (a: AvisoOComoArmarlo) => equipo.avisar(a).catch(() => undefined) };
    const uno = { id: 'm1', sender: 'CUSTOMER', viaOrbi: false, text: o.texto ?? '¿Cuánto sale?', createdAt: LLEGO };
    const prisma = {
      conversation: {
        findFirst: jest.fn(async () => {
          if (o.falla) throw new Error('la base no responde');
          return { botEstado: o.botEstado ?? 'DEFAULT', botMotivo: null, botCambiadoAt: null, customer: { firstName: o.nombre === undefined ? 'Carla' : o.nombre }, messages: [...(o.mensajes ?? [deOrbi]), uno] };
        }),
      },
      altaWhatsapp: { findFirst: jest.fn().mockResolvedValue(o.alta ?? null) },
      muestraWhatsapp: { findUnique: jest.fn().mockResolvedValue(o.muestra ?? null) },
      marketingLead: { findFirst: jest.fn().mockResolvedValue(o.lead ? { negocio: o.lead } : null) },
      avisoEquipoEnviado: { findMany: jest.fn().mockResolvedValue((o.enviados ?? []).map((asunto) => ({ asunto }))) },
      platformAdmin: { count: jest.fn().mockResolvedValue(o.sinEste ?? 0) },
    };
    const llega = (m: Record<string, unknown> = {}, atendido = false) =>
      avisarInteresado(prisma as never, seguro as never, 'WhatsApp', { businessId: 'emp', conversationId: 'c1', messageId: 'm1', waId: '5493765550101', texto: o.texto ?? '¿Cuánto sale?', ...m }, atendido);
    return { llega, avisos, prisma, equipo };
  }

  it('preguntó el precio: con el nombre del negocio y el plan, y en lugar del de siempre', async () => {
    const { llega, avisos } = armar({ texto: '¿Cuánto sale el plan Avanzado?', lead: 'Modas Ejemplo' });
    await expect(llega()).resolves.toBe(true);
    expect(avisos).toEqual([{
      evento: 'interesado', titulo: 'Nuevo interesado: Modas Ejemplo', cuerpo: 'Consultó el precio del plan Avanzado.', asunto: 'interesado:c1', en: { canal: 'whatsapp', charla: 'c1' }, unaVez: 'interesado:c1:precio',
    }]);
  });

  it('el nombre: el que le puso a su tienda, el de la muestra, el de la lista o el suyo; un teléfono, nunca', async () => {
    const titulo = async (o: Parameters<typeof armar>[0]) => {
      const { llega, avisos } = armar(o);
      await llega();
      return avisos[0].titulo;
    };
    const muestra = { negocio: 'La de la muestra', desde: new Date(0), updatedAt: new Date(0) };
    expect(await titulo({ alta: { datos: { nombre: 'La Tienda' }, createdAt: new Date(0) }, muestra, lead: 'El de la lista' })).toBe('Nuevo interesado: La Tienda');
    expect(await titulo({ muestra, lead: 'El de la lista' })).toBe('Nuevo interesado: La de la muestra');
    expect(await titulo({})).toBe('Nuevo interesado: Carla');
    expect(await titulo({ nombre: '+54 9 376 555-0101' })).toBe('Nuevo interesado por WhatsApp');
  });

  it('un mensaje sin ninguna pista no lee nada: sigue el aviso de siempre', async () => {
    const { llega, prisma, equipo } = armar({ texto: 'hola' });
    await expect(llega()).resolves.toBe(false);
    expect(equipo.avisar).not.toHaveBeenCalled();
    expect(prisma.conversation.findFirst).not.toHaveBeenCalled();
  });

  it('un «dale» vale si con eso Orbi le empezó a crear la tienda o la muestra', async () => {
    const tienda = armar({ texto: 'dale', alta: { datos: {}, createdAt: despues(3) } });
    await expect(tienda.llega()).resolves.toBe(true);
    expect(tienda.avisos[0]).toMatchObject({ cuerpo: 'Quiere crear su tienda.', unaVez: 'interesado:c1:crear' });
    const turismo = armar({ texto: 'sí', alta: { datos: { vertical: 'turismo' }, createdAt: despues(3) } });
    await turismo.llega();
    expect(turismo.avisos[0].cuerpo).toBe('Quiere crear su página de turismo.');
    const fotos = armar({ texto: '[Imagen]', muestra: { negocio: null, desde: despues(-600), updatedAt: despues(4) } });
    await fotos.llega({ fotos: ['https://ejemplo.com/1.jpg'] }, true);
    expect(fotos.avisos[0]).toMatchObject({ cuerpo: 'Pidió la muestra con sus fotos.', unaVez: 'interesado:c1:muestra' });

    // La tienda la estaba creando desde antes: «dale» contesta otra cosa.
    const deAntes = armar({ texto: 'dale', alta: { datos: {}, createdAt: despues(-900) } });
    await expect(deAntes.llega()).resolves.toBe(false);
    expect(deAntes.avisos).toEqual([]);
  });

  it('una vez por persona y motivo; después, el de siempre', async () => {
    const mismo = armar({ enviados: ['interesado:c1:precio'] });
    await expect(mismo.llega()).resolves.toBe(false);
    expect(mismo.avisos).toEqual([]);
    const otroMotivo = armar({ texto: 'Quiero mi tienda', enviados: ['interesado:c1:precio'] });
    await expect(otroMotivo.llega()).resolves.toBe(true);
    expect(otroMotivo.avisos).toHaveLength(1);
  });

  it('con la charla en nuestras manos, o alguien contestando, no sale', async () => {
    for (const o of [{ botEstado: 'DERIVADO' }, { botEstado: 'PAUSADO' }, { mensajes: [{ id: 'e1', sender: 'STORE', viaOrbi: false, text: 'Hola, soy del equipo', createdAt: despues(-300) }] }]) {
      const { llega, avisos } = armar(o);
      await expect(llega()).resolves.toBe(false);
      expect(avisos).toEqual([]);
    }
  });

  it('si Orbi no le contestó, lo dice', async () => {
    const { llega, avisos } = armar({ mensajes: [] });
    await llega();
    expect(avisos[0].cuerpo).toBe('Consultó el precio. Orbi no respondió.');
  });

  it('una nota de voz: vale lo que Orbi escuchó', async () => {
    const { llega, avisos } = armar({ texto: '🎤 hola, cuánto sale por mes' });
    await expect(llega({ texto: undefined, audio: { mediaId: 'a1', mime: 'audio/ogg' } })).resolves.toBe(true);
    expect(avisos[0].cuerpo).toBe('Consultó el precio.');
  });

  it('a quien apagó las ventas y dejó los mensajes le tiene que llegar el de siempre', async () => {
    const { llega, avisos } = armar({ sinEste: 1 });
    await expect(llega()).resolves.toBe(false);
    expect(avisos).toHaveLength(1);
  });

  it('por Instagram es lo mismo, sin lo que depende de un número de WhatsApp', async () => {
    const { prisma, equipo, avisos } = armar({ nombre: 'Instagram 4821' });
    const m = { businessId: 'emp', conversationId: 'c1', messageId: 'm1', texto: '¿Cuánto sale?' };
    await expect(avisarInteresado(prisma as never, equipo as never, 'Instagram', m)).resolves.toBe(true);
    expect(avisos[0]).toMatchObject({ titulo: 'Nuevo interesado por Instagram', cuerpo: 'Consultó el precio.', en: { canal: 'instagram', charla: 'c1' } });
    for (const lee of [prisma.altaWhatsapp.findFirst, prisma.muestraWhatsapp.findUnique, prisma.marketingLead.findFirst]) expect(lee).not.toHaveBeenCalled();
  });

  it('en el WhatsApp de Órbita: un aviso por mensaje, este o el de siempre', async () => {
    const escribe = async (texto: string) => {
      const { prisma, equipo, avisos } = armar({ texto });
      const conEmpresa = { ...prisma, business: { findFirst: jest.fn().mockResolvedValue({ id: 'emp' }) }, marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue(null) } };
      const nada = {} as never;
      const svc = new WhatsappVentasService(conEmpresa as never, { get: () => undefined } as never, nada, nada, nada, nada, undefined, undefined, undefined, undefined, equipo as never);
      await svc.avisarQueEscribieron([{ businessId: 'emp', conversationId: 'c1', customerId: 'cli-1', messageId: 'm1', waId: '5493765550101', esTexto: true, texto }]);
      return avisos.map((a) => a.evento);
    };
    expect(await escribe('¿Cuánto sale?')).toEqual(['interesado']);
    expect(await escribe('hola')).toEqual(['whatsapp_mensaje']);
  });

  it('si algo falla no tira: sale el de siempre', async () => {
    const { llega, avisos } = armar({ falla: true });
    await expect(llega()).resolves.toBe(false);
    expect(avisos).toEqual([]);
  });
});
