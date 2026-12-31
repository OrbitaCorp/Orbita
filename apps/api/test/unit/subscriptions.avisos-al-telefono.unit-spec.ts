// Lo que le llega al teléfono del equipo sobre los clientes y sus pagos (src/subscriptions/avisos-al-telefono.ts), y
// cuándo sale. Lo más importante: un aviso que falla no corta el alta, el cobro ni la baja que lo disparó.
import {
  avisoDeAlta, avisoDeBaja, avisoDeCobroTrasLaBaja, avisoDeDebitoSinCortar, avisoDePago, avisoDePagoRechazado, avisoDeSuspension, UNA_SEMANA_MS, vinoPorSegunElAviso,
} from '../../src/subscriptions/avisos-al-telefono';
import { SubscriptionsService } from '../../src/subscriptions/subscriptions.service';
import { NotificacionesEquipoService, type AvisoOComoArmarlo } from '../../src/notificaciones-app/notificaciones-equipo.service';
import type { AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';

const LUNA = { id: 'b1', name: 'Tienda Luna' };
const DIA = 86_400_000;

describe('lo que dice cada uno', () => {
  const alta = { negocio: LUNA, modulo: 'tienda', vinoPor: 'instagram', entro: { diasGratis: 14 } } as const;

  it('8. el alta dice de dónde vino, qué módulo es y cómo entró', () => {
    expect(avisoDeAlta(alta)).toEqual({
      evento: 'negocio_nuevo', titulo: 'Negocio nuevo: Tienda Luna', cuerpo: 'Tienda, prueba gratis de 14 días. Llegó por Instagram.', negocioId: 'b1', asunto: 'alta:b1',
    });
    expect(avisoDeAlta({ ...alta, vinoPor: 'anuncio_google', entro: { pago: 12900 } }).cuerpo).toBe('Tienda, primer mes pagado: $12.900. Llegó por un anuncio de Google.');
    expect(avisoDeAlta({ ...alta, vinoPor: 'captacion', modulo: 'turnos', entro: 'codigo', yaTeniaCuenta: true }).cuerpo).toBe('Turnos, con un código de descuento del 100%. Llegó por la captación. Ya tenía otro negocio en Órbita.');
    expect(avisoDeAlta({ ...alta, vinoPor: 'directo' }).cuerpo).toMatch(/ Llegó por la web\.$/);
  });

  it('de dónde vino se puede leer del aviso guardado, también de los de antes del 28/12/2026', () => {
    for (const vinoPor of ['instagram', 'anuncio_google', 'captacion', 'directo'] as const) {
      const { cuerpo } = avisoDeAlta({ ...alta, vinoPor, entro: { pago: 12900 }, yaTeniaCuenta: true });
      expect(cuerpo).toContain(`Llegó por ${vinoPorSegunElAviso(cuerpo)}.`);
    }
    expect(vinoPorSegunElAviso('Vino por un anuncio de Instagram. Tienda, con los 14 días gratis.')).toBe('un anuncio de Instagram');
    for (const nada of [null, undefined, '', 'Alquileres, con un año de cortesía. Lo creó Sol desde el superadmin.']) expect(vinoPorSegunElAviso(nada)).toBeNull();
  });

  it('10. el pago dice el plan, el monto y si es el primero', () => {
    const cuerpo = (d: Partial<Parameters<typeof avisoDePago>[1]>) => avisoDePago(LUNA, { pagoId: '9', monto: 22000, plan: 'mensual', ...d }).cuerpo;
    expect(avisoDePago(LUNA, { pagoId: '9', monto: 22000, plan: 'mensual' })).toEqual({
      evento: 'pago_recibido', titulo: 'Pago recibido: Tienda Luna', cuerpo: '$22.000 por el plan mensual.', negocioId: 'b1', asunto: 'pago:b1', unaVez: 'pago:9',
    });
    expect(cuerpo({ plan: 'mensualAvanzado', primero: 'pago' })).toBe('$22.000 por el plan mensual con Avanzado. Es su primer pago.');
    expect(cuerpo({ primero: 'débito automático' })).toBe('$22.000 por el plan mensual. Es su primer débito automático.');
    expect(cuerpo({ turnosPlan: 'equipo' })).toMatch(/^\$22\.000 por el plan .+ de Turnos\.$/);
    expect(cuerpo({ plan: null })).toBe('$22.000, pero la suscripción no se renovó sola. Hay que revisar qué plan tiene.');
  });

  it('11. el rechazo es uno por semana, y el pago que llega después lo reemplaza en el teléfono', () => {
    const rechazo = avisoDePagoRechazado(LUNA);
    expect(rechazo).toMatchObject({ evento: 'pago_rechazado', titulo: 'Pago rechazado: Tienda Luna', cuerpo: 'Mercado Pago no pudo hacer el débito automático.', esperaMs: UNA_SEMANA_MS });
    expect(rechazo.asunto).toBe(avisoDePago(LUNA, { pagoId: '9', monto: 1, plan: 'mensual' }).asunto);
    expect(avisoDePagoRechazado(LUNA, true).cuerpo).toBe('Intentó pagar su plan desde el panel y Mercado Pago rechazó el pago.');
  });

  it('12. la suspensión dice por qué', () => {
    const cuerpo = (sub: Parameters<typeof avisoDeSuspension>[1]) => avisoDeSuspension(LUNA, sub).cuerpo;
    expect(avisoDeSuspension(LUNA, { origin: 'PAID', gracePeriodDays: 7 })).toMatchObject({ evento: 'negocio_suspendido', titulo: 'Negocio suspendido: Tienda Luna', negocioId: 'b1' });
    expect(cuerpo({ origin: 'PAID', gracePeriodDays: 7 })).toBe('Pasaron los 7 días de gracia sin registrar un pago.');
    expect(cuerpo({ origin: 'COMP', esPrueba: true, gracePeriodDays: 7 })).toBe('Terminó la prueba gratis y pasaron 7 días sin elegir un plan.');
    expect(cuerpo({ origin: 'COMP', esPrueba: false, gracePeriodDays: 3 })).toBe('Terminó la cortesía y pasaron 3 días sin elegir un plan.');
  });

  it('13. la baja lleva el motivo si lo dejó', () => {
    expect(avisoDeBaja(LUNA, 'Cierro el local', 60)).toMatchObject({ evento: 'negocio_baja', titulo: 'Suscripción cancelada: Tienda Luna', cuerpo: 'Motivo: «Cierro el local». Puede reactivarla durante 60 días.' });
    expect(avisoDeBaja(LUNA, 'Cierro el local. Vuelvo en marzo.', 60).cuerpo).toBe('Motivo: «Cierro el local. Vuelvo en marzo». Puede reactivarla durante 60 días.');
    for (const nada of [undefined, '', '...']) expect(avisoDeBaja(LUNA, nada, 60).cuerpo).toBe('No indicó el motivo. Puede reactivarla durante 60 días.');
  });
});

// ─── Cuándo sale cada uno ────────────────────────────────────────────────────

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

/** El de verdad, con una base que no contesta nada: lo peor que puede pasar. */
function telefonoRoto() {
  const roto = new Proxy({}, { get: () => new Proxy({}, { get: () => jest.fn().mockRejectedValue(new Error('la base no responde')) }) });
  const enviar = jest.fn();
  const equipo = new NotificacionesEquipoService(roto as never, { enviar, recibos: jest.fn() } as never);
  (equipo as unknown as { logger: unknown }).logger = { warn: jest.fn() };
  return { equipo, enviar };
}

interface Opciones {
  negocio?: Record<string, unknown> | null;
  equipo?: unknown;
}

function armar({ negocio = { isTest: false, isDemo: false }, equipo }: Opciones = {}) {
  const tel = telefono();
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    platformDiscountRedemption: { create: jest.fn().mockResolvedValue({}) },
    subscriptionPayment: { create: jest.fn().mockResolvedValue({}) },
    subscription: { update: jest.fn().mockResolvedValue({}) },
    business: { update: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    marketingLead: { findFirst: jest.fn().mockResolvedValue(null) },
    priceCampaign: { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), update: jest.fn().mockResolvedValue({}) },
    platformDiscountCode: { findUnique: jest.fn().mockResolvedValue(null) },
    platformAdminLog: { findFirst: jest.fn().mockResolvedValue(null) },
    pendingSignup: { findUnique: jest.fn().mockResolvedValue(null), deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    business: { findUnique: jest.fn().mockResolvedValue(negocio && { ...LUNA, subdomain: 'luna', cancelledAt: null, deletedAt: null, ...negocio }), update: jest.fn().mockResolvedValue({}) },
    member: { findFirst: jest.fn().mockResolvedValue({ email: 'duena@ejemplo.com' }), findMany: jest.fn().mockResolvedValue([]) },
    subscription: {
      findUnique: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({}),
      upsert: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscriptionPayment: { findFirst: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(0), create: jest.fn().mockResolvedValue({}) },
    subscriptionActivationDiscount: {
      findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ id: 'd1' }),
      update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    subscriptionPlanCheckout: {
      create: jest.fn().mockResolvedValue({ id: 'chk-1' }), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscriptionLifecycleNotice: { create: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn((que: ((t: typeof tx) => unknown) | Promise<unknown>[]) => (typeof que === 'function' ? que(tx) : Promise.all(que))),
  };
  const config = { get: (k: string) => ({ MP_ACCESS_TOKEN: 'tok', FRONTEND_URL: 'https://orbita.site', JWT_SECRET: 'x'.repeat(40) } as Record<string, string>)[k] };
  const onboarding = {
    registerBusiness: jest.fn().mockResolvedValue({ business: { id: 'b1', subdomain: 'auto' }, member: { id: 'm1' }, branch: { id: 'br1' } }),
    updateDraft: jest.fn().mockResolvedValue({ subdomain: 'luna' }),
  };
  const businesses = { updateConfig: jest.fn().mockResolvedValue({}), publish: jest.fn().mockResolvedValue({}) };
  const auth = { issueSession: jest.fn().mockResolvedValue({ accessToken: 't', refreshToken: 'r' }) };
  const mail = {
    sendCustomEmail: jest.fn().mockResolvedValue(true),
    sendBusinessCancellationConfirmed: jest.fn().mockResolvedValue(true),
    sendSubscriptionSuspended: jest.fn().mockResolvedValue(undefined),
  };
  const audit = { registrar: jest.fn().mockResolvedValue(undefined) };
  const svc = new SubscriptionsService(
    prisma as never, config as never, onboarding as never, businesses as never, {} as never, auth as never, mail as never, audit as never, { emit: jest.fn() } as never, (equipo ?? tel.equipo) as never,
  );
  const mp = {
    payment: { get: jest.fn(), search: jest.fn().mockResolvedValue({ results: [] }) },
    preapproval: { get: jest.fn(), update: jest.fn().mockResolvedValue({}), search: jest.fn().mockResolvedValue({ results: [] }) },
  };
  Object.assign(svc as object, {
    _payment: mp.payment, _preapproval: mp.preapproval, _preapprovalPlan: { create: jest.fn(), update: jest.fn().mockResolvedValue({}) }, _preference: { create: jest.fn() },
    logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
  });
  for (const metodo of ['syncAddonAvanzado', 'notificarReactivacion', 'notificarPagoFallido']) jest.spyOn(svc as never, metodo as never).mockResolvedValue(undefined as never);
  return { svc, prisma, tx, onboarding, businesses, auth, mail, audit, mp, avisos: tel.avisos };
}

describe('8. se registra alguien', () => {
  const pendiente = (payload: Record<string, unknown> = {}, wizard: Record<string, unknown> = {}) => ({
    preapprovalId: 'x',
    payload: {
      account: { ownerName: 'Lu', email: 'lu@ejemplo.com', businessName: 'Tienda Luna' }, passwordHash: 'h', plan: 'mensual',
      wizard: { rubro: 'indumentaria', subrubros: [], subdominio: 'luna', telefono: '5493765550101', ...wizard },
      primerCobro: { amount: 12900, currency: 'ARS', frequency: 1, frequencyType: 'months' }, ...payload,
    },
  });

  it('con la prueba gratis: un solo aviso, con el origen que mandó la web', async () => {
    const t = armar();
    t.prisma.pendingSignup.findUnique.mockResolvedValue(pendiente({ prueba: { dias: 14 } }, { origen: { utmSource: 'ig', fbclid: true } }));
    await expect(t.svc.confirmAndCreate('FREE-1')).resolves.toMatchObject({ activated: true });
    expect(t.avisos).toHaveLength(1);
    expect(t.avisos[0]).toMatchObject({ evento: 'negocio_nuevo', titulo: 'Negocio nuevo: Tienda Luna', negocioId: 'b1' });
    expect(t.avisos[0].cuerpo).toMatch(/^Tienda, prueba gratis de 14 días\. Llegó por .*Instagram\.$/);
  });

  it('el alta que ya pagó es un aviso, no dos', async () => {
    const t = armar();
    t.prisma.pendingSignup.findUnique.mockResolvedValue(pendiente());
    t.mp.payment.search.mockResolvedValue({ results: [{ id: 5, status: 'approved', currency_id: 'ARS', transaction_amount: 12900 }] });
    await expect(t.svc.confirmAndCreate('PEND-1')).resolves.toMatchObject({ activated: true });
    expect(t.avisos.map((a) => a.cuerpo)).toEqual(['Tienda, primer mes pagado: $12.900. Llegó por la web.']);
  });

  it('si a ese teléfono le había escrito la captación, lo dice (y si no se puede ver, sigue)', async () => {
    const t = armar();
    t.prisma.pendingSignup.findUnique.mockResolvedValue(pendiente({ prueba: { dias: 14 } }));
    t.prisma.marketingLead.findFirst.mockResolvedValue({ id: 'lead' });
    await t.svc.confirmAndCreate('FREE-1');
    expect(t.prisma.marketingLead.findFirst.mock.calls[0][0].where).toEqual({ waId: { endsWith: '3765550101' }, envioAt: { not: null } });
    expect(t.avisos[0].cuerpo).toMatch(/ Llegó por la captación\.$/);

    const roto = armar();
    roto.prisma.pendingSignup.findUnique.mockResolvedValue(pendiente({ prueba: { dias: 14 } }));
    roto.prisma.marketingLead.findFirst.mockRejectedValue(new Error('se cortó'));
    await expect(roto.svc.confirmAndCreate('FREE-1')).resolves.toMatchObject({ activated: true });
    expect(roto.avisos[0].cuerpo).toMatch(/ Llegó por la web\.$/);
  });

  it('avisa aunque falle algo de lo que sigue: la cuenta ya existe', async () => {
    const t = armar();
    t.prisma.pendingSignup.findUnique.mockResolvedValue(pendiente({ prueba: { dias: 14 } }));
    t.auth.issueSession.mockRejectedValue(new Error('boom'));
    await expect(t.svc.confirmAndCreate('FREE-1')).rejects.toThrow('boom');
    await Promise.resolve();
    expect(t.avisos).toHaveLength(1);
  });

  it('un pago que todavía no se aprobó no es un cliente nuevo', async () => {
    const t = armar();
    t.prisma.pendingSignup.findUnique.mockResolvedValue(pendiente());
    t.mp.payment.search.mockResolvedValue({ results: [{ id: 5, status: 'in_process' }] });
    await expect(t.svc.confirmAndCreate('PEND-1')).resolves.toMatchObject({ activated: false });
    expect(t.avisos).toHaveLength(0);
  });

  it('la que arma Orbi por WhatsApp también avisa', async () => {
    const t = armar();
    await t.svc.crearNegocioDePrueba({ ownerName: 'Lu', email: 'lu@ejemplo.com', businessName: 'Tienda Luna', subdominio: 'luna', subrubros: [], modo: 'FULL', whatsapp: '5493765550101', dias: 14 } as never);
    expect(t.avisos.map((a) => a.cuerpo)).toEqual(['Tienda, prueba gratis de 14 días. Llegó por WhatsApp.']);
  });
});

describe('10 y 11. un pago del plan', () => {
  const REF = 'PLAN-11111111-1111-4111-8111-111111111111';
  const listo = (t: ReturnType<typeof armar>, sub: Record<string, unknown> = {}) => {
    t.prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue({
      id: 'chk-1', businessId: 'b1', mpPlanId: REF, plan: 'mensual', amountList: 22000, amountFinal: 22000, discounted: false, codeId: null, campaignId: null, chargesTotal: 1,
      status: 'PENDING', preapprovalId: null, usedAt: null, createdAt: new Date(),
    });
    t.prisma.subscription.findUnique.mockResolvedValue({
      id: 'sub1', businessId: 'b1', plan: 'mensual', nextPlan: null, origin: 'PAID', status: 'SUSPENDED', planActive: false, mpPreapprovalId: null, frozenAmount: null, frozenChargesLeft: 0,
      amount: 22000, currentPeriodEnd: new Date(Date.now() - DIA), gracePeriodDays: 7, ...sub,
    });
  };
  const aprobado = { id: 77, status: 'approved', currency_id: 'ARS', transaction_amount: 22000, date_created: new Date().toISOString() };

  it('desde el panel: uno por pago, y dice si es el primero', async () => {
    const t = armar();
    listo(t);
    t.mp.payment.search.mockResolvedValue({ results: [aprobado] });
    await expect(t.svc.confirmPlanActivation(REF)).resolves.toMatchObject({ activated: true });
    expect(t.avisos).toEqual([avisoDePago(LUNA, { pagoId: '77', monto: 22000, plan: 'mensual' })]);

    const deLaPrueba = armar();
    listo(deLaPrueba, { origin: 'COMP', status: 'ACTIVE' });
    deLaPrueba.mp.payment.search.mockResolvedValue({ results: [aprobado] });
    await deLaPrueba.svc.confirmPlanActivation(REF);
    expect(deLaPrueba.avisos[0].cuerpo).toBe('$22.000 por el plan mensual. Es su primer pago.');
  });

  it('desde el panel, rechazado: avisa el de hoy; uno viejo, o que todavía está en proceso, no', async () => {
    const con = async (pago: Record<string, unknown>) => {
      const t = armar();
      listo(t);
      t.mp.payment.search.mockResolvedValue({ results: [pago] });
      await expect(t.svc.confirmPlanActivation(REF)).resolves.toMatchObject({ activated: false });
      return t.avisos;
    };
    expect(await con({ id: 1, status: 'rejected', date_created: new Date().toISOString() })).toEqual([avisoDePagoRechazado(LUNA, true)]);
    expect(await con({ id: 1, status: 'rejected', date_created: new Date(Date.now() - 2 * DIA).toISOString() })).toEqual([]);
    expect(await con({ id: 1, status: 'rejected' })).toEqual([]);
    expect(await con({ id: 1, status: 'in_process', date_created: new Date().toISOString() })).toEqual([]);
  });

  const debito = (t: ReturnType<typeof armar>, status: string, sub: Record<string, unknown> = {}) => {
    t.mp.payment.get.mockResolvedValue({ external_reference: 'b1', status, transaction_amount: 22000 });
    t.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', businessId: 'b1', plan: 'mensualAvanzado', status: 'ACTIVE', amount: 22000, currentPeriodEnd: new Date(), mpPreapprovalId: 'pre-1', ...sub });
  };

  it('el débito automático: el primero lo dice, los que siguen no', async () => {
    const t = armar();
    debito(t, 'approved');
    await t.svc.recordPayment('88');
    expect(t.avisos).toEqual([avisoDePago(LUNA, { pagoId: '88', monto: 22000, plan: 'mensualAvanzado', primero: 'débito automático' })]);

    const otro = armar();
    debito(otro, 'approved');
    otro.prisma.subscriptionPayment.count.mockResolvedValue(3);
    await otro.svc.recordPayment('89');
    expect(otro.avisos[0].cuerpo).toBe('$22.000 por el plan mensual con Avanzado.');
  });

  it('un débito rechazado avisa; uno en proceso, o que Mercado Pago avisa dos veces, no', async () => {
    const t = armar();
    debito(t, 'rejected');
    await t.svc.recordPayment('88');
    expect(t.avisos).toEqual([avisoDePagoRechazado(LUNA)]);

    const enProceso = armar();
    debito(enProceso, 'in_process');
    await enProceso.svc.recordPayment('88');
    expect(enProceso.avisos).toEqual([]);

    const repetido = armar();
    debito(repetido, 'approved');
    repetido.prisma.subscriptionPayment.findFirst.mockResolvedValue({ id: 'ya' });
    await repetido.svc.recordPayment('88');
    expect(repetido.avisos).toEqual([]);
  });

  it('9. un cobro a quien ya se había ido es para revisar, no un pago recibido', async () => {
    const t = armar();
    debito(t, 'approved', { status: 'CANCELLED' });
    await t.svc.recordPayment('88');
    expect(t.avisos).toEqual([avisoDeCobroTrasLaBaja(LUNA, '88')]);
  });

  it('los negocios de prueba y las demos no cuentan', async () => {
    for (const negocio of [{ isTest: true, isDemo: false }, { isTest: false, isDemo: true }, null]) {
      const t = armar({ negocio });
      debito(t, 'approved');
      await expect(t.svc.recordPayment('88')).resolves.toMatchObject({ recorded: true });
      expect(t.avisos).toEqual([]);
    }
  });
});

describe('12. se le termina la gracia', () => {
  const vencida = (haceDias: number, over: Record<string, unknown> = {}) => ({
    id: 'sub1', businessId: 'b1', origin: 'COMP', esPrueba: true, status: 'PAST_DUE', mpPreapprovalId: null, gracePeriodDays: 7, currentPeriodEnd: new Date(Date.now() - haceDias * DIA), ...over,
  });

  it('avisa cuando la tienda deja de verse, no al entrar en gracia', async () => {
    const t = armar();
    t.prisma.subscription.findMany.mockResolvedValue([vencida(10)]);
    await t.svc.reconcileOverdueSubscriptions();
    expect(t.avisos).toEqual([avisoDeSuspension(LUNA, { origin: 'COMP', esPrueba: true, gracePeriodDays: 7 })]);

    const enGracia = armar();
    enGracia.prisma.subscription.findMany.mockResolvedValue([vencida(1, { status: 'ACTIVE' })]);
    await enGracia.svc.reconcileOverdueSubscriptions();
    expect(enGracia.avisos).toEqual([]);
  });
});

describe('13. un negocio se da de baja', () => {
  it('el dueño, con el motivo: avisa y el motivo queda en su historial', async () => {
    const t = armar();
    t.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', mpPreapprovalId: null });
    await t.svc.cancelBusiness('b1', { porElDueno: true, motivo: '  Cierro el local ' });
    expect(t.avisos).toEqual([avisoDeBaja(LUNA, 'Cierro el local', 60)]);
    expect(t.audit.registrar).toHaveBeenCalledWith(expect.objectContaining({ businessId: 'b1', action: 'DEACTIVATE', changes: [{ field: 'motivo', before: null, after: 'Cierro el local' }] }));
  });

  it('sin motivo también avisa; si la hizo alguien del equipo, no', async () => {
    const t = armar();
    t.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', mpPreapprovalId: null });
    await t.svc.cancelBusiness('b1', { porElDueno: true });
    expect(t.avisos[0].cuerpo).toBe('No indicó el motivo. Puede reactivarla durante 60 días.');

    const delEquipo = armar();
    delEquipo.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', mpPreapprovalId: null });
    await delEquipo.svc.cancelBusiness('b1');
    expect(delEquipo.avisos).toEqual([]);
  });

  it('9. si Mercado Pago no dejó cortar el débito, lo dice aunque la haya hecho el equipo', async () => {
    const t = armar();
    t.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', mpPreapprovalId: 'pre-1' });
    t.mp.preapproval.update.mockRejectedValue(new Error('no'));
    t.mp.preapproval.get.mockRejectedValue(new Error('no'));
    await t.svc.cancelBusiness('b1');
    expect(t.avisos).toEqual([avisoDeDebitoSinCortar(LUNA)]);
  });
});

describe('9. los cobros que no se resolvieron solos', () => {
  const avisar = (t: ReturnType<typeof armar>, ...args: unknown[]) => (t.svc as unknown as { avisarInterno: (...a: unknown[]) => Promise<void> }).avisarInterno(...args);

  it('el correo sale cada noche; al teléfono, el mismo caso una vez por semana y sin el detalle', async () => {
    const t = armar();
    await avisar(t, 'Altas pagadas sin cuenta', '<p>lu@ejemplo.com</p>', undefined, 'PEND-1');
    await avisar(t, 'Altas pagadas sin cuenta', '<p>lu@ejemplo.com, otra noche</p>', undefined, 'PEND-1');
    await avisar(t, 'Altas pagadas sin cuenta', '<p>otra@ejemplo.com</p>', undefined, 'PEND-2');
    expect(t.mail.sendCustomEmail).toHaveBeenCalledTimes(3);
    expect(t.avisos).toHaveLength(3);
    const [primera, segunda, otra] = t.avisos;
    expect(primera).toMatchObject({ evento: 'cobro_para_revisar', titulo: 'Cobro para revisar', cuerpo: 'Altas pagadas sin cuenta. El detalle está en el correo de alertas.', esperaMs: UNA_SEMANA_MS });
    expect(segunda.asunto).toBe(primera.asunto);
    expect(otra.asunto).not.toBe(primera.asunto);
    expect(JSON.stringify(t.avisos)).not.toContain('@');
  });

  it('si el correo falla, el teléfono igual avisa', async () => {
    const t = armar();
    t.mail.sendCustomEmail.mockRejectedValue(new Error('Resend'));
    await avisar(t, 'Dos suscripciones', '<p>x</p>', 'b1');
    expect(t.avisos).toHaveLength(1);
    expect(t.avisos[0].negocioId).toBe('b1');
  });
});

// Con el servicio de avisos de verdad y una base que no le contesta nada: lo que lo disparó sigue igual.
describe('nada de esto se corta porque falle un aviso', () => {
  it('el alta, el débito, la suspensión y la baja', async () => {
    const { equipo, enviar } = telefonoRoto();

    const alta = armar({ equipo });
    alta.prisma.pendingSignup.findUnique.mockResolvedValue({
      preapprovalId: 'x', payload: { account: { ownerName: 'Lu', email: 'lu@ejemplo.com', businessName: 'Tienda Luna' }, passwordHash: 'h', plan: 'mensual', prueba: { dias: 14 }, wizard: { rubro: 'indumentaria', subrubros: [], subdominio: 'luna' } },
    });
    await expect(alta.svc.confirmAndCreate('FREE-1')).resolves.toMatchObject({ activated: true, subdomain: 'luna' });
    expect(alta.businesses.publish).toHaveBeenCalledWith('b1');

    const cobro = armar({ equipo });
    cobro.mp.payment.get.mockResolvedValue({ external_reference: 'b1', status: 'approved', transaction_amount: 22000 });
    cobro.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', businessId: 'b1', plan: 'mensual', status: 'ACTIVE', amount: 22000, currentPeriodEnd: new Date() });
    cobro.prisma.subscriptionPayment.count.mockRejectedValue(new Error('se cortó'));
    await expect(cobro.svc.recordPayment('88')).resolves.toMatchObject({ recorded: true, renewed: true });
    expect(cobro.tx.subscriptionPayment.create).toHaveBeenCalledTimes(1);

    const suspension = armar({ equipo });
    suspension.prisma.subscription.findMany.mockResolvedValue([{ id: 'sub1', businessId: 'b1', origin: 'COMP', status: 'PAST_DUE', mpPreapprovalId: null, gracePeriodDays: 7, currentPeriodEnd: new Date(Date.now() - 10 * DIA) }]);
    await suspension.svc.reconcileOverdueSubscriptions();
    expect(suspension.prisma.subscription.update).toHaveBeenCalledWith({ where: { id: 'sub1' }, data: { status: 'SUSPENDED' } });

    const baja = armar({ equipo });
    baja.prisma.subscription.findUnique.mockResolvedValue({ id: 'sub1', mpPreapprovalId: null });
    await expect(baja.svc.cancelBusiness('b1', { porElDueno: true, motivo: 'Cierro' })).resolves.toHaveProperty('scheduledDeletionAt');

    expect(enviar).not.toHaveBeenCalled();
  });
});
