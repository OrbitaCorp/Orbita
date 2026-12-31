import { JOB_RETOMAR, WhatsappVentasService, quedoEnArmarla } from '../../src/marketing/whatsapp-ventas/whatsapp-ventas.service';
import { AltaWhatsappService, BOTON } from '../../src/marketing/whatsapp-ventas/alta/alta-whatsapp.service';
import { elEquipoDiceTurismo, mencionaTurismo } from '../../src/marketing/whatsapp-ventas/alta/rubros';
import { BOTONES_OFERTA, RETOMA_LA_MUESTRA } from '../../src/marketing/whatsapp-ventas/muestra/muestra';
import { DESPEDIDA_NO_PUEDE } from '../../src/marketing/captacion/mensajes';
import { DUDA, PIDE_LA_DUDA, cerroLaCharla, esHoraDeRetomar, leerDeLaIa, pendienteDe, tocaRetomar } from '../../src/marketing/whatsapp-ventas/seguimiento';
import { OFRECE_DEMO, OPCION, enlacesDe, respuestaDe } from '../../src/marketing/instagram-ventas/contenido';

// Orbi retoma UNA vez la charla con quien dejó de contestar (pedido de Mateo, 19/12/2026).

const NEGOCIO = 'empresa-1';
const NUMERO = 'phone-1';
const CLIENTE = '5493757111111';
/** 14:00 de Argentina. */
const AHORA = new Date('2026-12-19T17:00:00Z');
const hace = (h: number) => new Date(AHORA.getTime() - h * 3_600_000);
const ENLACES = enlacesDe('https://orbita.site', 'whatsapp');
const DEMO = `Tienda: ${ENLACES.demoTienda}\nPanel: ${ENLACES.demoPanel}`;

describe('retomar la charla: piezas', () => {
  it('sale de día, de 9 a 21 de Argentina', () => {
    expect(esHoraDeRetomar(new Date('2026-12-19T11:59:00Z'))).toBe(false);
    expect(esHoraDeRetomar(new Date('2026-12-19T12:00:00Z'))).toBe(true);
    expect(esHoraDeRetomar(new Date('2026-12-19T23:59:00Z'))).toBe(true);
    expect(esHoraDeRetomar(new Date('2026-12-20T00:00:00Z'))).toBe(false);
  });

  it('espera 4 h de silencio de los dos y respeta las 24 h de WhatsApp', () => {
    expect(tocaRetomar(hace(5), hace(3), AHORA)).toBe(false);
    expect(tocaRetomar(hace(5), hace(4.5), AHORA)).toBe(true);
    expect(tocaRetomar(hace(23.5), hace(5), AHORA)).toBe(false);
  });

  it('se calle a la hora que se calle, siempre hay un rato de día para escribirle', () => {
    for (let min = 0; min < 24 * 60; min += 15) {
      const silencio = new Date(AHORA.getTime() + min * 60_000);
      const pasadas = Array.from({ length: 24 * 12 }, (_, i) => new Date(silencio.getTime() + i * 300_000));
      expect(pasadas.some((p) => esHoraDeRetomar(p) && tocaRetomar(silencio, silencio, p))).toBe(true);
    }
  });

  it('a quien se despidió, agradeció o dijo que no, no se le insiste', () => {
    for (const t of ['Gracias!', 'Dale, muchas gracias', 'No', 'no gracias', 'chau', 'Lo voy a pensar', 'No me interesa', 'ya tengo página', 'cancelar']) expect([t, cerroLaCharla(t)]).toEqual([t, true]);
    for (const t of ['Información', 'Ver la demo', 'Dale perfecto', '¿cuánto sale? gracias', 'no entiendo cómo se carga', 'Hago traslados', '']) expect([t, cerroLaCharla(t)]).toEqual([t, false]);
  });

  it('sabe qué quedó pendiente con las respuestas reales del menú', () => {
    const textos = (o: 'ORB_DEMO' | 'ORB_PRECIOS' | 'ORB_COMO') =>
      respuestaDe(o, ENLACES, { base: 16500, avanzado: 21700, campania: null }).piezas.flatMap((p) => ('texto' in p ? [p.texto] : []));
    expect(pendienteDe(textos(OPCION.DEMO), ENLACES.demoTienda)).toBe('demo');
    expect(pendienteDe(['Esta es una tienda real hecha con Órbita, Uno: https://uno.test/', '¿Les armo la de ustedes?'], ENLACES.demoTienda)).toBe('real');
    expect(pendienteDe(['Estas son tiendas reales hechas con Órbita: https://orbita.site/tiendas'], ENLACES.demoTienda)).toBe('real');
    expect(pendienteDe(['Esta es una tienda de ejemplo, la pueden recorrer: https://demo-regalos.orbita.site/'], ENLACES.demoTienda)).toBe('demo');
    expect(pendienteDe(textos(OPCION.PRECIOS), ENLACES.demoTienda)).toBe('precios');
    expect(pendienteDe(textos(OPCION.COMO), ENLACES.demoTienda)).toBe('ejemplo');
    expect(pendienteDe(['Sí, con talles.'], ENLACES.demoTienda)).toBe('consulta');
  });

  it('de la IA solo acepta un mensaje corto, sin precios, links ni marcas', () => {
    expect(leerDeLaIa('NADA')).toBe('nada');
    expect(leerDeLaIa('Nada.')).toBe('nada');
    expect(leerDeLaIa('[CIERRE]')).toBe('nada');
    expect(leerDeLaIa('Hola, ¿pudiste ver lo de\nlos talles?')).toEqual({ texto: 'Hola, ¿pudiste ver lo de los talles?' });
    for (const t of [null, '', 'Mirá https://x.com', 'Sale $ 9900', '[DERIVAR]', 'a'.repeat(400)]) expect(leerDeLaIa(t)).toBe('fijo');
  });

  it('lo que dijo el equipo alcanza para saber que es de traslados; un envío por transporte, no', () => {
    expect(elEquipoDiceTurismo('Ya ajustamos para que puedas crear tu pagina de transporte')).toBe(true);
    expect(elEquipoDiceTurismo('Es para tu servicio de transportes')).toBe(true);
    expect(elEquipoDiceTurismo('Lo mandamos por transporte')).toBe(false);
    expect(mencionaTurismo('¿hacen envíos por transporte?')).toBe(false);
    expect(mencionaTurismo('tengo una remisería')).toBe(true);
  });
});

type Msj = { sender: 'CUSTOMER' | 'STORE'; text: string; viaOrbi?: boolean; h: number };
interface Opciones { ofrecida?: boolean; cierrePago?: boolean; mensajes: Msj[]; botEstado?: string; cfg?: Record<string, unknown>; ia?: string; baja?: boolean; lead?: { negocio: string; subrubro: string }; alta?: { paso: string; datos?: Record<string, unknown>; estado?: string } | null }

/** El bot con el alta de verdad, una sola charla y la base en memoria. `mensajes`: del más viejo al más nuevo, `h` horas atrás. */
function armar(o: Opciones) {
  let alta: Record<string, any> | null = o.alta ? { id: 'alta-1', businessId: NEGOCIO, waId: CLIENTE, conversationId: 'conv-1', estado: 'EN_CURSO', createdAt: hace(10), updatedAt: new Date(), ...o.alta, datos: o.alta.datos ?? {} } : null;
  const mensajes = o.mensajes.map((x, i) => ({ id: `m${i}`, viaOrbi: false, ...x, createdAt: hace(x.h) }));
  const corridas = new Set<string>();
  const prisma = {
    business: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue({ id: NEGOCIO }) },
    marketingWhatsappBot: {
      findUnique: jest.fn().mockResolvedValue({ businessId: NEGOCIO, activo: true, usarIa: true, altaActiva: true, correosAviso: [], sociosActivo: true, socios: [], numero: NUMERO, ...o.cfg }),
    },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', phoneNumberId: NUMERO }) },
    marketingLead: { findFirst: jest.fn(async ({ where }: { where: { OR?: unknown } }) => (where.OR ? (o.baja ? { id: 'lead-1' } : null) : (o.lead ?? null))) },
    cronRun: {
      findMany: jest.fn(async () => [...corridas].map((runKey) => ({ runKey }))),
      createMany: jest.fn(async ({ data }: { data: { job: string; runKey: string }[] }) => {
        expect(data[0].job).toBe(JOB_RETOMAR);
        const nueva = !corridas.has(data[0].runKey);
        corridas.add(data[0].runKey);
        return { count: nueva ? 1 : 0 };
      }),
    },
    conversation: {
      findMany: jest.fn(async ({ where }: { where: { botEstado: { in: string[] } } }) =>
        where.botEstado.in.includes(o.botEstado ?? 'DEFAULT')
          ? [{ id: 'conv-1', customerId: 'cli-1', customer: { whatsappId: CLIENTE }, messages: [...mensajes].reverse() }]
          : []),
      findFirst: jest.fn().mockResolvedValue({ botEstado: 'DEFAULT' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    message: {
      create: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn(async ({ where }: { where: { viaOrbi?: boolean; sender?: string } }) =>
        [...mensajes].reverse().filter((x) => (where.viaOrbi === undefined || x.viaOrbi === where.viaOrbi) && (!where.sender || x.sender === where.sender))),
    },
    altaWhatsapp: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => (alta = { id: 'alta-1', estado: 'EN_CURSO', createdAt: new Date(), updatedAt: new Date(), ...data })),
      findFirst: jest.fn(async ({ where }: { where: { estado?: string } }) => (alta && (!where.estado || where.estado === alta.estado) ? { ...alta, datos: { ...alta.datos } } : null)),
      findMany: jest.fn(async ({ where }: { where: { estado?: string } }) => (alta && (!where.estado || where.estado === alta.estado) ? [{ ...alta, datos: { ...alta.datos } }] : [])),
      updateMany: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(alta!, data);
        return { count: 1 };
      }),
    },
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Lu' }) },
  };
  const config = { get: jest.fn((k: string) => ({ FRONTEND_URL: 'https://orbita.site', ORBI_PAUSA_BLOQUES_MS: '0', ALTA_WHATSAPP_DIAS_PRUEBA: '25' } as Record<string, string>)[k]) };
  const salidos: { texto: string; botones: string[] }[] = [];
  const whatsapp = {
    enviarTexto: jest.fn(async (_b: string, _c: string, _w: string, t: string) => (salidos.push({ texto: t, botones: [] }), 'w')),
    enviarPlantilla: jest.fn(async (_b: string, _w: string, nombre: string) => (salidos.push({ texto: `plantilla:${nombre}`, botones: [] }), 'w')),
    enviarInteractivo: jest.fn(async (_b: string, _c: string, _w: string, i: { body: { text: string }; action: { buttons?: { reply: { id: string } }[] } }) =>
      (salidos.push({ texto: i.body.text, botones: (i.action.buttons ?? []).map((b) => b.reply.id) }), 'w')),
    mostrarEscribiendo: jest.fn(),
  };
  const suscripciones = { ofertaPublica: jest.fn().mockResolvedValue({ list: { base: 16500, avanzado: 21700 }, campaign: null }) };
  const llm = {
    streamChat: jest.fn(async function* (_p: { messages: { role: string; content: string }[] }) {
      yield { type: 'text', chunk: o.ia ?? 'Hola, ¿pudiste ver lo de los talles?' };
    }),
  };
  const altaSvc = new AltaWhatsappService(prisma as never, config as never, suscripciones as never, { modulosAlta: async () => ({ traslados: true }) } as never, {} as never, llm as never);
  const captacion = { plantillaDelCierre: jest.fn(async (_b: string, p: string) => (o.cierrePago ? { nombre: `orbita_cierre_${p}`, componentes: [], texto: 'cierre' } : null)) };
  const muestras = { situacion: jest.fn().mockResolvedValue({ estado: 'ofrecida', contexto: 'le ofreciste la muestra' }), laSigue: jest.fn().mockResolvedValue(false) };
  const svc = new WhatsappVentasService(prisma as never, config as never, whatsapp as never, { registrar: jest.fn() } as never, suscripciones as never, llm as never, undefined, altaSvc, 'cierrePago' in o ? (captacion as never) : undefined, undefined, undefined, o.ofrecida ? (muestras as never) : undefined);
  return { svc, salidos, llm, prisma, altaSvc, alta: () => alta };
}

const PREGUNTO: Msj[] = [
  { sender: 'CUSTOMER', text: '¿puedo cargar talles?', h: 6 },
  { sender: 'STORE', text: 'Sí, con talles y colores.', viaOrbi: true, h: 6 },
];

describe('retomar la charla: a quién y qué', () => {
  const VIO_LA_DEMO = (h: number): Msj[] => [{ sender: 'CUSTOMER', text: 'Ver demo', h }, { sender: 'STORE', text: DEMO, viaOrbi: true, h }, { sender: 'STORE', text: '¿Les armo la de ustedes?', viaOrbi: true, h }];

  it('vio la tienda de ejemplo y no escribió más: a la hora, el cierre con todo lo que trae Órbita, una sola vez', async () => {
    const t = armar({ mensajes: VIO_LA_DEMO(1.2), lead: { negocio: 'Mia Mia Boutique', subrubro: 'Boutique' } });
    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 1 });
    expect(t.salidos).toHaveLength(1);
    const { texto, botones } = t.salidos[0];
    expect(texto).toMatch(/^¿Qué te pareció la tienda de ejemplo\? La de Mia Mia Boutique puede quedar igual, mostrando las prendas con sus talles y precios\./);
    for (const algo of ['cupones y descuentos', 'Mercado Pago', 'reporte de ventas cada semana', 'link propio', 'este mismo chat', '25 días gratis, sin tarjeta y sin compromiso']) expect(texto).toContain(algo);
    expect(texto).toMatch(/¿Te la armamos ahora\?$/);
    expect(botones).toEqual([OPCION.EMPEZAR, DUDA]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();

    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
    expect(t.salidos).toHaveLength(1);
  });

  it('si lo último nuestro fue la despedida, no se le vuelve a escribir', async () => {
    const t = armar({ mensajes: [{ sender: 'CUSTOMER', text: 'No puedo vender por internet', h: 6 }, { sender: 'STORE', text: DESPEDIDA_NO_PUEDE, viaOrbi: true, h: 6 }] });
    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
    expect(t.salidos).toEqual([]);
  });

  it('el cierre espera una hora de silencio; sin datos de la captación, habla de la suya', async () => {
    const pronto = armar({ mensajes: VIO_LA_DEMO(0.5) });
    expect(await pronto.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
    const t = armar({ mensajes: VIO_LA_DEMO(5) });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos[0].texto).toContain('La tuya puede quedar igual, mostrando todos los productos con foto y precio.');
  });

  it('vio una tienda real: el mismo cierre, preguntando por esa tienda', async () => {
    const t = armar({
      mensajes: [{ sender: 'CUSTOMER', text: 'Ver tienda real', h: 1.5 }, { sender: 'STORE', text: 'Esta es una tienda real hecha con Órbita, Uno: https://uno.test/', viaOrbi: true, h: 1.5 }],
      lead: { negocio: 'Petty', subrubro: 'Joyería' },
    });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos[0].texto).toMatch(/^¿Qué te pareció la tienda\? La de Petty puede quedar igual/);
    expect(t.salidos[0].botones).toEqual([OPCION.EMPEZAR, DUDA]);
  });

  it('pasadas las 24 h, el cierre sale con su plantilla si Meta la aprobó; si no, nada (y lo demás nunca)', async () => {
    const conPlantilla = armar({ mensajes: VIO_LA_DEMO(30), cierrePago: true });
    expect(await conPlantilla.svc.retomarCharlas(AHORA)).toEqual({ enviados: 1 });
    expect(conPlantilla.salidos).toEqual([{ texto: 'plantilla:orbita_cierre_demo', botones: [] }]);

    for (const c of [{ mensajes: VIO_LA_DEMO(30) }, { mensajes: PREGUNTO.map((x) => ({ ...x, h: 30 })), cierrePago: true }]) {
      const t = armar(c);
      expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
      expect(t.salidos).toHaveLength(0);
    }
  });

  it('los botones de la plantilla del cierre llegan como texto y hacen lo mismo', async () => {
    const t = armar({ mensajes: VIO_LA_DEMO(30) });
    await t.svc.atender([{ businessId: NEGOCIO, conversationId: 'conv-1', customerId: 'cli-1', messageId: 'm9', waId: CLIENTE, esTexto: true, texto: 'Tengo una duda' }]);
    expect(t.salidos).toEqual([{ texto: PIDE_LA_DUDA, botones: [] }]);
    const armala = armar({ mensajes: VIO_LA_DEMO(30) });
    const empieza = jest.spyOn(armala.altaSvc, 'empezar').mockResolvedValue(undefined);
    await armala.svc.atender([{ businessId: NEGOCIO, conversationId: 'conv-1', customerId: 'cli-1', messageId: 'm9', waId: CLIENTE, esTexto: true, texto: 'Sí, armala' }]);
    expect(empieza).toHaveBeenCalledTimes(1);
  });

  it('«Tengo una duda» le pide que la escriba; lo que escriba después lo contesta Orbi', async () => {
    const t = armar({ mensajes: VIO_LA_DEMO(1.2) });
    await t.svc.atender([{ businessId: NEGOCIO, conversationId: 'conv-1', customerId: 'cli-1', messageId: 'm9', waId: CLIENTE, esTexto: true, texto: 'Tengo una duda', opcionId: DUDA }]);
    expect(t.salidos).toEqual([{ texto: PIDE_LA_DUDA, botones: [] }]);
  });

  it('se le ofreció la muestra, tocó «Tengo una duda» y no siguió: se la vuelve a ofrecer, no «Crear mi tienda»', async () => {
    const mensajes: Msj[] = [{ sender: 'CUSTOMER', text: 'Tengo una duda', h: 5 }, { sender: 'STORE', text: PIDE_LA_DUDA, viaOrbi: true, h: 5 }];
    const t = armar({ mensajes, ofrecida: true, cfg: { usarIa: false } });
    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 1 });
    expect(t.salidos).toEqual([{ texto: RETOMA_LA_MUESTRA, botones: BOTONES_OFERTA.map((b) => b.id) }]);
  });

  it('pidió información y no siguió: le vuelve a ofrecer la tienda de ejemplo, con su botón', async () => {
    const t = armar({ mensajes: [{ sender: 'CUSTOMER', text: 'Información', h: 5 }, { sender: 'STORE', text: '¿Querés ver una tienda de ejemplo?', viaOrbi: true, h: 5 }] });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos[0].texto).toMatch(/¿Querés ver una tienda de ejemplo\?$/);
    expect(t.salidos[0].botones).toEqual([OPCION.DEMO, OPCION.EMPEZAR, OPCION.PERSONA]);
  });

  it('si dos corridas se pisan, sale uno solo', async () => {
    const t = armar({ mensajes: PREGUNTO });
    await Promise.all([t.svc.retomarCharlas(AHORA), t.svc.retomarCharlas(AHORA)]);
    expect(t.salidos).toHaveLength(1);
  });

  it('por una consulta suelta escribe la IA, con la charla a la vista; si dice NADA, no se le escribe', async () => {
    const t = armar({ mensajes: PREGUNTO });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos).toEqual([{ texto: 'Hola, ¿pudiste ver lo de los talles?', botones: [OPCION.EMPEZAR, OPCION.PERSONA] }]);
    const pedido = t.llm.streamChat.mock.calls[0][0].messages;
    expect(pedido.map((x) => x.content).join('\n')).toContain('¿puedo cargar talles?');
    expect(pedido[pedido.length - 1].content).toContain('UN solo mensaje corto');

    const nada = armar({ mensajes: PREGUNTO, ia: 'NADA' });
    expect(await nada.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
    expect(nada.salidos).toHaveLength(0);
  });

  it('no escribe si cerró la charla, si la sigue el equipo, si pidió la baja, si es socio o si ya tiene su tienda', async () => {
    const casos: Opciones[] = [
      { mensajes: [...PREGUNTO, { sender: 'CUSTOMER', text: 'Gracias!', h: 5.5 }, { sender: 'STORE', text: 'De nada.', viaOrbi: true, h: 5.5 }] },
      { mensajes: PREGUNTO, botEstado: 'PAUSADO' },
      { mensajes: PREGUNTO, botEstado: 'DERIVADO' },
      { mensajes: PREGUNTO, botEstado: 'OFF' },
      { mensajes: [...PREGUNTO, { sender: 'STORE', text: 'Hola, soy Mateo', h: 5 }] },
      { mensajes: [{ sender: 'CUSTOMER', text: 'hola', h: 6 }] },
      { mensajes: PREGUNTO, baja: true },
      { mensajes: PREGUNTO, cfg: { socios: [{ nombre: 'Ale', numero: CLIENTE }] } },
      { mensajes: PREGUNTO, cfg: { activo: false } },
      { mensajes: PREGUNTO, alta: { paso: 'terminos', estado: 'CREADA' } },
      { mensajes: PREGUNTO, alta: { paso: 'modo', datos: { recordada: true } } },
      { mensajes: PREGUNTO.map((x) => ({ ...x, h: 2 })) },
    ];
    for (const c of casos) {
      const t = armar(c);
      expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
      expect(t.salidos).toHaveLength(0);
    }
  });

  it('vio la presentación y no tocó Empezar: le ofrece empezar', async () => {
    const t = armar({ mensajes: PREGUNTO, alta: { paso: 'condiciones' } });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos[0].texto).toContain('quedó pendiente crear tu tienda');
    expect(t.salidos[0].botones[0]).toBe(BOTON.EMPEZAR);
  });

  it('dejó el alta por la mitad: "¿seguimos?" y la pregunta donde quedó', async () => {
    const t = armar({ mensajes: PREGUNTO, alta: { paso: 'modo', datos: { nombre: 'Ropa Lu' } } });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos.map((x) => x.texto).join('\n')).toMatch(/¿seguimos con tu tienda\?[\s\S]*¿Cómo querés vender\?/);
    expect(t.alta()!.datos).toMatchObject({ recordada: true });
  });

  it('es de traslados y el alta venía como tienda: le habla de su página y le confirma el rubro, sin preguntar carrito o catálogo', async () => {
    const t = armar({
      mensajes: [
        { sender: 'CUSTOMER', text: 'Dale perfecto', h: 16 },
        { sender: 'STORE', text: 'Ya ajustamos para que puedas crear tu pagina de transporte', h: 5 },
        { sender: 'STORE', text: 'Te dejo con el asistente para que lo crees.', h: 5 },
      ],
      alta: { paso: 'modo', datos: { nombre: 'Viajes Sur', rubros: ['otro'], rubrosPropuestos: ['otro'] } },
    });
    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 1 });
    const todo = t.salidos.map((x) => x.texto).join('\n');
    expect(todo).toContain('¿seguimos con tu página?');
    expect(todo).toContain('Traslados');
    expect(todo).not.toMatch(/tienda|carrito/i);
    expect(t.salidos[t.salidos.length - 1].botones).toEqual([BOTON.RUBRO_SI, BOTON.RUBRO_NO_TURISMO]);
    expect(t.alta()!).toMatchObject({ paso: 'rubro_confirma' });
  });

  it('si esa persona escribe antes, Orbi también le confirma el rubro en vez de seguir con la tienda', async () => {
    const t = armar({
      mensajes: [{ sender: 'STORE', text: 'Ya podés crear tu página de transporte', h: 5 }, { sender: 'STORE', text: '¿Cómo querés vender?', viaOrbi: true, h: 4 }],
      alta: { paso: 'modo', datos: { nombre: 'Viajes Sur', rubros: ['otro'] } },
    });
    await t.svc.atender([{ businessId: NEGOCIO, conversationId: 'conv-1', customerId: 'cli-1', messageId: 'm9', waId: CLIENTE, esTexto: true, texto: 'Hola, ¿seguimos?' }]);
    expect(t.salidos[0].texto).toContain('Traslados');
    expect(t.salidos[0].texto).not.toMatch(/tienda|carrito/i);
  });

  it('es de traslados y solo preguntó: le ofrece su página, no la tienda', async () => {
    const t = armar({ mensajes: [{ sender: 'CUSTOMER', text: 'Hago traslados al aeropuerto, ¿me sirve?', h: 6 }, { sender: 'STORE', text: 'Sí, te sirve.', viaOrbi: true, h: 6 }], cfg: { usarIa: false } });
    await t.svc.retomarCharlas(AHORA);
    expect(t.salidos[0].texto).toContain('tu página');
    expect(t.salidos[0].texto).not.toContain('tienda');
  });

  it('no le escribe a quien el equipo marcó «No contactar» o «Descartado» ni a quien pidió la baja', async () => {
    const t = armar({ mensajes: PREGUNTO, baja: true });
    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 0 });
    expect(t.prisma.marketingLead.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ OR: [{ bajaAt: { not: null } }, { estado: { in: ['NO_CONTACTAR', 'DESCARTADO'] } }] }),
    }));
  });

  it('a quien pasó el link de su tienda no le recuerda la demo: le cuenta lo que suma Órbita', async () => {
    const t = armar({ mensajes: [
      { sender: 'CUSTOMER', text: 'https://unatienda.mitiendanube.com/', h: 6 },
      { sender: 'STORE', text: `Con Órbita podés vender online. ${OFRECE_DEMO}`, viaOrbi: true, h: 6 },
    ] });
    expect(await t.svc.retomarCharlas(AHORA)).toEqual({ enviados: 1 });
    expect(t.salidos[0].texto).toContain('para lo que ya tenés');
    expect(t.salidos[0].texto).not.toContain(OFRECE_DEMO);
    expect(t.salidos[0].botones).toEqual([OPCION.EMPEZAR, OPCION.PERSONA]);
  });
});

describe('activar a Orbi en una charla que atendía el equipo (pedido de Mateo, 23/12/2026)', () => {
  beforeEach(() => jest.useFakeTimers({ now: AHORA, advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  const CIERRE: Msj = { sender: 'STORE', text: '¿Qué te pareció la tienda de ejemplo? La de Artesanías puede quedar igual.\n\nSon 25 días gratis, sin tarjeta y sin compromiso. ¿Te la armamos ahora?', viaOrbi: true, h: 5 };
  const AUDIO: Msj = { sender: 'STORE', text: '[Audio]', h: 4 };
  const ASIGNO: Msj = { sender: 'STORE', text: 'Ahí te asigno con el asistente', h: 0.01 };
  const DIJO_QUE_SI: Msj[] = [CIERRE, AUDIO, { sender: 'CUSTOMER', text: 'Sí, armala', h: 0.1 }, { sender: 'CUSTOMER', text: 'Ahora decime qué necesitas', h: 0.1 }];

  /** La charla pausada: `activar` la encuentra una sola vez, y lo que manda Orbi queda en la base. */
  function pausada(o: Opciones & { dueno?: boolean }) {
    const t = armar(o);
    const mensajes = o.mensajes.map((x, i) => ({ id: `m${i}`, viaOrbi: false, attachments: null, ...x, createdAt: hace(x.h) })).reverse();
    let estado = 'PAUSADO';
    Object.assign(t.prisma, { whatsappOwnerNumber: { findFirst: jest.fn(async () => (o.dueno ? { id: 'd1' } : null)) } });
    t.prisma.conversation.updateMany = jest.fn(async ({ where, data }: any) => {
      if (where.botEstado?.notIn?.includes(estado)) return { count: 0 };
      if (data.botEstado) estado = data.botEstado;
      return { count: 1 };
    }) as never;
    t.prisma.conversation.findFirst = jest.fn(async () => ({ id: 'conv-1', customerId: 'cli-1', customer: { whatsappId: CLIENTE }, botEstado: estado, botCambiadoAt: new Date(), messages: mensajes })) as never;
    t.prisma.message.create = jest.fn(async ({ data }: any) => mensajes.unshift({ id: `n${mensajes.length}`, h: 0, attachments: null, ...data, createdAt: new Date() })) as never;
    t.prisma.message.findFirst = jest.fn(async ({ where }: any) =>
      mensajes.find((x) => x.sender === where.sender && (where.viaOrbi === undefined || x.viaOrbi === where.viaOrbi) && (!where.createdAt || x.createdAt >= where.createdAt.gte)) ?? null) as never;
    return t;
  }

  it('dijo «Sí, armala» y el equipo le contestó: Orbi arranca en el momento con lo que necesita, sin otro «Empezar»', async () => {
    const t = pausada({ mensajes: [...DIJO_QUE_SI, ASIGNO] });
    expect(await t.svc.cambiarBotDeCharla(CLIENTE, true)).toMatchObject({ botEstado: 'DEFAULT', retomo: 'si' });
    expect(t.salidos.map((s) => s.botones)).toEqual([[], []]);
    expect(t.salidos[0].texto).toMatch(/^¡Hola! Soy Orbi, el asistente de Órbita\. Veo que querés armar tu tienda, así que seguimos por acá\./);
    expect(t.salidos[0].texto).toContain('Necesito el nombre del negocio, qué vendés y un email.');
    expect(t.salidos[0].texto).toContain('25 días son gratis y sin tarjeta');
    expect(t.salidos[1].texto).toBe('Empecemos: ¿cómo se llama tu negocio?');
    expect(t.alta()).toMatchObject({ paso: 'nombre', estado: 'EN_CURSO' });
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    // Con dos clics no escribe dos veces.
    expect(await t.svc.reactivar('conv-1')).toEqual({ ok: true, retomo: 'nada' });
    expect(t.salidos).toHaveLength(2);
  });

  it('lo mismo si el equipo no llegó a contestarle', async () => {
    const t = pausada({ mensajes: DIJO_QUE_SI });
    expect(await t.svc.reactivar('conv-1')).toEqual({ ok: true, retomo: 'si' });
    expect(t.salidos[1].texto).toBe('Empecemos: ¿cómo se llama tu negocio?');
  });

  it('dejó el alta por la mitad: sigue desde esa pregunta', async () => {
    const t = pausada({ mensajes: [{ sender: 'CUSTOMER', text: 'ya vuelvo', h: 1 }, ASIGNO], alta: { paso: 'email', datos: { nombre: 'Artesanías', recordada: true } } });
    await t.svc.reactivar('conv-1');
    expect(t.salidos.map((s) => s.texto)).toEqual(['¡Hola! Soy Orbi, el asistente de Órbita. Seguimos con tu tienda desde donde quedó.', '¿A qué email te mandamos los avisos de tu cuenta?']);
  });

  it('preguntó algo y nadie le contestó: se lo contesta ahora', async () => {
    const t = pausada({ mensajes: [CIERRE, AUDIO, { sender: 'CUSTOMER', text: '¿puedo vender por talle?', h: 1 }], ia: 'Sí, cargás los talles con su stock.' });
    expect(await t.svc.reactivar('conv-1')).toEqual({ ok: true, retomo: 'si' });
    expect(t.salidos[0].texto).toBe('Sí, cargás los talles con su stock.');
  });

  it('si lo último lo escribió el equipo, la IA decide: arma, sigue o no dice nada', async () => {
    const mensajes: Msj[] = [CIERRE, { sender: 'CUSTOMER', text: 'mi marido dice que le metamos', h: 1 }, ASIGNO];
    const arma = pausada({ mensajes, ia: 'ARMAR' });
    await arma.svc.reactivar('conv-1');
    expect(arma.salidos[1].texto).toBe('Empecemos: ¿cómo se llama tu negocio?');
    const sigue = pausada({ mensajes, ia: '¿Querés que veamos cómo cargar tus piezas?' });
    await sigue.svc.reactivar('conv-1');
    expect(sigue.salidos.map((s) => s.texto)).toEqual(['¿Querés que veamos cómo cargar tus piezas?']);
    for (const ia of ['NADA', 'Mirá https://x.com']) {
      const calla = pausada({ mensajes, ia });
      expect(await calla.svc.reactivar('conv-1')).toEqual({ ok: true, retomo: 'nada' });
      expect(calla.salidos).toHaveLength(0);
    }
  });

  it('no escribe pasadas las 24 h, ni a un dueño, a un socio, a quien pidió la baja o a quien ya creó su tienda', async () => {
    const viejo = pausada({ mensajes: [{ sender: 'CUSTOMER', text: 'Sí, armala', h: 25 }] });
    expect(await viejo.svc.reactivar('conv-1')).toEqual({ ok: true, retomo: 'fuera_de_plazo' });
    const casos = [
      pausada({ mensajes: DIJO_QUE_SI, dueno: true, cfg: { duenosActivo: true } }),
      pausada({ mensajes: DIJO_QUE_SI, cfg: { socios: [{ nombre: 'Ale', numero: CLIENTE }] } }),
      pausada({ mensajes: DIJO_QUE_SI, baja: true }),
      pausada({ mensajes: DIJO_QUE_SI, alta: { paso: 'lista', estado: 'CREADA' } as never }),
      pausada({ mensajes: DIJO_QUE_SI, cfg: { activo: false } }),
    ];
    for (const t of casos) {
      expect(await t.svc.reactivar('conv-1')).toEqual({ ok: true, retomo: 'nada' });
      expect(t.salidos).toHaveLength(0);
    }
  });

  it('si WhatsApp falla, la charla queda activa igual', async () => {
    const t = pausada({ mensajes: DIJO_QUE_SI });
    (t.svc as any).whatsapp.enviarTexto = jest.fn().mockRejectedValue(new Error('Meta'));
    expect(await t.svc.cambiarBotDeCharla(CLIENTE, true)).toMatchObject({ botEstado: 'DEFAULT', retomo: 'fallo' });
  });

  it('el aviso atrasado de lo que escribió antes de activarlo no lo vuelve a pausar; lo que escribe después, sí', async () => {
    const t = pausada({ mensajes: [...DIJO_QUE_SI, ASIGNO] });
    await t.svc.reactivar('conv-1');
    const pausas = () => (t.prisma.conversation.updateMany as jest.Mock).mock.calls.filter((c) => c[0].data.botEstado === 'PAUSADO').length;
    await t.svc.pausarPorPersona(NEGOCIO, 'conv-1');
    expect(pausas()).toBe(0);
    await t.prisma.message.create({ data: { sender: 'STORE', text: 'Hola, soy yo de nuevo', viaOrbi: false } } as never);
    jest.setSystemTime(new Date(AHORA.getTime() + 60_000));
    await t.prisma.message.create({ data: { sender: 'STORE', text: 'Te escribo yo', viaOrbi: false } } as never);
    jest.setSystemTime(AHORA);
    await t.svc.pausarPorPersona(NEGOCIO, 'conv-1');
    expect(pausas()).toBe(1);
  });

  it('reconoce que quedó en armarla, y que después se arrepintió', () => {
    for (const t of ['Sí, armala', 'Quiero mi tienda', 'quiero crear mi tienda', 'Empezar']) expect([t, quedoEnArmarla([t, 'qué necesitás?'], '')]).toEqual([t, true]);
    expect(quedoEnArmarla(['dale'], CIERRE.text)).toBe(true);
    expect(quedoEnArmarla(['dale'], 'Te cuento cómo funciona.')).toBe(false);
    expect(quedoEnArmarla(['Sí, armala', 'lo voy a pensar'], '')).toBe(false);
    expect(quedoEnArmarla(['¿cuánto sale?'], CIERRE.text)).toBe(false);
  });
});
