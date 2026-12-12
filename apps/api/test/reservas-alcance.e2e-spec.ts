import { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { fechaYMinutos, sumarDias } from '../src/reservas/dominio/tiempo';
import { createTestApp, closeTestApp } from './helpers/test-app';
import { SEED_USERS } from './helpers/test-users';

// Lo que alcanza en Turnos cada cuenta del equipo, pedido a mano a la API (sin
// pasar por el panel). Crea dos empleados de prueba y los borra al terminar.
const PANEL = '/api/v1/reservas';
const HORARIO = Object.fromEntries(['0', '1', '2', '3', '4', '5', '6'].map((d) => [d, [[0, 1440]]]));
const mail = (n: string) => `e2e-alcance-${n}@example.com`;
const PERMISOS = { 'agenda.ver': 'no', 'agenda.editar': 'no', 'clientes.ver': 'no', 'clientes.contacto': 'no', 'caja.cobrar': 'no', 'ganancias.ver': 'no', 'ganancias.liquidar': 'no', 'reportes.ver': 'no', 'servicios.editar': 'no', 'equipo.editar': 'no', 'config.editar': 'no' };

describe('Turnos: cada empleado alcanza lo suyo (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let businessId: string;
  let roleId: string;
  let previa: Prisma.ReservaConfigUncheckedCreateInput | null = null;
  const token: Record<string, string> = {};
  const miembro: Record<string, string> = {};
  const recurso: Record<string, string> = {};
  const turno: Record<string, string> = {};
  let servicioId: string;
  const dia = sumarDias(fechaYMinutos(new Date()).fecha, 9);

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });
  const pedido = (r: string, inicioMinutos: number, nombre: string, telefono: string) => ({ modulo: 'TURNOS', recursoId: recurso[r], servicioId, fecha: dia, inicioMinutos, cliente: { nombre, telefono, email: mail(nombre.toLowerCase()) } });
  const lista = (q: string, mas: Record<string, unknown> = {}) => http().get(PANEL).set(como(q)).query({ modulo: 'TURNOS', desde: dia, hasta: dia, ...mas });
  const config = (q: string) => http().get(`${PANEL}/config`).set(como(q)).query({ modulo: 'TURNOS' });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    const dueno = await http().post('/api/v1/auth/login').send({ email: SEED_USERS.owner.email, password: SEED_USERS.owner.password });
    token.dueno = dueno.body.token;
    businessId = dueno.body.business.id;
    previa = (await prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } } })) as Prisma.ReservaConfigUncheckedCreateInput | null;

    // El rol del negocio tiene los tres permisos de reservas: lo que corta de ahí para abajo es el rol de Turnos.
    const permisos = await prisma.permission.findMany({ where: { code: { in: ['reservas.view', 'reservas.manage', 'reservas.config'] } }, select: { id: true } });
    roleId = (await prisma.role.create({ data: { businessId, name: `e2e alcance ${Date.now()}`, rolePermissions: { create: permisos.map((p) => ({ permissionId: p.id })) } } })).id;
    const clave = crypto.randomUUID();
    const passwordHash = await argon2.hash(clave, { type: argon2.argon2id });
    for (const q of ['juli', 'equi']) {
      const m = await prisma.member.create({ data: { businessId, roleId, name: `[e2e] ${q}`, email: mail(q), status: 'ACTIVE', passwordHash, emailVerified: true } });
      miembro[q] = m.id;
      const res = await http().post('/api/v1/auth/login').send({ email: mail(q), password: clave });
      token[q] = res.body.token;
      expect(token[q]).toBeDefined();
    }

    const reglas = await http().put(`${PANEL}/config`).set(como('dueno')).send({ modulo: 'TURNOS', horario: HORARIO, anticipacionMinimaMinutos: 0, anticipacionMaximaDias: 365, maximoActivasPorCliente: 0, confirmacion: 'AUTOMATICA', recordatorioCanal: 'NINGUNO', senaPorcentaje: 0 });
    expect(reglas.status).toBe(200);
    for (const r of ['r1', 'r2']) {
      const res = await http().post(`${PANEL}/recursos`).set(como('dueno')).send({ modulo: 'TURNOS', tipo: 'PROFESIONAL', nombre: `[e2e] ${r}` });
      expect(res.status).toBe(201);
      recurso[r] = res.body.id;
    }
    const s = await http().post(`${PANEL}/servicios`).set(como('dueno')).send({ modulo: 'TURNOS', nombre: `[e2e] Corte ${Date.now()}`, duracionMinutos: 30, precio: 1000 });
    expect(s.status).toBe(201);
    servicioId = s.body.id;
    const pago = { forma: 'comision', comision: 50, sueldo: 0, alquiler: 0, cada: 'semana' };
    const datos = await http().put(`${PANEL}/config`).set(como('dueno')).send({
      modulo: 'TURNOS',
      datos: {
        turnos: {
          grilla: 15,
          equipo: {
            roles: [
              { id: 'profesional', nombre: 'Barbero', permisos: { ...PERMISOS, 'agenda.ver': 'propio', 'agenda.editar': 'propio', 'clientes.ver': 'propio', 'ganancias.ver': 'propio' } },
              { id: 'equipista', nombre: 'Equipista', permisos: { ...PERMISOS, 'equipo.editar': 'todo' } },
            ],
            personas: [
              { id: 'p1', nombre: 'Juli', rolId: 'profesional', email: mail('juli'), telefono: '', color: '#000000', recursoId: recurso.r1, pago, memberId: miembro.juli },
              { id: 'p2', nombre: 'Otra', rolId: 'profesional', email: 'otra@example.com', telefono: '1150007777', color: '#000000', recursoId: recurso.r2, pago },
              { id: 'p3', nombre: 'Equi', rolId: 'equipista', email: mail('equi'), telefono: '', color: '#000000', pago, memberId: miembro.equi },
            ],
          },
          pagosEquipo: [{ id: 'g1', personaId: 'p2', monto: 100, hasta: '2026-12-01' }],
        },
      },
    });
    expect(datos.status).toBe(200);
    for (const [r, inicio, nombre, tel] of [['r1', 600, 'Ana', '1155550001'], ['r2', 600, 'Beto', '1155550002']] as const) {
      const res = await http().post(PANEL).set(como('dueno')).send(pedido(r, inicio, nombre, tel));
      expect(res.status).toBe(201);
      turno[r] = res.body.id;
    }
  });

  afterAll(async () => {
    const recursos = Object.values(recurso);
    const miembros = Object.values(miembro);
    if (recursos.length) {
      const ids = (await prisma.reserva.findMany({ where: { businessId, recursoId: { in: recursos } }, select: { id: true } })).map((r) => r.id);
      await prisma.reservaHistorial.deleteMany({ where: { businessId, reservaId: { in: ids } } });
      await prisma.reservaBloqueo.deleteMany({ where: { businessId, recursoId: { in: recursos } } });
      await prisma.reserva.deleteMany({ where: { businessId, id: { in: ids } } });
      await prisma.reservaRecurso.deleteMany({ where: { businessId, id: { in: recursos } } });
    }
    if (servicioId) await prisma.reservaServicio.deleteMany({ where: { businessId, id: servicioId } });
    await prisma.reservaConfig.deleteMany({ where: { businessId, modulo: 'TURNOS' } });
    if (previa) await prisma.reservaConfig.create({ data: previa });
    await prisma.customer.deleteMany({ where: { businessId, email: { startsWith: 'e2e-alcance-' } } });
    if (miembros.length) {
      await prisma.auditLog.deleteMany({ where: { businessId, memberId: { in: miembros } } });
      await prisma.refreshToken.deleteMany({ where: { businessId, userId: { in: miembros } } });
      await prisma.member.deleteMany({ where: { businessId, id: { in: miembros } } });
    }
    if (roleId) {
      await prisma.rolePermission.deleteMany({ where: { roleId } });
      await prisma.role.deleteMany({ where: { businessId, id: roleId } });
    }
    await closeTestApp();
  });

  it('la lista, el resumen y los clientes traen solo lo de su agenda, con el contacto tapado', async () => {
    const l = await lista('juli');
    expect(l.status).toBe(200);
    expect(l.body.total).toBe(1);
    expect(l.body.data[0]).toMatchObject({ id: turno.r1, clienteNombre: 'Ana', clienteTelefono: '••••••••01', clienteEmail: '•••' });
    expect((await lista('juli', { recursoId: recurso.r2 })).body.total).toBe(0);
    // Ni probando el teléfono en la búsqueda.
    expect((await lista('juli', { q: '1155550001' })).body.total).toBe(0);
    expect((await lista('juli', { q: 'ana' })).body.total).toBe(1);
    expect((await lista('dueno')).body.total).toBe(2);

    const r = await http().get(`${PANEL}/resumen`).set(como('juli')).query({ modulo: 'TURNOS', desde: dia, hasta: dia });
    expect(r.body.porRecurso.map((x: { recursoId: string }) => x.recursoId)).toEqual([recurso.r1]);
    expect(r.body.porEstado.CONFIRMADA).toBe(1);

    const c = await http().get(`${PANEL}/clientes`).set(como('juli')).query({ modulo: 'TURNOS' });
    expect(c.body.map((x: { nombre: string }) => x.nombre)).toEqual(['Ana']);
    expect(JSON.stringify(c.body)).not.toContain('5555000');
    const h = await http().get(`${PANEL}/clientes/historial`).set(como('juli')).query({ modulo: 'TURNOS', clave: c.body[0].clave });
    expect(h.body).toHaveLength(1);
    const todos = await http().get(`${PANEL}/clientes`).set(como('dueno')).query({ modulo: 'TURNOS' });
    const beto = todos.body.find((x: { nombre: string }) => x.nombre === 'Beto');
    expect((await http().get(`${PANEL}/clientes/historial`).set(como('juli')).query({ modulo: 'TURNOS', clave: beto.clave })).body).toEqual([]);
  });

  it('el turno de otra persona no existe para ella, ni para leerlo ni para tocarlo', async () => {
    expect((await http().get(`${PANEL}/${turno.r2}`).set(como('juli'))).status).toBe(404);
    for (const accion of ['confirmar', 'ausente', 'cancelar', 'completar']) {
      expect((await http().post(`${PANEL}/${turno.r2}/${accion}`).set(como('juli')).send({})).status).toBe(404);
    }
    expect((await http().patch(`${PANEL}/${turno.r2}/nota`).set(como('juli')).send({ notaInterna: 'x' })).status).toBe(404);
  });

  it('en su agenda da y mueve turnos; a la de otro, no; y sin "Cobrar" no registra pagos', async () => {
    const suyo = await http().post(PANEL).set(como('juli')).send(pedido('r1', 720, 'Caro', '1155550003'));
    expect(suyo.status).toBe(201);
    expect((await http().post(PANEL).set(como('juli')).send(pedido('r2', 720, 'Dani', '1155550004'))).status).toBe(403);
    expect((await http().post(PANEL).set(como('juli')).send({ ...pedido('r1', 780, 'Dani', '1155550004'), precio: 1 })).status).toBe(403);
    expect((await http().post(`${PANEL}/${suyo.body.id}/reprogramar`).set(como('juli')).send({ fecha: dia, inicioMinutos: 800, recursoId: recurso.r2 })).status).toBe(403);
    expect((await http().post(`${PANEL}/${suyo.body.id}/reprogramar`).set(como('juli')).send({ fecha: dia, inicioMinutos: 810 })).status).toBe(201);
    expect((await http().post(`${PANEL}/${suyo.body.id}/pago`).set(como('juli')).send({ monto: 100, metodo: 'EFECTIVO' })).status).toBe(403);
    expect((await http().post(`${PANEL}/${suyo.body.id}/cancelar`).set(como('juli')).send({})).status).toBe(201);
  });

  it('cierra días solo en su agenda, y no toca servicios, agendas ni reglas', async () => {
    const bloqueo = (recursoId?: string) => http().post(`${PANEL}/bloqueos`).set(como('juli')).send({ modulo: 'TURNOS', ...(recursoId ? { recursoId } : {}), fechaDesde: dia, minutoDesde: 1200, minutoHasta: 1260 });
    const suyo = await bloqueo(recurso.r1);
    expect(suyo.status).toBe(201);
    expect((await bloqueo(recurso.r2)).status).toBe(403);
    expect((await bloqueo()).status).toBe(403);
    expect((await http().delete(`${PANEL}/bloqueos/${suyo.body.id}`).set(como('juli'))).status).toBe(200);
    expect((await http().delete(`${PANEL}/servicios/${servicioId}`).set(como('juli'))).status).toBe(403);
    expect((await http().delete(`${PANEL}/recursos/${recurso.r2}`).set(como('juli'))).status).toBe(403);
    expect((await http().put(`${PANEL}/config`).set(como('juli')).send({ modulo: 'TURNOS', senaPorcentaje: 50 })).status).toBe(403);
    expect((await http().put(`${PANEL}/config`).set(como('juli')).send({ modulo: 'TURNOS', datos: {} })).status).toBe(403);
  });

  it('lee la config sin lo del resto del equipo', async () => {
    const { body } = await config('juli');
    const [yo, otra] = body.datos.turnos.equipo.personas;
    expect(yo.pago.comision).toBe(50);
    expect(otra).toMatchObject({ nombre: 'Otra', email: '', telefono: '', pago: null });
    expect(body.datos.turnos.pagosEquipo).toEqual([]);
  });

  it('quien maneja el equipo guarda sin borrar lo que no ve, y no se da permisos', async () => {
    const antes = (await config('dueno')).body.datos;
    const visto = (await config('equi')).body.datos;
    expect(visto.turnos.equipo.personas[1].pago).toBeNull();
    visto.turnos.equipo.personas[1].telefono = '1150008888';
    const ok = await http().put(`${PANEL}/config`).set(como('equi')).send({ modulo: 'TURNOS', datos: visto });
    expect(ok.status).toBe(200);
    const despues = (await config('dueno')).body.datos;
    antes.turnos.equipo.personas[1].telefono = '1150008888';
    expect(despues).toEqual(antes);

    visto.turnos.equipo.personas[2].rolId = 'profesional';
    const trampa = await http().put(`${PANEL}/config`).set(como('equi')).send({ modulo: 'TURNOS', datos: visto });
    expect(trampa.status).toBe(403);
    expect((await config('dueno')).body.datos).toEqual(antes);
  });

  it('una cuenta que no está en el equipo no ve nada', async () => {
    const datos = (await config('dueno')).body.datos;
    datos.turnos.equipo.personas = datos.turnos.equipo.personas.filter((p: { id: string }) => p.id !== 'p1');
    expect((await http().put(`${PANEL}/config`).set(como('dueno')).send({ modulo: 'TURNOS', datos })).status).toBe(200);
    expect((await lista('juli')).body.total).toBe(0);
    expect((await http().get(`${PANEL}/${turno.r1}`).set(como('juli'))).status).toBe(404);
    expect((await http().get(`${PANEL}/clientes`).set(como('juli')).query({ modulo: 'TURNOS' })).body).toEqual([]);
  });
});
