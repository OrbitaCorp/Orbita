import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';

// Prueba gratis del alta por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md): la tienda se crea sin cobrar, como una
// cortesía marcada `esPrueba`, con Avanzado durante la prueba y Base al activar (D2). El lugar de la campaña se ocupa
// recién al pagar (D1): estos tests fijan que crear no gasta un lugar y que pagar sí, al precio congelado.

const LISTA_BASE = 16500;

const campania = (extra: Record<string, unknown> = {}) => ({
  id: 'camp-1', name: 'Primeros 30', code: null, isActive: true, priceBase: 10000, priceAdvanced: 13000, months: 3,
  maxSlots: 30, usedSlots: 4, showCounter: true, startsAt: null, endsAt: null, createdAt: new Date('2026-10-01'), ...extra,
});

function armar() {
  const prisma: any = {
    priceCampaign: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
    },
    platformDiscountCode: { findUnique: jest.fn().mockResolvedValue(null) },
    subscription: {
      findUnique: jest.fn(),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscriptionActivationDiscount: {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn(),
      create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'd1', ...data })),
      update: jest.fn().mockImplementation(({ where, data }: any) => Promise.resolve({ id: where.id, ...data })),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    subscriptionPlanCheckout: {
      create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'chk-1', ...data })),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    member: { findFirst: jest.fn().mockResolvedValue({ email: 'lu@x.com' }) },
    business: { findUnique: jest.fn().mockResolvedValue({ name: 'Ropa Lucía', subdomain: 'ropalucia' }) },
    subscriptionLifecycleNotice: { create: jest.fn().mockResolvedValue({}) },
  };
  const cfg: any = { get: jest.fn((k: string) => ({ MP_ACCESS_TOKEN: 'tok', FRONTEND_URL: 'https://orbita.site', JWT_SECRET: 'x'.repeat(40) } as Record<string, string>)[k]) };
  const onboarding: any = {
    registerBusiness: jest.fn().mockResolvedValue({ business: { id: 'b1', subdomain: 'auto' }, member: { id: 'm1' }, branch: { id: 'br1' } }),
    updateDraft: jest.fn().mockResolvedValue({ subdomain: 'ropalucia' }),
  };
  const businesses: any = { updateConfig: jest.fn().mockResolvedValue({}), publish: jest.fn().mockResolvedValue({}) };
  const mail: any = { sendCustomEmail: jest.fn(), sendSubscriptionEndingSoon: jest.fn().mockResolvedValue(undefined), sendSubscriptionSuspended: jest.fn().mockResolvedValue(undefined) };
  const service = new SubscriptionsService(prisma, cfg, onboarding, businesses, {} as any, {} as any, mail);
  const preference = { create: jest.fn().mockResolvedValue({ id: 'PREF-1', init_point: 'https://mp/debito' }) };
  const preapproval = { get: jest.fn(), update: jest.fn().mockResolvedValue({}), create: jest.fn() };
  const preapprovalPlan = { create: jest.fn().mockResolvedValue({ id: 'PLAN-1', init_point: 'https://mp/debito' }), update: jest.fn().mockResolvedValue({}) };
  const payment = { search: jest.fn().mockResolvedValue({ results: [] }) };
  (service as any)._preference = preference;
  (service as any)._preapproval = preapproval;
  (service as any)._preapprovalPlan = preapprovalPlan;
  (service as any)._payment = payment;
  const addon = jest.spyOn(service as any, 'syncAddonAvanzado').mockResolvedValue(undefined);
  jest.spyOn(service as any, 'notificarReactivacion').mockResolvedValue(undefined);
  return { service, prisma, onboarding, businesses, preference, preapproval, preapprovalPlan, payment, addon, mail };
}

const datos = (extra: Record<string, unknown> = {}) => ({
  ownerName: 'Lucía', email: 'lu@x.com', businessName: 'Ropa Lucía', subdominio: 'ropalucia', subrubros: ['indumentaria'],
  modo: 'FULL' as const, whatsapp: '5493757123456', dias: 25, ...extra,
});

/** Una prueba en sus últimos días (cuando ya se puede activar el plan). */
const prueba = (extra: Record<string, unknown> = {}) => ({
  id: 'sub1', businessId: 'b1', origin: 'COMP', esPrueba: true, status: 'ACTIVE', plan: 'mensualAvanzado', nextPlan: 'mensual',
  planActive: true, mpPreapprovalId: null, campaignId: null, frozenAmount: null, frozenChargesLeft: null,
  currentPeriodEnd: new Date(Date.now() + 86_400_000), ...extra,
});

describe('el alta del punto de venta', () => {
  const pedir = (extra: Record<string, unknown>) => {
    const { service, onboarding, prisma } = armar();
    prisma.altaModulo = { findMany: jest.fn().mockResolvedValue([{ modulo: 'pos', activo: true }]) };
    onboarding.checkEmail = jest.fn().mockResolvedValue({ available: false });
    jest.spyOn((service as any), 'verificarPruebaDelRubro').mockResolvedValue(undefined);
    return service.startCheckoutPending({ account: { email: 'lu@x.com' }, wizard: { rubro: 'pos', subrubros: ['kiosco'] }, prueba: true, ...extra } as never);
  };
  it('solo con los días gratis: todavía no tiene precio propio', async () => {
    await expect(pedir({ prueba: undefined })).rejects.toThrow('empieza con los días gratis');
  });
  it('con un subrubro válido por lo menos', async () => {
    for (const subrubros of [undefined, [], ['indumentaria']]) await expect(pedir({ wizard: { rubro: 'pos', subrubros } })).rejects.toThrow('Elegí qué vende tu negocio');
    // Con todo bien pasa de ahí y sigue con el email.
    await expect(pedir({})).rejects.not.toThrow(/días gratis|Elegí qué vende/);
  });
});

describe('crear la tienda de prueba', () => {
  it('una de Traslados guarda la ciudad y los vehículos donde los guarda la web; si eso falla, el negocio se crea igual', async () => {
    const vehiculos = [{ nombre: 'Toyota Corolla', pasajeros: 4, valijas: 0, aire: true }];
    for (const falla of [false, true]) {
      const a = armar();
      const update = falla ? jest.fn().mockRejectedValue(new Error('x')) : jest.fn().mockResolvedValue({});
      a.onboarding.sembrarTraslados = falla ? jest.fn().mockRejectedValue(new Error('x')) : jest.fn().mockResolvedValue({ creado: true });
      (a.service as any).branchesService = { update };
      const r = await a.service.crearNegocioDePrueba(datos({ rubro: 'turismo', subrubros: [], traslados: { ciudad: 'Posadas', vehiculos } }));
      expect(r.businessId).toBe('b1');
      expect(update).toHaveBeenCalledWith('b1', 'br1', { address: 'Posadas' });
      expect(a.onboarding.sembrarTraslados).toHaveBeenCalledWith('b1', { destinos: [], vehiculos });
    }
  });

  it('una de Traslados nace ya con su rubro, así la bienvenida habla de una página; las demás, sin él', async () => {
    const a = armar();
    await a.service.crearNegocioDePrueba(datos({ rubro: 'turismo', subrubros: [] }));
    expect(a.onboarding.registerBusiness.mock.calls[0][3]).toBe('turismo');
    const b = armar();
    await b.service.crearNegocioDePrueba(datos());
    expect(b.onboarding.registerBusiness.mock.calls[0]).toHaveLength(2);
  });

  it('queda publicada con una cortesía de prueba: Avanzado hasta que vence y Base al activar', async () => {
    const { service, prisma, onboarding, businesses, addon } = armar();
    const antes = Date.now();
    const r = await service.crearNegocioDePrueba(datos());

    expect(r).toMatchObject({ businessId: 'b1', memberId: 'm1', subdomain: 'ropalucia' });
    const dias = (r.vence.getTime() - antes) / 86_400_000;
    expect(dias).toBeGreaterThan(24.99);
    expect(dias).toBeLessThan(25.01);
    // Nadie conoce la contraseña: es un hash de algo al azar.
    expect(onboarding.registerBusiness.mock.calls[0][1]).toMatch(/^\$argon2id\$/);
    expect(onboarding.updateDraft.mock.calls[0][1]).toMatchObject({ industry: 'tienda', subrubros: ['indumentaria'], subdomain: 'ropalucia', mode: 'FULL' });
    expect(businesses.updateConfig.mock.calls[0][1]).toMatchObject({ email: 'lu@x.com', whatsapp: '5493757123456', acceptsCoordinateLater: true });
    expect(prisma.subscription.create.mock.calls[0][0].data).toMatchObject({
      origin: 'COMP', esPrueba: true, plan: 'mensualAvanzado', nextPlan: 'mensual', planActive: true,
    });
    expect(Number(prisma.subscription.create.mock.calls[0][0].data.amount)).toBe(0);
    expect(addon).toHaveBeenCalledWith(prisma, 'b1', 'mensualAvanzado', r.vence);
    expect(businesses.publish).toHaveBeenCalledWith('b1');
  });

  it('crear no ocupa un lugar de la campaña aunque haya una vigente', async () => {
    const { service, prisma } = armar();
    prisma.priceCampaign.findMany.mockResolvedValue([campania()]);
    await service.crearNegocioDePrueba(datos());
    expect(prisma.priceCampaign.update).not.toHaveBeenCalled();
    expect(prisma.subscription.create.mock.calls[0][0].data.campaignId).toBeUndefined();
  });

  it('solo catálogo no prende el pago "a coordinar"', async () => {
    const { service, businesses } = armar();
    await service.crearNegocioDePrueba(datos({ modo: 'SHOWCASE' }));
    expect(businesses.updateConfig.mock.calls[0][1].acceptsCoordinateLater).toBeUndefined();
  });

  it('si el subdominio elegido ya no está, se crea igual con el que asignó el alta y devuelve ese', async () => {
    const { service, onboarding } = armar();
    onboarding.updateDraft.mockRejectedValue(new Error('subdominio tomado'));
    await expect(service.crearNegocioDePrueba(datos())).resolves.toMatchObject({ subdomain: 'auto' });
  });
});

describe('crear un negocio de Turnos de prueba (alta por WhatsApp)', () => {
  const alta = {
    rubro: 'barberia',
    horario: { 1: [[540, 780]] as [number, number][] },
    senaPorcentaje: 0,
    agenda: { tipo: 'PROFESIONAL' as const, nombre: 'Lucho', rol: 'Barbero', color: '#3B82F6' },
    servicios: [{ nombre: 'Corte', duracionMinutos: 30, precio: 12000 }],
  };
  const deTurnos = (extra: Record<string, unknown> = {}) =>
    datos({ modo: undefined, subrubros: ['barberia'], turnos: { alta, operatesPhysical: true, operatesOnline: false, direccion: 'Av. Misiones 123' }, ...extra });

  function conTurnos() {
    const a = armar();
    const branches = { update: jest.fn().mockResolvedValue({}) };
    (a.service as any).branchesService = branches;
    a.onboarding.sembrarTurnos = jest.fn().mockResolvedValue(undefined);
    return { ...a, branches };
  }

  it('nace como Turnos, con su agenda sembrada, la dirección del local y la misma cortesía de prueba', async () => {
    const { service, prisma, onboarding, businesses, branches } = conTurnos();
    await service.crearNegocioDePrueba(deTurnos());
    expect(onboarding.updateDraft.mock.calls[0][1]).toEqual({
      industry: 'turnos', subrubros: ['barberia'], subdomain: 'ropalucia', operatesPhysical: true, operatesOnline: false,
    });
    // Sin carrito: el pago "a coordinar" es de las tiendas.
    expect(businesses.updateConfig.mock.calls[0][1].acceptsCoordinateLater).toBeUndefined();
    expect(branches.update).toHaveBeenCalledWith('b1', 'br1', { address: 'Av. Misiones 123' });
    expect(onboarding.sembrarTurnos).toHaveBeenCalledWith('b1', 'm1', alta);
    expect(prisma.subscription.create.mock.calls[0][0].data).toMatchObject({ origin: 'COMP', esPrueba: true, plan: 'mensualAvanzado', planActive: true });
    expect(businesses.publish).toHaveBeenCalledWith('b1');
  });

  it('a domicilio no guarda dirección; si sembrar falla, el negocio se crea igual', async () => {
    const { service, onboarding, businesses, branches } = conTurnos();
    onboarding.sembrarTurnos.mockRejectedValue(new Error('horario inválido'));
    await service.crearNegocioDePrueba(deTurnos({ turnos: { alta, operatesPhysical: false, operatesOnline: true, direccion: 'Mi casa' } }));
    expect(branches.update).not.toHaveBeenCalled();
    expect(businesses.publish).toHaveBeenCalledWith('b1');
  });

  it('una tienda no siembra Turnos', async () => {
    const { service, onboarding } = conTurnos();
    await service.crearNegocioDePrueba(datos());
    expect(onboarding.sembrarTurnos).not.toHaveBeenCalled();
  });
});

describe('pagar al terminar la prueba', () => {
  it('con campaña vigente, el link sale al precio congelado de Base por todos los meses de la campaña', async () => {
    const { service, prisma, preference } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba());
    prisma.priceCampaign.findMany.mockResolvedValue([campania()]);

    await service.activatePlan('b1', 'm1');

    expect(preference.create.mock.calls[0][0].body.items[0].unit_price).toBe(10000);
    const fila = prisma.subscriptionPlanCheckout.create.mock.calls[0][0].data;
    expect(fila).toMatchObject({ plan: 'mensual', discounted: true, campaignId: 'camp-1', chargesTotal: 3 });
    // Pedir el link no ocupa el lugar: puede no pagarlo nunca.
    expect(prisma.priceCampaign.update).not.toHaveBeenCalled();
  });

  it('sin campaña (o agotada) sale a precio de lista', async () => {
    const { service, prisma, preference } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba());
    prisma.priceCampaign.findMany.mockResolvedValue([campania({ usedSlots: 30 })]);

    await service.activatePlan('b1', 'm1');

    expect(preference.create.mock.calls[0][0].body.items[0].unit_price).toBe(LISTA_BASE);
    expect(prisma.subscriptionPlanCheckout.create.mock.calls[0][0].data).toMatchObject({ discounted: false, campaignId: null });
  });

  it('una cortesía común (no de prueba) no toma la campaña al activar', async () => {
    const { service, prisma, preference } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba({ esPrueba: false }));
    prisma.priceCampaign.findMany.mockResolvedValue([campania()]);

    await service.activatePlan('b1', 'm1');

    expect(preference.create.mock.calls[0][0].body.items[0].unit_price).toBe(LISTA_BASE);
  });

  it('al pagar entra a la campaña: guarda el precio congelado, los cobros y ocupa su lugar', async () => {
    const { service, prisma, preapproval } = armar();
    preapproval.get.mockResolvedValue({
      status: 'authorized', preapproval_plan_id: 'PLAN-1',
      auto_recurring: { transaction_amount: 10000, frequency: 1, frequency_type: 'months', currency_id: 'ARS' },
    });
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue({
      id: 'chk-1', businessId: 'b1', mpPlanId: 'PLAN-1', plan: 'mensual', amountList: LISTA_BASE, amountFinal: 10000,
      discounted: true, codeId: null, campaignId: 'camp-1', chargesTotal: 3, status: 'PENDING', usedAt: null,
    });
    prisma.subscription.findUnique.mockResolvedValue(prueba());

    const r = await service.confirmPlanActivation('PRE-1');

    expect(r).toMatchObject({ activated: true, plan: 'mensual' });
    expect(prisma.subscription.update.mock.calls[0][0].data).toMatchObject({ origin: 'PAID', plan: 'mensual', amount: 10000 });
    expect(prisma.subscription.update).toHaveBeenCalledWith({
      where: { id: 'sub1' },
      data: { campaignId: 'camp-1', frozenAmount: 10000, frozenChargesLeft: 3 },
    });
    expect(prisma.priceCampaign.update).toHaveBeenCalledWith({ where: { id: 'camp-1' }, data: { usedSlots: { increment: 1 } } });
  });
});

const NEGOCIO = '3f1c2b4a-1111-4222-8333-444455556666';
const tokenDe = (service: SubscriptionsService, id = NEGOCIO) => service.linkDeActivacion(id).split('/activar/')[1];

describe('link para activar la prueba sin iniciar sesión', () => {
  it('el link es del sitio y su token solo vale para ese negocio', async () => {
    const { service, prisma } = armar();
    expect(service.linkDeActivacion(NEGOCIO)).toMatch(/^https:\/\/orbita\.site\/activar\/[\w-]+\.[\w-]+$/);
    prisma.subscription.findUnique.mockResolvedValue(prueba({ businessId: NEGOCIO }));
    await expect(service.activacionDePrueba(tokenDe(service))).resolves.toMatchObject({ negocio: 'Ropa Lucía', planElegido: 'base', puedeActivar: true });
    expect(prisma.subscription.findUnique).toHaveBeenCalledWith({ where: { businessId: NEGOCIO } });

    // Firma cambiada, otro negocio con la firma de este, o basura: no vale.
    const [parte, firma] = tokenDe(service).split('.');
    const otro = Buffer.from('3f1c2b4a-1111-4222-8333-999999999999').toString('base64url');
    for (const malo of [`${parte}.${firma.slice(0, -1)}x`, `${otro}.${firma}`, 'cualquiera', '']) {
      await expect(service.activacionDePrueba(malo)).rejects.toThrow('no es válido');
    }
  });

  it('desde el 14/12 sirve para cualquier tienda: un plan pago vencido se paga sin entrar al panel', async () => {
    const { service, prisma } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba({ esPrueba: false }));
    await expect(service.activacionDePrueba(tokenDe(service))).resolves.toMatchObject({ esPrueba: false, activo: false });
    // Pago pero con el cobro caído (PAST_DUE) y el período vencido: puede volver a pagar.
    prisma.subscription.findUnique.mockResolvedValue(prueba({ esPrueba: false, origin: 'PAID', mpPreapprovalId: 'PRE-1', status: 'PAST_DUE', currentPeriodEnd: new Date(Date.now() - 86_400_000) }));
    await expect(service.activacionDePrueba(tokenDe(service))).resolves.toMatchObject({ activo: false, puedeActivar: true });
    // Pago con el período en curso (sin la ventana de una cortesía): todavía no hay nada que pagar.
    prisma.subscription.findUnique.mockResolvedValue(prueba({ esPrueba: false, origin: 'PAID', planActive: false, currentPeriodEnd: new Date(Date.now() + 5 * 86_400_000) }));
    await expect(service.activacionDePrueba(tokenDe(service))).resolves.toMatchObject({ activo: false, puedeActivar: false });
  });

  it('una tienda inexistente o sin suscripción: el link no vale', async () => {
    const { service, prisma } = armar();
    prisma.subscription.findUnique.mockResolvedValue(null);
    await expect(service.activacionDePrueba(tokenDe(service))).rejects.toThrow('no es válido');
  });

  it('antes de los últimos días solo guarda el plan elegido; después devuelve el link de Mercado Pago', async () => {
    const { service, prisma, preference } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba({ currentPeriodEnd: new Date(Date.now() + 10 * 86_400_000) }));
    await expect(service.activarPrueba(tokenDe(service), 'avanzado')).resolves.toEqual({ initPoint: null, plan: 'mensualAvanzado' });
    expect(preference.create).not.toHaveBeenCalled();
    expect(prisma.subscription.update).toHaveBeenCalledWith({ where: { id: 'sub1' }, data: { nextPlan: null } });

    prisma.subscription.findUnique.mockResolvedValue(prueba());
    await expect(service.activarPrueba(tokenDe(service), 'base')).resolves.toMatchObject({ initPoint: 'https://mp/debito', plan: 'mensual' });
  });

  it('con el plan ya pago no arma otro link', async () => {
    const { service, prisma } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba({ origin: 'PAID', mpPreapprovalId: 'PRE-1' }));
    await expect(service.activarPrueba(tokenDe(service), 'base')).rejects.toThrow('ya está activo');

    prisma.subscription.findUnique.mockResolvedValue(prueba({ origin: 'PAID', mpPreapprovalId: null, currentPeriodEnd: new Date(Date.now() + 15 * 86_400_000) }));
    await expect(service.activarPrueba(tokenDe(service), 'base')).rejects.toThrow('ya está activo');
  });

  it('los mails de vencimiento de una prueba llevan este link; los de una cortesía común, el panel', async () => {
    const { service, prisma, mail } = armar();
    jest.spyOn(service as any, 'ownerEmails').mockResolvedValue(['lu@x.com']);
    (prisma as any).emailLog = { findFirst: jest.fn().mockResolvedValue(null) };
    prisma.subscription.findMany = jest.fn()
      .mockResolvedValueOnce([prueba({ businessId: NEGOCIO }), prueba({ id: 'sub2', businessId: 'b2', esPrueba: false })])
      .mockResolvedValueOnce([prueba({ businessId: NEGOCIO, status: 'SUSPENDED', currentPeriodEnd: new Date(Date.now() - 86_400_000) })]);

    await service.processLifecycleNotices();

    const [deLaPrueba, deLaCortesia] = mail.sendSubscriptionEndingSoon.mock.calls.map((c: any[]) => c[1]);
    expect(deLaPrueba).toMatchObject({ motivo: 'Tu prueba gratis', manageUrl: service.linkDeActivacion(NEGOCIO) });
    expect(deLaCortesia.manageUrl).toContain('ropalucia.orbita.site/admin');
    expect(mail.sendSubscriptionSuspended.mock.calls[0][1].reactivateUrl).toBe(service.linkDeActivacion(NEGOCIO));
  });
});

describe('cómo paga cada negocio (lo contesta Orbi por WhatsApp)', () => {
  it('todas llevan el link sin sesión (desde el 14/12 también las tiendas de la web); si ya pagó, figura al día', async () => {
    const { service, prisma } = armar();
    const vence = new Date('2027-01-02T12:00:00Z');
    prisma.subscription.findUnique.mockResolvedValue(prueba({ currentPeriodEnd: vence, gracePeriodDays: 7 }));
    const p = await service.comoPagar('b1');
    expect(p).toMatchObject({ nombre: 'Ropa Lucía', esPrueba: true, alDia: false, hasta: new Date('2027-01-09T12:00:00Z') });
    expect(p?.link).toContain('https://orbita.site/activar/');

    prisma.subscription.findUnique.mockResolvedValue(prueba({ origin: 'PAID', mpPreapprovalId: 'pre-1', gracePeriodDays: 7 }));
    const pagada = await service.comoPagar('b1');
    expect(pagada).toMatchObject({ esPrueba: false, alDia: true });
    expect(pagada?.link).toContain('https://orbita.site/activar/');
    expect(pagada?.turnos).toBe(false);
  });

  it('dice si es un negocio de Turnos (para no ofrecerle Base o Avanzado)', async () => {
    const { service, prisma } = armar();
    prisma.subscription.findUnique.mockResolvedValue(prueba({ gracePeriodDays: 7 }));
    prisma.business.findUnique.mockResolvedValue({ name: 'Barbería Lucho', subdomain: 'lucho', industry: 'turnos' });
    await expect(service.comoPagar('b1')).resolves.toMatchObject({ turnos: true });
  });
});

describe('prueba gratis desde la web (sin pagar ni tarjeta)', () => {
  const alta = (extra: Record<string, unknown> = {}) => ({
    account: { ownerName: 'Lucía', email: 'lu@x.com', businessName: 'Ropa Lucía', password: 'una-clave-larga' },
    wizard: { rubro: 'tienda', subrubros: ['indumentaria'], subdominio: 'ropalucia', modoVenta: 'ecommerce' },
    plan: 'mensual' as const, prueba: true, ...extra,
  });
  function conAlta(hoy = 0) {
    const t = armar();
    t.onboarding.checkEmail = jest.fn().mockResolvedValue({ available: true });
    t.prisma.pendingSignup = { create: jest.fn().mockResolvedValue({}), findUnique: jest.fn(), deleteMany: jest.fn().mockResolvedValue({}) };
    t.prisma.subscription.count = jest.fn().mockResolvedValue(hoy);
    t.prisma.subscription.upsert = jest.fn();
    (t.service as any).authService = { issueSession: jest.fn().mockResolvedValue({ token: 'tok', refreshToken: 'ref' }) };
    (t.service as any).branchesService = { update: jest.fn() };
    (t.service as any)._preference = { create: jest.fn() };
    return t;
  }

  it('no pasa por Mercado Pago y guarda los días de la prueba', async () => {
    const t = conAlta();
    const r = await t.service.startCheckoutPending(alta() as any);
    expect(r).toMatchObject({ free: true });
    expect(r.initPoint).toContain('/onboarding/pago-retorno?preapproval_id=FREE-');
    expect((t.service as any)._preference.create).not.toHaveBeenCalled();
    const guardado = t.prisma.pendingSignup.create.mock.calls[0][0].data.payload;
    expect(guardado.prueba).toEqual({ dias: 25 });
    expect(guardado.passwordHash).toBeTruthy();
    expect(JSON.stringify(guardado)).not.toContain('una-clave-larga');
  });

  it('con un código, o pasado el tope del día, no hay prueba', async () => {
    await expect(conAlta().service.startCheckoutPending(alta({ discountCode: 'HOLA' }) as any)).rejects.toThrow('código');
    await expect(conAlta(40).service.startCheckoutPending(alta() as any)).rejects.toThrow('no quedan pruebas');
  });

  it('al confirmar, la tienda nace como prueba: Avanzado incluido, 25 días y el plan elegido para después', async () => {
    const t = conAlta();
    await t.service.startCheckoutPending(alta({ plan: 'mensualAvanzado' }) as any);
    const { preapprovalId, payload } = t.prisma.pendingSignup.create.mock.calls[0][0].data;
    t.prisma.pendingSignup.findUnique.mockResolvedValue({ preapprovalId, payload });
    const antes = Date.now();
    const r: any = await t.service.confirmAndCreate(preapprovalId);
    expect(r).toMatchObject({ activated: true, free: true, subdomain: 'ropalucia', accessToken: 'tok' });
    const sub = t.prisma.subscription.create.mock.calls[0][0].data;
    expect(sub).toMatchObject({ origin: 'COMP', esPrueba: true, plan: 'mensualAvanzado', nextPlan: 'mensualAvanzado', planActive: true, grantReason: 'Prueba gratis de 25 días (alta web)' });
    const dias = (sub.currentPeriodEnd.getTime() - antes) / 86_400_000;
    expect(dias).toBeGreaterThan(24.99);
    expect(dias).toBeLessThan(25.01);
    expect(t.prisma.subscription.upsert).not.toHaveBeenCalled();
    expect(t.addon).toHaveBeenCalledWith(t.prisma, 'b1', 'mensualAvanzado', sub.currentPeriodEnd);
    expect(t.businesses.publish).toHaveBeenCalledWith('b1');
    expect(sub).toMatchObject({ turnosPlan: null, turnosAvanzado: false });
  });

  describe('alta web de Traslados', () => {
    const wizard = { rubro: 'turismo', subrubros: ['indumentaria'], subdominio: 'trasladosrios', modoVenta: '', direccion: ' Puerto Iguazú ', latitude: -34, longitude: -58, operatesPhysical: false, operatesOnline: true };
    const abierto = (t: ReturnType<typeof conAlta>, activo: boolean) => { t.prisma.altaModulo = { findMany: jest.fn().mockResolvedValue([{ modulo: 'traslados', activo }]) }; };

    it('con el interruptor apagado se rechaza y no queda nada pendiente', async () => {
      const t = conAlta();
      abierto(t, false);
      await expect(t.service.startCheckoutPending(alta({ wizard }) as any)).rejects.toThrow();
      expect(t.prisma.pendingSignup.create).not.toHaveBeenCalled();
    });

    it('nace por consulta, sin subrubros y con su ciudad base, sin inventarle un punto en el mapa', async () => {
      const t = conAlta();
      abierto(t, true);
      await t.service.startCheckoutPending(alta({ wizard }) as any);
      const { preapprovalId, payload } = t.prisma.pendingSignup.create.mock.calls[0][0].data;
      t.prisma.pendingSignup.findUnique.mockResolvedValue({ preapprovalId, payload });
      await t.service.confirmAndCreate(preapprovalId);
      expect(t.onboarding.updateDraft.mock.calls[0][1]).toMatchObject({ industry: 'turismo', subrubros: [], mode: 'SHOWCASE', operatesPhysical: false });
      expect((t.service as any).branchesService.update.mock.calls).toEqual([['b1', 'br1', { address: 'Puerto Iguazú' }]]);
    });

    it('nace con sus destinos, su flota y su diseño; una foto que no sube no frena lo demás', async () => {
      const t = conAlta();
      abierto(t, true);
      t.onboarding.sembrarTraslados = jest.fn().mockResolvedValue({ creado: true });
      (t.businesses as any).uploadStorefrontImage = jest.fn()
        .mockResolvedValueOnce({ url: 'https://f/portada.webp' })
        .mockRejectedValueOnce(new Error('storage'))
        .mockResolvedValueOnce({ url: 'https://f/auto.webp' });
      const foto = 'data:image/jpeg;base64,AAAA';
      const traslados = {
        plantilla: 'turismo-ruta', fotoPortada: foto,
        destinos: [{ nombre: 'Aeropuerto', precio: 25000, foto }, { nombre: 'Terminal', precio: 0 }],
        vehiculos: [{ nombre: 'Prisma', pasajeros: 4, valijas: 2, aire: true, foto }],
      };
      await t.service.startCheckoutPending(alta({ wizard: { ...wizard, traslados } }) as any);
      const { preapprovalId, payload } = t.prisma.pendingSignup.create.mock.calls[0][0].data;
      t.prisma.pendingSignup.findUnique.mockResolvedValue({ preapprovalId, payload });
      await expect(t.service.confirmAndCreate(preapprovalId)).resolves.toMatchObject({ activated: true });
      expect(t.onboarding.sembrarTraslados).toHaveBeenCalledWith('b1', {
        plantilla: 'turismo-ruta', portadaUrl: 'https://f/portada.webp',
        destinos: [{ nombre: 'Aeropuerto', precio: 25000, fotoUrl: undefined }, { nombre: 'Terminal', precio: 0, fotoUrl: undefined }],
        vehiculos: [{ nombre: 'Prisma', pasajeros: 4, valijas: 2, aire: true, fotoUrl: 'https://f/auto.webp' }],
      });
    });
  });

  it('en Turnos guarda el plan y si va a sumar el Avanzado al terminar la prueba', async () => {
    for (const avanzado of [true, undefined]) {
      const t = conAlta();
      t.prisma.altaModulo = { findMany: jest.fn().mockResolvedValue([{ modulo: 'turnos', activo: true }]) };
      t.onboarding.sembrarTurnos = jest.fn().mockResolvedValue({ creado: true });
      const turnos = { rubro: 'barberia', horario: {}, senaPorcentaje: 0, agenda: { tipo: 'PROFESIONAL', nombre: 'Lucho', rol: 'Barbero', color: '#3B82F6' }, servicios: [], plan: 'equipo', avanzado };
      await t.service.startCheckoutPending(alta({ wizard: { rubro: 'turnos', subrubros: ['barberia'], subdominio: 'lucho', modoVenta: '', turnos } }) as any);
      const { preapprovalId, payload } = t.prisma.pendingSignup.create.mock.calls[0][0].data;
      t.prisma.pendingSignup.findUnique.mockResolvedValue({ preapprovalId, payload });
      await t.service.confirmAndCreate(preapprovalId);
      expect(t.prisma.subscription.create.mock.calls[0][0].data).toMatchObject({ turnosPlan: 'equipo', turnosAvanzado: avanzado === true });
    }
  });
});
