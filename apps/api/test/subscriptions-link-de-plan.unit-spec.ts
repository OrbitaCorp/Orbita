import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';

// Pago/activación del plan con Checkout Pro (Preference), sin payer email.
// Antes usaba preapproval_plan y MP trababa el botón "Elegir medio de pago" en
// Chrome iOS modo escritorio (16/12). Las confirmaciones viejas de
// preapproval_plan/preapproval se conservan para cualquier link/débito previo.

const LISTA_MENSUAL = 16500;

function armar() {
  const tx: any = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    platformDiscountRedemption: { create: jest.fn().mockResolvedValue({}) },
    subscriptionPayment: { create: jest.fn().mockResolvedValue({}) },
    subscription: { update: jest.fn().mockResolvedValue({}) },
    business: { update: jest.fn().mockResolvedValue({}) },
  };
  const prisma: any = {
    subscription: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscriptionPlanCheckout: {
      create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'chk-nuevo', ...data })),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscriptionActivationDiscount: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'd1', status: 'PENDING', ...data })),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    subscriptionPayment: { findFirst: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(0), create: jest.fn().mockResolvedValue({}) },
    platformAdminLog: { findFirst: jest.fn().mockResolvedValue(null) },
    platformDiscountCode: { findUnique: jest.fn() },
    priceCampaign: { update: jest.fn().mockResolvedValue({}) },
    member: { findFirst: jest.fn().mockResolvedValue({ email: 'duena@x.com' }) },
    business: { findUnique: jest.fn().mockResolvedValue({ subdomain: 'tienda' }), update: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn().mockImplementation((fn: any) => fn(tx)),
  };
  const cfg: any = { get: jest.fn((k: string) => ({ MP_ACCESS_TOKEN: 'tok', FRONTEND_URL: 'https://orbita.site', MP_WEBHOOK_SECRET: 'sec' } as Record<string, string>)[k]) };
  const mail: any = { sendCustomEmail: jest.fn().mockResolvedValue(true) };
  const businesses: any = { publish: jest.fn().mockResolvedValue({}) };
  const service = new SubscriptionsService(prisma, cfg, {} as any, businesses, {} as any, {} as any, mail);
  const preference = {
    create: jest.fn().mockResolvedValue({ id: 'PREF-1', init_point: 'https://mp/pagar-plan' }),
  };
  const preapproval = {
    get: jest.fn(),
    update: jest.fn().mockResolvedValue({}),
    search: jest.fn().mockResolvedValue({ results: [] }),
  };
  const preapprovalPlan = {
    create: jest.fn().mockResolvedValue({ id: 'PLAN-1', init_point: 'https://mp/suscribirse' }),
    update: jest.fn().mockResolvedValue({}),
  };
  const payment = { get: jest.fn(), search: jest.fn().mockResolvedValue({ results: [] }) };
  Object.assign(service as any, { _preference: preference, _preapproval: preapproval, _preapprovalPlan: preapprovalPlan, _payment: payment });
  jest.spyOn(service as any, 'syncAddonAvanzado').mockResolvedValue(undefined);
  jest.spyOn(service as any, 'notificarReactivacion').mockResolvedValue(undefined);
  return { service, prisma, tx, preference, preapproval, preapprovalPlan, payment, mail };
}

const subVencida = (extra: Record<string, unknown> = {}) => ({
  id: 'sub1', businessId: 'b1', plan: 'mensual', nextPlan: null, origin: 'PAID', status: 'SUSPENDED', planActive: false,
  mpPreapprovalId: null, frozenAmount: null, frozenChargesLeft: 0, amount: LISTA_MENSUAL,
  currentPeriodEnd: new Date(Date.now() - 86_400_000), gracePeriodDays: 7,
  ...extra,
});

// Lo que devuelve MP para una suscripción creada desde el link: SIN
// external_reference, con el plan del que salió.
const desdeElLink = (monto = LISTA_MENSUAL, extra: Record<string, unknown> = {}) => ({
  id: 'PRE-9',
  status: 'authorized',
  preapproval_plan_id: 'PLAN-1',
  payer_email: 'otra-cuenta@mp.com',
  auto_recurring: { transaction_amount: monto, frequency: 1, frequency_type: 'months', currency_id: 'ARS' },
  ...extra,
});

const link = (extra: Record<string, unknown> = {}) => ({
  id: 'chk-1', businessId: 'b1', mpPlanId: 'PLAN-1', plan: 'mensual', amountList: LISTA_MENSUAL, amountFinal: LISTA_MENSUAL,
  discounted: false, codeId: null, campaignId: null, chargesTotal: 1, status: 'PENDING', preapprovalId: null, usedAt: null,
  createdAt: new Date(), ...extra,
});

describe('activatePlan arma una Preference de Checkout Pro, sin payer_email', () => {
  it('crea una Preference sin payer y anota la referencia PLAN- para este negocio', async () => {
    const { service, prisma, preference, preapprovalPlan } = armar();
    prisma.subscription.findUnique.mockResolvedValue(subVencida());

    const r = await service.activatePlan('b1', 'm1');

    expect(r).toEqual({ initPoint: 'https://mp/pagar-plan', plan: 'mensual' });
    expect(preapprovalPlan.create).not.toHaveBeenCalled();
    const body = preference.create.mock.calls[0][0].body;
    expect(body).not.toHaveProperty('payer');
    expect(body.external_reference).toMatch(/^PLAN-[0-9a-f-]+$/);
    expect(body.auto_return).toBe('approved');
    expect(body.back_urls).toEqual({
      success: 'https://orbita.site/onboarding/plan-activado',
      pending: 'https://orbita.site/onboarding/plan-activado',
      failure: 'https://orbita.site/onboarding/plan-activado',
    });
    expect(body.items[0]).toMatchObject({ unit_price: LISTA_MENSUAL, currency_id: 'ARS', quantity: 1 });
    expect(prisma.subscriptionPlanCheckout.create.mock.calls[0][0].data).toMatchObject({
      businessId: 'b1',
      mpPlanId: body.external_reference,
      plan: 'mensual',
    });
  });

  it('reemplaza links anteriores: marca SUPERSEDED y solo llama a MP si era un preapproval_plan viejo', async () => {
    const { service, prisma, preapprovalPlan } = armar();
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    prisma.subscriptionPlanCheckout.findMany.mockResolvedValue([
      { id: 'chk-pref', mpPlanId: 'PLAN-0000-viejo' },
      { id: 'chk-legacy', mpPlanId: '2c938084oldplan' },
    ]);

    await service.activatePlan('b1', 'm1');

    expect(prisma.subscriptionPlanCheckout.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['chk-pref', 'chk-legacy'] }, status: 'PENDING' },
      data: { status: 'SUPERSEDED' },
    });
    expect(preapprovalPlan.update).toHaveBeenCalledTimes(1);
    expect(preapprovalPlan.update).toHaveBeenCalledWith({ id: '2c938084oldplan', updatePreApprovalPlanRequest: { status: 'inactive' } });
  });

  it('si MP no deja desactivar un link viejo, el nuevo sale igual', async () => {
    const { service, prisma, preapprovalPlan } = armar();
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    prisma.subscriptionPlanCheckout.findMany.mockResolvedValue([{ id: 'chk-viejo', mpPlanId: '2c938084oldplan' }]);
    preapprovalPlan.update.mockRejectedValue(new Error('mp caído'));

    await expect(service.activatePlan('b1', 'm1')).resolves.toMatchObject({ initPoint: 'https://mp/pagar-plan' });
  });
});

describe('confirmPlanActivation de un checkout Checkout Pro (PLAN-)', () => {
  const REF = 'PLAN-11111111-1111-4111-8111-111111111111';
  const pagoOk = (amount = LISTA_MENSUAL, extra: Record<string, unknown> = {}) => ({
    results: [{ id: 999888, status: 'approved', currency_id: 'ARS', transaction_amount: amount, date_approved: '2026-12-16T10:00:00.000Z', ...extra }],
  });

  it('pago aprobado activa el plan, registra el cobro y marca USED', async () => {
    const { service, prisma, payment } = armar();
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link({ mpPlanId: REF }));
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    payment.search.mockResolvedValue(pagoOk());

    const r = await service.confirmPlanActivation(REF);

    expect(r).toMatchObject({ activated: true, plan: 'mensual', businessId: 'b1', subdomain: 'tienda' });
    expect(prisma.subscription.update.mock.calls[0][0].data).toMatchObject({
      origin: 'PAID', status: 'ACTIVE', plan: 'mensual', planActive: true, mpPreapprovalId: null, amount: LISTA_MENSUAL,
    });
    expect(prisma.subscriptionPayment.create.mock.calls[0][0].data).toMatchObject({
      subscriptionId: 'sub1', status: 'APPROVED', mpPaymentId: '999888',
    });
    expect(prisma.subscriptionPlanCheckout.updateMany).toHaveBeenCalledWith({
      where: { id: 'chk-1', businessId: 'b1', status: { not: 'USED' } },
      data: expect.objectContaining({ status: 'USED', preapprovalId: '999888' }),
    });
  });

  it('con precio congelado descuenta un cobro restante', async () => {
    const { service, prisma, payment } = armar();
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(
      link({ mpPlanId: REF, discounted: true, campaignId: 'camp-1', amountFinal: 10000, chargesTotal: 3 }),
    );
    prisma.subscription.findUnique.mockResolvedValue(subVencida({ campaignId: 'camp-1', frozenAmount: 10000, frozenChargesLeft: 3 }));
    payment.search.mockResolvedValue(pagoOk(10000));

    await service.confirmPlanActivation(REF);

    expect(prisma.subscription.update.mock.calls[0][0].data).toMatchObject({
      amount: 10000, frozenAmount: 10000, frozenChargesLeft: 2,
    });
  });

  it('con código de descuento consume un uso y crea redención', async () => {
    const { service, prisma, tx, payment } = armar();
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(
      link({ mpPlanId: REF, discounted: true, codeId: 'code1', amountFinal: 8250 }),
    );
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    payment.search.mockResolvedValue(pagoOk(8250));

    await service.confirmPlanActivation(REF);

    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.platformDiscountRedemption.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ codeId: 'code1', businessId: 'b1', amountFinal: 8250 }),
    });
  });

  it('si el pago llega repetido (carrera webhook + navegador), no activa dos veces', async () => {
    const { service, prisma, payment } = armar();
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link({ mpPlanId: REF }));
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    prisma.subscriptionPlanCheckout.updateMany.mockResolvedValue({ count: 0 });
    payment.search.mockResolvedValue(pagoOk());

    const r = await service.confirmPlanActivation(REF);

    expect(r).toMatchObject({ activated: true, status: 'ya_aplicado' });
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });

  it('si el monto cobrado no coincide, no activa', async () => {
    const { service, prisma, payment } = armar();
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link({ mpPlanId: REF, amountFinal: 16500 }));
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    payment.search.mockResolvedValue(pagoOk(5000));

    const r = await service.confirmPlanActivation(REF);

    expect(r).toEqual({ activated: false, status: 'monto_no_coincide' });
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });

  it('si todavía está pendiente en MP, devuelve pending sin activar', async () => {
    const { service, prisma, payment } = armar();
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link({ mpPlanId: REF }));
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    payment.search.mockResolvedValue({ results: [{ id: 123, status: 'pending' }] });

    const r = await service.confirmPlanActivation(REF);

    expect(r).toEqual({ activated: false, status: 'pending' });
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });

  it('webhook de payment con external_reference PLAN- llama a confirmPlanActivation', async () => {
    const { service, payment } = armar();
    jest.spyOn(require('mercadopago').WebhookSignatureValidator, 'validate').mockImplementation(() => {});
    payment.get.mockResolvedValue({ id: '999888', external_reference: REF });
    const confirmar = jest.spyOn(service, 'confirmPlanActivation').mockResolvedValue({ activated: true } as any);

    await service.handleWebhook({ type: 'payment', data: { id: '999888' } }, { 'x-signature': 's', 'x-request-id': 'r' });

    expect(confirmar).toHaveBeenCalledWith(REF);
  });
});

describe('confirmPlanActivation de una suscripción que salió del link', () => {
  it('reconoce el negocio por el plan, activa y marca el link como usado', async () => {
    const { service, prisma, preapproval } = armar();
    preapproval.get.mockResolvedValue(desdeElLink());
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link());
    prisma.subscription.findUnique.mockResolvedValue(subVencida());

    const r = await service.confirmPlanActivation('PRE-9');

    expect(r).toMatchObject({ activated: true, plan: 'mensual', businessId: 'b1', subdomain: 'tienda' });
    expect(prisma.subscriptionPlanCheckout.findUnique).toHaveBeenCalledWith({ where: { mpPlanId: 'PLAN-1' } });
    expect(prisma.subscription.update.mock.calls[0][0].data).toMatchObject({ planActive: true, mpPreapprovalId: 'PRE-9', status: 'ACTIVE' });
    expect(prisma.subscriptionPlanCheckout.update).toHaveBeenCalledWith({
      where: { id: 'chk-1' },
      data: expect.objectContaining({ status: 'USED', preapprovalId: 'PRE-9' }),
    });
  });

  it('con descuento: crea la fila con el id real de la suscripción y consume el código', async () => {
    const { service, prisma, tx, preapproval } = armar();
    preapproval.get.mockResolvedValue(desdeElLink(165));
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link({ discounted: true, codeId: 'code1', amountFinal: 165 }));
    prisma.subscription.findUnique.mockResolvedValue(subVencida());

    const r = await service.confirmPlanActivation('PRE-9');

    expect(r).toMatchObject({ activated: true, plan: 'mensual' });
    expect(prisma.subscriptionActivationDiscount.create.mock.calls[0][0].data).toMatchObject({
      businessId: 'b1', preapprovalId: 'PRE-9', codeId: 'code1', plan: 'mensual', amountFinal: 165, chargesTotal: 1,
    });
    expect(prisma.subscription.update.mock.calls[0][0].data.amount).toBe(165);
    expect(prisma.subscriptionActivationDiscount.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'd1' }, data: expect.objectContaining({ status: 'ACTIVE' }) }),
    );
    expect(tx.platformDiscountRedemption.create).toHaveBeenCalledTimes(1);
  });

  it('una suscripción de un plan que no es nuestro no activa nada', async () => {
    const { service, prisma, preapproval } = armar();
    preapproval.get.mockResolvedValue(desdeElLink(LISTA_MENSUAL, { preapproval_plan_id: 'PLAN-AJENO' }));

    const r = await service.confirmPlanActivation('PRE-9');

    expect(r).toEqual({ activated: false, status: 'sin_external_reference' });
    expect(prisma.subscription.update).not.toHaveBeenCalled();
  });

  it('las suscripciones de antes (con external_reference) se siguen confirmando igual', async () => {
    const { service, prisma, preapproval } = armar();
    preapproval.get.mockResolvedValue({ ...desdeElLink(), preapproval_plan_id: undefined, external_reference: 'b1' });
    prisma.subscription.findUnique.mockResolvedValue(subVencida());

    const r = await service.confirmPlanActivation('PRE-9');

    expect(r).toMatchObject({ activated: true, businessId: 'b1' });
    expect(prisma.subscriptionPlanCheckout.findUnique).not.toHaveBeenCalled();
  });

  it('si la suscripción anterior seguía autorizada, la da de baja y avisa', async () => {
    const { service, prisma, preapproval, mail } = armar();
    preapproval.get.mockImplementation(({ id }: { id: string }) =>
      Promise.resolve(id === 'PRE-VIEJA' ? { id, status: 'authorized' } : desdeElLink()),
    );
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link());
    prisma.subscription.findUnique.mockResolvedValue(subVencida({ planActive: true, status: 'ACTIVE', mpPreapprovalId: 'PRE-VIEJA' }));

    await service.confirmPlanActivation('PRE-9');

    expect(preapproval.update).toHaveBeenCalledWith({ id: 'PRE-VIEJA', body: { status: 'cancelled' } });
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(1);
  });

  it('si la anterior ya estaba cancelada (lo normal en un cambio de plan), no hace nada', async () => {
    const { service, prisma, preapproval, mail } = armar();
    preapproval.get.mockImplementation(({ id }: { id: string }) =>
      Promise.resolve(id === 'PRE-VIEJA' ? { id, status: 'cancelled' } : desdeElLink()),
    );
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link());
    prisma.subscription.findUnique.mockResolvedValue(subVencida({ planActive: true, status: 'ACTIVE', mpPreapprovalId: 'PRE-VIEJA' }));

    await service.confirmPlanActivation('PRE-9');

    expect(preapproval.update).not.toHaveBeenCalled();
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });
});

describe('recordPayment de un cobro sin external_reference', () => {
  const cobro = { status: 'approved', transaction_amount: LISTA_MENSUAL, date_approved: '2026-11-26T10:00:00.000Z' };

  it('lo imputa por la suscripción que trae el aviso de cobro recurrente', async () => {
    const { service, prisma, tx, payment } = armar();
    payment.get.mockResolvedValue(cobro);
    prisma.subscription.findFirst.mockResolvedValue({ businessId: 'b1' });
    prisma.subscription.findUnique.mockResolvedValue(subVencida({ planActive: true, status: 'ACTIVE', mpPreapprovalId: 'PRE-9' }));

    const r = await service.recordPayment('PAGO-1', 'PRE-9');

    expect(r).toMatchObject({ recorded: true, approved: true });
    expect(prisma.subscription.findFirst).toHaveBeenCalledWith({ where: { mpPreapprovalId: 'PRE-9' }, select: { businessId: true } });
    expect(tx.subscriptionPayment.create.mock.calls[0][0].data).toMatchObject({ mpPaymentId: 'PAGO-1', status: 'APPROVED' });
  });

  it('lo imputa por la suscripción que viene dentro del pago', async () => {
    const { service, prisma, tx, payment } = armar();
    payment.get.mockResolvedValue({ ...cobro, metadata: { preapproval_id: 'PRE-9' } });
    prisma.subscription.findFirst.mockResolvedValue({ businessId: 'b1' });
    prisma.subscription.findUnique.mockResolvedValue(subVencida({ planActive: true, status: 'ACTIVE', mpPreapprovalId: 'PRE-9' }));

    const r = await service.recordPayment('PAGO-1');

    expect(r).toMatchObject({ recorded: true });
    expect(tx.subscriptionPayment.create).toHaveBeenCalledTimes(1);
  });

  it('si el cobro llega antes que la confirmación, activa el plan primero', async () => {
    const { service, prisma, preapproval, payment } = armar();
    payment.get.mockResolvedValue(cobro);
    preapproval.get.mockResolvedValue(desdeElLink());
    prisma.subscriptionPlanCheckout.findUnique.mockResolvedValue(link());
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    const confirmar = jest.spyOn(service, 'confirmPlanActivation');

    const r = await service.recordPayment('PAGO-1', 'PRE-9');

    expect(confirmar).toHaveBeenCalledWith('PRE-9');
    expect(r).toMatchObject({ recorded: true });
  });

  it('sin external_reference ni suscripción conocida, se ignora como antes', async () => {
    const { service, payment } = armar();
    payment.get.mockResolvedValue(cobro);

    const r = await service.recordPayment('PAGO-1');

    expect(r).toEqual({ recorded: false, reason: 'sin_external_reference' });
  });
});

describe('rescatarActivacionesPendientes', () => {
  it('rescata un link Checkout Pro (PLAN-) ya pagado', async () => {
    const { service, prisma } = armar();
    prisma.subscriptionPlanCheckout.findMany.mockResolvedValue([{ mpPlanId: 'PLAN-abc', businessId: 'b1' }]);
    const confirmar = jest.spyOn(service, 'confirmPlanActivation').mockResolvedValue({ activated: true } as any);

    const n = await service.rescatarActivacionesPendientes();

    expect(confirmar).toHaveBeenCalledWith('PLAN-abc');
    expect(n).toBe(1);
    expect(prisma.subscriptionPlanCheckout.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'EXPIRED' } }));
  });

  it('activa lo que MP ya tiene autorizado desde un link viejo de preapproval_plan', async () => {
    const { service, prisma, preapproval } = armar();
    prisma.subscriptionPlanCheckout.findMany.mockResolvedValue([{ mpPlanId: '2c938084old', businessId: 'b1' }]);
    preapproval.search.mockResolvedValue({ results: [{ id: 'PRE-9', status: 'authorized' }] });
    const confirmar = jest.spyOn(service, 'confirmPlanActivation').mockResolvedValue({ activated: true } as any);

    const n = await service.rescatarActivacionesPendientes();

    expect(preapproval.search).toHaveBeenCalledWith({ options: { preapproval_plan_id: '2c938084old', status: 'authorized' } });
    expect(confirmar).toHaveBeenCalledWith('PRE-9');
    expect(n).toBe(1);
  });

  it('al abrir el panel solo mira ese negocio y no vence nada', async () => {
    const { service, prisma } = armar();

    await service.rescatarActivacionesPendientes('b1');

    expect(prisma.subscriptionPlanCheckout.findMany.mock.calls[0][0].where).toMatchObject({ status: 'PENDING', businessId: 'b1' });
    expect(prisma.subscriptionPlanCheckout.updateMany).not.toHaveBeenCalled();
  });

  it('getForBusiness con un link pendiente le pregunta a MP antes de responder', async () => {
    const { service, prisma } = armar();
    prisma.subscriptionPlanCheckout.findFirst.mockResolvedValue({ id: 'chk-1' });
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    const rescatar = jest.spyOn(service, 'rescatarActivacionesPendientes').mockResolvedValue(0);

    await service.getForBusiness('b1');
    await service.getForBusiness('b1'); // dentro del minuto: no vuelve a consultar

    expect(rescatar).toHaveBeenCalledTimes(1);
    expect(rescatar).toHaveBeenCalledWith('b1');
  });

  it('getForBusiness responde igual si MP falla', async () => {
    const { service, prisma } = armar();
    prisma.subscriptionPlanCheckout.findFirst.mockResolvedValue({ id: 'chk-1' });
    prisma.subscription.findUnique.mockResolvedValue(subVencida());
    jest.spyOn(service, 'rescatarActivacionesPendientes').mockRejectedValue(new Error('mp caído'));

    await expect(service.getForBusiness('b1')).resolves.toMatchObject({ plan: 'mensual' });
  });
});
