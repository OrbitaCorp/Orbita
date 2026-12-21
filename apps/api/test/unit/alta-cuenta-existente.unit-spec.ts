import { BadRequestException, ConflictException } from '@nestjs/common';
import { OnboardingService } from '../../src/onboarding/onboarding.service';
import { NegociosAlquileresService } from '../../src/platform/negocios-alquileres.service';
import { SubscriptionsService } from '../../src/subscriptions/subscriptions.service';

// Crear otro espacio con un email que ya tiene cuenta: se suma a esa cuenta, con
// su contraseña de siempre (src/auth/espacios.ts). Nunca sin comprobarla, y un
// mismo pago no crea dos espacios.

const CUENTA = { id: 'm-1', name: 'Ana', passwordHash: '$argon2id$de-siempre' };
const DTO = {
  account: { ownerName: 'Ana', email: 'ana@x.com', password: 'la-de-siempre', businessName: 'Peluquería Ana' },
  wizard: { rubro: 'turnos', subrubros: ['peluqueria'], subdominio: 'peluana' }, plan: 'mensual', prueba: true,
} as any;

function suscripciones(p: { cuentaExistente?: boolean; verificada?: typeof CUENTA | null; yaProbo?: boolean }) {
  const prisma: any = {
    subscription: { findFirst: jest.fn().mockResolvedValue(p.yaProbo ? { id: 's' } : null), count: jest.fn().mockResolvedValue(0) },
    pendingSignup: { create: jest.fn().mockResolvedValue({}) },
    // El alta de Turnos viene cerrada de fábrica (modulos-alta.ts): este alta es de Turnos, así que se abre.
    altaModulo: { findMany: jest.fn().mockResolvedValue([{ modulo: 'turnos', activo: true }]) },
  };
  const cfg: any = { get: (k: string) => ({ FRONTEND_URL: 'https://orbita.site' } as Record<string, string>)[k] };
  const service = new SubscriptionsService(prisma, cfg, { checkEmail: jest.fn().mockResolvedValue({ available: false, cuentaExistente: p.cuentaExistente }) } as any, {} as any, {} as any, {} as any, {} as any);
  const auth = { verificarCuentaExistente: jest.fn().mockResolvedValue(p.verificada ?? null) };
  (service as any).authService = auth;
  return { service, prisma, auth };
}

describe('pedir el alta con un email que ya tiene cuenta', () => {
  it('con su contraseña: guarda a qué cuenta se suma y el mismo hash, nunca la contraseña', async () => {
    const { service, prisma } = suscripciones({ cuentaExistente: true, verificada: CUENTA });
    await service.startCheckoutPending(DTO);
    const { payload } = prisma.pendingSignup.create.mock.calls[0][0].data;
    expect(payload).toMatchObject({ sumarA: 'm-1', passwordHash: CUENTA.passwordHash });
    expect(JSON.stringify(payload)).not.toContain('la-de-siempre"');
  });

  it('con otra contraseña, o si esa cuenta no admite sumar, no deja nada pendiente', async () => {
    for (const p of [{ cuentaExistente: true, verificada: null }, { cuentaExistente: false }]) {
      const { service, prisma } = suscripciones(p);
      await expect(service.startCheckoutPending(DTO)).rejects.toThrow(ConflictException);
      expect(prisma.pendingSignup.create).not.toHaveBeenCalled();
    }
  });

  it('la prueba gratis es una por rubro: la segunda del mismo se tiene que pagar', async () => {
    const { service, prisma } = suscripciones({ cuentaExistente: true, verificada: CUENTA, yaProbo: true });
    await expect(service.startCheckoutPending(DTO)).rejects.toThrow(BadRequestException);
    expect(prisma.subscription.findFirst.mock.calls[0][0].where).toMatchObject({ esPrueba: true, business: { industry: 'turnos' } });
  });
});

describe('crear el espacio sumado', () => {
  function alta(p: { pendientes: number; cuenta?: unknown }) {
    const crea = (id: string) => ({ create: jest.fn().mockResolvedValue({ id }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() });
    const base: Record<string, any> = { pendingSignup: { deleteMany: jest.fn().mockResolvedValue({ count: p.pendientes }) } };
    const tx: any = new Proxy(base, { get: (t, k: string) => (t[k] ??= crea(k)) });
    const prisma: any = new Proxy({
      member: { findFirst: jest.fn().mockResolvedValue(p.cuenta ?? { passwordHash: 'HASH-DE-HOY', emailVerified: true, emailVerifyDueAt: null }) },
      $transaction: jest.fn((cb: (t: unknown) => unknown) => cb(tx)),
    } as Record<string, any>, { get: (t, k: string) => (t[k] ??= crea(k)) });
    const service = new OnboardingService(prisma, {} as any, {} as any);
    return { service, tx };
  }
  const sumar = { memberId: 'm-1', pendiente: 'ref-1' };

  it('nace con la contraseña actual de la cuenta y su email ya confirmado', async () => {
    const { service, tx } = alta({ pendientes: 1 });
    await service.registerBusiness(DTO.account, 'hash-guardado', sumar).catch(() => undefined);
    expect(tx.pendingSignup.deleteMany).toHaveBeenCalledWith({ where: { preapprovalId: 'ref-1' } });
    expect(tx.member.create.mock.calls[0][0].data).toMatchObject({ email: 'ana@x.com', passwordHash: 'HASH-DE-HOY', emailVerified: true });
  });

  it('si el alta pendiente ya se usó (aviso de Mercado Pago y vuelta a la vez), no crea un segundo negocio', async () => {
    const { service, tx } = alta({ pendientes: 0 });
    await expect(service.registerBusiness(DTO.account, 'hash-guardado', sumar)).rejects.toThrow(ConflictException);
    expect(tx.business.create).not.toHaveBeenCalled();
  });
});

describe('alta de Alquileres desde el Superadmin para quien ya tiene cuenta', () => {
  const dto = { nombre: 'Cabañas Ana', subdominio: 'cabanas-ana', rubro: 'cabana', duenoNombre: 'Ana', duenoEmail: 'ana@x.com', contrasena: 'una-clave-larga-123' };

  it('pide que sea el dueño con el email confirmado y, si no, la rechaza', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce({ id: 'm-1' }).mockResolvedValueOnce(null);
    const prisma: any = { business: { findUnique: jest.fn().mockResolvedValue(null) }, member: { findFirst }, $transaction: jest.fn() };
    await expect(new NegociosAlquileresService(prisma).crear('admin-1', dto)).rejects.toThrow(ConflictException);
    expect(findFirst.mock.calls[1][0].where).toMatchObject({ email: 'ana@x.com', emailVerified: true, hasTempPassword: false, status: 'ACTIVE', role: { name: 'owner' } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
