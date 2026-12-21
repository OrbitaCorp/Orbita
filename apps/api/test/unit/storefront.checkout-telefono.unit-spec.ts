import { UnprocessableEntityException } from '@nestjs/common';
import { StorefrontController } from '../../src/storefront/storefront.controller';

const BIZ = 'biz-1';
const VAR = '11111111-1111-4111-8111-111111111111';

function buildController(checkoutPhoneMode: 'REQUIRED' | 'OPTIONAL' | 'HIDDEN') {
  const storefrontService = {
    resolveBusinessId: jest.fn().mockResolvedValue(BIZ),
    assertBusinessOperativo: jest.fn().mockResolvedValue(undefined),
    getPaymentConfig: jest.fn().mockResolvedValue({
      checkoutPhoneMode,
      acceptsPickup: true,
      acceptsCoordinateLater: false,
      acceptsMercadopago: false,
      acceptsCash: true,
      acceptsTransfer: true,
      pickupPaymentMethods: [],
      enabledCarriers: [],
      freeShippingFrom: null,
      carrierShippingCosts: null,
      cashDiscountPercent: null,
      mercadopagoDiscountPercent: null,
      transferDiscountPercent: null,
    }),
    resolveShippingCost: jest.fn().mockResolvedValue(undefined),
    isMercadopagoAvailable: jest.fn().mockResolvedValue(false),
    assertAddressBelongsToCustomer: jest.fn().mockResolvedValue(undefined),
  };
  const ordersService = {
    create: jest.fn().mockResolvedValue({ id: 'o-1', orderNumber: 1 }),
  };
  return {
    ctrl: new StorefrontController(storefrontService as any, ordersService as any, {} as any),
    ordersService,
  };
}

const baseDto = {
  items: [{ variantId: VAR, quantity: 1 }],
  buyer: { name: 'María Fernández', email: 'maria@mail.com' },
  shippingMethod: 'PICKUP',
  paymentMethod: 'CASH',
};

describe('StorefrontController.checkout — checkoutPhoneMode', () => {
  it('con REQUIRED exige teléfono tanto para invitado como para cliente logueado', async () => {
    const { ctrl, ordersService } = buildController('REQUIRED');

    await expect(ctrl.checkout('t', baseDto as any)).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      ctrl.checkout('t', baseDto as any, { type: 'customer', businessId: BIZ, customerId: 'c-1' } as any),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(ordersService.create).not.toHaveBeenCalled();

    await ctrl.checkout('t', { ...baseDto, buyer: { ...baseDto.buyer, phone: ' 1155551234 ' } } as any);
    expect(ordersService.create).toHaveBeenCalledWith(
      BIZ,
      expect.objectContaining({ buyer: expect.objectContaining({ phone: '1155551234' }) }),
      expect.objectContaining({ omitirTelefonoCliente: false }),
    );
  });

  it('con OPTIONAL permite comprar sin teléfono a invitados y clientes logueados', async () => {
    const { ctrl, ordersService } = buildController('OPTIONAL');

    await ctrl.checkout('t', baseDto as any);
    expect(ordersService.create).toHaveBeenCalledWith(
      BIZ,
      expect.objectContaining({ customerId: undefined, buyer: expect.objectContaining({ phone: undefined }) }),
      expect.objectContaining({ omitirTelefonoCliente: false }),
    );

    await ctrl.checkout('t', baseDto as any, { type: 'customer', businessId: BIZ, customerId: 'c-1' } as any);
    expect(ordersService.create).toHaveBeenLastCalledWith(
      BIZ,
      expect.objectContaining({ customerId: 'c-1', buyer: expect.objectContaining({ phone: undefined }) }),
      expect.objectContaining({ omitirTelefonoCliente: false }),
    );
  });

  it('con HIDDEN permite comprar sin teléfono y omite el teléfono aunque venga o el cliente tenga uno', async () => {
    const { ctrl, ordersService } = buildController('HIDDEN');

    await ctrl.checkout(
      't',
      { ...baseDto, buyer: { ...baseDto.buyer, phone: '1155551234' } } as any,
      { type: 'customer', businessId: BIZ, customerId: 'c-1' } as any,
    );

    expect(ordersService.create).toHaveBeenCalledWith(
      BIZ,
      expect.objectContaining({ customerId: 'c-1', buyer: expect.objectContaining({ phone: undefined }) }),
      expect.objectContaining({ omitirTelefonoCliente: true }),
    );
  });
});
