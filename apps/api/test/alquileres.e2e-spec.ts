import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createTestApp, closeTestApp } from './helpers/test-app';
import { SEED_USERS, SEED_BUSINESS_SLUG } from './helpers/test-users';
import { PrismaService } from '../src/prisma/prisma.service';
import { fechaYMinutos, sumarDias } from '../src/reservas/dominio/tiempo';

// Los módulos de Alquileres contra Postgres de verdad: lo que ningún mock prueba.
//
// - Un alquiler por mes ocupa el calendario, y con una reserva a la vez entra uno solo de los dos.
// - Si el alquiler choca con algo, no queda nada a medias (la transacción se deshace entera).
// - «Avisame si se libera»: el mismo pedido varias veces a la vez deja uno.
// - Dos que guardan sobre la misma versión: el segundo recibe 409.
// - Un turno fijo saltea lo ocupado, y soltar una fecha no toca las otras.
//
// Usa el negocio seed (zapatoslorena), como reservas.e2e-spec.ts, y limpia todo lo que crea. Si ese negocio ya tenía
// configuración de Alquileres, la deja como estaba. Los clientes van sin email; al negocio seed sí se le intenta avisar (en dev, Resend no entrega).
const SITIO = `/api/v1/storefront/${SEED_BUSINESS_SLUG}`;
const TODO_EL_DIA = Object.fromEntries(['0', '1', '2', '3', '4', '5', '6'].map((d) => [d, [[0, 1440]]]));
const uuid = () => crypto.randomUUID();

describe('Alquileres (e2e)', () => {
  // Cada pedido cruza hasta la base de dev: una serie son ocho reservas seguidas y tarda.
  jest.setTimeout(150_000);
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let businessId: string;
  let cancha: string;
  let casa: string;
  let configDeAntes: Prisma.ReservaConfigGetPayload<object> | null;
  const hoy = fechaYMinutos(new Date()).fecha;
  const d = (n: number) => sumarDias(hoy, n);

  const http = () => request(app.getHttpServer());
  const yo = () => ({ Authorization: `Bearer ${token}` });
  const registro = (r: Record<string, unknown>) => http().post('/api/v1/alquileres/registros').set(yo()).send(r);
  const cambiar = (id: string, c: Record<string, unknown>) => http().patch(`/api/v1/alquileres/registros/${id}`).set(yo()).send(c);
  const contrato = (inicio: string, fin?: string) => ({ tipo: 'contrato', recursoId: casa, datos: { inquilino: '[e2e] Brenda', telefono: '3757 55-0001', inicio, ...(fin ? { fin } : {}), diaPago: 10, precios: [{ desde: inicio.slice(0, 7), monto: 480000 }], cadaMeses: 0, indice: 'A convenir', deposito: 0, pagos: [] } });
  const estadia = (fecha: string, fechaHasta: string) => http().post(`${SITIO}/reservas/reservar`).send({ modulo: 'ALQUILERES', recursoId: casa, fecha, fechaHasta, clave: uuid(), cliente: { nombre: '[e2e] Camila', telefono: '3757 55-0002' } });
  const turno = (fecha: string, inicioMinutos: number) => http().post('/api/v1/reservas').set(yo()).send({ modulo: 'ALQUILERES', recursoId: cancha, fecha, inicioMinutos, duracionMinutos: 60, clave: uuid(), cliente: { nombre: '[e2e] Pepe', telefono: '3757 55-0003' } });
  const cancelar = (id: string) => http().post(`/api/v1/reservas/${id}/cancelar`).set(yo()).send({});
  const pedirAviso = (x: Record<string, unknown> = {}) => http().post(`${SITIO}/alquileres/espera`).send({ recursoId: cancha, fecha: d(3), inicio: 1200, fin: 1260, nombre: '[e2e] Rocío', telefono: '3757 55-0004', ...x });
  const bloqueosDeCasa = () => prisma.reservaBloqueo.count({ where: { businessId, recursoId: casa } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    const res = await http().post('/api/v1/auth/login').send({ email: SEED_USERS.owner.email, password: SEED_USERS.owner.password });
    token = res.body.token;
    businessId = res.body.business.id;
    configDeAntes = await prisma.reservaConfig.findFirst({ where: { businessId, modulo: 'ALQUILERES' } });
    const config = await http().put('/api/v1/reservas/config').set(yo()).send({
      modulo: 'ALQUILERES', horario: TODO_EL_DIA, anticipacionMinimaMinutos: 0, anticipacionMaximaDias: 365, cancelacionHastaHoras: 0, maximoActivasPorCliente: 0, confirmacion: 'AUTOMATICA',
      datos: { alquileres: { modulos: { huecos: true } } },
    });
    expect(config.status).toBe(200);
    const c = await http().post('/api/v1/reservas/recursos').set(yo()).send({ modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: '[e2e] Cancha', duracionMinutos: 60, precio: 8000, maximoSeguidos: 2 });
    expect(c.status).toBe(201);
    cancha = c.body.id;
    const a = await http().post('/api/v1/reservas/recursos').set(yo()).send({ modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO', nombre: '[e2e] Casa', precio: 50000, datos: { checkIn: 840, checkOut: 600, nochesMinimas: 1, nochesMaximas: 60 } });
    expect(a.status).toBe(201);
    casa = a.body.id;
  });

  afterAll(async () => {
    const recursos = [cancha, casa].filter(Boolean);
    if (recursos.length) {
      const ids = (await prisma.reserva.findMany({ where: { businessId, recursoId: { in: recursos } }, select: { id: true } })).map((r) => r.id);
      await prisma.alquilerRegistro.deleteMany({ where: { businessId, OR: [{ recursoId: { in: recursos } }, { reservaId: { in: ids } }] } });
      await prisma.reservaHistorial.deleteMany({ where: { businessId, reservaId: { in: ids } } });
      await prisma.reservaBloqueo.deleteMany({ where: { businessId, recursoId: { in: recursos } } });
      await prisma.reserva.deleteMany({ where: { businessId, id: { in: ids } } });
      await prisma.reservaRecurso.deleteMany({ where: { businessId, id: { in: recursos } } });
      await prisma.customer.deleteMany({ where: { businessId, firstName: { startsWith: '[e2e]' } } });
    }
    if (businessId) {
      if (configDeAntes) await prisma.reservaConfig.update({ where: { id: configDeAntes.id }, data: { datos: configDeAntes.datos ?? Prisma.DbNull, horario: configDeAntes.horario ?? {}, anticipacionMinimaMinutos: configDeAntes.anticipacionMinimaMinutos, anticipacionMaximaDias: configDeAntes.anticipacionMaximaDias, cancelacionHastaHoras: configDeAntes.cancelacionHastaHoras, maximoActivasPorCliente: configDeAntes.maximoActivasPorCliente, confirmacion: configDeAntes.confirmacion } });
      else await prisma.reservaConfig.deleteMany({ where: { businessId, modulo: 'ALQUILERES' } });
    }
    await closeTestApp();
  });

  describe('alquilar por mes un alojamiento', () => {
    it('ocupa las noches en el sitio, no se quita como un bloqueo, y al terminarlo se libera', async () => {
      const c = await registro(contrato(d(10), d(40)));
      expect(c.status).toBe(201);
      const noches = await http().get(`${SITIO}/reservas/disponibilidad/noches`).query({ modulo: 'ALQUILERES', recursoId: casa, desde: d(5), hasta: d(45) });
      expect(noches.body.ocupadas).toEqual(expect.arrayContaining([d(10), d(25), d(39)]));
      expect(noches.body.ocupadas).not.toContain(d(9));
      expect(noches.body.ocupadas).not.toContain(d(40));
      const pisada = await estadia(d(20), d(22));
      expect([pisada.status, pisada.body.message]).toEqual([400, 'Esas noches no están disponibles. Elegí otras fechas.']);
      expect((await http().delete(`/api/v1/reservas/bloqueos/${c.body.id}`).set(yo())).body.message).toMatch(/alquilado por mes/);

      const t = await cambiar(c.body.id, { version: 1, estado: 'terminado', datos: { ...c.body.datos, terminadoEl: d(12) } });
      expect(t.status).toBe(200);
      expect((await estadia(d(20), d(22))).status).toBe(201);
      expect((await http().delete(`/api/v1/alquileres/registros/${c.body.id}`).set(yo())).status).toBe(200);
      expect(await bloqueosDeCasa()).toBe(0);
    });

    it('con una reserva en el medio se rechaza y no queda ni el contrato ni el bloqueo', async () => {
      const r = await registro(contrato(d(15)));
      expect(r.status).toBe(400);
      expect(r.body.message).toMatch(/ya hay una reserva de \[e2e\] Camila/);
      expect(await bloqueosDeCasa()).toBe(0);
      expect(await prisma.alquilerRegistro.count({ where: { businessId, recursoId: casa } })).toBe(0);
    });

    it('un alquiler y una reserva de las mismas noches a la vez: entra uno solo, siempre', async () => {
      for (let i = 0; i < 4; i++) {
        const desde = d(60 + i * 12);
        const [c, r] = await Promise.all([registro(contrato(desde, sumarDias(desde, 10))), estadia(sumarDias(desde, 3), sumarDias(desde, 5))]);
        expect([c.status === 201, r.status === 201].filter(Boolean)).toHaveLength(1);
      }
    });
  });

  describe('turno fijo', () => {
    it('saltea lo ocupado; soltar una fecha deja las otras y ese lugar se puede vender', async () => {
      const dia = (new Date(`${d(4)}T12:00:00Z`).getUTCDay() + 6) % 7;
      expect((await turno(d(11), 1320)).status).toBe(201);
      const s = await http().post('/api/v1/alquileres/series').set(yo()).send({ recursoId: cancha, clienteNombre: '[e2e] Los del fijo', telefono: '3757 55-0005', dia, inicio: 1320, fin: 1380, desde: d(4) });
      expect(s.status).toBe(201);
      const turnos = s.body.datos.turnos as { fecha: string; reservaId?: string; motivo?: string }[];
      expect(turnos).toHaveLength(8);
      expect(turnos.filter((t) => !t.reservaId).map((t) => t.fecha)).toEqual([d(11)]);
      const suelta = turnos.find((t) => t.fecha === d(18))!;
      expect((await cancelar(suelta.reservaId!)).status).toBeLessThan(300);
      expect((await turno(d(18), 1320)).status).toBe(201);
      expect(await prisma.reserva.count({ where: { id: { in: turnos.flatMap((t) => (t.reservaId ? [t.reservaId] : [])) }, estado: 'CONFIRMADA' } })).toBe(6);
      const fin = await http().post(`/api/v1/alquileres/series/${s.body.id}/terminar`).set(yo()).send({});
      expect(fin.status).toBeLessThan(300);
    });
  });

  describe('llenar huecos', () => {
    let reserva: string;

    it('el sitio ofrece avisar; si está libre, dice que lo reserve', async () => {
      expect((await http().get(`${SITIO}/alquileres/espera`)).body).toEqual({ abierta: true });
      const r = await pedirAviso();
      expect(r.status).toBe(409);
      expect(r.body.message).toMatch(/Está libre/);
    });

    it('el mismo pedido cuatro veces a la vez deja uno solo, y el panel lo ve', async () => {
      const t = await turno(d(3), 1200);
      expect(t.status).toBe(201);
      reserva = t.body.id;
      const l = await Promise.all([pedirAviso(), pedirAviso({ telefono: '+54 9 3757 550004' }), pedirAviso(), pedirAviso()]);
      expect(l.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      const lista = await http().get('/api/v1/alquileres/registros').set(yo());
      const esperas = lista.body.data.filter((x: { tipo: string; recursoId: string }) => x.tipo === 'espera' && x.recursoId === cancha);
      expect(esperas).toHaveLength(1);
      expect(esperas[0]).toMatchObject({ estado: 'esperando', fecha: d(3), datos: { inicio: 1200, fin: 1260, nombre: '[e2e] Rocío' } });
    });

    it('se cancela, se ofrece y se anota a quién; el que guarda sobre una versión vieja recibe 409', async () => {
      expect((await cancelar(reserva)).status).toBeLessThan(300);
      const avisado = (n: string) => ({ clienteId: n, clienteNombre: n, telefono: '3757 55-0004', el: hoy });
      const datos = { inicio: 1200, fin: 1260, precio: 6400, antes: 8000, avisados: [avisado('uno')] };
      const o = await registro({ tipo: 'oferta', recursoId: cancha, fecha: d(3), datos });
      expect(o.status).toBe(201);
      const l = await Promise.all(['dos', 'tres'].map((n) => cambiar(o.body.id, { version: 1, datos: { ...datos, avisados: [avisado('uno'), avisado(n)] } })));
      expect(l.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((await turno(d(3), 1200)).status).toBe(201);
      expect((await cambiar(o.body.id, { version: 2, estado: 'tomada' })).body).toMatchObject({ estado: 'tomada', version: 3 });
    });

    it('sin sesión no se leen los registros, y el pedido malo se rechaza con su motivo', async () => {
      expect((await http().get('/api/v1/alquileres/registros')).status).toBe(401);
      const r = await pedirAviso({ telefono: 'abc' });
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body.message)).toMatch(/código de área/);
    });
  });

  it('la llave es una por reserva aunque dos la entreguen a la vez, y las visitas contestan', async () => {
    const e = await estadia(d(200), d(202));
    expect(e.status).toBe(201);
    const { id } = (await prisma.reserva.findFirstOrThrow({ where: { businessId, recursoId: casa, fecha: d(200) }, select: { id: true } }));
    const l = await Promise.all([1, 2].map(() => registro({ tipo: 'llave', reservaId: id, fecha: hoy, datos: { entro: 900 } })));
    expect(l.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await http().get('/api/v1/alquileres/visitas').set(yo())).status).toBe(200);
  });
});
