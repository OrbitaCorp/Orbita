import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { AuthService } from '../../src/auth/auth.service';

// Varios espacios con la misma cuenta (src/auth/espacios.ts). Lo que se protege:
//  - con más de un espacio no hay sesión hasta elegir, y solo se puede elegir
//    uno de los que esa persona demostró que son suyos;
//  - el vínculo es la contraseña compartida (mismo hash), nunca el email solo:
//    el dueño de un negocio puede entrar como alguien de su equipo, y desde ahí
//    no puede pasar al negocio propio de esa persona;
//  - cambiar la contraseña vale para todos los espacios de la cuenta.
// Prisma en memoria; argon2 y jwt reales.

jest.setTimeout(30_000);

const SECRETO = 'test-secret-de-al-menos-32-caracteres';
const CONFIG = { getOrThrow: () => SECRETO, get: () => undefined } as any;
const EMAIL = 'ana@x.com';

interface Fila { [k: string]: any }
const negocio = (id: string, extra: Fila = {}) => ({ id, name: `Negocio ${id}`, subdomain: id, mode: 'FULL', industry: 'tienda', subrubros: [], deletedAt: null, ...extra });
const miembro = (id: string, passwordHash: string | null, extra: Fila = {}): Fila => ({
  id, email: EMAIL, name: 'Ana', businessId: `n-${id}`, business: negocio(`n-${id}`), passwordHash, googleId: null,
  status: 'ACTIVE', hasTempPassword: false, tempPasswordExpiresAt: null, invitationTokenExpiresAt: null,
  lockedUntil: null, failedLoginAttempts: 0, readOnly: false, role: { name: 'owner', rolePermissions: [] }, ...extra,
});

/** Lo justo de un `where` de Prisma para estas consultas. */
function cumple(fila: Fila, where: Fila): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return (v as Fila[]).some((w) => cumple(fila, w));
    if (v && typeof v === 'object' && 'in' in v) return v.in.includes(fila[k]);
    if (v && typeof v === 'object' && 'not' in v) return fila[k] !== v.not;
    if (v && typeof v === 'object') return cumple(fila[k] ?? {}, v);
    return fila[k] === v;
  });
}

function armar(filas: Fila[]) {
  const cerradas: string[] = [];
  const prisma = {
    platformAdmin: { findUnique: jest.fn().mockResolvedValue(null) },
    member: {
      findMany: jest.fn(async ({ where }: Fila) => filas.filter((f) => cumple(f, where))),
      findFirst: jest.fn(async ({ where }: Fila) => filas.find((f) => cumple(f, where)) ?? null),
      findUnique: jest.fn(async ({ where }: Fila) => filas.find((f) => f.id === where.id) ?? null),
      update: jest.fn(async ({ where, data }: Fila) => Object.assign(filas.find((f) => f.id === where.id)!, data)),
      updateMany: jest.fn(async ({ where, data }: Fila) => {
        const tocadas = filas.filter((f) => cumple(f, where));
        tocadas.forEach((f) => Object.assign(f, data));
        return { count: tocadas.length };
      }),
    },
    refreshToken: {
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn(async ({ where }: Fila) => { cerradas.push(where.userId); return { count: 1 }; }),
    },
  };
  return { auth: new AuthService(prisma as any, {} as any, CONFIG), prisma, cerradas };
}

const entrar = (auth: AuthService, password: string) => auth.login({ email: EMAIL, password } as any);

describe('login con más de un espacio', () => {
  it('la misma contraseña en dos: pide elegir, sin sesión, y los deja como una sola cuenta', async () => {
    const filas = [miembro('a', await argon2.hash('clave-comun')), miembro('b', await argon2.hash('clave-comun'))];
    const { auth, prisma } = armar(filas);
    const r: any = await entrar(auth, 'clave-comun');

    expect(r.type).toBe('elegir_espacio');
    expect(r.espacios.map((e: Fila) => e.id)).toEqual(['n-a', 'n-b']);
    expect(r).not.toHaveProperty('token');
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(filas[0].passwordHash).toBe(filas[1].passwordHash);

    await expect(auth.elegirEspacio(r.ticket, 'n-b')).resolves.toMatchObject({ type: 'member', member: { id: 'b' }, business: { id: 'n-b' } });
  });

  it('con contraseñas distintas entra derecho al que coincide y no vincula nada', async () => {
    const filas = [miembro('a', await argon2.hash('clave-a')), miembro('b', await argon2.hash('clave-b'))];
    const { auth, prisma } = armar(filas);
    await expect(entrar(auth, 'clave-b')).resolves.toMatchObject({ type: 'member', business: { id: 'n-b' } });
    expect(prisma.member.updateMany).not.toHaveBeenCalled();
  });

  it('un espacio eliminado, bloqueado o de solo lectura no se ofrece', async () => {
    const hash = await argon2.hash('clave-comun');
    const { auth } = armar([
      miembro('a', hash),
      miembro('b', hash, { business: negocio('n-b', { deletedAt: new Date() }) }),
      miembro('c', hash, { lockedUntil: new Date(Date.now() + 60_000) }),
      miembro('d', hash, { readOnly: true }),
    ]);
    await expect(entrar(auth, 'clave-comun')).resolves.toMatchObject({ type: 'member', business: { id: 'n-a' } });
  });

  it('una temporal igual a la propia se ofrece, pero no se vincula', async () => {
    const filas = [miembro('a', await argon2.hash('clave-comun')), miembro('b', await argon2.hash('clave-comun'), { hasTempPassword: true, tempPasswordExpiresAt: new Date(Date.now() + 60_000) })];
    const { auth } = armar(filas);
    expect((await entrar(auth, 'clave-comun') as any).type).toBe('elegir_espacio');
    expect(filas[0].passwordHash).not.toBe(filas[1].passwordHash);
  });

  it('con Google también elige, y recién ahí se guarda la cuenta de Google', async () => {
    const filas = [miembro('a', await argon2.hash('x')), miembro('b', null)];
    const { auth } = armar(filas);
    const r: any = await auth.googleLoginApex({ googleId: 'g-1', email: EMAIL } as any);
    expect(r.type).toBe('elegir_espacio');
    expect(filas.map((f) => f.googleId)).toEqual([null, null]);
    await auth.elegirEspacio(r.ticket, 'n-b');
    expect(filas.map((f) => f.googleId)).toEqual([null, 'g-1']);
  });
});

describe('el ticket de elegir espacio', () => {
  const dos = async () => {
    const hash = await argon2.hash('clave-comun');
    const filas = [miembro('a', hash), miembro('b', hash), miembro('ajeno', hash, { email: 'otra@x.com' })];
    const armado = armar(filas);
    return { ...armado, filas, ticket: ((await entrar(armado.auth, 'clave-comun')) as any).ticket as string };
  };

  it('no abre un espacio que no estaba en la lista', async () => {
    const { auth, ticket } = await dos();
    await expect(auth.elegirEspacio(ticket, 'n-ajeno')).rejects.toThrow(UnauthorizedException);
  });

  it('deja de servir si cambió la contraseña, si venció o si no es un ticket', async () => {
    const { auth, ticket, filas } = await dos();
    const viejo = jwt.sign({ type: 'elegir_espacio', m: [{ id: 'a', h: 'x' }] }, SECRETO, { expiresIn: -1 });
    const acceso = jwt.sign({ type: 'member', sub: 'a', businessId: 'n-a' }, SECRETO);
    await expect(auth.elegirEspacio(viejo, 'n-a')).rejects.toThrow(UnauthorizedException);
    await expect(auth.elegirEspacio(acceso, 'n-a')).rejects.toThrow(UnauthorizedException);
    filas[1].passwordHash = 'otra';
    await expect(auth.elegirEspacio(ticket, 'n-b')).rejects.toThrow(UnauthorizedException);
  });
});

describe('cambiar de espacio desde el panel', () => {
  it('lista los de la cuenta, con el actual primero, y pasa a otro', async () => {
    const { auth } = armar([miembro('a', 'H'), miembro('b', 'H')]);
    const r = await auth.misEspacios('b');
    expect(r.actual).toBe('n-b');
    expect(r.espacios.map((e) => e.id)).toEqual(['n-b', 'n-a']);
    await expect(auth.cambiarEspacio('b', 'n-a')).resolves.toMatchObject({ type: 'member', member: { id: 'a' } });
  });

  it('el mismo email con otra contraseña no alcanza: ni se lista ni se puede pasar', async () => {
    const { auth, prisma } = armar([miembro('empleada', 'H1'), miembro('propio', 'H2')]);
    expect((await auth.misEspacios('empleada')).espacios).toHaveLength(1);
    await expect(auth.cambiarEspacio('empleada', 'n-propio')).rejects.toThrow(ForbiddenException);
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('con una contraseña temporal, que la puso otro, no se pasa a ningún lado', async () => {
    const { auth } = armar([miembro('a', 'H', { hasTempPassword: true }), miembro('b', 'H')]);
    expect((await auth.misEspacios('a')).espacios).toHaveLength(1);
    await expect(auth.cambiarEspacio('a', 'n-b')).rejects.toThrow(ForbiddenException);
  });
});

describe('la contraseña es una sola para toda la cuenta', () => {
  it('al cambiarla se actualizan los otros espacios y se cierran sus sesiones; los ajenos quedan igual', async () => {
    const filas = [miembro('a', 'NUEVA'), miembro('b', 'VIEJA'), miembro('aparte', 'OTRA'), miembro('ajeno', 'VIEJA', { email: 'otra@x.com' })];
    const { auth, cerradas } = armar(filas);
    await auth.propagarClave({ id: 'a', email: EMAIL, hashAnterior: 'VIEJA' }, 'NUEVA');
    expect(filas.map((f) => f.passwordHash)).toEqual(['NUEVA', 'NUEVA', 'OTRA', 'VIEJA']);
    expect(cerradas).toEqual(['b']);
  });
});

describe('verificarCuentaExistente (sumar un espacio desde el alta)', () => {
  it('con la contraseña correcta devuelve la cuenta; con otra, null y cuenta el intento', async () => {
    const hash = await argon2.hash('la-de-siempre');
    const filas = [miembro('a', hash)];
    const { auth } = armar(filas);
    await expect(auth.verificarCuentaExistente(EMAIL, 'la-de-siempre')).resolves.toEqual({ id: 'a', name: 'Ana', passwordHash: hash });
    await expect(auth.verificarCuentaExistente(EMAIL, 'cualquiera')).resolves.toBeNull();
    expect(filas[0].failedLoginAttempts).toBe(1);
  });

  it('bloqueada: lo dice, aunque la contraseña sea la correcta', async () => {
    const { auth } = armar([miembro('a', await argon2.hash('x'), { lockedUntil: new Date(Date.now() + 60_000) })]);
    await expect(auth.verificarCuentaExistente(EMAIL, 'x')).rejects.toThrow(/bloquead/i);
  });
});
