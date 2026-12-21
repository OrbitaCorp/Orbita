import { BadRequestException } from '@nestjs/common';
import { MetaPixelService } from '../../src/meta-pixel/meta-pixel.service';
import { StorefrontController } from '../../src/storefront/storefront.controller';
import {
  atribucionLimpia,
  eventoDeCompra,
  eventIdDeCompra,
  normalizarClave,
  normalizarPixelId,
  sha256,
} from '../../src/meta-pixel/meta-pixel.util';

const BIZ = 'biz-1';
const PIXEL = '123456789012345';
const CLAVE = 'EAAB' + 'x'.repeat(60);

describe('píxel de Meta — piezas puras', () => {
  it('acepta solo números de píxel y claves con forma válida', () => {
    expect(normalizarPixelId(` ${PIXEL} `)).toBe(PIXEL);
    expect(normalizarPixelId('fbq("init","123")')).toBeNull();
    expect(normalizarPixelId('12345')).toBeNull();
    expect(normalizarClave(` ${CLAVE}\n`)).toBe(CLAVE);
    expect(normalizarClave('corta')).toBeNull();
    expect(normalizarClave('con espacios ' + 'x'.repeat(60))).toBeNull();
  });

  it('arma la compra con los datos personales con SHA-256 y el mismo event_id que el navegador', () => {
    const ev = eventoDeCompra({
      orderId: 'o-1',
      orderNumber: 42,
      total: 15500.5,
      cuando: new Date('2026-12-21T15:00:00Z'),
      origen: 'web',
      comprador: { nombre: ' María José Pérez ', email: ' Maria@Mail.com ', telefono: '11 5555-1234', clienteId: null },
      items: [
        { productId: 'p-1', cantidad: 2, precio: 5000 },
        { productId: 'p-1', cantidad: 1, precio: 5500.5 },
        { productId: null, cantidad: 1, precio: 0 },
      ],
      navegador: { fbp: 'fb.1.123.456', fbc: null, ip: '200.1.2.3', userAgent: 'Mozilla/5.0', url: 'https://tienda.orbita.site/checkout' },
    })!;
    expect(ev).toMatchObject({
      event_name: 'Purchase',
      event_id: eventIdDeCompra('o-1'),
      action_source: 'website',
      event_source_url: 'https://tienda.orbita.site/checkout',
      event_time: Math.floor(new Date('2026-12-21T15:00:00Z').getTime() / 1000),
    });
    const ud = ev.user_data as Record<string, unknown>;
    expect(ud.em).toEqual([sha256('maria@mail.com')]);
    expect(ud.ph).toEqual([sha256('5491155551234')]);
    expect(ud.fn).toEqual([sha256('maría')]);
    expect(ud.ln).toEqual([sha256('pérez')]);
    expect(ud.fbp).toBe('fb.1.123.456');
    expect(ud).not.toHaveProperty('fbc');
    expect(JSON.stringify(ev)).not.toContain('Maria@Mail.com');
    expect(ev.custom_data).toMatchObject({ currency: 'ARS', value: 15500.5, content_ids: ['p-1'], num_items: 4, order_id: '42' });
  });

  it('una compra por chat va como chat y sin datos para reconocer al comprador no sale', () => {
    const base = { orderId: 'o-2', orderNumber: 7, total: 1000, cuando: new Date(), items: [] };
    const chat = eventoDeCompra({ ...base, origen: 'chat', comprador: { nombre: 'Ana', telefono: '+54 9 376 412-3456' } })!;
    expect(chat.action_source).toBe('chat');
    expect(chat).not.toHaveProperty('event_source_url');
    expect(eventoDeCompra({ ...base, origen: 'chat', comprador: { nombre: 'Ana' } })).toBeNull();
    expect(eventoDeCompra({ ...base, origen: 'web', comprador: { email: 'a@b.com' } })).toBeNull(); // web sin navegador
  });

  it('del navegador guarda solo cookies del píxel con su forma y direcciones web', () => {
    expect(atribucionLimpia({ fbp: 'fb.1.1700000000.987', fbc: '<script>', url: 'javascript:alert(1)' }, '1.2.3.4', 'UA')).toEqual({
      fbp: 'fb.1.1700000000.987',
      fbc: null,
      url: null,
      ip: '1.2.3.4',
      userAgent: 'UA',
    });
  });
});

function servicio(opts: { fila?: Record<string, unknown> | null; token?: string | null; avanzado?: boolean; fetchOk?: boolean } = {}) {
  const fila = opts.fila === undefined
    ? { orderId: 'o-1', businessId: BIZ, origen: 'web', sinPublicidad: false, fbp: 'fb.1.1.2', fbc: null, ip: '1.2.3.4', userAgent: 'UA', url: 'https://t.orbita.site/x', estado: 'pendiente' }
    : opts.fila;
  const prisma = {
    metaCompra: {
      // La compra del pedido; las búsquedas del estado del panel (por `estado`) no encuentran nada.
      findFirst: jest.fn().mockImplementation(async (q: { where: { estado?: string } }) => (q.where.estado ? null : fila)),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(0),
    },
    metaPixelConfig: {
      findUnique: jest.fn().mockResolvedValue({ pixelId: PIXEL, capiToken: opts.token === null ? null : 'cifrada', capiProbadoAt: null }),
      upsert: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    order: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'o-1', orderNumber: 3, total: 2000, customerId: null, customer: null,
        onlineOrderDetails: { buyerName: 'Ana Gómez', buyerEmail: 'ana@mail.com', buyerPhone: null },
        items: [{ quantity: 1, unitPrice: 2000, editedPrice: null, variant: { productId: 'p-9' } }],
      }),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ pixel_id: PIXEL, token: opts.token === null ? null : 'TOKEN' }]),
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const config = { get: (k: string) => (k === 'WHATSAPP_TOKEN_KEY' ? 'llave' : undefined) };
  const businesses = { hasActiveAddon: jest.fn().mockResolvedValue(opts.avanzado ?? true) };
  const fetchMock = jest.fn().mockResolvedValue({
    ok: opts.fetchOk ?? true,
    status: opts.fetchOk === false ? 400 : 200,
    json: async () => (opts.fetchOk === false ? { error: { message: 'Invalid OAuth access token', code: 190 } } : { events_received: 1, id: PIXEL }),
  });
  global.fetch = fetchMock as never;
  return { svc: new MetaPixelService(prisma as never, config as never, businesses as never), prisma, fetchMock, businesses };
}

describe('MetaPixelService — compras desde el servidor', () => {
  it('manda la compra una sola vez y borra lo del navegador al terminar', async () => {
    const { svc, prisma, fetchMock } = servicio();
    await expect(svc.avisarCompra({ businessId: BIZ, orderId: 'o-1', desdeLaTienda: true })).resolves.toBe('enviada');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://graph.facebook.com/v23.0/${PIXEL}/events`);
    expect(init.headers.Authorization).toBe('Bearer TOKEN');
    const body = JSON.parse(init.body);
    expect(body.data[0]).toMatchObject({ event_name: 'Purchase', event_id: 'compra-o-1', action_source: 'website' });
    expect(prisma.metaCompra.updateMany).toHaveBeenLastCalledWith({
      where: { orderId: 'o-1', businessId: BIZ },
      data: expect.objectContaining({ estado: 'enviada', fbp: null, ip: null, userAgent: null }),
    });

    // El segundo aviso (reintento del webhook de pago) ya no la encuentra pendiente.
    prisma.metaCompra.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(svc.avisarCompra({ businessId: BIZ, orderId: 'o-1', desdeLaTienda: true })).resolves.toBe('nada');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('no avisa nada de quien eligió "Solo necesarias", ni sin clave, ni sin Avanzado', async () => {
    const sinPublicidad = servicio({ fila: { orderId: 'o-1', businessId: BIZ, origen: 'web', sinPublicidad: true, estado: 'pendiente' } });
    await expect(sinPublicidad.svc.avisarCompra({ businessId: BIZ, orderId: 'o-1' })).resolves.toBe('salteada');
    expect(sinPublicidad.fetchMock).not.toHaveBeenCalled();

    const sinClave = servicio({ token: null });
    await expect(sinClave.svc.avisarCompra({ businessId: BIZ, orderId: 'o-1' })).resolves.toBe('salteada');
    expect(sinClave.fetchMock).not.toHaveBeenCalled();

    const sinAvanzado = servicio({ avanzado: false });
    await expect(sinAvanzado.svc.avisarCompra({ businessId: BIZ, orderId: 'o-1' })).resolves.toBe('salteada');
    expect(sinAvanzado.fetchMock).not.toHaveBeenCalled();
  });

  it('una compra de la web sin fila (la tienda no tenía píxel) no se avisa; una por chat sí', async () => {
    const web = servicio({ fila: null });
    await expect(web.svc.avisarCompra({ businessId: BIZ, orderId: 'o-1', desdeLaTienda: true })).resolves.toBe('nada');
    expect(web.fetchMock).not.toHaveBeenCalled();

    const chat = servicio({ fila: null });
    await expect(chat.svc.avisarCompra({ businessId: BIZ, orderId: 'o-1', desdeLaTienda: true, porChat: true })).resolves.toBe('enviada');
    expect(chat.prisma.metaCompra.create).toHaveBeenCalledWith({ data: expect.objectContaining({ origen: 'chat', estado: 'enviando' }) });
    expect(JSON.parse(chat.fetchMock.mock.calls[0][1].body).data[0].action_source).toBe('chat');
  });

  it('si Meta rechaza la clave queda el error explicado para el panel', async () => {
    const { svc, prisma } = servicio({ fetchOk: false });
    await expect(svc.avisarCompra({ businessId: BIZ, orderId: 'o-1' })).resolves.toBe('error');
    expect(prisma.metaCompra.updateMany).toHaveBeenLastCalledWith({
      where: { orderId: 'o-1', businessId: BIZ },
      data: expect.objectContaining({ estado: 'error', error: expect.stringContaining('generá una nueva') }),
    });
  });

  it('la clave se prueba contra el píxel antes de guardarla', async () => {
    const malo = servicio({ fetchOk: false });
    await expect(malo.svc.guardarClave(BIZ, CLAVE)).rejects.toBeInstanceOf(BadRequestException);
    expect(malo.prisma.$executeRaw).not.toHaveBeenCalled();

    const bueno = servicio();
    await bueno.svc.guardarClave(BIZ, CLAVE);
    expect(bueno.fetchMock.mock.calls[0][0]).toBe(`https://graph.facebook.com/v23.0/${PIXEL}?fields=id`);
    expect(bueno.prisma.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('cambiar de píxel borra la clave del anterior', async () => {
    const { svc, prisma } = servicio();
    prisma.metaPixelConfig.findUnique.mockResolvedValueOnce({ pixelId: '999999999999' });
    await svc.guardarPixel(BIZ, PIXEL);
    expect(prisma.metaPixelConfig.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: { pixelId: PIXEL, capiToken: null, capiProbadoAt: null },
    }));
    await expect(svc.guardarPixel(BIZ, 'abc')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('la tienda recibe el píxel solo con Avanzado y nunca en la demo', async () => {
    const { svc, businesses } = servicio();
    await expect(svc.pixelPublico(BIZ, false)).resolves.toBe(PIXEL);
    await expect(svc.pixelPublico(BIZ, true)).resolves.toBeNull();
    businesses.hasActiveAddon.mockResolvedValueOnce(false);
    await expect(svc.pixelPublico(BIZ, false)).resolves.toBeNull();
  });
});

describe('checkout — lo del píxel', () => {
  function controlador(pixel: string | null) {
    const storefrontService = {
      resolveBusinessId: jest.fn().mockResolvedValue(BIZ),
      assertBusinessOperativo: jest.fn().mockResolvedValue(undefined),
      getPaymentConfig: jest.fn().mockResolvedValue({
        checkoutPhoneMode: 'OPTIONAL', acceptsPickup: true, acceptsCoordinateLater: false, acceptsMercadopago: false,
        acceptsCash: true, acceptsTransfer: true, pickupPaymentMethods: [], enabledCarriers: [], freeShippingFrom: null,
        carrierShippingCosts: null, cashDiscountPercent: null, mercadopagoDiscountPercent: null, transferDiscountPercent: null,
      }),
      resolveShippingCost: jest.fn().mockResolvedValue(undefined),
      isMercadopagoAvailable: jest.fn().mockResolvedValue(false),
      assertAddressBelongsToCustomer: jest.fn().mockResolvedValue(undefined),
    };
    const ordersService = { create: jest.fn().mockResolvedValue({ id: 'o-1', orderNumber: 1 }) };
    const metaPixel = { pixelPublico: jest.fn().mockResolvedValue(pixel) };
    return { ctrl: new StorefrontController(storefrontService as never, ordersService as never, metaPixel as never), ordersService };
  }
  const dto = {
    items: [{ variantId: '11111111-1111-4111-8111-111111111111', quantity: 1 }],
    buyer: { name: 'Ana', email: 'ana@mail.com' },
    shippingMethod: 'PICKUP',
    paymentMethod: 'CASH',
  };

  it('con píxel guarda cookies, IP y navegador; con "Solo necesarias" solo la marca', async () => {
    const { ctrl, ordersService } = controlador(PIXEL);
    await ctrl.checkout('t', { ...dto, meta: { publicidad: true, fbp: 'fb.1.2.3', url: 'https://t.orbita.site/checkout' } } as never, undefined, '9.9.9.9', 'UA');
    expect(ordersService.create.mock.calls[0][2].metaCompra).toEqual({
      sinPublicidad: false, fbp: 'fb.1.2.3', fbc: null, url: 'https://t.orbita.site/checkout', ip: '9.9.9.9', userAgent: 'UA',
    });

    await ctrl.checkout('t', { ...dto, meta: { publicidad: false, fbp: 'fb.1.2.3' } } as never, undefined, '9.9.9.9', 'UA');
    expect(ordersService.create.mock.calls[1][2].metaCompra).toEqual({ sinPublicidad: true, fbp: null, fbc: null, ip: null, userAgent: null, url: null });
  });

  it('sin píxel de verdad en la tienda no guarda nada aunque el navegador lo mande', async () => {
    const { ctrl, ordersService } = controlador(null);
    await ctrl.checkout('t', { ...dto, meta: { publicidad: true, fbp: 'fb.1.2.3' } } as never, undefined, '9.9.9.9', 'UA');
    expect(ordersService.create.mock.calls[0][2].metaCompra).toBeUndefined();
  });
});
