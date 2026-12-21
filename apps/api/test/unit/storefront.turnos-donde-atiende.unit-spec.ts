// La config pública de un negocio de Turnos dice dónde atiende. La dirección
// sale solo si atiende en un local: la de quien trabaja a domicilio puede ser
// su casa. Una tienda no manda ninguno de estos campos.
import { StorefrontService } from '../../src/storefront/storefront.service';

function config(negocio: Record<string, unknown>) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'N', subdomain: 'n', mode: 'FULL', isActive: true, isPaused: false, subrubros: [], ...negocio }) },
    storefrontConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    businessConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    branch: { findFirst: jest.fn().mockResolvedValue({ name: 'Principal', address: 'San Martín 123' }) },
  };
  return new StorefrontService(prisma as never, {} as never, {} as never, { pixelPublico: async () => null } as never).getConfig('n');
}

describe('dónde atiende un negocio de Turnos, en la config pública', () => {
  it('con local, sale su dirección', async () => {
    const c = await config({ industry: 'turnos', operatesPhysical: true, operatesOnline: true });
    expect(c.business).toMatchObject({ operatesPhysical: true, operatesOnline: true, direccion: 'San Martín 123' });
  });

  it('solo a domicilio, la dirección no sale aunque esté cargada', async () => {
    const c = await config({ industry: 'turnos', operatesPhysical: false, operatesOnline: true });
    expect(c.business).toMatchObject({ operatesPhysical: false, operatesOnline: true, direccion: null });
    expect(JSON.stringify(c)).not.toContain('San Martín');
  });

  it('una tienda no manda nada de esto', async () => {
    const c = await config({ industry: 'Indumentaria', operatesPhysical: true, operatesOnline: true });
    expect(c.business).not.toHaveProperty('direccion');
    expect(c.business).not.toHaveProperty('operatesPhysical');
    expect(JSON.stringify(c)).not.toContain('San Martín');
  });
});
