import { HerramientasDeTraslados, flotaDe, herramientasDeTraslados, promptDeTraslados } from '../../src/orbi/atencion/traslados';
import { WhatsappBotService } from '../../src/whatsapp/whatsapp-bot.service';
import type { MensajeEntrante } from '../../src/orbi/atencion/estado';
import type { LlmEvent } from '../../src/orbi/llm/llm-adapter.interface';

// Orbi atendiendo a los pasajeros de un negocio de Traslados: qué lee, qué manda y cómo le pasa el viaje a la persona.

const ID = 'abcdef12-0000-4000-8000-000000000001';
const OTRO = 'abcdef12-0000-4000-8000-000000000002';
const secciones = {
  turismoVehiculo_0: { id: 'v-1', nombre: 'Toyota Corolla', foto: 'https://x/auto.jpg', pasajeros: '4', valijas: '3', aire: 'true', detalle: '' },
  turismoVehiculo_1: { id: 'v-2', nombre: 'Combi', foto: '', pasajeros: '', valijas: '', aire: 'false', detalle: 'Con portaequipaje' },
  turismoVehiculo_2: { id: 'v-3', nombre: '', foto: '' },
};

function armarSitio(o: { sinFlota?: boolean; buscaVacio?: boolean } = {}) {
  const fila = (id: string, name: string, price: number) => ({ id, name, price, categoryName: 'Puerto Iguazú' });
  const todos = [fila(ID, 'Cataratas del Iguazú', 45000), fila(OTRO, 'Aeropuerto', 0)];
  const sitio = {
    listProducts: jest.fn().mockImplementation(async (_s: string, q: { search?: string }) => (q.search && o.buscaVacio ? { total: 0, data: [] } : { total: 2, data: todos })),
    getProduct: jest.fn().mockResolvedValue({
      id: ID, name: 'Cataratas del Iguazú', description: 'Lado argentino', price: 45000, options: [{ name: 'Viaje', values: [{ id: 'ov1' }] }],
      variants: [{ id: 'v', price: 0, optionValues: [{ optionValueId: 'ov1', value: 'Ida y vuelta' }] }],
      specs: [{ label: 'Distancia', value: '18 km' }, { label: 'Incluye', value: 'Espera' }, { label: 'Incluye', value: 'Peaje' }, { label: 'Salida', value: 'Todo el día' }],
      images: [{ url: 'https://x/otra.jpg', isPrimary: false }, { url: 'https://x/cataratas.jpg', isPrimary: true }],
    }),
    getConfig: jest.fn().mockResolvedValue({
      business: { name: 'Destino Iguazú' }, payment: { pickupAddress: 'Puerto Iguazú, Misiones' }, appearance: { tagline: 'Viajá tranquilo', homeTemplateData: o.sinFlota ? null : { secciones } },
      contact: { scheduleText: 'Todos los días de 6 a 23', email: null, instagram: '@destino', tiktok: null, facebook: null },
    }),
  };
  const prisma = { product: { findMany: jest.fn().mockResolvedValue(todos.map((p) => ({ id: p.id, name: p.name }))) } };
  return { sitio, prisma, h: new HerramientasDeTraslados(prisma as never, sitio as never) };
}
const ctx = { businessId: 'b1', slug: 'destino', customerId: 'c1' };

describe('herramientas de Traslados', () => {
  it('lista los destinos con el link de su página, y un precio en 0 es a consultar', async () => {
    const { h, prisma } = armarSitio();
    const r: any = await h.ejecutar('destinos', {}, ctx);
    expect(r.datos.destinos).toEqual([
      { id: ID, nombre: 'Cataratas del Iguazú', zona: 'Puerto Iguazú', precio_desde: 45000, link: 'https://destino.orbita.site/traslados/cataratas-del-iguazu' },
      { id: OTRO, nombre: 'Aeropuerto', zona: 'Puerto Iguazú', precio_desde: null, link: 'https://destino.orbita.site/traslados/aeropuerto' },
    ]);
    // Solo lo publicado de ESTE negocio.
    expect(prisma.product.findMany.mock.calls[0][0].where).toMatchObject({ businessId: 'b1', status: 'PUBLISHED', deletedAt: null });
  });
  it('si no hay uno con ese nombre muestra los que hay, sin decir que no van', async () => {
    const { h } = armarSitio({ buscaVacio: true });
    const r: any = await h.ejecutar('destinos', { consulta: 'Foz' }, ctx);
    expect(r.datos.aviso).toContain('Foz');
    expect(r.datos.aviso).toContain('No digas que no van');
    expect(r.datos.destinos).toHaveLength(2);
  });
  it('el detalle separa lo que incluye y no inventa el precio de una opción sin precio', async () => {
    const { h } = armarSitio();
    const r: any = await h.ejecutar('detalle_destino', { destino_id: ID }, ctx);
    expect(r.datos).toMatchObject({ distancia: '18 km', tiempo_de_viaje: null, incluye: ['Espera', 'Peaje'], otros_datos: ['Salida: Todo el día'], opciones: [{ opcion: 'Viaje: Ida y vuelta', precio: null }] });
  });
  it('un id inventado se rechaza sin consultar nada', async () => {
    const { h, sitio } = armarSitio();
    expect((await h.ejecutar('detalle_destino', { destino_id: 'cataratas' }, ctx)).ok).toBe(false);
    expect(sitio.getProduct).not.toHaveBeenCalled();
  });
  it('los vehículos: lo que no está cargado va en null, y sin flota lo dice', async () => {
    const r: any = await armarSitio().h.ejecutar('vehiculos', {}, ctx);
    expect(r.datos.vehiculos).toHaveLength(2);
    expect(r.datos.vehiculos[1]).toMatchObject({ nombre: 'Combi', pasajeros: null, valijas: null, tiene_foto: false });
    const vacio: any = await armarSitio({ sinFlota: true }).h.ejecutar('vehiculos', {}, ctx);
    expect(vacio.datos).toMatchObject({ vehiculos: [] });
  });
  it('manda la foto principal del destino o la del vehículo', async () => {
    const { h } = armarSitio();
    const enviarFoto = jest.fn().mockResolvedValue({ ok: true, datos: '' });
    await h.ejecutar('mostrar_foto', { destino_id: ID }, { ...ctx, enviarFoto });
    await h.ejecutar('mostrar_foto', { vehiculo_id: 'v-1' }, { ...ctx, enviarFoto });
    expect(enviarFoto.mock.calls.map((c) => c[0])).toEqual([{ url: 'https://x/cataratas.jpg', pie: 'Cataratas del Iguazú' }, { url: 'https://x/auto.jpg', pie: 'Toyota Corolla' }]);
    expect((await h.ejecutar('mostrar_foto', { vehiculo_id: 'v-2' }, { ...ctx, enviarFoto })).ok).toBe(false);
  });
  it('la zona es la de Mi negocio, no el lema de la página', async () => {
    const r: any = await armarSitio().h.ejecutar('datos_del_negocio', {}, ctx);
    expect(r.datos).toMatchObject({ zona: 'Puerto Iguazú, Misiones', horarios: 'Todos los días de 6 a 23' });
  });
  it('un error interno no llega al pasajero', async () => {
    const { h, sitio } = armarSitio();
    sitio.getConfig.mockRejectedValue(new Error('conexión postgres://secreta'));
    const r = await h.ejecutar('datos_del_negocio', {}, ctx);
    expect(JSON.stringify(r)).not.toContain('postgres');
  });
  it('flotaDe aguanta datos raros', () => {
    expect(flotaDe(null)).toEqual([]);
    expect(flotaDe({ secciones: { turismoVehiculo_0: 'x' } })).toEqual([]);
  });
  it('no ofrece ninguna herramienta que reserve o cobre', () => {
    expect(herramientasDeTraslados().map((t) => t.name)).toEqual(['destinos', 'detalle_destino', 'vehiculos', 'mostrar_foto', 'datos_del_negocio', 'derivar_a_una_persona']);
  });
});

describe('promptDeTraslados', () => {
  const p = promptDeTraslados({ negocio: 'Destino Iguazú', slug: 'destino', cliente: 'John', instrucciones: 'Se paga en efectivo.', esPrimeraRespuesta: true, ahora: new Date('2026-12-30T02:30:00Z') });
  it('sabe qué día es en Argentina, contesta en el idioma del pasajero y lleva lo que dijo el dueño', () => {
    expect(p).toContain('martes, 29 de diciembre de 2026');
    expect(p).toContain('en inglés');
    expect(p).toContain('portugués');
    expect(p).toContain('Se paga en efectivo.');
    expect(p).not.toMatch(/stock|tienda|carrito/i);
  });
});

describe('el flujo en WhatsApp', () => {
  const MSG: MensajeEntrante = { businessId: 'b1', conversationId: 'cv-1', customerId: 'c1', messageId: 'm-1', waId: '5491122334455', esTexto: true, texto: 'Hi, how much to the falls?' };
  function armar(eventos: LlmEvent[][], cfg: Record<string, unknown> = {}) {
    const { sitio } = armarSitio();
    const prisma: any = {
      whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ enabled: true, modo: 'TODOS', instrucciones: null, topeCreditos: null, ...cfg }) },
      whatsappBotTurn: { aggregate: jest.fn().mockResolvedValue({ _sum: { credits: 0 } }), create: jest.fn().mockResolvedValue({}) },
      businessAddon: { findFirst: jest.fn().mockResolvedValue({ id: 'a' }) },
      business: { findFirst: jest.fn().mockResolvedValue({ name: 'Destino Iguazú', subdomain: 'destino', industry: 'turismo' }), findUnique: jest.fn().mockResolvedValue({ industry: 'turismo' }) },
      customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'John' }) },
      conversation: { findFirst: jest.fn().mockResolvedValue({ botEstado: 'DEFAULT', isArchived: false, botBorrador: null }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      message: {
        findFirst: jest.fn().mockResolvedValue({ id: 'm-1', sender: 'CUSTOMER' }), findUnique: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([{ sender: 'CUSTOMER', text: MSG.texto }]), create: jest.fn().mockImplementation(({ data }) => data),
      },
      product: { findMany: jest.fn().mockResolvedValue([{ id: ID, name: 'Cataratas del Iguazú' }]) },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const pedidosAlModelo: any[] = [];
    const llm: any = { streamChat: async function* (req: any) { pedidosAlModelo.push(JSON.parse(JSON.stringify({ messages: req.messages, tools: req.tools }))); for (const e of eventos.shift() ?? []) yield e; } };
    const whatsapp: any = { enviarTexto: jest.fn().mockResolvedValue('w1'), enviarInteractivo: jest.fn(), enviarFotoDeProducto: jest.fn(), mostrarEscribiendo: jest.fn() };
    const config: any = { get: (k: string) => ({ WHATSAPP_BOT_ESPERA_MS: '0', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k] };
    return { svc: new WhatsappBotService(prisma, config, whatsapp, sitio as never, llm), prisma, whatsapp, pedidosAlModelo };
  }
  const uso: LlmEvent = { type: 'usage', usage: { model: 'm', promptTokens: 1, completionTokens: 1, provider: 'groq' } } as LlmEvent;

  it('usa sus herramientas y su guion, y al derivar el viaje le avisa a la persona con los datos', async () => {
    const motivo = 'Viaje: hotel en Iguazú → Cataratas, 30/12 a las 9, 3 personas, 2 valijas. Habla inglés.';
    const { svc, prisma, whatsapp, pedidosAlModelo } = armar([
      [{ type: 'tool_call', call: { id: '1', name: 'destinos', arguments: { consulta: 'cataratas' } } } as LlmEvent, uso],
      [{ type: 'tool_call', call: { id: '2', name: 'derivar_a_una_persona', arguments: { motivo } } } as LlmEvent, uso],
      [{ type: 'text', chunk: 'We will confirm the price here shortly.' }, uso],
    ]);
    await svc.atender([MSG]);
    expect(pedidosAlModelo[0].tools.map((t: any) => t.name)).toContain('vehiculos');
    expect(pedidosAlModelo[0].tools.map((t: any) => t.name)).not.toContain('buscar_productos');
    expect(pedidosAlModelo[0].messages[0].content).toContain('un negocio de traslados');
    expect(JSON.stringify(pedidosAlModelo[1].messages)).toContain('cataratas-del-iguazu');
    expect(whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv-1', '5491122334455', 'We will confirm the price here shortly.');
    expect(prisma.conversation.updateMany.mock.calls.some((c: any) => c[0].data.botEstado === 'DERIVADO' && c[0].data.botMotivo === motivo)).toBe(true);
  });
  it('si se queda sin vueltas justo al derivar, el pasajero igual lee la despedida en su idioma', async () => {
    const mirar = [{ type: 'tool_call', call: { id: '1', name: 'destinos', arguments: {} } } as LlmEvent, uso];
    const mensaje = 'I passed your trip on: they will confirm the price here.';
    const { svc, whatsapp } = armar([mirar, mirar, mirar, [{ type: 'tool_call', call: { id: '4', name: 'derivar_a_una_persona', arguments: { motivo: 'Viaje a Foz', mensaje } } } as LlmEvent, uso]]);
    await svc.atender([MSG]);
    expect(whatsapp.enviarTexto).toHaveBeenCalledTimes(1);
    expect(whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv-1', '5491122334455', mensaje);
  });
  it('ni el menú de tienda ni la toma de pedidos corren, aunque la configuración los tenga', async () => {
    const { svc, whatsapp, pedidosAlModelo } = armar([[{ type: 'text', chunk: 'Hi!' }, uso]], { modalidad: 'MENU_Y_CONVERSACION', tomaPedidos: true });
    await svc.atender([{ ...MSG, texto: 'hola' }]);
    expect(whatsapp.enviarInteractivo).not.toHaveBeenCalled();
    expect(pedidosAlModelo[0].tools.map((t: any) => t.name)).not.toContain('preparar_pedido');
  });
});
