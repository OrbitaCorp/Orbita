// Orbi atendiendo los WhatsApp de un negocio de Turnos: sus herramientas (solo lectura, lo mismo que ve quien reserva en
// el sitio), lo que sabe de su trabajo y que el flujo común las use solo con un negocio de Turnos.
import { BadRequestException } from '@nestjs/common';
import type { LlmEvent, LlmMessage, LlmToolDefinition } from '../../src/orbi/llm/llm-adapter.interface';
import type { MensajeEntrante } from '../../src/orbi/atencion/estado';
import { HerramientasDeTurnos, HERRAMIENTAS_DE_TURNOS, herramientasDeTurnos, horarioEnPalabras, hoyEnPalabras, productosALaVista, promptDeTurnos } from '../../src/orbi/atencion/turnos';
import { WhatsappBotService } from '../../src/whatsapp/whatsapp-bot.service';
import { instante } from '../../src/reservas/dominio/tiempo';

const AHORA = instante('2026-12-03', 15 * 60); // jueves 3/12, 15:00 de Argentina
const CTX = { businessId: 'b1', slug: 'norte', customerId: 'c1' };
const servicio = (id: string, extra: object = {}) => ({ id, nombre: `Servicio ${id}`, descripcion: null, duracionMinutos: 30, precio: 12000, recursoIds: [] as string[], ...extra });

function herramientas(o: { servicios?: object[]; agendas?: object[]; franjas?: (recursoId: string) => object[]; config?: object | null; business?: object; delDia?: jest.Mock } = {}) {
  const prisma = {
    reservaServicio: {
      findMany: jest.fn().mockResolvedValue(o.servicios ?? [servicio('s1'), servicio('s2', { recursoIds: ['a2'] })]),
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => (o.servicios ?? [servicio('s1'), servicio('s2', { recursoIds: ['a2'] })]).find((s) => (s as { id: string }).id === where.id) ?? null),
    },
    reservaRecurso: { findMany: jest.fn().mockResolvedValue(o.agendas ?? [{ id: 'a1', nombre: 'Martín' }, { id: 'a2', nombre: 'Lucía' }]) },
    reservaConfig: { findUnique: jest.fn().mockResolvedValue(o.config === undefined ? { horario: { '1': [[540, 780], [960, 1200]], '6': [[540, 780]] }, senaPorcentaje: 30, senaReembolsable: true, cancelacionHastaHoras: 24, confirmacion: 'AUTOMATICA', anticipacionMaximaDias: 30 } : o.config) },
  };
  const tienda = { getConfig: jest.fn().mockResolvedValue({ business: { name: 'Barbería Norte', operatesPhysical: true, operatesOnline: false, direccion: 'San Martín 123', ...o.business }, contact: { email: 'hola@norte.example', instagram: '@norte' } }) };
  const delDia = o.delDia ?? jest.fn(async (_b: string, q: { recursoId: string }) => ({ cerrado: false, franjas: (o.franjas ?? (() => [540, 570, 600].map((m) => ({ inicioMinutos: m, libres: 1 }))))(q.recursoId) }));
  return { h: new HerramientasDeTurnos(prisma as never, tienda as never, { delDia } as never), prisma, tienda, delDia };
}

describe('las herramientas de Turnos', () => {
  it('son de solo lectura: servicios, horarios libres, datos del negocio y derivar; nada de productos ni pedidos', () => {
    expect(HERRAMIENTAS_DE_TURNOS.map((t) => t.name)).toEqual(['servicios', 'horarios_libres', 'datos_del_negocio', 'derivar_a_una_persona']);
  });

  it('servicios: solo los que se reservan online y están activos, con quién los hace', async () => {
    const { h, prisma } = herramientas();
    const r = await h.ejecutar('servicios', {}, CTX, AHORA);
    expect(prisma.reservaServicio.findMany.mock.calls[0][0].where).toMatchObject({ businessId: 'b1', modulo: 'TURNOS', activo: true, reservableOnline: true, eliminadoEn: null });
    expect(r).toEqual({ ok: true, datos: { servicios: [
      { id: 's1', nombre: 'Servicio s1', descripcion: null, duracion_minutos: 30, precio: 12000, con: [{ id: 'a1', nombre: 'Martín' }, { id: 'a2', nombre: 'Lucía' }] },
      { id: 's2', nombre: 'Servicio s2', descripcion: null, duracion_minutos: 30, precio: 12000, con: [{ id: 'a2', nombre: 'Lucía' }] },
    ] } });
  });

  it('horarios libres: con las reglas del sitio, por cada uno que hace el servicio', async () => {
    const { h, delDia } = herramientas();
    const r = await h.ejecutar('horarios_libres', { servicio_id: 's1', fecha: '2026-12-04' }, CTX, AHORA);
    expect(delDia).toHaveBeenCalledWith('b1', { modulo: 'TURNOS', recursoId: 'a1', fecha: '2026-12-04', servicioId: 's1' }, 'publico', AHORA);
    expect(r).toMatchObject({ ok: true, datos: { servicio: 'Servicio s1', fecha: '2026-12-04', dia: 'viernes', dentro_de_dias: 1, sin_lugar: false, por_profesional: [
      { profesional: 'Martín', horarios: ['09:00', '09:30', '10:00'], hay_mas: false }, { profesional: 'Lucía', horarios: ['09:00', '09:30', '10:00'] },
    ] } });
  });

  it('solo los horarios con lugar, hasta 8, y si se pide, de una sola persona', async () => {
    const { h } = herramientas({ franjas: () => Array.from({ length: 12 }, (_, i) => ({ inicioMinutos: 540 + i * 30, libres: i === 0 ? 0 : 1 })) });
    const r = await h.ejecutar('horarios_libres', { servicio_id: 's1', fecha: '2026-12-04', profesional_id: 'a2' }, CTX, AHORA) as { ok: true; datos: { por_profesional: { profesional: string; horarios: string[]; hay_mas: boolean }[] } };
    expect(r.datos.por_profesional).toHaveLength(1);
    expect(r.datos.por_profesional[0]).toMatchObject({ profesional: 'Lucía', hay_mas: true });
    expect(r.datos.por_profesional[0].horarios).toHaveLength(8);
    expect(r.datos.por_profesional[0].horarios[0]).toBe('09:30');
  });

  it('dice qué está mal: fecha inventada o pasada, servicio que no se reserva, persona que no lo hace', async () => {
    const { h } = herramientas();
    for (const [args, error] of [
      [{ servicio_id: 's1', fecha: '2026-02-31' }, /día que existe/],
      [{ servicio_id: 's1', fecha: '2026-12-02' }, /ya pasó/],
      [{ servicio_id: 'nada', fecha: '2026-12-04' }, /no existe o no se reserva online/],
      [{ servicio_id: 's2', fecha: '2026-12-04', profesional_id: 'a1' }, /no hace ese servicio/],
    ] as [Record<string, unknown>, RegExp][]) {
      const r = await h.ejecutar('horarios_libres', args, CTX, AHORA);
      expect(r.ok).toBe(false);
      expect((r as { error: string }).error).toMatch(error);
    }
  });

  it('los mensajes del motor pensados para mostrarse pasan; un error interno, no', async () => {
    const motor = herramientas({ delDia: jest.fn().mockRejectedValue(new BadRequestException('Elegí un servicio.')) });
    expect(await motor.h.ejecutar('horarios_libres', { servicio_id: 's1', fecha: '2026-12-04' }, CTX, AHORA)).toEqual({ ok: false, error: 'Elegí un servicio.' });
    const interno = herramientas({ delDia: jest.fn().mockRejectedValue(new Error('connection refused at 10.0.0.3')) });
    const r = await interno.h.ejecutar('horarios_libres', { servicio_id: 's1', fecha: '2026-12-04' }, CTX, AHORA);
    expect(JSON.stringify(r)).not.toContain('10.0.0.3');
  });

  it('datos del negocio: horario, seña, cancelación y el link; la dirección solo si atiende en un local', async () => {
    const conLocal = await herramientas().h.ejecutar('datos_del_negocio', {}, CTX, AHORA);
    expect(conLocal).toMatchObject({ ok: true, datos: {
      negocio: 'Barbería Norte', link_para_reservar: 'https://norte.orbita.site/reserva', direccion: 'San Martín 123',
      horario: ['lunes: 09:00 a 13:00 y 16:00 a 20:00', 'sábado: 09:00 a 13:00'],
      sena: { porcentaje: 30, se_devuelve_si_cancela_a_tiempo: true, se_coordina_con_el_negocio: true }, cancelacion_sin_cargo_hasta_horas_antes: 24,
    } });
    const domicilio = await herramientas({ business: { operatesPhysical: false, operatesOnline: true, direccion: 'Casa de alguien 1' } }).h.ejecutar('datos_del_negocio', {}, CTX, AHORA);
    expect(JSON.stringify(domicilio)).not.toContain('Casa de alguien');
    expect(domicilio).toMatchObject({ ok: true, datos: { va_a_domicilio: true, direccion: null } });
  });

  it('una herramienta que no es de Turnos no existe', async () => {
    expect(await herramientas().h.ejecutar('buscar_productos', {}, CTX, AHORA)).toEqual({ ok: false, error: 'La herramienta buscar_productos no existe.' });
  });

  it('el horario en palabras salta los días cerrados y lo que no tiene forma', () => {
    expect(horarioEnPalabras({ '0': [], '2': [[600, 720]], '3': 'roto' })).toEqual(['martes: 10:00 a 12:00']);
    expect(horarioEnPalabras(null)).toEqual([]);
  });
});

describe('lo que sabe Orbi en un negocio de Turnos', () => {
  const p = promptDeTurnos({ negocio: 'Barbería Norte', slug: 'norte', cliente: 'Ana', instrucciones: 'Los sábados solo con turno.', esPrimeraRespuesta: true, ahora: AHORA });

  it('la fecha de hoy (para "mañana" o "el lunes"), el link para reservar y las indicaciones del dueño', () => {
    expect(hoyEnPalabras(AHORA)).toBe('jueves, 3 de diciembre de 2026 (2026-12-03)');
    expect(p).toContain('Hoy es jueves, 3 de diciembre de 2026 (2026-12-03)');
    expect(p).toContain('https://norte.orbita.site/reserva');
    expect(p).toContain('Los sábados solo con turno.');
    expect(p).toContain('La persona se llama Ana');
  });

  it('no da turnos, no ve los de nadie, no da consejos de salud y deriva', () => {
    for (const regla of ['Vos no das ni guardás turnos', 'No ves los turnos de nadie', 'No des consejos de salud', 'derivar_a_una_persona']) expect(p).toContain(regla);
    expect(p).not.toMatch(/producto|preparar_pedido|tomar pedidos/i);
  });
});

// ─── El flujo común, con un negocio de Turnos y con una tienda ───────────────

const MSG: MensajeEntrante = { businessId: 'b1', conversationId: 'cv1', customerId: 'c1', messageId: 'm1', waId: '5491122334455', esTexto: true };

function bot(industry: string | null, o: { config?: object;  eventos?: LlmEvent[][]; modalidad?: string; sub?: Record<string, unknown> | null } = {}) {
  const { h: _h, ...turnos } = herramientas(o.config ? { config: o.config } : {});
  void _h;
  const prisma: any = {
    whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ id: 'c', businessId: 'b1', enabled: true, modo: 'TODOS', instrucciones: null, topeCreditos: null, modalidad: o.modalidad ?? 'CONVERSACIONAL', tomaPedidos: true }) },
    whatsappBotTurn: { aggregate: jest.fn().mockResolvedValue({ _sum: { credits: 0 } }), create: jest.fn().mockResolvedValue({}) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
    businessAddon: { findFirst: jest.fn().mockResolvedValue({ id: 'a' }) },
    business: {
      findFirst: jest.fn().mockResolvedValue({ name: 'Barbería Norte', subdomain: 'norte', industry }),
      findUnique: jest.fn().mockResolvedValue({ industry }),
    },
    // Sin suscripción (o en la prueba) un negocio de Turnos es Centro: Orbi contesta (subscriptions/limites-turnos.ts).
    subscription: { findUnique: jest.fn().mockResolvedValue(o.sub ?? null) },
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Ana' }) },
    conversation: { findFirst: jest.fn().mockResolvedValue({ botEstado: 'DEFAULT', isArchived: false, botBorrador: null }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    message: {
      findFirst: jest.fn().mockImplementation((args: any) => (args?.where?.viaOrbi ? null : { id: MSG.messageId, sender: 'CUSTOMER', text: 'hola' })),
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([{ sender: 'CUSTOMER', text: '¿Tenés turno mañana para corte?' }]),
      create: jest.fn().mockResolvedValue({}),
    },
    $transaction: jest.fn().mockResolvedValue([]),
    ...turnos.prisma,
  };
  const llamadas: { tools: LlmToolDefinition[]; messages: LlmMessage[] }[] = [];
  const vueltas = [...(o.eventos ?? [[{ type: 'text', chunk: 'Sí, hay lugar.' }, { type: 'done' }]])];
  const llm: any = {
    streamChat: jest.fn().mockImplementation(async function* (p: { tools: LlmToolDefinition[]; messages: LlmMessage[] }) {
      llamadas.push({ tools: p.tools, messages: p.messages.map((m) => ({ ...m })) });
      for (const ev of vueltas.shift() ?? [{ type: 'text', chunk: 'ok' }, { type: 'done' }]) yield ev;
    }),
  };
  const whatsapp: any = { enviarTexto: jest.fn().mockResolvedValue('wamid'), enviarInteractivo: jest.fn().mockResolvedValue('wamid'), mostrarEscribiendo: jest.fn() };
  const config: any = { get: (k: string) => ({ WHATSAPP_BOT_ESPERA_MS: '0', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k] };
  const pedidos: any = { disponibilidad: jest.fn().mockResolvedValue({ ok: true }), preparar: jest.fn() };
  const svc = new WhatsappBotService(prisma, config, whatsapp, turnos.tienda as never, llm, pedidos, { dispatch: jest.fn() } as never, { delDia: turnos.delDia } as never);
  return { svc, llamadas, whatsapp, delDia: turnos.delDia, pedidos };
}

const CATALOGO = { publico: { catalogo: { activo: true, productos: [
  { id: 'p1', nombre: 'Pomada mate', precio: 12000, descripcion: 'Fijación fuerte.', categoria: 'Peinado', disponible: true },
  { id: 'p2', nombre: 'Aceite para barba', precio: 9500, disponible: false },
  { id: 'p3', nombre: '', precio: 100 }, { id: 'p4', nombre: 'Sin precio' }, 'roto',
] } } };

describe('los productos del catálogo online', () => {
  it('solo los que están a la vista y bien cargados; nada si está apagado o el rubro no lleva catálogo', () => {
    const pomada = { nombre: 'Pomada mate', precio: 12000, descripcion: 'Fijación fuerte.', categoria: 'Peinado' };
    expect(productosALaVista(CATALOGO, 'barberia')).toEqual([pomada]);
    expect(productosALaVista(CATALOGO, 'podologia')).toEqual([pomada]);
    expect(productosALaVista(CATALOGO, 'psico')).toEqual([]);
    expect(productosALaVista({ publico: { catalogo: { ...CATALOGO.publico.catalogo, activo: false } } }, 'barberia')).toEqual([]);
    for (const nada of [null, undefined, 'x', {}, { publico: null }, { publico: { catalogo: { activo: true, productos: 'x' } } }]) expect(productosALaVista(nada, 'barberia')).toEqual([]);
  });

  it('la herramienta y lo que sabe Orbi van solo si hay productos, también cuando agenda', () => {
    for (const agenda of [false, true]) {
      expect(herramientasDeTurnos(agenda).map((t) => t.name)).not.toContain('productos');
      expect(herramientasDeTurnos(agenda, true).map((t) => t.name)).toContain('productos');
      const con = promptDeTurnos({ negocio: 'N', slug: 'n', cliente: null, instrucciones: null, esPrimeraRespuesta: false, ahora: AHORA, agenda, conProductos: true });
      expect(con).toContain('herramienta productos');
      expect(con).toContain('No digas que ya está separado');
    }
  });

  it('un cliente pregunta por la pomada: Orbi la busca en el catálogo del negocio', async () => {
    const t = bot('turnos', { config: { datos: CATALOGO, business: { subrubros: ['barberia'] } }, eventos: [
      [{ type: 'tool_call', call: { id: 'p1', name: 'productos', arguments: {} } }, { type: 'done' }],
      [{ type: 'text', chunk: 'Sí, la pomada mate sale $12.000.' }, { type: 'done' }],
    ] });
    await t.svc.atender([MSG]);
    expect(t.llamadas[0].tools.map((x) => x.name)).toContain('productos');
    const vuelta = JSON.stringify(t.llamadas[1].messages);
    expect(vuelta).toContain('Pomada mate');
    expect(vuelta).not.toContain('Aceite para barba');
  });

  it('si el catálogo no se puede leer, Orbi contesta igual', async () => {
    const { h, prisma } = herramientas();
    prisma.reservaConfig.findUnique.mockRejectedValueOnce(new Error('sin base'));
    expect(await h.productos('b1')).toEqual([]);
  });
});

describe('el flujo común elige por el rubro', () => {
  it('un negocio de Turnos: sus herramientas, su prompt, sin pedidos aunque estén prendidos', async () => {
    const t = bot('turnos');
    await t.svc.atender([MSG]);
    expect(t.llamadas[0].tools.map((x) => x.name)).toEqual(HERRAMIENTAS_DE_TURNOS.map((x) => x.name));
    expect(t.llamadas[0].messages[0].content).toContain('https://norte.orbita.site/reserva');
    expect(t.whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv1', MSG.waId, 'Sí, hay lugar.');
  });

  it('las herramientas de Turnos se corren de verdad y su resultado vuelve al modelo', async () => {
    const t = bot('turnos', { eventos: [
      [{ type: 'tool_call', call: { id: 'h1', name: 'horarios_libres', arguments: { servicio_id: 's1', fecha: '2099-01-02' } } }, { type: 'done' }],
      [{ type: 'text', chunk: 'Tengo a las 9 o 9:30.' }, { type: 'done' }],
    ] });
    await t.svc.atender([MSG]);
    expect(t.delDia).toHaveBeenCalled();
    expect(JSON.stringify(t.llamadas[1].messages)).toContain('09:30');
    expect(t.whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv1', MSG.waId, 'Tengo a las 9 o 9:30.');
  });

  it('en Turnos, Orbi contesta con el Avanzado de Turnos (en cualquier tamaño; Centro lo trae), no con el paquete de la tienda', async () => {
    const equipo = bot('turnos', { sub: { origin: 'PAID', turnosPlan: 'equipo', turnosAvanzado: false } });
    await equipo.svc.atender([MSG]);
    expect(equipo.whatsapp.enviarTexto).not.toHaveBeenCalled();

    for (const sub of [{ origin: 'PAID', turnosPlan: 'independiente', turnosAvanzado: true }, { origin: 'PAID', turnosPlan: 'centro', turnosAvanzado: false }]) {
      const t = bot('turnos', { sub });
      await t.svc.atender([MSG]);
      expect(t.whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv1', MSG.waId, 'Sí, hay lugar.');
    }
  });

  it('un negocio de Turnos no saluda con el menú de la tienda aunque esté elegido', async () => {
    const t = bot('turnos', { modalidad: 'MENU_Y_CONVERSACION' });
    await t.svc.atender([MSG]);
    expect(t.whatsapp.enviarInteractivo).not.toHaveBeenCalled();
    expect(t.llamadas).toHaveLength(1);
  });

  it('una tienda sigue igual: sus herramientas de productos y pedidos', async () => {
    const t = bot('Indumentaria');
    await t.svc.atender([MSG]);
    const nombres = t.llamadas[0].tools.map((x) => x.name);
    expect(nombres).toContain('buscar_productos');
    expect(nombres).toContain('preparar_pedido');
    expect(nombres).not.toContain('horarios_libres');
  });
});
