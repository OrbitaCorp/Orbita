import { OrdersService } from '../../src/orders/orders.service';

const BIZ = 'biz-1';
const SUC = 'suc-1';
const VAR = '11111111-1111-4111-8111-111111111111';

function buildService(opts: {
  stockQty?: number;
  salidasCount?: number;
  salidasRows?: { variantId: string; quantity: number }[];
  orderStatus?: 'PENDING' | 'CONFIRMED' | 'PREPARING';
} = {}) {
  const stockQty = opts.stockQty ?? 5;
  const tx = {
    order: {
      findFirst: jest.fn().mockResolvedValue({ orderNumber: 39 }),
      create: jest.fn().mockResolvedValue({ id: 'o-40', orderNumber: 40, branchId: SUC }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    orderItem: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    onlineOrderDetails: { create: jest.fn().mockResolvedValue({}) },
    orderStatusHistory: { create: jest.fn().mockResolvedValue({}) },
    payment: { create: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    variantStock: {
      findMany: jest.fn().mockResolvedValue([{ id: 'vs-1', variantId: VAR, branchId: SUC, quantity: stockQty, stockMin: 1 }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      upsert: jest.fn().mockResolvedValue({}),
      create: jest.fn().mockResolvedValue({}),
    },
    stockMovement: {
      create: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(opts.salidasCount ?? 0),
      findMany: jest.fn().mockResolvedValue(opts.salidasRows ?? []),
    },
  };

  const prisma = {
    branch: { findFirst: jest.fn().mockResolvedValue({ id: SUC }) },
    customer: { findFirst: jest.fn().mockResolvedValue(null) },
    productVariant: {
      findMany: jest.fn().mockImplementation((args: any) => {
        if (args?.where?.product?.byOrder === true) return Promise.resolve([]);
        return Promise.resolve([
          {
            id: VAR,
            price: 4000,
            product: { name: 'Soquete old school blanca', byOrder: false },
            optionValues: [],
          },
        ]);
      }),
    },
    variantStock: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'vs-1',
          variantId: VAR,
          branchId: SUC,
          quantity: stockQty,
          stockMin: 1,
          variant: { product: { name: 'Soquete old school blanca' }, optionValues: [] },
        },
      ]),
    },
    businessConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    business: { findUnique: jest.fn().mockResolvedValue({ name: 'Te Falta Calle', subdomain: 'tefaltacalle' }) },
    order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'o-40',
        orderNumber: 40,
        branchId: SUC,
        channel: 'ONLINE',
        status: opts.orderStatus ?? 'PENDING',
        customerId: null,
        notes: null,
        business: { name: 'Te Falta Calle', subdomain: 'tefaltacalle' },
        customer: null,
        onlineOrderDetails: { buyerEmail: 'ana@mail.com', carrier: null, tracking: null },
        items: [{ variantId: VAR, productName: 'Soquete old school blanca', variantLabel: null, quantity: 1, unitPrice: 4000, editedPrice: null, isConcept: false, variant: { productId: 'p-1' } }],
      }),
    },
    $transaction: jest.fn().mockImplementation((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };

  const mail = {
    sendOrderReceived: jest.fn().mockResolvedValue(true),
    sendOrderConfirmation: jest.fn().mockResolvedValue(true),
    sendOrderCancelled: jest.fn().mockResolvedValue(true),
  };
  const discounts = { resolverDescuentosParaOrden: jest.fn().mockResolvedValue({ discountTotal: 0, redenciones: [] }) };
  const emitter = { emit: jest.fn() };
  const svc = new OrdersService(prisma as any, mail as any, discounts as any, emitter as any);
  jest.spyOn(svc, 'findOne').mockResolvedValue({ id: 'o-40' } as any);
  jest.spyOn(svc, 'findOneForCustomer').mockResolvedValue({ id: 'o-40' } as any);

  return { svc, prisma, tx, mail, emitter };
}

describe('OrdersService — el stock se descuenta al confirmar, también con retiro en el local', () => {
  it('create() con PICKUP y pago offline NO toca el stock: queda pendiente hasta que lo confirmen', async () => {
    const { svc, tx } = buildService({ stockQty: 1 });
    await svc.create(
      BIZ,
      {
        channel: 'ONLINE',
        shippingMethod: 'PICKUP',
        paymentMethod: 'TRANSFER',
        buyer: { name: 'Diego Rojas', email: 'diego@mail.com', phone: '3757541664' },
        items: [{ variantId: VAR, quantity: 1 }],
      } as any,
      { publicCheckout: true, paymentMethodChosen: true, pagoPendiente: false },
    );

    expect(tx.order.create).toHaveBeenCalledWith({ data: expect.objectContaining({ status: 'PENDING' }) });
    expect(tx.variantStock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('cancelar manda el correo al comprador, salvo que el dueño elija no avisarle', async () => {
    const conAviso = buildService();
    await conAviso.svc.updateStatus(BIZ, 'm-1', 'o-40', 'CANCELLED');
    expect(conAviso.mail.sendOrderCancelled).toHaveBeenCalledTimes(1);
    const callado = buildService();
    await callado.svc.updateStatus(BIZ, 'm-1', 'o-40', 'CANCELLED', { sinAvisar: true });
    expect(callado.tx.order.updateMany).toHaveBeenCalled();
    expect(callado.mail.sendOrderCancelled).not.toHaveBeenCalled();
  });

  it('create() con PICKUP y Mercado Pago pendiente (pagoPendiente: true) NO descuenta stock todavía', async () => {
    const { svc, tx } = buildService({ stockQty: 1 });
    await svc.create(
      BIZ,
      {
        channel: 'ONLINE',
        shippingMethod: 'PICKUP',
        buyer: { name: 'Diego Rojas', email: 'diego@mail.com', phone: '3757541664' },
        items: [{ variantId: VAR, quantity: 1 }],
      } as any,
      { publicCheckout: true, paymentMethodChosen: true, pagoPendiente: true },
    );

    expect(tx.variantStock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('create() con DELIVERY y pago offline NO descuenta stock al crear (sigue descontando al confirmar)', async () => {
    const { svc, tx } = buildService({ stockQty: 1 });
    await svc.create(
      BIZ,
      {
        channel: 'ONLINE',
        shippingMethod: 'DELIVERY',
        paymentMethod: 'TRANSFER',
        buyer: { name: 'Diego Rojas', email: 'diego@mail.com', phone: '3757541664' },
        items: [{ variantId: VAR, quantity: 1 }],
      } as any,
      { publicCheckout: true, paymentMethodChosen: true, pagoPendiente: false },
    );

    expect(tx.variantStock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('updateStatus(PENDING -> CONFIRMED) no descuenta dos veces si ya tiene movimiento SALIDA, y sí manda confirmación', async () => {
    const { svc, tx, mail } = buildService({ salidasCount: 1 });
    await svc.updateStatus(BIZ, 'm-1', 'o-40', 'CONFIRMED');

    expect(tx.variantStock.updateMany).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
    expect(tx.payment.updateMany).toHaveBeenCalled();
    expect(mail.sendOrderConfirmation).toHaveBeenCalled();
  });

  it('updateStatus(PENDING -> CONFIRMED) sí descuenta cuando el pedido NO tenía movimiento SALIDA previo (legacy / MP / DELIVERY)', async () => {
    const { svc, tx } = buildService({ salidasCount: 0 });
    await svc.updateStatus(BIZ, 'm-1', 'o-40', 'CONFIRMED');

    expect(tx.variantStock.updateMany).toHaveBeenCalledWith({
      where: { id: 'vs-1', quantity: { gte: 1 } },
      data: { quantity: { decrement: 1 } },
    });
    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'SALIDA',
        quantity: -1,
        reason: 'Venta #40',
      }),
    });
  });

  it('updateStatus(PENDING -> CANCELLED) devuelve el stock si el pedido ya había reservado al crearse', async () => {
    const { svc, tx } = buildService({ salidasCount: 1 });
    await svc.updateStatus(BIZ, 'm-1', 'o-40', 'CANCELLED');

    expect(tx.variantStock.upsert).toHaveBeenCalledWith({
      where: { variantId_branchId: { variantId: VAR, branchId: SUC } },
      update: { quantity: { increment: 1 } },
      create: { variantId: VAR, branchId: SUC, quantity: 1 },
    });
    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'ENTRADA',
        quantity: 1,
        reason: 'Cancelación #40',
      }),
    });
  });

  it('updateStatus(PENDING -> CANCELLED) NO devuelve stock si el pedido no había descontado nada', async () => {
    const { svc, tx } = buildService({ salidasCount: 0 });
    await svc.updateStatus(BIZ, 'm-1', 'o-40', 'CANCELLED');

    expect(tx.variantStock.upsert).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('cancelByCustomer() en PENDING devuelve stock si tenía SALIDA previa y lo omite si no tenía', async () => {
    const conReserva = buildService({ salidasRows: [{ variantId: VAR, quantity: -2 }] });
    await conReserva.svc.cancelByCustomer(BIZ, 'cust-1', 'o-40', 'me equivoqué');

    expect(conReserva.tx.variantStock.upsert).toHaveBeenCalledWith({
      where: { variantId_branchId: { variantId: VAR, branchId: SUC } },
      update: { quantity: { increment: 2 } },
      create: { variantId: VAR, branchId: SUC, quantity: 2 },
    });
    expect(conReserva.tx.stockMovement.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'ENTRADA',
        quantity: 2,
        reason: 'Cancelación cliente #40',
      }),
    });

    const sinReserva = buildService({ salidasRows: [] });
    await sinReserva.svc.cancelByCustomer(BIZ, 'cust-1', 'o-40');
    expect(sinReserva.tx.variantStock.upsert).not.toHaveBeenCalled();
    expect(sinReserva.tx.stockMovement.create).not.toHaveBeenCalled();
  });
});
