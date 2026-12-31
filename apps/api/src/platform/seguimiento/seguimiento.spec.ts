import { etapaDe, ETAPAS, type DatosSeguimiento } from './etapas';
import { ETAPAS_EN_EL_PANEL, nombreDePila } from './plantillas';
import { SeguimientoService } from './seguimiento.service';
import { normalizarWhatsapp } from '../../mail/correo-directo';
import {
  MENSAJES_SEGUIMIENTO, NOMBRES_SEGUIMIENTO, idDelSeguimiento, leerBotonDelSeguimiento, mensajeSeguimiento, plantillaSeguimiento, respuestaDelSeguimiento, ACCIONES_SEGUIMIENTO,
} from '../../whatsapp/plantillas-seguimiento';

const AHORA = new Date('2026-11-08T12:00:00Z');
const dias = (n: number) => new Date(AHORA.getTime() - n * 24 * 60 * 60 * 1000);
const enDias = (n: number) => new Date(AHORA.getTime() + n * 24 * 60 * 60 * 1000);

const base = (o: Partial<DatosSeguimiento> = {}): DatosSeguimiento => ({
  creadoEl: dias(30),
  publicada: true,
  pausada: false,
  dadaDeBaja: false,
  productos: 10,
  pedidos: 3,
  ultimoAccesoDueno: dias(1),
  suscripcion: null,
  ...o,
});

describe('etapaDe', () => {
  it('armado: bienvenida, sin productos y sin publicar', () => {
    expect(etapaDe(base({ creadoEl: dias(1), productos: 0, publicada: false }), AHORA)).toBe('bienvenida');
    expect(etapaDe(base({ creadoEl: dias(4), productos: 0, publicada: false }), AHORA)).toBe('sin_productos');
    expect(etapaDe(base({ publicada: false }), AHORA)).toBe('sin_publicar');
  });

  it('publicada: sin ventas, vendiendo y se enfrió', () => {
    expect(etapaDe(base({ pedidos: 0 }), AHORA)).toBe('sin_ventas');
    expect(etapaDe(base(), AHORA)).toBe('vendiendo');
    expect(etapaDe(base({ ultimoAccesoDueno: dias(20) }), AHORA)).toBe('se_enfrio');
    // Nunca entró: cuenta desde que se creó.
    expect(etapaDe(base({ ultimoAccesoDueno: null, creadoEl: dias(20) }), AHORA)).toBe('se_enfrio');
  });

  it('lo que corta la tienda gana sobre el armado', () => {
    expect(etapaDe(base({ dadaDeBaja: true, productos: 0 }), AHORA)).toBe('baja');
    expect(etapaDe(base({ suscripcion: { status: 'PAST_DUE', currentPeriodEnd: enDias(2), renuevaSolo: true } }), AHORA)).toBe('pago_pendiente');
    expect(etapaDe(base({ pausada: true }), AHORA)).toBe('pausada');
  });

  it('probando: una semana usándola sin haber pagado nunca, venda o no', () => {
    const susc = (o: object = {}) => ({ status: 'ACTIVE' as const, currentPeriodEnd: enDias(12), renuevaSolo: false, nuncaPago: true, ...o });
    const de = (o: Partial<DatosSeguimiento>, s: object = {}) => etapaDe(base({ creadoEl: dias(13), suscripcion: susc(s), ...o }), AHORA);
    expect(de({})).toBe('probando');
    expect(de({ pedidos: 0 })).toBe('probando');
    // Recién publicada: primero las ideas para que lleguen clientes.
    expect(de({ pedidos: 0, creadoEl: dias(5) })).toBe('sin_ventas');
    // Ya pagó, se le cobra solo o tiene una cortesía larga: no está decidiendo.
    expect(de({}, { nuncaPago: false })).toBe('vendiendo');
    expect(de({}, { renuevaSolo: true })).toBe('vendiendo');
    expect(de({}, { currentPeriodEnd: enDias(300) })).toBe('vendiendo');
    // Lo más urgente sigue ganando.
    expect(de({}, { currentPeriodEnd: enDias(3) })).toBe('por_vencer');
    expect(de({ publicada: false })).toBe('sin_publicar');
    expect(de({ ultimoAccesoDueno: dias(20), creadoEl: dias(24) })).toBe('se_enfrio');
  });

  it('por vencer solo si no se renueva solo', () => {
    expect(etapaDe(base({ suscripcion: { status: 'ACTIVE', currentPeriodEnd: enDias(3), renuevaSolo: false } }), AHORA)).toBe('por_vencer');
    expect(etapaDe(base({ suscripcion: { status: 'ACTIVE', currentPeriodEnd: enDias(3), renuevaSolo: true } }), AHORA)).toBe('vendiendo');
    expect(etapaDe(base({ suscripcion: { status: 'ACTIVE', currentPeriodEnd: enDias(20), renuevaSolo: false } }), AHORA)).toBe('vendiendo');
  });
});

const DATOS = {
  businessId: 'b1', nombre: 'Ana', negocio: 'Kiosco Sol', direccion: 'https://sol.orbita.site', vence: '12 de noviembre', link: 'https://www.orbita.site/activar/tok.firma', esTienda: true, conOrbi: true,
};
const payloads = (m: ReturnType<typeof mensajeSeguimiento>) =>
  m.componentes.flatMap((c) => c.parameters as { payload?: string }[]).flatMap((p) => (p.payload ? [p.payload] : []));

describe('mensajes de seguimiento', () => {
  it('hay uno por etapa, cada uno con su plantilla y sin variables sueltas', () => {
    expect(new Set(NOMBRES_SEGUIMIENTO).size).toBe(ETAPAS.length);
    for (const e of ETAPAS) {
      expect(ETAPAS_EN_EL_PANEL[e].nombre).toBeTruthy();
      const { texto } = mensajeSeguimiento(e, DATOS);
      expect(texto).toContain('Ana');
      expect(texto).toContain('Kiosco Sol');
      expect(texto).not.toMatch(/\{|undefined/);
    }
  });

  it('cumplen lo que pide Meta: ni arrancan ni terminan con una variable, y los botones entran', () => {
    for (const e of ETAPAS) {
      const [cuerpo, botones] = plantillaSeguimiento(e, 'https://www.orbita.site').components as unknown as [{ text: string; example: { body_text: string[][] } }, { buttons: { type: string; text: string }[] }];
      expect(cuerpo.text).not.toMatch(/^\{\{|\}\}\W*$/);
      expect(cuerpo.text.length).toBeLessThanOrEqual(1024);
      expect(cuerpo.example.body_text[0]).toHaveLength(new Set(cuerpo.text.match(/\{\{\d\}\}/g)).size);
      expect(botones.buttons.length).toBeGreaterThan(0);
      for (const b of botones.buttons) expect(b.text.length).toBeLessThanOrEqual(25);
      expect(new Set(botones.buttons.map((b) => b.text)).size).toBe(botones.buttons.length);
    }
  });

  it('las de pagar llevan el link en el primer botón y las respuestas después', () => {
    const m = mensajeSeguimiento('pago_pendiente', DATOS);
    expect(m.componentes[1]).toEqual({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'tok.firma' }] });
    expect(m.componentes[2]).toMatchObject({ sub_type: 'quick_reply', index: '1' });
    expect(m.botones[0].texto).toBe('Pagar ahora');
  });

  it('cada botón vuelve con lo que hay que hacer y de qué negocio es', () => {
    for (const e of ETAPAS) {
      for (const [i, p] of payloads(mensajeSeguimiento(e, DATOS)).entries()) {
        expect(leerBotonDelSeguimiento(p)).toEqual({ accion: MENSAJES_SEGUIMIENTO[e].botones[i][1], businessId: 'b1' });
      }
    }
    expect(leerBotonDelSeguimiento('seguimiento:borrar:b1')).toBeNull();
    expect(leerBotonDelSeguimiento('seguimiento:persona')).toBeNull();
    expect(leerBotonDelSeguimiento('dueno-pedido:ok:o1')).toBeNull();
    expect(leerBotonDelSeguimiento(undefined)).toBeNull();
    // La plantilla anterior pedía una persona: ahora también lo analiza Orbi.
    expect(leerBotonDelSeguimiento('seguimiento:persona:b1', 'Miren mi página')).toEqual({ accion: 'analizar', businessId: 'b1' });
    expect(leerBotonDelSeguimiento('seguimiento:persona:b1', 'Necesito ayuda')).toEqual({ accion: 'ayuda', businessId: 'b1' });
    expect(leerBotonDelSeguimiento('seguimiento:contame:b1', 'Tengo una idea')).toEqual({ accion: 'mejora', businessId: 'b1' });
  });

  it('solo promete cargar por el chat a quien puede: si no, el link del panel', () => {
    const empezar = (o: Partial<typeof DATOS>) => leerBotonDelSeguimiento(payloads(mensajeSeguimiento('sin_productos', { ...DATOS, ...o }))[0])!.accion;
    expect(empezar({})).toBe('cargar');
    expect(empezar({ conOrbi: false })).toBe('panel');
    expect(empezar({ esTienda: false })).toBe('entrar');
    // «Publicar tienda» y «Reactivar tienda» son botones del panel de una tienda.
    for (const e of ['sin_publicar', 'pausada'] as const) {
      expect(leerBotonDelSeguimiento(payloads(mensajeSeguimiento(e, { ...DATOS, esTienda: false }))[0])!.accion).toBe('entrar');
    }
  });

  it('todas las acciones contestan algo', () => {
    for (const a of ACCIONES_SEGUIMIENTO) expect(respuestaDelSeguimiento(a, 'sol')).not.toMatch(/undefined/);
    expect(respuestaDelSeguimiento('publicar', 'sol')).toContain('sol.');
    // A Traslados no se le habla de productos.
    for (const a of ACCIONES_SEGUIMIENTO) expect(respuestaDelSeguimiento(a, 'sol', true)).not.toMatch(/producto/);
    expect(idDelSeguimiento('bien', 'b1')).toBe('seguimiento:bien:b1');
  });

  it('nombre de pila', () => {
    expect(nombreDePila('  Ana María Pérez ')).toBe('Ana');
    expect(nombreDePila(null)).toBe('');
  });
});

it('normaliza un WhatsApp a dígitos con código de país', () => {
  expect(normalizarWhatsapp('+54 9 3757 12-3456')).toBe('5493757123456');
  expect(normalizarWhatsapp('3757')).toBeNull();
  expect(normalizarWhatsapp(null)).toBeNull();
});

describe('SeguimientoService', () => {
  const ahora = Date.now();
  const en = (n: number) => new Date(ahora + n * 24 * 60 * 60 * 1000);
  const NEGOCIO = {
    id: 'b1', name: 'Kiosco Sol', subdomain: 'sol', customDomains: [], createdAt: en(-30), isActive: true, isPaused: false, cancelledAt: null,
    subscription: null as unknown, members: [{ name: 'Ana Paz', email: 'ana@example.com', lastAccessAt: en(0) }],
    businessConfig: { whatsapp: '+54 9 3757 11-1111' }, reservasConfig: [] as unknown, industry: 'Almacén', contactTapsDaily: [], addons: [{ id: 'a1' }],
    _count: { products: 3, orders: 0, reservasRecursos: 0, reservas: 0 },
  };
  type Opciones = { negocio?: object; estado?: string | null; atiende?: boolean; pago?: object | null; logs?: object[]; correos?: object[]; estados?: object[]; duenos?: object[] };
  function armar(o: Opciones = {}) {
    const prisma = {
      business: { findMany: jest.fn().mockResolvedValue([{ ...NEGOCIO, ...o.negocio }]) },
      altaWhatsapp: { findMany: jest.fn().mockResolvedValue([]) },
      whatsappOwnerNumber: { findMany: jest.fn().mockResolvedValue(o.duenos ?? []) },
      whatsappConnection: { findMany: jest.fn().mockResolvedValue([]) },
      platformAdminLog: { findMany: jest.fn().mockResolvedValue(o.logs ?? []), create: jest.fn().mockResolvedValue({}) },
      platformOutboundMail: { findMany: jest.fn().mockResolvedValue(o.correos ?? []) },
      whatsappPlantillaEnviada: { findMany: jest.fn().mockResolvedValue(o.estados ?? []) },
    };
    const whatsapp = {
      estadoPlantilla: jest.fn().mockResolvedValue(o.estado === null ? null : { estado: o.estado ?? 'APPROVED' }),
      asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING' }),
      enviarPlantilla: jest.fn().mockResolvedValue('wamid.1'),
    };
    const pago = o.pago === undefined ? { alDia: false, pausada: false, vence: en(-2), link: 'https://www.orbita.site/activar/tok.firma' } : o.pago;
    const suscripciones = { comoPagar: jest.fn().mockResolvedValue(pago) };
    const ventas = { negocioId: jest.fn().mockResolvedValue('empresa'), duenosPorEsteNumero: jest.fn().mockResolvedValue(o.atiende ?? true) };
    return { svc: new SeguimientoService(prisma as never, whatsapp as never, suscripciones as never, ventas as never), prisma, whatsapp };
  }
  const dto = { businessId: 'b1', etapa: 'sin_ventas' as const };
  const log = (etapa: string, cuando: Date) => ({ targetId: 'b1', details: { etapa, externalId: 'wamid.0' }, createdAt: cuando });

  it('manda desde el número de Órbita al celular del dueño, y queda anotado sin datos personales', async () => {
    const { svc, prisma, whatsapp } = armar({ duenos: [{ businessId: 'b1', waId: '5493757222222' }] });
    await expect(svc.enviar('admin', dto)).resolves.toEqual({ ok: true, numero: '5493757222222' });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('empresa', '5493757222222', MENSAJES_SEGUIMIENTO.sin_ventas.plantilla, expect.any(Array));
    expect(prisma.platformAdminLog.create.mock.calls[0][0].data).toEqual({
      adminId: 'admin', action: 'enviar_seguimiento', targetType: 'business', targetId: 'b1', details: { etapa: 'sin_ventas', externalId: 'wamid.1' },
    });
  });

  it('sin número propio usa el de atención de la tienda', async () => {
    expect((await armar().svc.mensaje(dto)).numero).toBe('5493757111111');
  });

  it.each<[string, Opciones, RegExp]>([
    ['Meta la está revisando', { estado: 'PENDING' }, /revisando/],
    ['todavía no se pidió', { estado: null }, /revisando/],
    ['Meta la rechazó', { estado: 'REJECTED' }, /rechazó/],
    ['el número no atiende a los dueños', { atiende: false }, /no está atendiendo/],
    ['no hay a dónde escribirle', { negocio: { businessConfig: null } }, /no tiene cargado un WhatsApp/],
  ])('no manda si %s', async (_, o, motivo) => {
    const { svc, whatsapp } = armar(o);
    expect((await svc.mensaje(dto)).impedimento).toMatch(motivo);
    await expect(svc.enviar('admin', dto)).rejects.toThrow(motivo);
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('no le cobra a quien no debe', async () => {
    const pagar = (etapa: 'pago_pendiente' | 'por_vencer', pago: object | null, negocio: object = {}) =>
      armar({ pago: pago && { link: 'https://x/activar/t', alDia: false, pausada: false, vence: en(-1), ...pago }, negocio }).svc.mensaje({ businessId: 'b1', etapa }).then((m) => m.impedimento);
    expect(await pagar('pago_pendiente', {})).toBeNull();
    expect(await pagar('pago_pendiente', { alDia: true, vence: en(9) })).toMatch(/al día/);
    expect(await pagar('pago_pendiente', { pausada: true, vence: en(9) })).toMatch(/suspendido desde el superadmin/);
    expect(await pagar('pago_pendiente', { pausada: true })).toBeNull();
    expect(await pagar('pago_pendiente', null)).toMatch(/no tiene una suscripción/);
    // Paga a mano y se le vence en 3 días: está al día y el aviso corresponde.
    expect(await pagar('por_vencer', { alDia: true, vence: en(3) })).toBeNull();
    expect(await pagar('por_vencer', { alDia: true, vence: en(3) }, { subscription: { status: 'ACTIVE', currentPeriodEnd: en(3), mpPreapprovalId: 'mp', _count: { payments: 1 } } })).toMatch(/débito automático/);
    expect(await pagar('por_vencer', {})).toMatch(/ya venció/);
  });

  it('el mismo mensaje no sale dos veces en el día, salvo que no le haya llegado', async () => {
    const recien = [log('sin_ventas', new Date(ahora - 60_000))];
    await expect(armar({ logs: recien }).svc.enviar('admin', dto)).rejects.toThrow(/24 horas/);
    await expect(armar({ logs: recien, estados: [{ externalId: 'wamid.0', estado: 'failed' }] }).svc.enviar('admin', dto)).resolves.toMatchObject({ ok: true });
    await expect(armar({ logs: [log('bienvenida', new Date())] }).svc.enviar('admin', dto)).resolves.toMatchObject({ ok: true });
  });

  it('la lista: quién está pendiente, cómo le fue al último, y los correos de antes siguen contando', async () => {
    const fila = async (o: Opciones) => (await armar(o).svc.listar())[0];
    expect(await fila({})).toMatchObject({ etapa: 'sin_ventas', pendiente: true, ultimoSeguimiento: null, whatsapp: '5493757111111', cargados: 3 });
    expect(await fila({ logs: [log('sin_ventas', en(-3))], estados: [{ externalId: 'wamid.0', estado: 'read' }] })).toMatchObject({ pendiente: false, ultimoSeguimiento: { canal: 'whatsapp', estado: 'read', cantidad: 1 } });
    expect(await fila({ logs: [log('sin_ventas', en(-3))], estados: [{ externalId: 'wamid.0', estado: 'failed' }] })).toMatchObject({ pendiente: true });
    expect(await fila({ correos: [{ businessId: 'b1', followUpStage: 'sin_ventas', createdAt: en(-3) }] })).toMatchObject({ pendiente: false, ultimoSeguimiento: { canal: 'correo' } });
    // Sin WhatsApp no hay a quién escribirle: no cuenta como pendiente.
    expect(await fila({ negocio: { businessConfig: null } })).toMatchObject({ pendiente: false, whatsapp: null });
  });

  it('muestra qué contestó el dueño, y cuenta los pagos para saber si está probando', async () => {
    const { svc, prisma } = armar({
      negocio: { subscription: { status: 'ACTIVE', currentPeriodEnd: en(10), mpPreapprovalId: null, _count: { payments: 0 } } },
      logs: [{ targetId: 'b1', details: { etapa: 'probando', externalId: 'wamid.0', respuesta: 'Todavía no sé' }, createdAt: en(-1) }],
    });
    expect((await svc.listar())[0]).toMatchObject({ etapa: 'probando', pendiente: false, ultimoSeguimiento: { respuesta: 'Todavía no sé' } });
    // Un pago rechazado no es un pago.
    expect(prisma.business.findMany.mock.calls[0][0].select.subscription.select._count).toEqual({ select: { payments: { where: { status: 'APPROVED' } } } });
  });

  it('un negocio que no es tienda se mide con sus agendas y reservas', async () => {
    const [f] = await armar({ negocio: { reservasConfig: [{ modulo: 'ALQUILERES' }], _count: { products: 0, orders: 0, reservasRecursos: 2, reservas: 5 } } }).svc.listar();
    expect(f).toMatchObject({ modulo: 'ALQUILERES', cargados: 2, pedidos: 5, etapa: 'vendiendo' });
  });

  it('Traslados se mide con sus destinos y las consultas que le entran', async () => {
    const [f] = await armar({ negocio: { industry: 'turismo', contactTapsDaily: [{ taps: 2 }, { taps: 1 }] } }).svc.listar();
    expect(f).toMatchObject({ esTraslados: true, cargados: 3, pedidos: 3, etapa: 'vendiendo' });
  });

  it('le pide a Meta las que faltan, una vez; si una falla, las otras salen igual y esa se reintenta', async () => {
    const { svc, whatsapp } = armar({ estado: null });
    whatsapp.asegurarPlantilla.mockRejectedValueOnce(new Error('Meta no contesta'));
    await expect(svc.prepararPlantillas()).rejects.toThrow('Meta no contesta');
    expect(whatsapp.asegurarPlantilla).toHaveBeenCalledTimes(ETAPAS.length);
    await expect(svc.prepararPlantillas()).resolves.toBe(ETAPAS.length);
    await expect(svc.prepararPlantillas()).resolves.toBe(0);
  });
});
