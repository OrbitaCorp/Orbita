// Las cuentas de clientes de una tienda: registrarse solo crea, y los accesos de
// una cuenta son de quien comprobó su email (con el código o con Google).
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { AuthService } from '../../src/auth/auth.service';
import { AuthController } from '../../src/auth/auth.controller';
import { CustomersService } from '../../src/customers/customers.service';
import { MeService } from '../../src/me/me.service';

const NEGOCIO = { id: 'b1', subdomain: 'tienda', name: 'Tienda', mode: 'FULL', isDemo: false, deletedAt: null, storefrontConfig: null };
const EMAIL = 'ana@example.com';
const CODIGO = '123456';

interface Cliente { id: string; email: string | null; googleId: string | null; passwordHash: string | null; emailProvenAt: Date | null; firstName: string }
const cliente = (extra: Partial<Cliente> = {}): Cliente => ({ id: 'c1', email: EMAIL, googleId: null, passwordHash: null, emailProvenAt: null, firstName: 'Ana', ...extra });

/** AuthService con una tabla de clientes en memoria: `porGoogle` y `porEmail` son lo que encuentra cada búsqueda. */
function armar(o: { porGoogle?: Cliente | null; porEmail?: Cliente | null; escritas?: number } = {}) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue(NEGOCIO) },
    customer: {
      findFirst: jest.fn(({ where }: { where: { googleId?: string } }) => Promise.resolve((where.googleId ? o.porGoogle : o.porEmail) ?? null)),
      create: jest.fn(({ data }: { data: object }) => Promise.resolve({ id: 'nueva', ...data })),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: o.escritas ?? 1 }),
    },
    passwordResetToken: {
      findMany: jest.fn().mockResolvedValue([{ id: 't1', email: EMAIL, userType: 'CUSTOMER', businessId: 'b1', codeHash: createHash('sha256').update(CODIGO).digest('hex') }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    refreshToken: { create: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const mail = { sendWelcome: jest.fn().mockResolvedValue(undefined), sendPasswordChanged: jest.fn().mockResolvedValue(undefined) };
  const config = { getOrThrow: jest.fn().mockReturnValue('test-secret-de-al-menos-32-caracteres'), get: jest.fn().mockReturnValue(undefined) };
  return { svc: new AuthService(prisma as never, mail as never, config as never), prisma, mail };
}

const registro = { email: EMAIL, password: 'unaClaveLarga1', firstName: 'Otra', lastName: 'Persona', phone: '1100000000' };

describe('registrarse', () => {
  it.each([
    ['con contraseña', cliente({ passwordHash: 'hash' })],
    ['que entra solo con Google', cliente({ googleId: 'g-ana' })],
    ['que es una ficha del negocio', cliente()],
    ['con el email comprobado', cliente({ passwordHash: 'hash', emailProvenAt: new Date() })],
  ])('con el email de una cuenta %s: no la toca, no abre sesión y no manda nada', async (_caso, existente) => {
    const { svc, prisma, mail } = armar({ porEmail: existente });
    await expect(svc.register(registro, 'tienda')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.customer.update).not.toHaveBeenCalled();
    expect(prisma.customer.updateMany).not.toHaveBeenCalled();
    expect(prisma.customer.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mail.sendWelcome).not.toHaveBeenCalled();
  });

  it('contesta lo mismo sea cual sea la cuenta o la ficha', async () => {
    const respuestas = await Promise.all(
      [cliente({ passwordHash: 'hash' }), cliente({ googleId: 'g' }), cliente()].map((c) =>
        armar({ porEmail: c }).svc.register(registro, 'tienda').catch((e: BadRequestException) => e.getResponse()),
      ),
    );
    expect(respuestas[0]).toMatchObject({ error: 'EMAIL_EN_USO' });
    expect(respuestas[1]).toEqual(respuestas[0]);
    expect(respuestas[2]).toEqual(respuestas[0]);
  });

  it('con un email nuevo crea la cuenta y entra, sin darlo por comprobado', async () => {
    const { svc, prisma } = armar();
    const r = await svc.register(registro, 'tienda');
    expect(r).toMatchObject({ type: 'customer', customer: { id: 'nueva', email: EMAIL } });
    const { data } = prisma.customer.create.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(data).toMatchObject({ businessId: 'b1', email: EMAIL, emailVerified: false });
    expect(data).not.toHaveProperty('emailProvenAt');
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('dos registros a la vez con el mismo email: el segundo recibe lo mismo, no un 500', async () => {
    const { svc, prisma } = armar();
    prisma.customer.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' }));
    await expect(svc.register(registro, 'tienda')).rejects.toMatchObject({ response: { error: 'EMAIL_EN_USO' } });
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('tiene su propio límite de intentos', () => {
    expect(Reflect.getMetadataKeys(AuthController.prototype.register).some((k: unknown) => String(k).startsWith('THROTTLER:LIMIT'))).toBe(true);
  });
});

describe('entrar con Google', () => {
  const ana = { googleId: 'g-ana', email: EMAIL, firstName: 'Ana', lastName: null };
  const escrito = (prisma: ReturnType<typeof armar>['prisma']) => prisma.customer.updateMany.mock.calls[0]?.[0] as { where: object; data: Record<string, unknown> } | undefined;

  it('cuenta nueva: nace vinculada y comprobada', async () => {
    const { svc, prisma } = armar();
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(prisma.customer.create).toHaveBeenCalledWith({ data: expect.objectContaining({ googleId: 'g-ana', emailProvenAt: expect.any(Date) }) });
  });

  it('el email estaba en una cuenta con contraseña sin comprobar: queda solo con Google y se cierran las demás sesiones', async () => {
    const { svc, prisma } = armar({ porEmail: cliente({ passwordHash: 'anterior' }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(escrito(prisma)).toEqual({
      where: { id: 'c1', businessId: 'b1', email: EMAIL, deletedAt: null },
      data: expect.objectContaining({ googleId: 'g-ana', passwordHash: null, emailProvenAt: expect.any(Date) }),
    });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: 'c1', userType: 'CUSTOMER' }) }));
    // Se cierran ANTES de abrir la sesión nueva: si no, se cerraría también la de quien entra.
    expect(prisma.refreshToken.updateMany.mock.invocationCallOrder[0]).toBeLessThan(prisma.refreshToken.create.mock.invocationCallOrder[0]);
  });

  it('ya estaba vinculada, pero con una contraseña y sin comprobar: también queda solo con Google', async () => {
    const { svc, prisma } = armar({ porGoogle: cliente({ googleId: 'g-ana', passwordHash: 'anterior' }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(escrito(prisma)?.data).toMatchObject({ passwordHash: null, emailProvenAt: expect.any(Date) });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);
  });

  it('el email comprobado conserva su contraseña y sus sesiones al vincular Google', async () => {
    const { svc, prisma } = armar({ porEmail: cliente({ passwordHash: 'suya', emailProvenAt: new Date() }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(escrito(prisma)?.data).toMatchObject({ googleId: 'g-ana' });
    expect(escrito(prisma)?.data).not.toHaveProperty('passwordHash');
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('vinculada y comprobada: entra sin escribir nada', async () => {
    const { svc, prisma } = armar({ porGoogle: cliente({ googleId: 'g-ana', passwordHash: 'suya', emailProvenAt: new Date() }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(prisma.customer.updateMany).not.toHaveBeenCalled();
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('solo con Google, de antes: se marca comprobada sin cerrar sus sesiones', async () => {
    const { svc, prisma } = armar({ porGoogle: cliente({ googleId: 'g-ana' }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(escrito(prisma)?.data).toMatchObject({ emailProvenAt: expect.any(Date) });
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('el email estaba en una cuenta vinculada a OTRO Google: pasa a esta identidad y se corta lo anterior, aunque estuviera comprobado', async () => {
    const { svc, prisma } = armar({ porEmail: cliente({ googleId: 'g-otro', passwordHash: 'x', emailProvenAt: new Date() }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(escrito(prisma)?.data).toMatchObject({ googleId: 'g-ana', passwordHash: null });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);
  });

  it('la cuenta cambió a otro email: entra, pero Google no comprueba ese otro', async () => {
    const { svc, prisma } = armar({ porGoogle: cliente({ googleId: 'g-ana', email: 'otro@example.com', passwordHash: 'suya' }) });
    await svc.googleLoginStorefront(ana, 'tienda');
    expect(prisma.customer.updateMany).not.toHaveBeenCalled();
  });

  it('si el email cambia mientras entra, no se comprueba ni se abre la sesión', async () => {
    const { svc, prisma } = armar({ porEmail: cliente({ passwordHash: 'x' }), escritas: 0 });
    await expect(svc.googleLoginStorefront(ana, 'tienda')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });
});

describe('crear una contraseña con el código del email', () => {
  const pedido = { email: EMAIL, code: CODIGO, newPassword: 'otraClaveLarga1' };
  const datos = (prisma: ReturnType<typeof armar>['prisma']) => (prisma.customer.updateMany.mock.calls[0][0] as { data: Record<string, unknown> }).data;

  it('sirve para una ficha o una cuenta sin contraseña, y la deja comprobada', async () => {
    const { svc, prisma } = armar({ porEmail: cliente() });
    await svc.resetPassword(pedido);
    expect(datos(prisma)).toMatchObject({ passwordHash: expect.stringContaining('argon2id'), emailProvenAt: expect.any(Date) });
    expect(prisma.customer.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 'c1', businessId: 'b1', email: EMAIL } });
  });

  it('sin comprobar, suelta el Google que tenía; comprobada, lo conserva. Siempre cierra las sesiones', async () => {
    const sin = armar({ porEmail: cliente({ googleId: 'g-otro', passwordHash: 'x' }) });
    await sin.svc.resetPassword(pedido);
    expect(datos(sin.prisma)).toHaveProperty('googleId', null);
    expect(sin.prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);

    const con = armar({ porEmail: cliente({ googleId: 'g-ana', passwordHash: 'x', emailProvenAt: new Date() }) });
    await con.svc.resetPassword(pedido);
    expect(datos(con.prisma)).not.toHaveProperty('googleId');
    expect(con.prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);
  });

  it('si el email cambió mientras tanto, el código no sirve y no avisa un cambio que no hubo', async () => {
    const { svc, mail } = armar({ porEmail: cliente({ passwordHash: 'x' }), escritas: 0 });
    await expect(svc.resetPassword(pedido)).rejects.toBeInstanceOf(BadRequestException);
    expect(mail.sendPasswordChanged).not.toHaveBeenCalled();
  });
});

describe('cambiar el email deja sin comprobar la cuenta', () => {
  it('desde el perfil del cliente', async () => {
    const argon2 = jest.requireActual<typeof import('argon2')>('argon2');
    const passwordHash = await argon2.hash('miClave123', { type: argon2.argon2id });
    const update = jest.fn().mockResolvedValue({ id: 'c1', createdAt: new Date() });
    const prisma = { customer: { findUnique: jest.fn().mockResolvedValue({ email: EMAIL, passwordHash }), findFirst: jest.fn().mockResolvedValue(null), update } };
    const me = new MeService(prisma as never, {} as never, {} as never, {} as never);
    await me.updateProfile('c1', 'b1', { email: 'nuevo@example.com', currentPassword: 'miClave123' } as never);
    expect(update.mock.calls[0][0].data).toMatchObject({ email: 'nuevo@example.com', emailVerified: false, emailProvenAt: null });
  });

  it('desde el panel del negocio, y solo si cambia', async () => {
    const update = jest.fn().mockResolvedValue({});
    const prisma = { customer: { findFirst: jest.fn().mockResolvedValue({ id: 'c1', email: EMAIL, firstName: 'Ana' }), update } };
    const svc = new CustomersService(prisma as never, {} as never, {} as never, { registrar: jest.fn() } as never);
    await svc.update('b1', 'c1', { firstName: 'Ana', email: 'nuevo@example.com' } as never);
    expect(update.mock.calls[0][0].data).toMatchObject({ emailVerified: false, emailProvenAt: null });
    await svc.update('b1', 'c1', { firstName: 'Ana María', email: EMAIL } as never);
    expect(update.mock.calls[1][0].data).not.toHaveProperty('emailProvenAt');
  });
});
