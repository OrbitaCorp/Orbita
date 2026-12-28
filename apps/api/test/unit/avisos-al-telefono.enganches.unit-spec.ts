// Dónde se engancha cada aviso al teléfono del equipo: el WhatsApp y el Instagram de Órbita, Soporte, Orbi, los dominios
// y ARCA. Qué dice cada uno está en sus propias pruebas; acá, que salga cuando tiene que salir, una vez, y que un aviso
// que falla no corte lo que lo disparó. Los de clientes y pagos: subscriptions.avisos-al-telefono.unit-spec.ts.
import { ValidationPipe } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ArcaService } from '../../src/arca/arca.service';
import { DomainPurchaseService } from '../../src/domains/domain-purchase.service';
import { InstagramVentasService } from '../../src/marketing/instagram-ventas/instagram-ventas.service';
import { WhatsappVentasService } from '../../src/marketing/whatsapp-ventas/whatsapp-ventas.service';
import type { AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import { NotificacionesEquipoService, type AvisoOComoArmarlo } from '../../src/notificaciones-app/notificaciones-equipo.service';
import { AvisoDeCaidaAdapter, FALLAS_SEGUIDAS } from '../../src/orbi/llm/aviso-de-caida.adapter';
import type { LlmAdapter, LlmEvent } from '../../src/orbi/llm/llm-adapter.interface';
import { llmAdapterDelBotProvider } from '../../src/orbi/llm/llm-adapter.provider';
import { OrbiSaludService } from '../../src/orbi/salud/orbi-salud.service';
import { SubscriptionsController } from '../../src/subscriptions/subscriptions.controller';
import { CancelBusinessDto } from '../../src/subscriptions/dto/cancel-business.dto';
import { PendingWizardDto } from '../../src/subscriptions/dto/start-pending-checkout.dto';
import { SupportService } from '../../src/support/support.service';
import { WhatsappRuteoService } from '../../src/whatsapp/whatsapp-ruteo.service';
import { WhatsappWebhookController } from '../../src/whatsapp/whatsapp-webhook.controller';

const EMPRESA = 'neg-orbita';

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

const callado = () => ({ log: jest.fn(), warn: jest.fn(), error: jest.fn() });

/** El de verdad, sin base y sin Expo: lo peor que puede pasar. */
function telefonoRoto() {
  const no = () => jest.fn().mockRejectedValue(new Error('no responde'));
  const base = new Proxy({}, { get: () => new Proxy({}, { get: no }) });
  const equipo = new NotificacionesEquipoService(base as never, { enviar: no(), recibos: no() } as never);
  (equipo as unknown as { logger: unknown }).logger = callado();
  return equipo;
}

/** La charla como la lee el aviso: con los últimos mensajes, del más nuevo al más viejo. */
interface Mensaje { id: string; sender: string; viaOrbi: boolean; text: string; createdAt: Date }
const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000);
const delCliente = (id: string, text: string, minutos = 0): Mensaje => ({ id, sender: 'CUSTOMER', viaOrbi: false, text, createdAt: hace(minutos) });

// ─── WhatsApp de Órbita ──────────────────────────────────────────────────────

function whatsapp(o: { botEstado?: string; mensajes?: Mensaje[]; usarIa?: boolean; respuesta?: string; captada?: string; enElDia?: number; equipo?: unknown } = {}) {
  const { avisos, equipo } = telefono();
  const charla = { botEstado: o.botEstado ?? 'DEFAULT', botMotivo: null as string | null, botCambiadoAt: null as Date | null };
  const mensajes = o.mensajes ?? [delCliente('m1', 'hola')];
  const cfg = {
    businessId: EMPRESA, activo: true, usarIa: o.usarIa ?? true, correosAviso: [], sociosActivo: true, socios: [{ nombre: 'Socia', numero: '5493765550199' }], numero: 'PN',
  };
  const prisma = {
    business: { findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }) },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue(cfg) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', phoneNumberId: 'PN', displayPhone: '+54', createdAt: new Date() }) },
    conversation: {
      findFirst: jest.fn(async () => ({ ...charla, customer: { firstName: 'Carla', whatsappId: '5493765550101' }, messages: mensajes })),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (data.botEstado) Object.assign(charla, { botEstado: data.botEstado, botMotivo: data.botMotivo, botCambiadoAt: data.botCambiadoAt });
        return { count: 1 };
      }),
    },
    message: {
      create: jest.fn(async ({ data }: { data: { text: string } }) => mensajes.unshift({ id: `o${mensajes.length}`, sender: 'STORE', viaOrbi: true, text: data.text, createdAt: new Date() })),
      count: jest.fn().mockResolvedValue(o.enElDia ?? 0),
      findMany: jest.fn().mockResolvedValue([{ sender: 'CUSTOMER', text: 'hola' }]),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue({ externalId: 'wamid', conversationId: 'c1' }),
    },
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Carla' }) },
  };
  const config = { get: (k: string) => ({ FRONTEND_URL: 'https://orbita.site', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k] };
  const wa = { enviarTexto: jest.fn().mockResolvedValue('w1'), enviarInteractivo: jest.fn().mockResolvedValue('w2'), mostrarEscribiendo: jest.fn().mockResolvedValue(undefined) };
  const suscripciones = { ofertaPublica: jest.fn().mockResolvedValue({ list: { base: 16500, avanzado: 21700 }, campaign: null }) };
  const llm = {
    streamChat: jest.fn(async function* () {
      yield { type: 'text', chunk: o.respuesta ?? 'Sí, se puede.' };
      yield { type: 'done' };
    }),
  };
  const captacion = o.captada ? { alResponder: jest.fn().mockResolvedValue(o.captada) } : undefined;
  const svc = new WhatsappVentasService(
    prisma as never, config as never, wa as never, { registrar: jest.fn() } as never, suscripciones as never, llm as never, undefined, undefined, captacion as never, undefined, (o.equipo ?? equipo) as never,
  );
  return { svc, prisma, wa, avisos };
}

const entrante = (extra: Record<string, unknown> = {}) =>
  ({ businessId: EMPRESA, conversationId: 'c1', customerId: 'cli-1', messageId: 'm1', waId: '5493765550101', esTexto: true, texto: 'hola', ...extra }) as never;

describe('el WhatsApp de Órbita', () => {
  it('alguien escribe y le contesta Orbi: un aviso, después de contestarle', async () => {
    const { svc, wa, avisos } = whatsapp();
    const m = entrante();
    await svc.atender([m]);
    expect(wa.enviarInteractivo).toHaveBeenCalled();
    expect(avisos).toEqual([]);
    await svc.avisarQueEscribieron([m]);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ evento: 'whatsapp_mensaje', titulo: 'Escribió Carla por WhatsApp', cuerpo: '«hola» Le contesta Orbi.' });
  });

  it('pide una persona: sale un solo aviso, el de la consulta', async () => {
    const { svc, avisos } = whatsapp({ mensajes: [delCliente('m1', 'Quiero hablar con alguien')] });
    const m = entrante({ texto: 'Hablar con alguien' });
    await svc.atender([m]);
    await svc.avisarQueEscribieron([m]);
    expect(avisos.map((a) => a.evento)).toEqual(['consulta_humana']);
    expect(avisos[0]).toMatchObject({ titulo: 'WhatsApp: Carla quiere hablar con alguien', en: { canal: 'whatsapp', charla: 'c1' } });
  });

  it('la bandeja dice qué conversación es cada charla: es la que nombra el aviso, y así se abre', async () => {
    const { svc, prisma, avisos } = whatsapp({ mensajes: [delCliente('m1', 'Quiero hablar con alguien')] });
    await svc.atender([entrante({ texto: 'Hablar con alguien' })]);
    prisma.conversation.findMany.mockResolvedValue([{ id: 'c1', botEstado: 'DERIVADO', botMotivo: 'Pidió una persona', customer: { firstName: 'Carla', lastName: null, whatsappId: '5493765550101' }, messages: [delCliente('m1', 'Quiero hablar con alguien')] }]);
    Object.assign(prisma, {
      whatsappOwnerMessage: { findMany: jest.fn().mockResolvedValue([]) },
      // Una plantilla más nueva al mismo número no le cambia la conversación.
      whatsappPlantillaEnviada: { findMany: jest.fn().mockResolvedValue([{ waId: '5493765550101', plantilla: 'saludo', texto: 'Hola', estado: 'sent', createdAt: new Date(Date.now() + 1000) }]) },
    });
    const { charlas } = await svc.bandeja();
    expect(charlas).toMatchObject([{ waId: '5493765550101', nombre: 'Carla', ultimo: '[saludo] Hola', conversacionId: 'c1' }]);
    expect(avisos[0].en).toEqual({ canal: 'whatsapp', charla: charlas[0].conversacionId });
  });

  it('Orbi no sabe qué contestar: lo dice así', async () => {
    const { svc, avisos } = whatsapp({ respuesta: '[DERIVAR]', mensajes: [delCliente('m1', '¿Hacen factura de exportación?')] });
    const m = entrante({ texto: '¿Hacen factura de exportación?' });
    await svc.atender([m]);
    await svc.avisarQueEscribieron([m]);
    expect(avisos.map((a) => a.evento)).toEqual(['orbi_no_supo']);
    expect(avisos[0].cuerpo).toBe('Preguntó por WhatsApp: «¿Hacen factura de exportación?»');
  });

  it('vuelve a escribir en una charla que ya es nuestra', async () => {
    const { svc, avisos, wa } = whatsapp({ botEstado: 'DERIVADO', mensajes: [delCliente('m1', '¿Hay novedades?')] });
    await svc.avisarQueEscribieron([entrante({ texto: '¿Hay novedades?' })]);
    expect(avisos.map((a) => a.evento)).toEqual(['volvio_a_escribir']);
    expect(wa.enviarTexto).not.toHaveBeenCalled();
  });

  it('no avisa por un socio, por otro número, por quien pide la baja ni por un contestador automático', async () => {
    const socio = whatsapp();
    await socio.svc.avisarQueEscribieron([entrante({ waId: '5493765550199' })]);
    const deUnaTienda = whatsapp();
    await deUnaTienda.svc.avisarQueEscribieron([entrante({ businessId: 'otra-tienda' })]);
    const baja = whatsapp({ captada: 'baja', mensajes: [delCliente('m1', 'BAJA')] });
    const pideLaBaja = entrante({ texto: 'BAJA' });
    await baja.svc.atender([pideLaBaja]);
    await baja.svc.avisarQueEscribieron([pideLaBaja]);
    const automatica = whatsapp({ captada: 'automatica', mensajes: [delCliente('m1', 'Gracias por comunicarte')] });
    const contestador = entrante({ texto: 'Gracias por comunicarte' });
    await automatica.svc.atender([contestador]);
    await automatica.svc.avisarQueEscribieron([contestador]);
    for (const { avisos } of [socio, deUnaTienda, baja, automatica]) expect(avisos).toEqual([]);
  });

  it('el dueño de una tienda que pide una persona dice de qué tienda es', async () => {
    const { svc, prisma, avisos } = whatsapp();
    prisma.conversation.findFirst.mockResolvedValue({ id: 'c1' } as never);
    Object.assign(prisma.business, { findUnique: jest.fn().mockResolvedValue({ name: 'Tienda Luna', subdomain: 'luna' }) });
    Object.assign(prisma, { member: { findFirst: jest.fn().mockResolvedValue(null) } });
    await expect(svc.derivarDuenoAHumano(EMPRESA, 'tienda-1', '5493765550101', 'Carla', 'Necesito ayuda con un pago')).resolves.toBe(true);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({
      evento: 'consulta_humana', titulo: 'Tienda Luna pidió hablar con una persona', cuerpo: 'Por WhatsApp: «Necesito ayuda con un pago»', asunto: 'wa:c1', en: { canal: 'whatsapp', charla: 'c1' },
    });
  });

  it('Orbi llegó al tope de respuestas del día: avisa', async () => {
    const { svc, avisos } = whatsapp({ enElDia: 5000, mensajes: [delCliente('m1', '¿Sirve para una ferretería?')] });
    await svc.atender([entrante({ texto: '¿Sirve para una ferretería?' })]);
    expect(avisos.map((a) => a.evento)).toContain('orbi_apagado');
    expect(avisos.find((a) => a.evento === 'orbi_apagado')?.unaVez).toMatch(/^orbi-cupo:whatsapp:/);
  });

  it('si falla el aviso, la persona igual recibe su respuesta y la charla queda para el equipo', async () => {
    const { svc, wa, prisma } = whatsapp({ equipo: telefonoRoto() });
    const m = entrante({ texto: 'Hablar con alguien' });
    await svc.atender([m]);
    await expect(svc.avisarQueEscribieron([m])).resolves.toBeUndefined();
    expect(wa.enviarTexto).toHaveBeenCalled();
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ botEstado: 'DERIVADO' }) }));
  });
});

describe('el webhook de WhatsApp', () => {
  function webhook(alternativa: Record<string, unknown>) {
    const orden: string[] = [];
    const a = { id: 'a', businessId: EMPRESA };
    const b = { id: 'b', businessId: 'otra' };
    const servicio = { firmaValida: () => true, procesarWebhook: jest.fn().mockResolvedValue([a, b]) };
    const bot = { atenderOpcionDeTurnos: jest.fn().mockResolvedValue(false), atender: jest.fn(async () => { orden.push('tienda'); }) };
    const ruteo = new WhatsappRuteoService();
    ruteo.registrar({ atiende: async (m: { id: string }) => m.id === 'a', atender: async () => { orden.push('empresa'); }, ...alternativa } as never);
    return { orden, a, b, bot, controlador: new WhatsappWebhookController(servicio as never, bot as never, ruteo) };
  }

  it('primero contesta y después avisa, con todos los mensajes nuevos', async () => {
    const avisar = jest.fn(async () => { t.orden.push('aviso'); });
    const t = webhook({ avisarQueEscribieron: avisar });
    await expect(t.controlador.recibir({} as never, 'firma', {} as never)).resolves.toEqual({ received: true });
    expect(t.orden).toEqual(['tienda', 'empresa', 'aviso']);
    expect(avisar).toHaveBeenCalledWith([t.a, t.b]);
  });

  it('si el aviso falla, Meta recibe su 200 igual (si no, reintenta el mensaje durante días)', async () => {
    const t = webhook({ avisarQueEscribieron: jest.fn().mockRejectedValue(new Error('boom')) });
    await expect(t.controlador.recibir({} as never, 'firma', {} as never)).resolves.toEqual({ received: true });
  });
});

// ─── Instagram de Órbita ─────────────────────────────────────────────────────

describe('el Instagram de Órbita', () => {
  function instagram(o: { botEstado?: string; mensajes?: Mensaje[]; respuesta?: string; equipo?: unknown } = {}) {
    const { avisos, equipo } = telefono();
    const charla = { botEstado: o.botEstado ?? 'DEFAULT', botMotivo: null as string | null, botCambiadoAt: null as Date | null };
    const cfg = { businessId: EMPRESA, activo: true, usarIa: true, responderComentarios: false, correosAviso: [], cuenta: 'IG', estadoMeta: null, palabrasClave: [], respuestasPublicas: [] };
    const prisma = {
      business: { findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }) },
      marketingInstagramBot: { findUnique: jest.fn().mockResolvedValue(cfg), update: jest.fn() },
      instagramConnection: { findUnique: jest.fn().mockResolvedValue({ igUserId: 'IG', username: 'orbita' }) },
      conversation: {
        findFirst: jest.fn(async () => ({ ...charla, customer: { firstName: 'Carla' }, messages: o.mensajes ?? [delCliente('m1', 'hola')] })),
        updateMany: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          if (data.botEstado) Object.assign(charla, { botEstado: data.botEstado, botMotivo: data.botMotivo, botCambiadoAt: data.botCambiadoAt });
          return { count: 1 };
        }),
        count: jest.fn().mockResolvedValue(0),
      },
      message: { create: jest.fn().mockResolvedValue({}), count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([{ sender: 'CUSTOMER', text: 'hola' }]), findFirst: jest.fn().mockResolvedValue(null) },
      customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Carla' }) },
      avisoEquipoEnviado: { findMany: jest.fn().mockResolvedValue([]) },
      platformAdmin: { count: jest.fn().mockResolvedValue(0) },
    };
    const config = { get: (k: string) => ({ FRONTEND_URL: 'https://orbita.site', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k] };
    const ig = { enviarTexto: jest.fn().mockResolvedValue('i1'), enviarConRespuestasRapidas: jest.fn().mockResolvedValue('i2'), enviarTarjetas: jest.fn().mockResolvedValue('i3'), mostrarEscribiendo: jest.fn().mockResolvedValue(undefined) };
    const llm = { streamChat: jest.fn(async function* () { yield { type: 'text', chunk: o.respuesta ?? 'Sí.' }; yield { type: 'done' }; }) };
    const suscripciones = { ofertaPublica: jest.fn().mockResolvedValue({ list: { base: 16500, avanzado: 21700 }, campaign: null }) };
    const svc = new InstagramVentasService(prisma as never, config as never, ig as never, {} as never, { registrar: jest.fn() } as never, suscripciones as never, llm as never, undefined, (o.equipo ?? equipo) as never);
    return { svc, ig, prisma, avisos };
  }
  const deInstagram = (texto: string) => ({ businessId: EMPRESA, conversationId: 'c9', customerId: 'cli-9', messageId: 'm1', destinatario: 'igsid', esTexto: true, texto }) as never;

  it('pide una persona: un aviso, que abre esa charla en la bandeja de Instagram', async () => {
    const { svc, avisos } = instagram({ mensajes: [delCliente('m1', 'Hablar con alguien')] });
    await svc.atender([deInstagram('Hablar con alguien')]);
    expect(avisos.map((a) => a.evento)).toEqual(['consulta_humana']);
    expect(avisos[0]).toMatchObject({ titulo: 'Instagram: Carla quiere hablar con alguien', asunto: 'ig:c9', en: { canal: 'instagram', charla: 'c9' } });
  });

  it('vuelve a escribir en una charla nuestra: avisa. En una que atiende Orbi, no (es solo del WhatsApp)', async () => {
    const nuestra = instagram({ botEstado: 'PAUSADO', mensajes: [delCliente('m1', '¿Siguen ahí?')] });
    await nuestra.svc.atender([deInstagram('¿Siguen ahí?')]);
    expect(nuestra.avisos.map((a) => a.evento)).toEqual(['volvio_a_escribir']);
    const deOrbi = instagram();
    await deOrbi.svc.atender([deInstagram('hola')]);
    expect(deOrbi.ig.enviarConRespuestasRapidas).toHaveBeenCalled();
    expect(deOrbi.avisos).toEqual([]);
  });

  it('preguntó el precio: avisa después de que Orbi le contestó, y una sola vez', async () => {
    const { svc, ig, avisos } = instagram({ mensajes: [delCliente('m1', '¿Cuánto sale?')] });
    await svc.atender([deInstagram('¿Cuánto sale?')]);
    expect(ig.enviarTexto.mock.calls.length + ig.enviarConRespuestasRapidas.mock.calls.length + ig.enviarTarjetas.mock.calls.length).toBeGreaterThan(0);
    expect(avisos.map((a) => a.evento)).toEqual(['interesado']);
    expect(avisos[0]).toMatchObject({ titulo: 'Interesado: Carla', asunto: 'interesado:c9', en: { canal: 'instagram', charla: 'c9' }, unaVez: 'interesado:c9:precio' });
  });

  it('si falla el aviso, igual contesta y deja la charla para el equipo', async () => {
    const { svc, ig, prisma } = instagram({ equipo: telefonoRoto() });
    await svc.atender([deInstagram('Hablar con alguien')]);
    expect(ig.enviarTexto).toHaveBeenCalled();
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ botEstado: 'DERIVADO' }) }));
  });
});

// ─── Orbi ────────────────────────────────────────────────────────────────────

describe('Orbi deja de responder los chats', () => {
  const adaptador = (pasos: (() => AsyncGenerator<LlmEvent>)[]): LlmAdapter => ({ streamChat: () => pasos.shift()!() });
  async function* anda(): AsyncGenerator<LlmEvent> { yield { type: 'text', chunk: 'ok' }; yield { type: 'done' } as LlmEvent; }
  // eslint-disable-next-line require-yield
  async function* falla(): AsyncGenerator<LlmEvent> { throw new Error('503'); }
  const pedir = async (a: LlmAdapter, signal?: AbortSignal) => {
    const eventos: LlmEvent[] = [];
    for await (const e of a.streamChat({ messages: [], signal })) eventos.push(e);
    return eventos;
  };

  it('avisa recién a la tercera falla seguida, y la charla recibe el error de siempre', async () => {
    const alCaerse = jest.fn().mockResolvedValue(undefined);
    const a = new AvisoDeCaidaAdapter(adaptador(Array(FALLAS_SEGUIDAS * 2).fill(falla)), alCaerse);
    for (let i = 1; i < FALLAS_SEGUIDAS; i++) await expect(pedir(a)).rejects.toThrow('503');
    expect(alCaerse).not.toHaveBeenCalled();
    await expect(pedir(a)).rejects.toThrow('503');
    expect(alCaerse).toHaveBeenCalledTimes(1);
    // Y la cuenta vuelve a empezar: no es uno por cada mensaje que falla.
    await expect(pedir(a)).rejects.toThrow('503');
    expect(alCaerse).toHaveBeenCalledTimes(1);
  });

  it('una respuesta buena en el medio corta la cuenta, y pasa entera', async () => {
    const alCaerse = jest.fn();
    const a = new AvisoDeCaidaAdapter(adaptador([falla, falla, anda, falla, falla]), alCaerse);
    await pedir(a).catch(() => undefined);
    await pedir(a).catch(() => undefined);
    expect(await pedir(a)).toEqual([{ type: 'text', chunk: 'ok' }, { type: 'done' }]);
    await pedir(a).catch(() => undefined);
    await pedir(a).catch(() => undefined);
    expect(alCaerse).not.toHaveBeenCalled();
  });

  it('cortar la conversación no es una falla; que se acabe el tiempo, sí', async () => {
    const conSenal = async (razon: unknown) => {
      const alCaerse = jest.fn().mockResolvedValue(undefined);
      const a = new AvisoDeCaidaAdapter(adaptador(Array(FALLAS_SEGUIDAS).fill(falla)), alCaerse);
      const corte = new AbortController();
      corte.abort(razon);
      for (let i = 0; i < FALLAS_SEGUIDAS; i++) await pedir(a, corte.signal).catch(() => undefined);
      return alCaerse.mock.calls.length;
    };
    expect(await conSenal(undefined)).toBe(0);
    expect(await conSenal(new DOMException('tarde', 'TimeoutError'))).toBe(1);
  });

  it('el proveedor de los chats lo arma con el aviso, y anda igual sin el servicio de avisos', async () => {
    const { useFactory } = llmAdapterDelBotProvider as { useFactory: (c: unknown, e?: unknown) => LlmAdapter };
    const { avisos, equipo } = telefono();
    const conAviso = useFactory({ get: () => undefined }, equipo);
    expect(conAviso).toBeInstanceOf(AvisoDeCaidaAdapter);
    await (conAviso as unknown as { alCaerse: (e: unknown) => Promise<void> }).alCaerse(new Error('x'));
    expect(avisos).toEqual([expect.objectContaining({ evento: 'orbi_apagado', titulo: 'Orbi dejó de responder los chats', asunto: 'orbi-chats' })]);
    await expect((useFactory({ get: () => undefined }) as unknown as { alCaerse: (e: unknown) => Promise<void> }).alCaerse(new Error('x'))).resolves.toBeUndefined();
  });
});

describe('Orbi pasa a mantenimiento en los paneles', () => {
  const salud = (gana: number, roto?: unknown) => {
    const { avisos, equipo } = telefono();
    const prisma = { orbiServiceState: { createMany: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: gana }) }, platformAdmin: { findMany: jest.fn().mockResolvedValue([]) } };
    const svc = new OrbiSaludService(prisma as never, { sendOrbiMantenimiento: jest.fn() } as never, { get: () => undefined } as never, {} as never, (roto ?? equipo) as never);
    (svc as unknown as { logger: unknown }).logger = callado();
    return { svc, avisos };
  };

  it('si se apagó solo, avisa con el motivo; si lo apagó alguien del equipo, no', async () => {
    const solo = salud(1);
    await expect(solo.svc.activar({ reason: 'PROVIDER_CREDITS', detail: 'x', por: 'auto' })).resolves.toBe(true);
    expect(solo.avisos).toHaveLength(1);
    expect(solo.avisos[0]).toMatchObject({ evento: 'orbi_apagado', titulo: 'Orbi dejó de responder en los paneles' });
    expect(solo.avisos[0].cuerpo).toMatch(/saldo/i);

    const aMano = salud(1);
    await aMano.svc.activar({ reason: 'MANUAL', detail: 'x', por: 'admin-1' });
    expect(aMano.avisos).toEqual([]);
  });

  it('con varias instancias a la vez, avisa la que lo apagó', async () => {
    const otra = salud(0);
    await expect(otra.svc.activar({ reason: 'PROVIDER_DOWN', detail: 'x', por: 'auto' })).resolves.toBe(false);
    expect(otra.avisos).toEqual([]);
  });

  it('si falla el aviso, queda en mantenimiento igual', async () => {
    await expect(salud(1, telefonoRoto()).svc.activar({ reason: 'PROVIDER_DOWN', detail: 'x', por: 'auto' })).resolves.toBe(true);
  });
});

// ─── Soporte, dominios y ARCA ────────────────────────────────────────────────

describe('una consulta de soporte', () => {
  function soporte(equipoRoto?: unknown) {
    const { avisos, equipo } = telefono();
    const ahora = new Date();
    const fila = {
      id: 'req-1', number: 42, category: 'TECNICO', subject: 'No me carga la tienda', status: 'OPEN', contactPhone: null, businessId: 'b1', memberId: 'm1', source: 'PANEL', hasAccount: true,
      contactName: null, contactEmail: null, createdAt: ahora, lastMessageAt: ahora, business: { id: 'b1', name: 'Tienda Luna', subdomain: 'luna' }, member: { id: 'm1', name: 'Lu', email: 'lu@ejemplo.com' },
      _count: { messages: 1 }, messages: [],
    };
    const prisma = {
      business: { findUnique: jest.fn().mockResolvedValue({ name: 'Tienda Luna', subdomain: 'luna' }) },
      member: { findFirst: jest.fn().mockResolvedValue({ id: 'm1', name: 'Lu', email: 'lu@ejemplo.com' }) },
      supportRequest: { create: jest.fn().mockResolvedValue(fila), findFirst: jest.fn().mockResolvedValue(fila), update: jest.fn().mockResolvedValue(fila) },
      supportMessage: { create: jest.fn().mockResolvedValue({ id: 'msg-2' }) },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const mail = { sendSupportRequest: jest.fn().mockResolvedValue(true), sendPublicSupportRequest: jest.fn().mockResolvedValue(true) };
    const svc = new SupportService(prisma as never, mail as never, {} as never, (equipoRoto ?? equipo) as never);
    (svc as unknown as { logger: unknown }).logger = callado();
    return { svc, prisma, avisos };
  }
  const nueva = { category: 'TECNICO', subject: 'No me carga la tienda', message: 'Desde ayer no carga' } as never;

  it('6. la nueva, desde el panel, la web o WhatsApp: abre esa consulta', async () => {
    const delPanel = soporte();
    await delPanel.svc.create('b1', 'm1', nueva);
    expect(delPanel.avisos).toEqual([
      { evento: 'soporte_consulta', titulo: 'Consulta nueva #42 · Tienda Luna', cuerpo: '«No me carga la tienda»', asunto: 'soporte:42', en: { consulta: 42 } },
    ]);
    const deLaWeb = soporte();
    await deLaWeb.svc.sendPublic({ name: 'Lu', email: 'lu@ejemplo.com', category: 'TECNICO', subject: 'No me carga', message: 'Desde ayer no carga' } as never);
    expect(deLaWeb.avisos.map((a) => a.evento)).toEqual(['soporte_consulta']);
    const porWhatsapp = soporte();
    porWhatsapp.prisma.supportRequest.findFirst.mockResolvedValue(null);
    await porWhatsapp.svc.desdeWhatsapp('b1', '5493765550101', 'No me carga', 'error');
    expect(porWhatsapp.avisos.map((a) => a.evento)).toEqual(['soporte_consulta']);
  });

  it('7. la respuesta de un negocio: varias seguidas se juntan', async () => {
    const { svc, avisos } = soporte();
    await svc.addMessage('b1', 'm1', 'req-1', { message: 'Ya anda' } as never);
    expect(avisos).toEqual([
      {
        evento: 'soporte_respuesta', titulo: 'Tienda Luna respondió la consulta #42', cuerpo: '«Ya anda»', asunto: 'soporte:42', en: { consulta: 42 }, esperaMs: 600_000, agrupa: 'mensajes nuevos',
      },
    ]);
  });

  it('si falla el aviso, la consulta queda guardada', async () => {
    const { svc, prisma } = soporte(telefonoRoto());
    await expect(svc.create('b1', 'm1', nueva)).resolves.toMatchObject({ number: 42 });
    expect(prisma.supportRequest.create).toHaveBeenCalledTimes(1);
  });
});

describe('un dominio que se pagó y no quedó andando', () => {
  async function comprar(falla: { compra?: boolean; vinculo?: boolean; reembolso?: boolean }, roto?: unknown) {
    const { avisos, equipo } = telefono();
    const prisma = {
      domainPurchaseOrder: {
        findUnique: jest.fn().mockResolvedValue({ id: 'ped-1', businessId: 'b1', domain: 'tiendaluna.store', years: 1, status: 'PENDING_PAYMENT', priceVercel: new Prisma.Decimal(2), priceCharged: new Prisma.Decimal(4000) }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn(),
      },
      customDomain: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'cd-1' }) },
    };
    const no = () => jest.fn().mockRejectedValue(new Error('no'));
    const vercel = { buyDomain: falla.compra ? no() : jest.fn().mockResolvedValue({ orderId: 'v-1' }), addDomain: falla.vinculo ? no() : jest.fn().mockResolvedValue({}) };
    const mp = {
      getPlatformPayment: jest.fn().mockResolvedValue({ external_reference: 'ped-1', status: 'approved', transaction_amount: 4000, currency_id: 'ARS' }),
      refundPlatformPayment: falla.reembolso ? no() : jest.fn().mockResolvedValue({ id: 'r-1' }),
    };
    const svc = new DomainPurchaseService(prisma as never, { get: () => undefined } as never, vercel as never, mp as never, undefined, undefined, (roto ?? equipo) as never);
    (svc as unknown as { logger: unknown }).logger = callado();
    await svc.handlePaymentConfirmed('ped-1', 'pago-1');
    return { avisos, pedido: prisma.domainPurchaseOrder.update.mock.calls.map((c) => c[0].data) };
  }

  it('dice qué pasó y qué hay que hacer; si salió todo bien, nada', async () => {
    const avisos = async (falla: Parameters<typeof comprar>[0]) => (await comprar(falla)).avisos;
    expect(await avisos({})).toEqual([]);
    expect(await avisos({ vinculo: true })).toEqual([
      { evento: 'dominio_para_revisar', titulo: 'Revisá el dominio tiendaluna.store', cuerpo: 'Está comprado y pagado, pero no quedó conectado a la tienda.', negocioId: 'b1', asunto: 'dominio:ped-1' },
    ]);
    expect((await avisos({ compra: true }))[0].cuerpo).toBe('No se pudo comprar y se le devolvió la plata.');
    expect((await avisos({ compra: true, reembolso: true }))[0].cuerpo).toBe('No se pudo comprar ni devolver la plata: hay que devolverla a mano.');
  });

  it('si falla el aviso, el pedido queda resuelto igual', async () => {
    expect((await comprar({ compra: true }, telefonoRoto())).pedido).toEqual([{ status: 'FAILED', failReason: 'no' }]);
  });
});

describe('un CUIT que espera que lo habiliten', () => {
  async function guardar(previa: unknown, roto?: unknown) {
    const { avisos, equipo } = telefono();
    const prisma = {
      arcaConfig: { findUnique: async () => previa, upsert: async ({ create }: { create: unknown }) => create },
      business: { findUnique: async () => ({ name: 'Tienda Luna' }) },
    };
    const correos = jest.fn().mockResolvedValue(true);
    const svc = new ArcaService(prisma as never, { registrar: async () => undefined } as never, { sendCustomEmail: correos } as never, (roto ?? equipo) as never);
    svc.leerCredenciales = () => ({ entorno: 'homologacion', cuitRepresentante: '20000000001', cert: '', key: '' });
    const config = await svc.guardarConfig('b1', 'm1', { cuit: '30712345671', condicionIva: 'MONOTRIBUTO', puntoVenta: 2, razonSocial: 'Luna', domicilio: 'Calle 1' });
    return { avisos, correos, config };
  }

  it('avisa cuando es nuevo, sin mostrar el CUIT', async () => {
    const { avisos, correos } = await guardar(null);
    expect(correos).toHaveBeenCalledTimes(1);
    expect(avisos).toEqual([expect.objectContaining({ evento: 'cuit_para_habilitar', titulo: 'Tienda Luna quiere facturar con ARCA', negocioId: 'b1', asunto: 'arca:b1' })]);
    expect(JSON.stringify(avisos)).not.toContain('30712345671');
    expect((await guardar({ cuit: '30712345671', habilitadaAt: null })).avisos).toEqual([]);
  });

  it('si falla el aviso, se guarda igual y el correo sale', async () => {
    const { correos, config } = await guardar(null, telefonoRoto());
    expect(config).toMatchObject({ cuit: '30712345671' });
    expect(correos).toHaveBeenCalledTimes(1);
  });
});

// ─── Lo que manda la web ─────────────────────────────────────────────────────

describe('lo que manda la web para estos avisos nunca frena el alta ni la baja', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true }); // El mismo de main.ts.

  it('el motivo de la baja: opcional, se corta si es largo y se ignora si no es texto', async () => {
    const leer = async (body: unknown) => ((await pipe.transform(body, { type: 'body', metatype: CancelBusinessDto })) as CancelBusinessDto).motivo;
    expect(await leer({ motivo: 'Cierro el local' })).toBe('Cierro el local');
    expect(await leer({ motivo: 'x'.repeat(5000) })).toHaveLength(300);
    // La web de hoy no manda nada.
    for (const body of [undefined, {}, { motivo: null }, { motivo: { a: 1 } }, { motivo: ['x'] }, { motivo: 7 }]) expect(await leer(body)).toBeUndefined();
  });

  it('la baja anda igual con la web de hoy, que no manda nada', async () => {
    const cancelBusiness = jest.fn().mockResolvedValue({ scheduledDeletionAt: new Date(0) });
    const controller = new SubscriptionsController({ cancelBusiness } as never);
    const dueno = { type: 'member', memberId: 'm1', businessId: 'b1', role: 'owner' } as never;
    for (const body of [undefined, {}]) {
      await expect(controller.cancel(dueno, (await pipe.transform(body, { type: 'body', metatype: CancelBusinessDto })) as CancelBusinessDto)).resolves.toHaveProperty('scheduledDeletionAt');
    }
    expect(cancelBusiness.mock.calls).toEqual(Array(2).fill(['b1', { porElDueno: true, motivo: undefined }]));
  });

  it('las señales de origen: solo las conocidas y cortas; lo raro se descarta', async () => {
    const wizard = { rubro: 'indumentaria', subrubros: [], subdominio: 'luna' };
    const leer = async (origen: unknown) => ((await pipe.transform({ ...wizard, origen }, { type: 'body', metatype: PendingWizardDto })) as PendingWizardDto).origen;
    expect(await leer({ utmSource: ' ig ', utmMedium: 'paid', fbclid: true, gclid: 'si', otra: 'x', ref: '' })).toEqual({ utmSource: 'ig', utmMedium: 'paid', fbclid: true });
    expect((await leer({ utmSource: 'x'.repeat(500) }))?.utmSource).toHaveLength(40);
    for (const raro of [undefined, null, 'texto', 7, [], {}, { utmSource: { $gt: '' } }]) expect(await leer(raro)).toBeUndefined();
  });
});
