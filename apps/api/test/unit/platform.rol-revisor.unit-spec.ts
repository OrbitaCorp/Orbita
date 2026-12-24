import 'reflect-metadata';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import * as argon2 from 'argon2';
import { AuthGuard } from '../../src/common/guards/auth.guard';
import { PlatformAdminGuard } from '../../src/common/guards/platform-admin.guard';
import { AbiertoAlRevisor, ConPermiso, SoloSuperadmin, TodoElEquipo } from '../../src/common/decorators/platform-role.decorator';
import { OptionalAuth } from '../../src/common/decorators/optional-auth.decorator';
import { AuthService } from '../../src/auth/auth.service';
import { AuthController } from '../../src/auth/auth.controller';
import { PlatformController } from '../../src/platform/platform.controller';
import { PlatformService } from '../../src/platform/platform.service';
import { UpsertPlatformAdminDto } from '../../src/platform/dto/upsert-platform-admin.dto';
import { EVENTOS_DEL_EQUIPO, leCorrespondeAlRol, type EventoDelEquipo } from '../../src/notificaciones-app/avisos-del-equipo';

// Rol REVISOR: la cuenta de demostración que se les da a quienes revisan la app en App Store y Google Play (las dos
// tiendas piden un usuario para revisar una app con inicio de sesión, y el superadmin muestra los datos de todos los
// negocios). Lo que tiene que valer siempre:
//   1. La API le niega TODO salvo lo que la nombra con @AbiertoAlRevisor, en cualquier controlador.
//   2. Esa lista es cerrada: su propia sesión y salir de la contraseña temporal. Nada más.
//   3. Entra sin el código por mail, y ningún otro rol hereda ese atajo.
//   4. No recibe avisos de verdad en el teléfono.

class Rutas {
  @TodoElEquipo() lectura() {}
  @SoloSuperadmin() deFundadores() {}
  @ConPermiso('sitio') conPermiso() {}
  sinNada() {}
  @AbiertoAlRevisor() propia() {}
  @OptionalAuth() opcional() {}
}

type Rol = 'SUPERADMIN' | 'OPERATOR' | 'MARKETING' | 'REVISOR';

function guardGlobal(rol: Rol, permisos: string[] = []) {
  const prisma = { platformAdmin: { findUnique: jest.fn().mockResolvedValue({ id: 'a-1', role: rol, isActive: true, permisos }) } };
  const auth = { verifyToken: jest.fn().mockReturnValue({ sub: 'a-1', type: 'platform_admin' }) };
  return new AuthGuard(new Reflector(), prisma as never, auth as never);
}

function pedido(metodo: keyof Rutas) {
  const request: { headers: Record<string, string>; user?: unknown } = { headers: { authorization: 'Bearer un-token' } };
  const contexto = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => Rutas.prototype[metodo],
    getClass: () => Rutas,
  } as unknown as ExecutionContext;
  return { request, contexto };
}

describe('Rol REVISOR — el guard global le cierra todo lo que no la nombra', () => {
  it.each(['lectura', 'deFundadores', 'conPermiso', 'sinNada'] as const)('la ruta «%s» responde 403', async (metodo) => {
    const { request, contexto } = pedido(metodo);
    await expect(guardGlobal('REVISOR').canActivate(contexto)).rejects.toBeInstanceOf(ForbiddenException);
    expect(request.user).toBeUndefined();
  });

  it('un permiso no le abre nada: el permiso «sitio» no la deja entrar a la ruta que lo pide', async () => {
    const { contexto } = pedido('conPermiso');
    await expect(guardGlobal('REVISOR', ['sitio']).canActivate(contexto)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('pasa por la ruta que la nombra, y queda identificada como REVISOR', async () => {
    const { request, contexto } = pedido('propia');
    await expect(guardGlobal('REVISOR').canActivate(contexto)).resolves.toBe(true);
    expect(request.user).toMatchObject({ type: 'platform_admin', adminRole: 'REVISOR' });
  });

  it('en una ruta de sesión opcional sigue como anónima: no se la identifica', async () => {
    const { request, contexto } = pedido('opcional');
    await expect(guardGlobal('REVISOR').canActivate(contexto)).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it.each(['SUPERADMIN', 'OPERATOR', 'MARKETING'] as const)('al rol %s el guard global no le cambia nada', async (rol) => {
    for (const metodo of ['lectura', 'deFundadores', 'conPermiso', 'sinNada', 'propia'] as const) {
      const { request, contexto } = pedido(metodo);
      await expect(guardGlobal(rol).canActivate(contexto)).resolves.toBe(true);
      expect(request.user).toMatchObject({ adminRole: rol });
    }
  });
});

describe('Rol REVISOR — PlatformAdminGuard, el segundo candado', () => {
  const guard = new PlatformAdminGuard(new Reflector());
  const contexto = (metodo: keyof Rutas, permisos: string[] = []) => ({
    switchToHttp: () => ({ getRequest: () => ({ user: { type: 'platform_admin', adminId: 'a-1', adminRole: 'REVISOR', permisos } }) }),
    getHandler: () => Rutas.prototype[metodo],
    getClass: () => Rutas,
  }) as unknown as ExecutionContext;

  it('rechaza todo lo que no la nombra, también con un permiso habilitado', () => {
    for (const metodo of ['lectura', 'deFundadores', 'conPermiso', 'sinNada'] as const) {
      expect(() => guard.canActivate(contexto(metodo, ['sitio']))).toThrow(ForbiddenException);
    }
  });

  it('deja pasar la ruta que la nombra', () => {
    expect(guard.canActivate(contexto('propia'))).toBe(true);
  });
});

describe('Rol REVISOR — la lista de lo que puede usar es cerrada', () => {
  // Todos los controladores de la API, leídos del disco: una ruta nueva con el decorador rompe este test y obliga a decidirlo.
  const archivos = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : ruta.endsWith('.ts') && !ruta.endsWith('.spec.ts') ? [ruta] : [];
  });
  const SRC = join(__dirname, '..', '..', 'src');

  it('solo dos rutas llevan @AbiertoAlRevisor: su sesión y salir de la contraseña temporal', () => {
    const usos = archivos(SRC)
      .filter((f) => !f.endsWith('platform-role.decorator.ts'))
      .flatMap((f) => {
        const lineas = readFileSync(f, 'utf8').split(/\r?\n/);
        return lineas.flatMap((l, i) => {
          if (!/^\s*@AbiertoAlRevisor\(\)/.test(l)) return [];
          // El método es la primera línea de código (no decorador ni comentario) que sigue.
          const metodo = lineas.slice(i + 1).find((x) => x.trim() !== '' && !/^\s*(@|\/\/)/.test(x)) ?? '';
          return [`${f.slice(SRC.length + 1).replace(/\\/g, '/')}:${/^\s*(?:async\s+)?(\w+)\(/.exec(metodo)?.[1] ?? '?'}`];
        });
      })
      .sort();
    expect(usos).toEqual(['auth/auth.controller.ts:getMe', 'platform/platform.controller.ts:changeOwnPassword']);
  });

  it('esas dos rutas llevan de verdad la marca que mira el guard', () => {
    const marca = (clase: { prototype: object }, metodo: string) =>
      Reflect.getMetadata('abiertoAlRevisor', (clase.prototype as Record<string, unknown>)[metodo] as object);
    expect(marca(AuthController, 'getMe')).toBe(true);
    expect(marca(PlatformController, 'changeOwnPassword')).toBe(true);
    // Y una cualquiera del super panel, no.
    expect(marca(PlatformController, 'overview')).toBeUndefined();
  });
});

describe('Rol REVISOR — entra sin el código por mail, y solo ella', () => {
  const entrar = async (rol: Rol, env: Record<string, string>) => {
    const passwordHash = await argon2.hash('una-clave-de-prueba-123', { type: argon2.argon2id });
    const admin = { id: 'a-1', name: 'Revisión', email: 'revision@orbita.site', role: rol, isActive: true, failedLoginAttempts: 0, lockedUntil: null, passwordHash, permisos: [] };
    const prisma = {
      platformAdmin: { findUnique: jest.fn().mockResolvedValue(admin), update: jest.fn().mockResolvedValue({}) },
      platformAdminLoginCode: { create: jest.fn().mockResolvedValue({ id: 'c-1' }) },
      member: { findFirst: jest.fn().mockResolvedValue(null) },
      refreshToken: { create: jest.fn().mockResolvedValue({ id: 'r-1' }) },
    };
    const mail = { sendPlatformAdminLoginCode: jest.fn().mockResolvedValue(undefined) };
    const config = {
      getOrThrow: jest.fn().mockReturnValue('test-secret-de-al-menos-32-caracteres'),
      get: jest.fn().mockImplementation((k: string) => env[k]),
    };
    const svc = new AuthService(prisma as never, mail as never, config as never);
    const resultado = (await svc.login({ email: admin.email, password: 'una-clave-de-prueba-123' } as never)) as unknown as Record<string, unknown>;
    return { resultado, prisma, mail };
  };

  it('en producción, con la contraseña bien, recibe la sesión directo y no se manda ningún código', async () => {
    const { resultado, prisma, mail } = await entrar('REVISOR', { NODE_ENV: 'production' });
    expect(resultado.type).toBe('platform_admin');
    expect(resultado.token).toEqual(expect.any(String));
    expect(resultado.refreshToken).toEqual(expect.any(String));
    expect(resultado.admin).toMatchObject({ role: 'REVISOR', permisos: [] });
    expect(prisma.platformAdminLoginCode.create).not.toHaveBeenCalled();
    expect(mail.sendPlatformAdminLoginCode).not.toHaveBeenCalled();
  });

  it.each(['SUPERADMIN', 'OPERATOR', 'MARKETING'] as const)('en producción, al rol %s se le sigue pidiendo el código', async (rol) => {
    const { resultado, prisma, mail } = await entrar(rol, { NODE_ENV: 'production' });
    expect(resultado).toEqual({ type: 'platform_admin_mfa_required', email: 'revision@orbita.site' });
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(mail.sendPlatformAdminLoginCode).toHaveBeenCalledTimes(1);
  });
});

describe('Rol REVISOR — su contraseña', () => {
  const armar = async (admin: Record<string, unknown>) => {
    const passwordHash = await argon2.hash('la-actual-1234', { type: argon2.argon2id });
    const prisma = {
      platformAdmin: { findUnique: jest.fn().mockResolvedValue({ id: 'a-1', email: 'revision@orbita.site', personalEmail: null, passwordHash, ...admin }), update: jest.fn().mockResolvedValue({}) },
      platformAdminLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const mail = { sendPasswordChanged: jest.fn().mockResolvedValue(true) };
    const svc = new PlatformService(prisma as never, mail as never, {} as never, { get: jest.fn() } as never);
    return { svc, prisma };
  };

  it('con la temporal puede elegir la definitiva (lo hace alguien del equipo, una vez)', async () => {
    const { svc, prisma } = await armar({ role: 'REVISOR', hasTempPassword: true });
    await expect(svc.changeOwnPassword('a-1', { currentPassword: 'la-actual-1234', newPassword: 'la-definitiva-5678' } as never)).resolves.toEqual({ message: 'Contraseña actualizada' });
    expect(prisma.platformAdmin.update.mock.calls[0][0].data).toMatchObject({ hasTempPassword: false });
  });

  it('después ya no la puede cambiar: quien revisa en una tienda no deja afuera a quien revisa en la otra', async () => {
    const { svc, prisma } = await armar({ role: 'REVISOR', hasTempPassword: false });
    await expect(svc.changeOwnPassword('a-1', { currentPassword: 'la-actual-1234', newPassword: 'otra-clave-9999' } as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.platformAdmin.update).not.toHaveBeenCalled();
  });

  it('a los demás roles no les cambia nada', async () => {
    const { svc } = await armar({ role: 'OPERATOR', hasTempPassword: false });
    await expect(svc.changeOwnPassword('a-1', { currentPassword: 'la-actual-1234', newPassword: 'otra-clave-9999' } as never)).resolves.toEqual({ message: 'Contraseña actualizada' });
  });
});

describe('Rol REVISOR — se crea desde Admins y no se le habilita nada', () => {
  it('el rol se acepta al crear o editar un admin', async () => {
    const dto = plainToInstance(UpsertPlatformAdminDto, { name: 'Revisión de las tiendas', email: 'revision@orbita.site', role: 'REVISOR' });
    expect(await validate(dto)).toEqual([]);
    const otro = plainToInstance(UpsertPlatformAdminDto, { name: 'x', email: 'x@orbita.site', role: 'DUEÑO' });
    expect((await validate(otro)).map((e) => e.property)).toContain('role');
  });

  it('aunque el pedido traiga permisos, se guarda sin ninguno', async () => {
    const prisma = {
      platformAdmin: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'a-9', ...data })) },
      platformAdminLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const svc = new PlatformService(prisma as never, {} as never, {} as never, { get: jest.fn() } as never);
    await svc.createAdmin('ceo', { name: 'Revisión', email: 'revision@orbita.site', role: 'REVISOR', permisos: ['sitio'] } as never);
    expect(prisma.platformAdmin.create.mock.calls[0][0].data).toMatchObject({ role: 'REVISOR', permisos: [] });
  });
});

describe('Rol REVISOR — no recibe avisos de verdad en el teléfono', () => {
  it('ningún evento del equipo la tiene entre quienes lo reciben', () => {
    for (const evento of Object.keys(EVENTOS_DEL_EQUIPO) as EventoDelEquipo[]) {
      expect(EVENTOS_DEL_EQUIPO[evento].roles as readonly string[]).not.toContain('REVISOR');
      expect(leCorrespondeAlRol('REVISOR', evento)).toBe(false);
    }
  });
});
