// Registrarse con un email que ya está en la tienda: se confirma con un código
// y se entra a esa misma cuenta de cliente. Nunca toca otra cosa.
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { createHash } from 'crypto';
import { AuthController } from '../../src/auth/auth.controller';
import { AuthService } from '../../src/auth/auth.service';
import { RegisterDto } from '../../src/auth/dto/register.dto';

const NEGOCIO = { id: 'b1', subdomain: 'tienda', name: 'Negocio', mode: 'FULL', isDemo: false, deletedAt: null as Date | null, storefrontConfig: { storeName: 'Mi Tienda' } };
const EMAIL = 'ana@example.com';
const CODIGO = '123456';
const hash = (c: string) => createHash('sha256').update(c).digest('hex');

const ficha = (extra: object = {}) => ({
  id: 'c1', firstName: 'Ana', lastName: 'De la ficha', email: EMAIL, phone: '1155550000', avatarUrl: null,
  passwordHash: null as string | null, googleId: null as string | null, emailProvenAt: null as Date | null, ...extra,
});

interface Opciones { cliente?: object | null; negocio?: object | null; gastado?: boolean; escritas?: number }

function armar(o: Opciones = {}) {
  const cliente = o.cliente === undefined ? ficha() : o.cliente;
  const tokens = [{ id: 't1', email: EMAIL, userType: 'CUSTOMER', businessId: 'b1', codeHash: hash(CODIGO) }];
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue(o.negocio === undefined ? NEGOCIO : o.negocio) },
    member: { findFirst: jest.fn().mockResolvedValue({ id: 'm1', email: EMAIL, status: 'ACTIVE' }), update: jest.fn() },
    customer: {
      findFirst: jest.fn().mockResolvedValue(cliente),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: o.escritas ?? 1 }),
    },
    passwordResetToken: {
      // Filtra como la base: solo devuelve los códigos del tipo de cuenta y del negocio que se piden.
      findMany: jest.fn(({ where }: { where: { userType?: string; businessId?: string } }) =>
        Promise.resolve(tokens.filter((t) => (!where.userType || t.userType === where.userType) && (!where.businessId || t.businessId === where.businessId)))),
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: o.gastado ? 0 : 1 }),
    },
    refreshToken: { create: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const mail = {
    sendWelcome: jest.fn().mockResolvedValue(undefined),
    sendPasswordChanged: jest.fn().mockResolvedValue(undefined),
    sendPasswordReset: jest.fn().mockResolvedValue(undefined),
  };
  const config = { getOrThrow: jest.fn().mockReturnValue('test-secret-de-al-menos-32-caracteres'), get: jest.fn().mockReturnValue(undefined) };
  return { svc: new AuthService(prisma as never, mail as never, config as never), prisma, mail, tokens };
}

/** Que no se haya tocado la cuenta ni abierto una sesión. */
function nadaCambio({ prisma, mail }: ReturnType<typeof armar>) {
  expect(prisma.customer.updateMany).not.toHaveBeenCalled();
  expect(prisma.customer.create).not.toHaveBeenCalled();
  expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  expect(mail.sendWelcome).not.toHaveBeenCalled();
  expect(mail.sendPasswordChanged).not.toHaveBeenCalled();
}

const pedido = { email: EMAIL, password: 'unaClaveLarga1', firstName: 'Otro', lastName: 'Nombre', phone: '1199999999', code: CODIGO };

describe('pedir el código', () => {
  it('lo manda para la cuenta de cliente de esa tienda, con su texto, y no mira el equipo', async () => {
    const { svc, prisma, mail } = armar();
    await svc.enviarCodigoDeRegistro({ email: EMAIL }, 'tienda');
    expect(prisma.customer.findFirst.mock.calls[0][0]).toMatchObject({ where: { businessId: 'b1', email: EMAIL, deletedAt: null } });
    expect(prisma.passwordResetToken.create.mock.calls[0][0].data).toMatchObject({ email: EMAIL, userType: 'CUSTOMER', businessId: 'b1' });
    expect(mail.sendPasswordReset).toHaveBeenCalledWith(EMAIL, expect.objectContaining({ code: expect.stringMatching(/^\d{6}$/), storeName: 'Mi Tienda', enRegistro: true }), { businessId: 'b1', customerId: 'c1' });
    expect(prisma.member.findFirst).not.toHaveBeenCalled();
  });

  it.each<[string, Opciones]>([
    ['un email que no está', { cliente: null }],
    ['una tienda que no existe', { negocio: null }],
    ['una tienda eliminada', { negocio: { ...NEGOCIO, deletedAt: new Date() } }],
    ['la demo', { negocio: { ...NEGOCIO, isDemo: true } }],
  ])('con %s responde igual y no manda nada', async (_caso, opciones) => {
    const { svc, prisma, mail } = armar(opciones);
    await expect(svc.enviarCodigoDeRegistro({ email: EMAIL }, 'tienda')).resolves.toBeUndefined();
    expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('el código de "olvidé mi contraseña" sigue con su texto de siempre', async () => {
    const { svc, prisma, mail } = armar();
    prisma.member.findFirst.mockResolvedValue(null as never);
    await svc.forgotPassword({ email: EMAIL }, 'tienda');
    expect(mail.sendPasswordReset.mock.calls[0][1]).not.toHaveProperty('enRegistro');
  });

  it('tiene su límite de envíos', () => {
    expect(Reflect.getMetadataKeys(AuthController.prototype.registerCode).some((k: unknown) => String(k).startsWith('THROTTLER:LIMIT'))).toBe(true);
  });
});

describe('registrarse con el código', () => {
  it('una ficha del negocio: queda con la contraseña elegida, comprobada, y entra', async () => {
    const { svc, prisma, mail } = armar();
    const r = await svc.register(pedido, 'tienda');
    expect(r).toMatchObject({ type: 'customer', customer: { id: 'c1', firstName: 'Ana', lastName: 'De la ficha' }, business: { id: 'b1' } });
    expect(prisma.customer.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 'c1', businessId: 'b1', email: EMAIL, deletedAt: null },
      data: { passwordHash: expect.stringContaining('argon2id'), emailProvenAt: expect.any(Date) },
    });
    expect(prisma.customer.create).not.toHaveBeenCalled();
    expect(mail.sendWelcome).toHaveBeenCalledTimes(1);
    expect(mail.sendPasswordChanged).not.toHaveBeenCalled();
  });

  it('no pisa los datos que cargó el negocio ni toca el acceso al panel', async () => {
    const { svc, prisma } = armar();
    await svc.register(pedido, 'tienda');
    const { data } = prisma.customer.updateMany.mock.calls[0][0] as { data: object };
    for (const campo of ['firstName', 'lastName', 'phone', 'email']) expect(data).not.toHaveProperty(campo);
    expect(prisma.member.findFirst).not.toHaveBeenCalled();
    expect(prisma.member.update).not.toHaveBeenCalled();
  });

  it.each([
    ['con contraseña', { passwordHash: 'anterior' }],
    ['que entraba con Google', { googleId: 'g-1' }],
  ])('una cuenta %s: avisa que cambió la contraseña, no le da la bienvenida', async (_caso, extra) => {
    const { svc, mail } = armar({ cliente: ficha(extra) });
    await svc.register(pedido, 'tienda');
    expect(mail.sendPasswordChanged).toHaveBeenCalledTimes(1);
    expect(mail.sendWelcome).not.toHaveBeenCalled();
  });

  it('sin comprobar suelta el Google anterior; comprobada lo conserva', async () => {
    const sin = armar({ cliente: ficha({ googleId: 'g-1' }) });
    await sin.svc.register(pedido, 'tienda');
    expect(sin.prisma.customer.updateMany.mock.calls[0][0].data).toHaveProperty('googleId', null);

    const con = armar({ cliente: ficha({ googleId: 'g-1', emailProvenAt: new Date() }) });
    await con.svc.register(pedido, 'tienda');
    expect(con.prisma.customer.updateMany.mock.calls[0][0].data).not.toHaveProperty('googleId');
  });

  it('cierra las sesiones anteriores ANTES de abrir la nueva', async () => {
    const { svc, prisma } = armar({ cliente: ficha({ passwordHash: 'anterior' }) });
    await svc.register(pedido, 'tienda');
    expect(prisma.refreshToken.updateMany.mock.invocationCallOrder[0]).toBeLessThan(prisma.refreshToken.create.mock.invocationCallOrder[0]);
  });

  it('si el aviso por email falla, igual entra', async () => {
    const { svc, mail } = armar();
    mail.sendWelcome.mockRejectedValueOnce(new Error('sin servicio'));
    await expect(svc.register(pedido, 'tienda')).resolves.toMatchObject({ type: 'customer' });
  });

  it('con un código equivocado suma el intento y no cambia nada', async () => {
    const todo = armar();
    await expect(todo.svc.register({ ...pedido, code: '000000' }, 'tienda')).rejects.toBeInstanceOf(BadRequestException);
    expect(todo.prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['t1'] } }, data: { attempts: { increment: 1 } } });
    nadaCambio(todo);
  });

  it.each([
    ['del equipo', { userType: 'MEMBER' }],
    ['de otra tienda', { businessId: 'b2' }],
  ])('un código %s no sirve, ni gasta sus intentos', async (_caso, otro) => {
    const todo = armar();
    Object.assign(todo.tokens[0], otro);
    await expect(todo.svc.register(pedido, 'tienda')).rejects.toBeInstanceOf(BadRequestException);
    expect(todo.prisma.passwordResetToken.updateMany).not.toHaveBeenCalled();
    nadaCambio(todo);
  });

  it('un código ya usado (o usado dos veces a la vez) no cambia nada', async () => {
    const todo = armar({ gastado: true });
    await expect(todo.svc.register(pedido, 'tienda')).rejects.toBeInstanceOf(BadRequestException);
    nadaCambio(todo);
  });

  it('si el email de la cuenta cambió mientras tanto, no abre la sesión', async () => {
    const { svc, prisma, mail } = armar({ escritas: 0 });
    await expect(svc.register(pedido, 'tienda')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mail.sendWelcome).not.toHaveBeenCalled();
  });

  it('con código pero sin cuenta: no crea una', async () => {
    const todo = armar({ cliente: null });
    await expect(todo.svc.register(pedido, 'tienda')).rejects.toBeInstanceOf(BadRequestException);
    nadaCambio(todo);
  });

  it('en la demo no hace nada', async () => {
    const todo = armar({ negocio: { ...NEGOCIO, isDemo: true } });
    await expect(todo.svc.register(pedido, 'tienda')).rejects.toBeDefined();
    nadaCambio(todo);
  });
});

describe('el código en el pedido', () => {
  const errores = async (code: unknown) =>
    (await validate(plainToInstance(RegisterDto, { ...pedido, code }))).map((e) => e.property);

  it('es opcional y, si viene, son 6 números', async () => {
    expect(await errores(undefined)).toEqual([]);
    expect(await errores(CODIGO)).toEqual([]);
    for (const malo of ['', '12345', '1234567', '12345a', ' 123456', 123456, ['123456'], { not: '' }]) expect(await errores(malo)).toEqual(['code']);
  });
});
