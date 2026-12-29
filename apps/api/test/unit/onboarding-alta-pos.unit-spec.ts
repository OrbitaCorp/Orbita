// El alta del punto de venta deja el negocio con sus funciones, una sola vez (OnboardingService.sembrarPos).
import { BadRequestException } from '@nestjs/common';
import { OnboardingService } from '../../src/onboarding/onboarding.service';
import { CLAVES_SUBRUBROS, modulosDe } from '../../src/pos/dominio/subrubros';

function armar(count = 1) {
  const createMany = jest.fn().mockResolvedValue({ count });
  return { createMany, service: new OnboardingService({ posConfig: { createMany } } as never, {} as never, {} as never) };
}

describe('alta del punto de venta', () => {
  it.each(CLAVES_SUBRUBROS)('%s: crea la config con sus funciones', async (s) => {
    const { service, createMany } = armar();
    await expect(service.sembrarPos('b1', [s])).resolves.toEqual({ creado: true });
    expect(createMany).toHaveBeenCalledWith({ data: [{ businessId: 'b1', modulos: modulosDe([s]) }], skipDuplicates: true });
  });

  it('con dos subrubros suma las funciones de los dos, sin repetir', async () => {
    const { service, createMany } = armar();
    await service.sembrarPos('b1', ['kiosco', 'verduleria']);
    const { modulos } = createMany.mock.calls[0][0].data[0];
    expect(new Set(modulos).size).toBe(modulos.length);
    expect(modulos).toEqual(expect.arrayContaining([...modulosDe(['kiosco']), ...modulosDe(['verduleria'])]));
  });

  it('un reintento no pisa lo que ya estaba', async () => {
    await expect(armar(0).service.sembrarPos('b1', ['kiosco'])).resolves.toEqual({ creado: false });
  });

  it('sin un subrubro válido no crea nada', async () => {
    const { service, createMany } = armar();
    await expect(service.sembrarPos('b1', ['indumentaria'])).rejects.toBeInstanceOf(BadRequestException);
    expect(createMany).not.toHaveBeenCalled();
  });
});
