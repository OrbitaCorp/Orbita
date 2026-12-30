// Traslados: si el dueño pausó su página, el sitio puede mostrar cómo contactarlo. Suspendida o dada de baja, no.
import { StorefrontService } from '../../src/storefront/storefront.service';

function config(negocio: Record<string, unknown>, { suscripcion = 'ACTIVE', accion = null as string | null } = {}) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'N', subdomain: 'n', mode: 'SHOWCASE', isActive: true, isPaused: true, isDemo: true, cancelledAt: null, industry: 'turismo', subrubros: [], ...negocio }) },
    storefrontConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    businessConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    branch: { findFirst: jest.fn().mockResolvedValue(null) },
    subscription: { findUnique: jest.fn().mockResolvedValue({ status: suscripcion }) },
    platformAdminLog: { findFirst: jest.fn().mockResolvedValue(accion && { action: accion }) },
  };
  return new StorefrontService(prisma as never, {} as never, {} as never, { pixelPublico: async () => null } as never).getConfig('n').then((c) => (c.business as { contactoEnPausa?: boolean }).contactoEnPausa);
}

it('la pausó el dueño: se puede mostrar el contacto', async () => { expect(await config({})).toBe(true); });

it.each([
  ['no está en pausa', { isPaused: false }, {}],
  ['es de otro rubro', { industry: 'Indumentaria' }, {}],
  ['está dada de baja', { cancelledAt: new Date() }, {}],
  ['está suspendida por falta de pago', {}, { suscripcion: 'SUSPENDED' }],
  ['la suspendió Órbita', {}, { accion: 'suspend_business' }],
])('no, si %s', async (_caso, negocio, otros) => { expect(await config(negocio, otros)).toBeUndefined(); });
