// El alta de Traslados deja la página armada: destinos publicados, flota, diseño y portada, una sola vez
// (OnboardingService.sembrarTraslados), y qué acepta el checkout (AltaTrasladosDto).
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { OnboardingService } from '../../src/onboarding/onboarding.service';
import { AltaTrasladosDto } from '../../src/onboarding/dto/alta-traslados.dto';

function armar(yaHay = 0) {
  const tx = {
    product: { count: jest.fn().mockResolvedValue(yaHay), createMany: jest.fn() },
    category: { create: jest.fn().mockResolvedValue({ id: 'zona' }) },
    productVariant: { createMany: jest.fn() },
    variantStock: { createMany: jest.fn() },
    productImage: { createMany: jest.fn() },
    storefrontConfig: { update: jest.fn() },
  };
  const prisma = {
    branch: { findFirst: jest.fn().mockResolvedValue({ id: 'br1' }) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { service: new OnboardingService(prisma as never, {} as never, {} as never), tx };
}

describe('sembrarTraslados', () => {
  it('publica los destinos por pedido, en la zona «Destinos» y en el orden cargado; la foto va solo donde hay', async () => {
    const { service, tx } = armar();
    await service.sembrarTraslados('b1', {
      plantilla: 'turismo-ejecutivo',
      destinos: [{ nombre: ' Aeropuerto ', precio: 25000, fotoUrl: 'https://f/1.webp' }, { nombre: 'Terminal', precio: 0 }, { nombre: 'AEROPUERTO', precio: 1 }],
      vehiculos: [],
    });
    const productos = tx.product.createMany.mock.calls[0][0].data;
    expect(productos.map((p: any) => [p.name, p.basePrice, p.position, p.status, p.byOrder, p.categoryId])).toEqual([
      ['Aeropuerto', 25000, 0, 'PUBLISHED', true, 'zona'],
      ['Terminal', 0, 1, 'PUBLISHED', true, 'zona'],
    ]);
    const variantes = tx.productVariant.createMany.mock.calls[0][0].data;
    expect(variantes.map((v: any) => [v.productId, v.isDefault, v.showStock])).toEqual(productos.map((p: any) => [p.id, true, false]));
    expect(tx.variantStock.createMany.mock.calls[0][0].data).toEqual(variantes.map((v: any) => ({ variantId: v.id, branchId: 'br1', quantity: 0 })));
    expect(tx.productImage.createMany.mock.calls[0][0].data).toEqual([{ productId: productos[0].id, url: 'https://f/1.webp', position: 0, isPrimary: true }]);
    expect(tx.storefrontConfig.update).toHaveBeenCalledWith({ where: { businessId: 'b1' }, data: { homeTemplate: 'turismo-ejecutivo' } });
  });

  it('guarda la flota y la portada en las secciones que lee la página', async () => {
    const { service, tx } = armar();
    await service.sembrarTraslados('b1', {
      destinos: [], portadaUrl: 'https://f/p.webp',
      vehiculos: [{ nombre: 'Prisma', pasajeros: 4, valijas: 0, aire: true, fotoUrl: 'https://f/a.webp' }],
    });
    expect(tx.category.create).not.toHaveBeenCalled();
    expect(tx.storefrontConfig.update.mock.calls[0][0].data).toEqual({
      homeTemplateData: { secciones: {
        turismoHero: { imagen: 'https://f/p.webp' },
        turismoVehiculo_0: { id: 'vehiculo-1', nombre: 'Prisma', foto: 'https://f/a.webp', foto2: '', pasajeros: '4', valijas: '', aire: 'true', detalle: '' },
      } },
    });
  });

  it('si el negocio ya tiene destinos no toca nada (reintento del pago)', async () => {
    const { service, tx } = armar(2);
    await expect(service.sembrarTraslados('b1', { destinos: [{ nombre: 'X', precio: 0 }], vehiculos: [] })).resolves.toEqual({ creado: false });
    expect(tx.product.createMany).not.toHaveBeenCalled();
    expect(tx.storefrontConfig.update).not.toHaveBeenCalled();
  });
});

describe('AltaTrasladosDto', () => {
  const errores = (x: object) => validateSync(plainToInstance(AltaTrasladosDto, { destinos: [], vehiculos: [], ...x }), { whitelist: true }).map((e) => e.property);
  const JPG = 'data:image/jpeg;base64,AAAA';

  it('acepta lo que manda el alta', () => {
    expect(errores({ destinos: [{ nombre: 'Aeropuerto', precio: 0, foto: JPG }], vehiculos: [{ nombre: 'Prisma', pasajeros: 4, valijas: 2, aire: true }], plantilla: 'turismo-ruta', fotoPortada: JPG })).toEqual([]);
  });

  it('rechaza nombres vacíos, fotos que no son imagen, un diseño que no existe y listas largas', () => {
    expect(errores({ destinos: [{ nombre: '  ', precio: 0 }] })).toEqual(['destinos']);
    expect(errores({ destinos: [{ nombre: 'A', precio: 0, foto: 'https://otro.sitio/x.jpg' }] })).toEqual(['destinos']);
    expect(errores({ fotoPortada: 'data:image/svg+xml;base64,AAAA' })).toEqual(['fotoPortada']);
    expect(errores({ plantilla: 'carbon' })).toEqual(['plantilla']);
    expect(errores({ vehiculos: Array.from({ length: 13 }, () => ({ nombre: 'A', pasajeros: 4, valijas: 0, aire: false })) })).toEqual(['vehiculos']);
  });
});
