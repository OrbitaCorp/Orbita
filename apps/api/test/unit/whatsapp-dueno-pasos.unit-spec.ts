import { BadRequestException } from '@nestjs/common';
import { WhatsappPrimerosPasosService } from '../../src/whatsapp/whatsapp-dueno-pasos.service';
import * as P from '../../src/whatsapp/whatsapp-dueno-pasos';
import { WhatsappAsistenteDelDuenoService } from '../../src/whatsapp/whatsapp-dueno-asistente';
import { WhatsappVentasService } from '../../src/marketing/whatsapp-ventas/whatsapp-ventas.service';
import { ID_DISENOS_VER } from '../../src/whatsapp/whatsapp-dueno-disenos';
import { AGENDAS_POR_PLAN, type PlanTurnos } from '../../src/subscriptions/planes-turnos';
import { RUBROS_TURNOS, genteDe, rubroTurnos, unidadesDe } from '../../src/onboarding/rubros-turnos';
import * as PT from '../../src/whatsapp/whatsapp-dueno-pasos-turnos';
import { rubrosPorPalabras } from '../../src/marketing/whatsapp-ventas/alta/rubros';

// Los primeros pasos de quien creó su tienda por WhatsApp, de a uno: el siguiente llega recién cuando el anterior está hecho.

const D = { businessId: 'biz-1', numeroId: 'n1', memberId: 'mem-1' };

function armar(o: { guia?: P.PrimerosPasos | null; cargados?: number; confirmado?: boolean; diseno?: string | null; modo?: 'FULL' | 'SHOWCASE'; industry?: string } = {}) {
  const t = {
    guia: (o.guia === undefined ? P.guiaNueva('productos', new Date(Date.now() - 1000)) : o.guia) as P.PrimerosPasos | null,
    cargados: o.cargados ?? 0, confirmado: o.confirmado ?? false, diseno: o.diseno ?? null, transfer: false,
    /** El último mensaje de Orbi en la charla. */
    ultimo: null as { opcionId: string | null; createdAt: Date } | null,
    dichos: [] as { t: string; botones?: string[]; opcionId?: string }[],
  };
  const prisma = {
    whatsappOwnerNumber: {
      findFirst: jest.fn(async () => ({ primerosPasos: t.guia })),
      updateMany: jest.fn(async ({ data }: { data: { primerosPasos: P.PrimerosPasos } }) => { t.guia = data.primerosPasos; return { count: 1 }; }),
    },
    whatsappOwnerMessage: { findFirst: jest.fn(async () => t.ultimo) },
    business: { findFirst: jest.fn(async () => ({ name: 'Rama', subdomain: 'rama', industry: o.industry ?? 'tienda', mode: o.modo ?? 'FULL', storefrontConfig: { homeTemplate: t.diseno } })) },
    product: { count: jest.fn(async () => t.cargados) },
    businessConfig: { findUnique: jest.fn(async () => ({ acceptsMercadopago: false, acceptsCash: false, acceptsTransfer: t.transfer, acceptsCard: false })) },
    member: { findFirst: jest.fn(async () => ({ email: 'maria@gmail.com', emailVerified: t.confirmado })) },
  };
  const negocios = { updateConfig: jest.fn(async (_id: string, d: { acceptsTransfer?: boolean }) => { t.transfer = !!d.acceptsTransfer; }) };
  const verificacion = {
    enviarCodigo: jest.fn(async () => { if (t.confirmado) throw new BadRequestException('Tu email ya está verificado.'); return { enviado: true, email: 'maria@gmail.com' }; }),
    confirmar: jest.fn(async (_m: string, c: string) => { if (c !== '123456') throw new BadRequestException('Código incorrecto. Te quedan 4 intentos.'); t.confirmado = true; return { emailVerified: true }; }),
  };
  const svc = new WhatsappPrimerosPasosService(prisma as never, negocios as never, verificacion as never);
  const anotar = (texto: string, opcionId?: string, botones?: string[]) => {
    t.dichos.push({ t: texto, ...(botones ? { botones } : {}), ...(opcionId ? { opcionId } : {}) });
    t.ultimo = { opcionId: opcionId ?? null, createdAt: new Date(Date.now() + 5) };
  };
  const h = {
    texto: async (x: string, id?: string) => anotar(x, id),
    botones: async (x: string, b: P.Boton[], id: string) => anotar(x, id, b.map((y) => y.id)),
  };
  const escribe = (texto: string, enMedio = false) => svc.escrito(D, texto, h, enMedio);
  const toca = (id: string) => svc.boton(D, id, h);
  const ultimo = () => t.dichos[t.dichos.length - 1];
  return { t, svc, h, prisma, negocios, verificacion, escribe, toca, ultimo };
}

describe('lo que se entiende de lo que escribe', () => {
  it('el código del email, y no un precio en una frase', () => {
    expect(P.codigoEscrito('123456')).toBe('123456');
    expect(P.codigoEscrito('es 123 456')).toBe('123456');
    expect(P.codigoEscrito('12345')).toBeNull();
    expect(P.codigoEscrito('1: 200, 2: 300')).toBeNull();
  });
  it('el pedido del código, y no el de un cupón', () => {
    for (const t of ['enviar código', 'Enviame el codigo', 'mandame otro código por favor', 'confirmar mi email']) expect(P.esPedidoDeCodigo(t)).toBe(true);
    for (const t of ['mandame el código de descuento', 'creá un código para mis clientes', 'código de barras', 'cambiar mi email']) expect(P.esPedidoDeCodigo(t)).toBe(false);
  });
  it('el alias, solo o en una frase, con el titular', () => {
    expect(P.aliasEscrito('maria.ventas.mp')).toEqual({ alias: 'maria.ventas.mp' });
    expect(P.aliasEscrito('mi alias es maria.ventas.mp, a nombre de María López.')).toEqual({ alias: 'maria.ventas.mp', titular: 'María López' });
    expect(P.aliasEscrito('mariaventas')).toEqual({ alias: 'mariaventas' });
    expect(P.aliasEscrito('0000003100012345678901')).toEqual({ cbu: true });
    expect(P.aliasEscrito('quiero cargar otro producto')).toBeNull();
  });
  it('seguir', () => {
    for (const t of ['seguir', 'Seguimos', 'dale seguimos', '¿Qué falta?', 'ya los cargué', 'listo']) expect(P.esSeguir(t)).toBe(true);
    for (const t of ['quiero ver mis pedidos', 'seguime en instagram con la tienda nueva', 'hola']) expect(P.esSeguir(t)).toBe(false);
  });
  it('los títulos de los botones entran en WhatsApp (20) y el texto también (1024)', () => {
    const a = { nombre: 'N'.repeat(60), portada: 'https://x.orbita.site', subdominio: 'x', turismo: false, modo: 'FULL' as const, cargados: 1, email: `${'e'.repeat(80)}@gmail.com`, emailConfirmado: false, conDiseno: false, conCobros: false };
    for (const turismo of [true, false]) for (const paso of P.PASOS) {
      const m = P.recordatorioDelPaso(paso, { ...a, turismo }, 'Buenas tardes.');
      expect(m.texto.length).toBeLessThanOrEqual(1024);
      expect(m.botones.length).toBeLessThanOrEqual(3);
      for (const b of m.botones) { expect(b.titulo.length).toBeLessThanOrEqual(20); expect(b.id).not.toMatch(/^ALTA_/); }
    }
  });
});

describe('de a un paso', () => {
  it('de punta a punta: productos, email, diseño y cobros', async () => {
    const t = armar();
    await t.toca(P.ID_PASO_POR_ACA);
    expect(t.ultimo().t).toContain('Tocá el clip o la cámara');
    t.t.cargados = 1;
    expect(await t.svc.trasCargar(D)).toContain('Van 1 de 3');
    expect(await t.svc.avanzar(D, t.h)).toBe(false); // todavía no llegó: no se le manda nada más
    t.t.cargados = 3;
    expect(await t.svc.trasCargar(D)).toBe('');
    await t.svc.avanzar(D, t.h);
    expect(t.ultimo()).toMatchObject({ botones: [P.ID_PASO_CODIGO, `${P.ID_PASO_SALTAR}email`] });
    expect(t.ultimo().t).toContain('maria@gmail.com');

    await t.toca(P.ID_PASO_CODIGO);
    expect(t.verificacion.enviarCodigo).toHaveBeenCalledWith('mem-1');
    expect(await t.escribe('111111')).toBe(true);
    expect(t.ultimo().t).toContain('Te quedan 4 intentos');
    expect(await t.escribe('123 456')).toBe(true);
    expect(t.t.confirmado).toBe(true);
    expect(t.ultimo().botones).toEqual([ID_DISENOS_VER, `${P.ID_PASO_SALTAR}diseno`]);

    expect(await t.svc.aceptaVerDisenos(D, 'dale')).toBe(true);
    t.t.diseno = 'mosaico';
    await t.svc.avanzar(D, t.h);
    expect(t.ultimo().botones).toEqual([P.ID_PASO_ALIAS, P.ID_PASO_MP, `${P.ID_PASO_SALTAR}cobros`]);

    await t.toca(P.ID_PASO_ALIAS);
    expect(await t.escribe('no sé cuál es')).toBe(true);
    expect(t.ultimo().t).toContain('app de tu banco');
    expect(await t.escribe('maria.ventas.mp a nombre de María López')).toBe(true);
    expect(t.negocios.updateConfig).not.toHaveBeenCalled(); // nada se guarda sin que lo confirme
    expect(await t.escribe('sí')).toBe(true);
    expect(t.negocios.updateConfig).toHaveBeenCalledWith('biz-1', { acceptsTransfer: true, acceptsCoordinateLater: false, transferAlias: 'maria.ventas.mp', transferHolder: 'María López' });
    expect(t.ultimo().t).toContain('¡Eso es todo!');
    expect(t.t.guia?.terminado).toBe(true);
    expect(await t.svc.avanzar(D, t.h, { forzar: true })).toBe(false);
  });

  it('lo que ya hizo desde el panel no se le pide', async () => {
    const t = armar({ cargados: 4, confirmado: true });
    expect(await t.escribe('ya los cargué')).toBe(true);
    expect(t.ultimo().botones).toContain(ID_DISENOS_VER);
  });

  it('saltear pasa al siguiente; «más tarde» en los productos espera, y «seguir» lo retoma', async () => {
    const t = armar();
    expect(await t.escribe('después')).toBe(true);
    expect(t.ultimo().t).toBe(P.MAS_TARDE);
    expect(await t.escribe('seguir')).toBe(true);
    expect(t.ultimo().botones).toContain(P.ID_PASO_POR_ACA);
    t.t.cargados = 3;
    await t.svc.avanzar(D, t.h);
    await t.toca(`${P.ID_PASO_SALTAR}email`);
    expect(t.ultimo().botones).toContain(ID_DISENOS_VER);
    expect(await t.svc.saltearDiseno(D, t.h)).toBe(true);
    await t.toca(P.ID_PASO_MP);
    expect(t.t.dichos.at(-2)?.t).toContain('https://rama.orbita.site/admin/ventas/configuracion?vista=pagos');
    expect(t.ultimo().t).toContain('¡Eso es todo!');
  });

  it('solo catálogo y turismo no tienen el paso de los cobros', async () => {
    for (const o of [{ modo: 'SHOWCASE' as const }, { industry: 'turismo' }]) {
      const t = armar({ ...o, cargados: 3, confirmado: true, diseno: 'x' });
      await t.svc.avanzar(D, t.h);
      expect(t.ultimo().t).toContain('¡Eso es todo!');
    }
  });

  it('con un producto a medio armar, un número de 6 cifras es del producto y no del código', async () => {
    const t = armar({ guia: { ...P.guiaNueva('email', new Date(Date.now() - 1000)), espera: 'codigo' } });
    t.t.ultimo = { opcionId: null, createdAt: new Date() };
    expect(await t.escribe('123456', true)).toBe(false);
    expect(t.verificacion.confirmar).not.toHaveBeenCalled();
  });

  it('si venían hablando de otra cosa, un «sí» no es de la guía', async () => {
    const t = armar();
    t.t.ultimo = { opcionId: 'dueno-ok:abc', createdAt: new Date() };
    expect(await t.escribe('sí')).toBe(false);
  });

  it('el código se puede pedir aunque no esté en la guía', async () => {
    const t = armar({ guia: null });
    expect(await t.escribe('enviar código')).toBe(true);
    expect(await t.escribe('123456')).toBe(true);
    expect(t.t.confirmado).toBe(true);
    expect(t.ultimo().t).toBe(P.EMAIL_CONFIRMADO);
  });

  it('quien no está en la guía sigue como siempre', async () => {
    const t = armar({ guia: null });
    expect(await t.svc.trasCargar(D)).toBeNull();
    expect(await t.svc.avanzar(D, t.h)).toBe(false);
    expect(await t.escribe('seguir')).toBe(false);
    expect(t.t.dichos).toEqual([]);
  });
});

describe('el recordatorio', () => {
  const HORA = 3_600_000;
  const DE_DIA = new Date('2026-12-24T15:00:00Z'); // 12 h en Argentina
  function conCron(o: { guia?: Partial<P.PrimerosPasos>; entradaHace?: number; ahora?: Date; equipo?: boolean; cargados?: number; confirmado?: boolean } = {}) {
    const ahora = o.ahora ?? DE_DIA;
    const g = armar({ cargados: o.cargados ?? 1, confirmado: o.confirmado, guia: { ...P.guiaNueva('productos', new Date(ahora.getTime() - 6 * HORA)), ...o.guia } });
    const numero = { id: 'n1', businessId: 'biz-1', waId: '5491100000000', createdBy: 'mem-1', lastInboundAt: new Date(ahora.getTime() - (o.entradaHace ?? 15) * HORA), lastReplyAt: null, primerosPasos: g.t.guia };
    const yaVan = new Set<string>();
    const prisma = {
      ...g.prisma,
      whatsappOwnerNumber: { ...g.prisma.whatsappOwnerNumber, findMany: jest.fn(async ({ where }: { where: { lastInboundAt: { gte: Date } } }) => (numero.lastInboundAt >= where.lastInboundAt.gte ? [{ ...numero, primerosPasos: g.t.guia }] : [])) },
      whatsappOwnerMessage: { ...g.prisma.whatsappOwnerMessage, create: jest.fn(async () => ({})) },
      cronRun: { createMany: jest.fn(async ({ data }: { data: { runKey: string }[] }) => { const nuevo = !yaVan.has(data[0].runKey); yaVan.add(data[0].runKey); return { count: nuevo ? 1 : 0 }; }) },
    };
    const whatsapp = { enviarInteractivoAlNumero: jest.fn().mockResolvedValue('wamid.1'), responderAlNumero: jest.fn().mockResolvedValue('wamid.2') };
    const asistente = new WhatsappAsistenteDelDuenoService(
      prisma as never, { get: () => undefined } as never, whatsapp as never, { registrarRespuesta: jest.fn() } as never, { tienePack: async () => true } as never, {} as never, {} as never,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, g.svc,
    );
    const ventas = Object.create(WhatsappVentasService.prototype) as WhatsappVentasService;
    Object.assign(ventas, { prisma, asistenteDelDueno: asistente, negocioId: async () => 'empresa', duenosPorEsteNumero: async () => true, estaEnManosDelEquipo: async () => !!o.equipo });
    return { ventas, whatsapp, ahora, g, numero };
  }

  it('al día siguiente le escribe una sola vez, por el número de Órbita y con lo que le falta', async () => {
    const t = conCron();
    expect(await t.ventas.seguirPrimerosPasos(t.ahora)).toEqual({ enviados: 1 });
    expect(await t.ventas.seguirPrimerosPasos(t.ahora)).toEqual({ enviados: 0 });
    const [canal, waId, m] = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0];
    expect([canal, waId]).toEqual(['empresa', '5491100000000']);
    expect(m.body.text).toContain('Buen día. ¿Seguimos con *Rama*?');
    expect(m.body.text).toContain('Ya tenés 1 producto. Con 2 más');
    expect(m.body.text).toContain('desde este mismo chat');
  });

  it('le dice qué hizo ya, mirando la tienda, y sigue con lo que falta', async () => {
    const t = conCron({ cargados: 5, confirmado: true });
    await t.ventas.seguirPrimerosPasos(t.ahora);
    const texto = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].body.text;
    expect(texto).toContain('Ya cargaste 5 productos y confirmaste tu email. ¡Muy bien!');
    expect(texto).toContain('Ahora elijamos cómo se ve tu tienda');
  });

  it('si contesta y vuelve a dejar de contestar, sigue al otro día; el mismo paso, hasta dos veces', async () => {
    const t = conCron();
    const DIA = 24 * HORA;
    let enviados = 0;
    for (let i = 0; i < 4; i++) {
      const ahora = new Date(t.ahora.getTime() + i * DIA);
      t.numero.lastInboundAt = new Date(ahora.getTime() - 15 * HORA);
      // La base guarda la hora de verdad; acá se la lleva a la del caso.
      if (t.g.t.guia?.avisadoAt) t.g.t.guia = { ...t.g.t.guia, avisadoAt: new Date(ahora.getTime() - DIA).toISOString() };
      enviados += (await t.ventas.seguirPrimerosPasos(ahora)).enviados;
    }
    expect(enviados).toBe(2);
    t.g.t.cargados = 3; // avanzó: el paso nuevo sí se le recuerda
    const ahora = new Date(t.ahora.getTime() + 5 * DIA);
    t.numero.lastInboundAt = new Date(ahora.getTime() - 15 * HORA);
    expect(await t.ventas.seguirPrimerosPasos(ahora)).toEqual({ enviados: 1 });
  });

  it('a quien escribió temprano, esa misma tarde: a la mañana siguiente ya no se le puede escribir', async () => {
    const tarde = new Date('2026-12-24T21:05:00Z'); // 18:05
    expect(await conCron({ ahora: tarde, entradaHace: 9 }).ventas.seguirPrimerosPasos(tarde)).toEqual({ enviados: 1 }); // 9:05
    expect(await conCron({ ahora: tarde, entradaHace: 6 }).ventas.seguirPrimerosPasos(tarde)).toEqual({ enviados: 0 }); // 12:05
  });

  it('no a la noche, ni el mismo día, ni pasadas las 23 h, ni si lo atiende el equipo, ni si ya terminó', async () => {
    for (const o of [{ ahora: new Date('2026-12-24T02:00:00Z') }, { entradaHace: 6 }, { entradaHace: 23.5 }, { equipo: true }, { guia: { terminado: true } }]) {
      const t = conCron(o);
      expect(await t.ventas.seguirPrimerosPasos(t.ahora)).toEqual({ enviados: 0 });
      expect(t.whatsapp.enviarInteractivoAlNumero).not.toHaveBeenCalled();
    }
  });

  it('con una hora elegida sale a esa hora, aunque sea temprano', async () => {
    const guia = { recordarAt: '2026-12-24T09:00:00.000Z' };
    const antes = conCron({ guia, ahora: new Date('2026-12-24T08:55:00Z') });
    expect(await antes.ventas.seguirPrimerosPasos(antes.ahora)).toEqual({ enviados: 0 });
    const justo = conCron({ guia, ahora: new Date('2026-12-24T09:00:00Z'), entradaHace: 11.6 });
    expect(await justo.ventas.seguirPrimerosPasos(justo.ahora)).toEqual({ enviados: 1 });
  });
});

describe('el rubro Artesanías', () => {
  it('se reconoce, sin confundirlo con Artística', () => {
    expect(rubrosPorPalabras('vendo artesanías')).toEqual(['artesanias']);
    expect(rubrosPorPalabras('soy artesano, hago macramé')).toEqual(['artesanias']);
    expect(rubrosPorPalabras('artesanías en piedra y cuadros')).toEqual(['artistica', 'artesanias']);
    expect(rubrosPorPalabras('materiales de arte')).toEqual(['artistica']);
  });
});

describe('los primeros pasos de Turnos', () => {
  function conTurnos(o: { plan?: PlanTurnos | null; sena?: number; rubro?: string } = {}) {
    const t = armar({ guia: P.guiaNueva('servicios', new Date(Date.now() - 1000)) });
    const rubro = rubroTurnos(o.rubro ?? 'barberia')!;
    const e = { agendas: 1, mp: false, publico: {} as Record<string, unknown> };
    Object.assign(t.prisma, {
      business: { findFirst: jest.fn(async () => ({ name: 'Lucho', subdomain: 'lucho', industry: 'turnos', subrubros: [rubro.key], mode: 'FULL', storefrontConfig: null })) },
      reservaConfig: { findUnique: jest.fn(async () => ({ senaPorcentaje: o.sena ?? 0, senaMonto: 0, senaOnline: e.mp, datos: { publico: e.publico } })) },
      reservaServicio: { findMany: jest.fn(async () => rubro.servicios.map((s) => ({ nombre: s.nombre, duracionMinutos: s.duracion, precio: s.precio }))) },
      reservaRecurso: { count: jest.fn(async () => e.agendas) },
      subscription: { findUnique: jest.fn(async () => ({ turnosPlan: o.plan === undefined ? 'equipo' : o.plan })) },
      mpCredentials: { findUnique: jest.fn(async () => ({ isActive: e.mp })) },
    });
    return { ...t, e };
  }

  it('de punta a punta: servicios, email, equipo, seña y página', async () => {
    const t = conTurnos({ sena: 20 });
    await t.svc.avanzar(D, t.h, { forzar: true });
    expect(t.ultimo().t).toContain('Estos son tus servicios');
    expect(t.ultimo().botones).toEqual([P.ID_PASO_SERVICIOS_OK, P.ID_PASO_PANEL, P.ID_PASO_LUEGO]);
    // Cambió uno con Orbi: sigue en los servicios hasta que diga que están.
    expect(await t.svc.avanzar(D, t.h)).toBe(false);
    await t.svc.trasCambio(D, t.h);
    expect(t.ultimo().botones).toEqual([P.ID_PASO_SERVICIOS_OK]);
    expect(await t.escribe('están bien')).toBe(true);
    expect(t.ultimo().botones).toEqual([P.ID_PASO_CODIGO, `${P.ID_PASO_SALTAR}email`]);
    await t.toca(P.ID_PASO_CODIGO);
    expect(await t.escribe('123456')).toBe(true);
    expect(t.ultimo().t).toContain('Sumá a los demás (hasta 5 en total)');
    expect(t.ultimo().t).toContain('/panel/turnos?vista=equipo');
    // Dice que ya está y no se ve: le dice qué falta.
    expect(await t.escribe('listo')).toBe(true);
    expect(t.ultimo().t).toContain('Todavía veo una sola agenda');
    t.e.agendas = 3;
    await t.toca(P.ID_PASO_YA_ESTA);
    expect(t.ultimo().t).toContain('/panel/turnos?vista=pagos');
    t.e.mp = true;
    await t.toca(P.ID_PASO_YA_ESTA);
    expect(t.ultimo().t).toContain('tab=apariencia');
    await t.toca(P.ID_PASO_YA_ESTA);
    expect(t.ultimo().t).toContain('¡Eso es todo!');
    expect(t.ultimo().t).toContain('ya recibe reservas');
    expect(t.t.guia?.terminado).toBe(true);
  });

  it('a quien atiende solo y sin seña no se le pide equipo ni Mercado Pago', async () => {
    const t = conTurnos({ plan: 'independiente' });
    await t.toca(P.ID_PASO_SERVICIOS_OK);
    await t.toca(`${P.ID_PASO_SALTAR}email`);
    expect(t.ultimo().t).toContain('tab=apariencia');
    await t.toca(`${P.ID_PASO_SALTAR}pagina`);
    expect(t.ultimo().t).toContain('¡Eso es todo!');
  });

  it('«no» en los servicios pregunta qué cambia; «más tarde» espera; un cambio lo atiende Orbi', async () => {
    const t = conTurnos();
    await t.svc.avanzar(D, t.h, { forzar: true });
    expect(await t.escribe('no')).toBe(true);
    expect(t.ultimo().t).toBe(PT.QUE_SERVICIO_CAMBIA);
    expect(await t.escribe('el corte sale 15000')).toBe(false);
    expect(await t.escribe('más tarde')).toBe(true);
    expect(t.ultimo().t).toBe(P.MAS_TARDE);
    expect(t.t.guia?.paso).toBe('servicios');
    await t.toca(P.ID_PASO_PANEL);
    expect(t.ultimo().t).toContain('/panel/turnos?vista=servicios');
    expect(await t.escribe('listo')).toBe(true);
    expect(t.ultimo().t).toContain('confirmemos tu email');
  });

  it('en los 23 rubros: con sus palabras, y entra en WhatsApp', () => {
    for (const rubro of RUBROS_TURNOS) for (const plan of ['equipo', 'centro'] as const) {
      const turnos: PT.AvanceDeTurnos = {
        nombre: 'N'.repeat(60), portada: 'https://x.orbita.site', subdominio: 'x', rubro, plan, agendas: 1, email: `${'e'.repeat(60)}@gmail.com`, emailConfirmado: false, conSena: true, cobraOnline: false, conPagina: false,
        servicios: Array.from({ length: 30 }, () => ({ nombre: 'S'.repeat(120), duracion: 60, precio: 100_000 })),
      };
      const a = { nombre: turnos.nombre, portada: turnos.portada, subdominio: 'x', turismo: false, modo: 'FULL' as const, cargados: 0, email: turnos.email, emailConfirmado: false, conDiseno: false, conCobros: false, turnos };
      for (const paso of PT.PASOS_DE_TURNOS) {
        const m = P.recordatorioDelPaso(paso, a, 'Buenas tardes.');
        expect(m.texto.length).toBeLessThanOrEqual(1024);
        expect(m.texto).not.toMatch(/tienda|producto|undefined/i);
        expect(m.botones.length).toBeLessThanOrEqual(3);
        for (const b of m.botones) expect(b.titulo.length).toBeLessThanOrEqual(20);
      }
      const equipo = P.mensajeDelPaso('equipo', a).texto;
      expect(equipo).toContain(rubro.modo === 'recurso' ? unidadesDe(rubro)[1] : `cada ${unidadesDe(rubro)[0]}`);
      expect(equipo).toContain(String(AGENDAS_POR_PLAN[plan]));
      expect(equipo).toContain(rubro.modo === 'recurso' ? 'vista=espacios' : 'vista=equipo');
      expect(P.todoListo(a)).toContain(`a tus ${genteDe(rubro)}`);
    }
  });

  it('un botón de la guía lo atiende el asistente también en Turnos', async () => {
    const pasos = { boton: jest.fn(), escrito: jest.fn().mockResolvedValue(true) };
    const asistente = Object.create(WhatsappAsistenteDelDuenoService.prototype) as Record<string, unknown> & { atenderTurnos: (c: unknown, e: unknown[]) => Promise<void> };
    Object.assign(asistente, { pasos, enLaGuia: () => D, hablarle: () => ({}) });
    await asistente.atenderTurnos({}, [{ opcionId: P.ID_PASO_SERVICIOS_OK, texto: 'Están bien' }]);
    expect(pasos.boton).toHaveBeenCalledWith(D, P.ID_PASO_SERVICIOS_OK, {});
  });
});
