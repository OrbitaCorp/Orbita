/**
 * Varios espacios con la misma cuenta (src/auth/espacios.ts), contra Postgres:
 * sumar un negocio a una cuenta que ya existe, elegir a cuál entrar en el login,
 * pasar de uno a otro y que cambiar la contraseña valga para los dos.
 */
import { PrismaClient } from '@prisma/client';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { OnboardingService } from '../src/onboarding/onboarding.service';
import { createTestApp, closeTestApp } from './helpers/test-app';

const CLAVE = 'Test1234!';
const API = '/api/v1';

describe('Varios espacios con la misma cuenta (e2e)', () => {
  const prisma = new PrismaClient();
  const email = `espacios-${Date.now()}@test.com`;
  const ref = `e2e-espacios-${Date.now()}`;
  let app: INestApplication;
  let uno: { id: string; memberId: string };
  let dos: { id: string; memberId: string };

  const post = (ruta: string, body: object, token?: string) => {
    const r = request(app.getHttpServer()).post(`${API}${ruta}`).send(body);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };

  beforeAll(async () => {
    app = await createTestApp();
    const alta = await post('/onboarding/register-business', { ownerName: 'Ana', email, password: CLAVE, businessName: 'Espacio Uno' });
    uno = { id: alta.body.business.id, memberId: alta.body.member.id };

    await prisma.pendingSignup.create({ data: { preapprovalId: ref, payload: {} } });
    const sumado = await app.get(OnboardingService).registerBusiness(
      { ownerName: 'Ana', email, password: 'no-se-usa', businessName: 'Espacio Dos' } as never, undefined, { memberId: uno.memberId, pendiente: ref },
    );
    dos = { id: sumado.business.id, memberId: sumado.member.id };
  }, 60_000);

  afterAll(async () => {
    await prisma.business.updateMany({ where: { id: { in: [uno?.id, dos?.id].filter(Boolean) as string[] } }, data: { deletedAt: new Date() } });
    await prisma.$disconnect();
    await closeTestApp();
  });

  it('el segundo negocio comparte la contraseña, y el mismo pago no crea un tercero', async () => {
    const miembros = await prisma.member.findMany({ where: { email } });
    expect(miembros).toHaveLength(2);
    expect(miembros[0].passwordHash).toBe(miembros[1].passwordHash);
    await expect(app.get(OnboardingService).registerBusiness(
      { ownerName: 'Ana', email, password: 'x', businessName: 'Espacio Tres' } as never, undefined, { memberId: uno.memberId, pendiente: ref },
    )).rejects.toThrow();
    expect(await prisma.member.count({ where: { email } })).toBe(2);
  });

  it('el alta avisa que el email ya tiene cuenta y comprueba su contraseña', async () => {
    const r = await request(app.getHttpServer()).get(`${API}/onboarding/check-email`).query({ email });
    expect(r.body).toEqual({ available: false, cuentaExistente: true });
    expect((await post('/auth/cuenta-existente', { email, password: CLAVE })).body).toEqual({ valida: true });
    expect((await post('/auth/cuenta-existente', { email, password: 'otra-clave-1' })).body).toEqual({ valida: false });
  });

  it('elige al entrar, cambia desde el panel y la contraseña nueva vale para los dos', async () => {
    const login = await post('/auth/login', { email, password: CLAVE });
    expect(login.body.type).toBe('elegir_espacio');
    expect(login.body.espacios.map((e: { id: string }) => e.id).sort()).toEqual([uno.id, dos.id].sort());
    expect(login.body.token).toBeUndefined();

    const elegido = await post('/auth/elegir-espacio', { ticket: login.body.ticket, businessId: dos.id });
    expect(elegido.status).toBe(200);
    expect(elegido.body.business.id).toBe(dos.id);

    // El ticket no sirve como sesión.
    const conTicket = await request(app.getHttpServer()).get(`${API}/auth/me`).set('Authorization', `Bearer ${login.body.ticket}`);
    expect(conTicket.status).toBe(401);

    const lista = await request(app.getHttpServer()).get(`${API}/auth/espacios`).set('Authorization', `Bearer ${elegido.body.token}`);
    expect(lista.body.actual).toBe(dos.id);
    expect(lista.body.espacios.map((e: { id: string }) => e.id)).toEqual([dos.id, uno.id]);

    const cambio = await post('/auth/cambiar-espacio', { businessId: uno.id }, elegido.body.token);
    expect(cambio.status).toBe(200);
    expect(cambio.body.member.id).toBe(uno.memberId);

    const antes = await prisma.member.findUniqueOrThrow({ where: { id: uno.memberId } });
    const nueva = await post('/member-profile/change-password', { currentPassword: CLAVE, newPassword: 'Nueva1234!' }, cambio.body.token);
    expect(nueva.status).toBeLessThan(300);
    const despues = await prisma.member.findMany({ where: { email } });
    expect(new Set(despues.map((m) => m.passwordHash)).size).toBe(1);
    expect(despues[0].passwordHash).not.toBe(antes.passwordHash);
  });

  it('si en uno la contraseña la pone otra persona, desde ahí no se llega al otro', async () => {
    const login = await post('/auth/login', { email, password: 'Nueva1234!' });
    const enDos = await post('/auth/elegir-espacio', { ticket: login.body.ticket, businessId: dos.id });
    await prisma.member.update({ where: { id: dos.memberId }, data: { passwordHash: '$argon2id$puesta-por-otro' } });

    const cambio = await post('/auth/cambiar-espacio', { businessId: uno.id }, enDos.body.token);
    expect(cambio.status).toBe(403);
    // Y el ticket que había salido antes tampoco abre ese espacio.
    expect((await post('/auth/elegir-espacio', { ticket: login.body.ticket, businessId: dos.id })).status).toBe(401);
  });
});
