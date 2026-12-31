// Los correos de Turnos al dueño, a cada persona del equipo y al cliente después del turno (22/12):
// src/reservas/turnos-avisos.service.ts, dominio/avisos-turnos.ts y despuesDelTurno/senaRecibida de ReservasAvisosService.
import { TurnosAvisosService } from '../../src/reservas/turnos-avisos.service';
import { ReservasAvisosService } from '../../src/reservas/reservas-avisos.service';
import { avisosDe, pagosNuevos } from '../../src/reservas/dominio/avisos-turnos';
import { InternalCronController } from '../../src/internal-cron/internal-cron.controller';

const ROLES = [
  { id: 'dueno', fijo: true },
  { id: 'barbero', permisos: { 'agenda.ver': 'propio', 'ganancias.ver': 'propio' } },
  { id: 'recepcion', permisos: { 'agenda.ver': 'todo' } },
];
const PERSONAS = [
  { id: 'p1', nombre: 'Gaby', memberId: 'm1', recursoId: 'a1', rolId: 'dueno', pago: { forma: 'dueno' } },
  { id: 'p2', nombre: 'Juan', memberId: 'm2', recursoId: 'a2', rolId: 'barbero', pago: { forma: 'comision', porcentaje: 50 } },
  { id: 'p3', nombre: 'Leo', memberId: 'm3', recursoId: 'a3', rolId: 'barbero', pago: { forma: 'alquiler', monto: 100 } },
  { id: 'p4', nombre: 'Rocío', memberId: 'm4', recursoId: null, rolId: 'recepcion' },
  // Sin cuenta: el email lo escribió el dueño y nadie lo confirmó.
  { id: 'p5', nombre: 'Nico', email: 'nico@ejemplo.invalid', recursoId: 'a5', rolId: 'barbero' },
];
const MIEMBROS = [
  { id: 'm1', email: 'gaby@ejemplo.invalid', role: { name: 'owner' } },
  { id: 'm2', email: 'juan@ejemplo.invalid', role: { name: 'member' } },
  { id: 'm3', email: 'leo@ejemplo.invalid', role: { name: 'member' } },
  { id: 'm4', email: 'rocio@ejemplo.invalid', role: { name: 'member' } },
];
const datosCon = (turnos: Record<string, unknown> = {}) => ({ turnos: { equipo: { personas: PERSONAS, roles: ROLES }, ...turnos } });

const reserva = (over: Record<string, unknown> = {}) => ({
  id: 'r1', businessId: 'b1', modulo: 'TURNOS', recursoId: 'a2', estado: 'CONFIRMADA', clienteNombre: 'Ana Paz', clienteTelefono: '3757111222', clienteEmail: 'ana@ejemplo.invalid', clienteId: null,
  tokenAcceso: 't'.repeat(32), codigo: 'ABCDEF',
  inicio: new Date('2027-01-05T13:00:00Z'), fin: new Date('2027-01-05T13:30:00Z'), fecha: '2027-01-05', servicio: { nombre: 'Corte' }, precio: 10000, pagado: 0, sena: 0, recurso: { nombre: 'Juan' }, ...over,
}) as never;

function armar(o: { datos?: unknown; negocio?: Record<string, unknown>; reservas?: unknown[] } = {}) {
  const config = { businessId: 'b1', datos: o.datos ?? datosCon(), senaReembolsable: true, cancelacionHastaHoras: 24 };
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'Barbería Uno', subdomain: 'uno', industry: 'turnos', subrubros: ['barberia'], isActive: true, deletedAt: null, isDemo: false, ...o.negocio }) },
    reservaConfig: { findUnique: jest.fn().mockResolvedValue(config), findMany: jest.fn().mockResolvedValue([config]) },
    member: { findMany: jest.fn().mockResolvedValue(MIEMBROS) },
    reserva: { findMany: jest.fn().mockImplementation((q: { distinct?: unknown }) => Promise.resolve(q.distinct ? [{ businessId: 'b1' }] : (o.reservas ?? []))) },
  };
  const mail = { sendCustomEmail: jest.fn().mockResolvedValue(true) };
  const svc = new TurnosAvisosService(prisma as never, mail as never);
  const correos = () => mail.sendCustomEmail.mock.calls.map(([para, asunto, html]) => ({ para: (para as string).split('@')[0], asunto: asunto as string, html: html as string }));
  const para = () => correos().map((c) => c.para).sort();
  return { svc, prisma, mail, correos, para };
}

describe('qué avisos salen', () => {
  it('sin tocar nada, los de fábrica; lo guardado manda y lo que no sirve se ignora', () => {
    expect(avisosDe(null)).toMatchObject({ clienteGracias: true, clienteNoVino: false, duenoDia: true, equipoPagos: true });
    expect(avisosDe(datosCon({ avisos: { duenoDia: false, clienteNoVino: true, equipoDia: 'no' } }))).toMatchObject({ duenoDia: false, clienteNoVino: true, equipoDia: true });
  });

  it('los pagos nuevos son los que no estaban', () => {
    const a = { id: 'x', personaId: 'p2', monto: 100, hasta: '2027-01-03' };
    const b = { id: 'y', personaId: 'p3', monto: 200, hasta: '2027-01-03', adelantos: ['m'] };
    expect(pagosNuevos({ turnos: { pagosEquipo: [a] } }, { turnos: { pagosEquipo: [b, a, { id: 'roto' }] } })).toEqual([{ id: 'y', personaId: 'p3', monto: 200, hasta: '2027-01-03', adelantos: 1 }]);
    expect(pagosNuevos({ turnos: { pagosEquipo: [a, b] } }, { turnos: { pagosEquipo: [a] } })).toEqual([]);
  });
});

describe('un turno', () => {
  it('desde el sitio: al dueño y a quien atiende, a nadie más, y sin el teléfono del cliente', async () => {
    const { svc, correos, para } = armar();
    await svc.turno('reserva_nueva', reserva(), 'Juan');
    expect(para()).toEqual(['gaby', 'juan']);
    expect(correos()[0].asunto).toBe('Nuevo turno: Ana Paz');
    expect(correos()[0].html).toContain('Corte con Juan');
    expect(JSON.stringify(correos())).not.toContain('3757111222');
  });

  it('el dueño que atiende recibe uno solo, y si lo apagó no le llega como parte del equipo', async () => {
    const uno = armar();
    await uno.svc.turno('reserva_nueva', reserva({ recursoId: 'a1' }), 'Gaby');
    expect(uno.para()).toEqual(['gaby']);
    const apagado = armar({ datos: datosCon({ avisos: { duenoTurnos: false } }) });
    await apagado.svc.turno('reserva_nueva', reserva({ recursoId: 'a1' }), 'Gaby');
    expect(apagado.para()).toEqual([]);
  });

  it('el dueño apaga los que entran confirmados y sigue recibiendo los que tiene que atender', async () => {
    const sin = () => armar({ datos: datosCon({ avisos: { duenoTurnos: true, duenoConfirmados: false } }) });
    const confirmado = sin();
    await confirmado.svc.turno('reserva_nueva', reserva(), 'Juan');
    expect(confirmado.para()).toEqual(['juan']);
    const pendiente = sin();
    await pendiente.svc.turno('reserva_nueva', reserva({ estado: 'PENDIENTE' }), 'Juan');
    expect(pendiente.para()).toEqual(['gaby', 'juan']);
    const cancelado = sin();
    await cancelado.svc.turno('reserva_cancelada', reserva({ estado: 'CANCELADA' }), 'Juan');
    expect(cancelado.para()).toEqual(['gaby', 'juan']);
    const alReves = armar({ datos: datosCon({ avisos: { duenoTurnos: false, duenoConfirmados: true } }) });
    await alReves.svc.turno('reserva_nueva', reserva(), 'Juan');
    expect(alReves.para()).toEqual(['gaby', 'juan']);
  });

  it('los que siguen sin confirmar: un correo con todos al dueño, y a cada uno los de su agenda', async () => {
    const { svc, correos } = armar();
    await svc.sinConfirmar('b1', [reserva({ estado: 'PENDIENTE' }), reserva({ id: 'r2', estado: 'PENDIENTE', recursoId: 'a3', clienteNombre: 'Beto', recurso: { nombre: 'Leo' } })]);
    const de = (quien: string) => correos().filter((c) => c.para === quien);
    expect(correos()).toHaveLength(3);
    expect(de('gaby')[0].asunto).toBe('2 turnos siguen sin confirmar');
    expect(de('gaby')[0].html).toMatch(/Ana Paz · Corte · Juan.*Beto · Corte · Leo/s);
    expect(de('juan')[0].asunto).toBe('Un turno sigue sin confirmar');
    expect(de('juan')[0].html).not.toContain('Beto');
  });

  it('sin confirmar: apagado no llega, y en psicología no dice quién', async () => {
    const apagado = armar({ datos: datosCon({ avisos: { duenoTurnos: false, equipoTurnos: false } }) });
    await apagado.svc.sinConfirmar('b1', [reserva({ estado: 'PENDIENTE' })]);
    expect(apagado.para()).toEqual([]);
    const psico = armar({ negocio: { subrubros: ['psico'] } });
    await psico.svc.sinConfirmar('b1', [reserva({ estado: 'PENDIENTE' })]);
    expect(psico.correos().length).toBeGreaterThan(0);
    expect(JSON.stringify(psico.correos())).not.toMatch(/Ana|Corte/);
  });

  it('lo que carga alguien del negocio le llega solo a quien atiende, y no a quien lo hizo', async () => {
    const recepcion = armar();
    await recepcion.svc.turno('reserva_nueva', reserva(), 'Juan', { hizo: 'm4' });
    expect(recepcion.para()).toEqual(['juan']);
    const elMismo = armar();
    await elMismo.svc.turno('reserva_nueva', reserva(), 'Juan', { hizo: 'm2' });
    expect(elMismo.para()).toEqual([]);
  });

  it('a quien no entró con su cuenta no se le escribe al email de la ficha', async () => {
    const { svc, para } = armar();
    await svc.turno('reserva_nueva', reserva({ recursoId: 'a5' }), 'Nico');
    expect(para()).toEqual(['gaby']);
  });

  it('psicología: ni el paciente ni el servicio', async () => {
    const { svc, correos } = armar({ negocio: { subrubros: ['psico'] } });
    await svc.turno('reserva_nueva', reserva(), 'Lic. Sosa');
    expect(JSON.stringify(correos())).not.toMatch(/Ana|Corte/);
  });

  it('la demo y un negocio dado de baja no mandan nada; un correo que falla no tira', async () => {
    for (const negocio of [{ isDemo: true }, { isActive: false }, { deletedAt: new Date() }]) {
      const { svc, mail } = armar({ negocio });
      await svc.turno('reserva_nueva', reserva(), 'Juan');
      expect(mail.sendCustomEmail).not.toHaveBeenCalled();
    }
    const roto = armar();
    roto.mail.sendCustomEmail.mockRejectedValue(new Error('caído'));
    await expect(roto.svc.turno('reserva_nueva', reserva(), 'Juan')).resolves.toBeUndefined();
  });

  it('en el celular: los otros barberos quedan afuera, la recepción no', async () => {
    const { svc } = armar();
    expect(await svc.sinEsaAgenda('b1', 'a2')).toEqual(['m3']);
    expect(await svc.deLaAgenda('b1', 'a2', 'm4')).toBe('m2');
    expect(await svc.deLaAgenda('b1', 'a2', 'm2')).toBeNull();
  });
});

describe('la plata del equipo', () => {
  const pago = (personaId: string) => ({ turnos: { equipo: { personas: PERSONAS, roles: ROLES }, pagosEquipo: [{ id: 'y', personaId, monto: 25000, hasta: '2027-01-03', adelantos: ['x'] }] } });

  it('un pago nuevo le llega a esa persona, con lo que cubre', async () => {
    const { svc, correos } = armar();
    await svc.pagosRegistrados('b1', datosCon(), pago('p2'), 'm1');
    expect(correos()).toHaveLength(1);
    expect(correos()[0]).toMatchObject({ para: 'juan', asunto: 'Barbería Uno registró tu pago' });
    expect(correos()[0].html).toMatch(/25\.000.*hasta el 3\/1/s);
    expect(correos()[0].html).toContain('adelantado');
  });

  it('a quien alquila el sillón se le dice que pagó, no que le pagaron', async () => {
    const { svc, correos } = armar();
    await svc.pagosRegistrados('b1', datosCon(), pago('p3'), 'm1');
    expect(correos()[0].asunto).toBe('Barbería Uno registró tu alquiler');
    expect(correos()[0].html).toContain('que le pagaste');
  });

  it('guardar otra cosa no manda nada', async () => {
    const { svc, prisma, mail } = armar();
    await svc.pagosRegistrados('b1', pago('p2'), pago('p2'), 'm1');
    expect(prisma.member.findMany).not.toHaveBeenCalled();
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });

  it('un adelanto, y nada si el negocio lo apagó', async () => {
    const { svc, correos } = armar();
    await svc.adelanto('b1', 'p2', 5000, '2027-01-04', 'm1');
    expect(correos()[0]).toMatchObject({ para: 'juan', asunto: 'Barbería Uno anotó un adelanto' });
    const apagado = armar({ datos: datosCon({ avisos: { equipoPagos: false } }) });
    await apagado.svc.adelanto('b1', 'p2', 5000, '2027-01-04', 'm1');
    expect(apagado.para()).toEqual([]);
  });
});

describe('a la mañana y los lunes', () => {
  const deHoy = [reserva(), reserva({ id: 'r2', recursoId: 'a1', recurso: { nombre: 'Gaby' }, clienteNombre: 'Beto', estado: 'PENDIENTE' })];

  it('los turnos de hoy: al dueño todos, a cada uno los suyos y a quien no tiene, nada', async () => {
    const { svc, correos } = armar({ reservas: deHoy });
    await svc.delDia(new Date('2027-01-05T10:00:00Z'));
    const por = Object.fromEntries(correos().map((c) => [c.para, c]));
    expect(Object.keys(por).sort()).toEqual(['gaby', 'juan']);
    expect(por.gaby.asunto).toBe('Hoy: 2 turnos en Barbería Uno');
    expect(por.gaby.html).toContain('1 todavía está por confirmar');
    expect(por.juan.asunto).toBe('Hoy: 1 turno en Barbería Uno');
    expect(por.juan.html).toContain('10:00');
    expect(por.juan.html).not.toContain('Beto');
  });

  it('la semana: lunes a domingo pasados, y a cada uno lo suyo', async () => {
    const t = (over: Record<string, unknown>) => ({ estado: 'COMPLETADA', precio: 10000, recursoId: 'a2', recurso: { nombre: 'Juan' }, ...over });
    const { svc, prisma, correos } = armar({ reservas: [t({}), t({ estado: 'AUSENTE' }), t({ recursoId: 'a1', recurso: { nombre: 'Gaby' }, precio: 7000 })] });
    await svc.deLaSemana(new Date('2027-01-11T12:00:00Z')); // lunes
    expect(prisma.reserva.findMany.mock.calls[0][0].where.fecha).toEqual({ gte: '2027-01-04', lte: '2027-01-10' });
    const por = Object.fromEntries(correos().map((c) => [c.para, c]));
    expect(Object.keys(por).sort()).toEqual(['gaby', 'juan']);
    expect(por.gaby.html).toContain('17.000');
    expect(por.juan.html).toContain('10.000');
    expect(por.juan.html).not.toMatch(/17\.000|7\.000|Gaby/);
  });
});

describe('al cliente', () => {
  const armarCliente = (datos: unknown, reservas: unknown[]) => {
    const a = armar({ datos, reservas });
    return { ...a, svc: new ReservasAvisosService(a.prisma as never, a.mail as never, undefined, a.svc) };
  };
  const ayer = [reserva({ estado: 'COMPLETADA' }), reserva({ id: 'r2', estado: 'COMPLETADA' }), reserva({ id: 'r3', estado: 'AUSENTE', clienteEmail: 'beto@ejemplo.invalid' })];

  it('gracias por venir: uno por persona, con el link para volver; "no vino" solo si se prende', async () => {
    const { svc, prisma, correos } = armarCliente(datosCon(), ayer.slice(0, 2));
    await svc.despuesDelTurno(new Date('2027-01-06T13:00:00Z'));
    expect(prisma.reserva.findMany.mock.calls[0][0].where).toMatchObject({ fecha: '2027-01-05', estado: { in: ['COMPLETADA'] } });
    expect(correos()).toHaveLength(1);
    expect(correos()[0].asunto).toBe('Gracias por venir a Barbería Uno');
    expect(correos()[0].html).toContain('https://uno.orbita.site');
    const todo = armarCliente(datosCon({ avisos: { clienteNoVino: true } }), ayer);
    await todo.svc.despuesDelTurno(new Date('2027-01-06T13:00:00Z'));
    expect(todo.correos().map((c) => c.asunto)).toEqual(['Gracias por venir a Barbería Uno', 'Te esperábamos en Barbería Uno']);
  });

  it('si ya le sale por WhatsApp, no va además por correo', async () => {
    const { svc, mail } = armarCliente(datosCon({ whatsappAuto: { completado: { activo: true } } }), ayer.slice(0, 1));
    await svc.despuesDelTurno(new Date('2027-01-06T13:00:00Z'));
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });

  it('la seña pagada: comprobante al cliente y aviso al dueño', async () => {
    const { svc, correos } = armarCliente(datosCon(), []);
    await svc.senaRecibida(reserva({ pagado: 3000 }), 'Juan', 3000);
    const por = Object.fromEntries(correos().map((c) => [c.para, c]));
    expect(por.ana.asunto).toBe('Recibimos tu seña en Barbería Uno');
    expect(por.ana.html).toMatch(/3\.000.*7\.000/s);
    expect(por.gaby.asunto).toBe('Te pagaron una seña de Ana Paz');
  });
});

describe('a qué hora salen', () => {
  const correr = async (iso: string) => {
    const corridos: string[] = [];
    const ctrl = Object.create(InternalCronController.prototype) as Record<string, unknown>;
    ctrl.corridas = { correrUnaVez: async (job: string, _c: string, f: () => Promise<unknown>) => { corridos.push(job); await f(); } };
    ctrl.turnosAvisos = { delDia: jest.fn(), deLaSemana: jest.fn() };
    ctrl.reservasAvisos = { despuesDelTurno: jest.fn() };
    await (ctrl.correosDeLaManana as (d: Date) => Promise<void>)(new Date(iso));
    return corridos;
  };
  it('a las 7 el día, el lunes a las 8 la semana, a las 10 los del cliente; de noche y a la tarde, nada', async () => {
    expect(await correr('2027-01-05T09:30:00Z')).toEqual([]); // 6:30
    expect(await correr('2027-01-05T10:00:00Z')).toEqual(['turnos-del-dia']);
    expect(await correr('2027-01-04T11:00:00Z')).toEqual(['turnos-del-dia', 'turnos-semana']); // lunes 8:00
    expect(await correr('2027-01-05T13:00:00Z')).toEqual(['turnos-del-dia', 'turnos-despues']);
    expect(await correr('2027-01-05T16:00:00Z')).toEqual([]);
    expect(await correr('2027-01-06T02:00:00Z')).toEqual([]);
  });
});

describe('el celular, por agenda', () => {
  const armarAvisos = () => {
    const a = armar();
    const notificaciones = { dispatch: jest.fn().mockResolvedValue(undefined) };
    return { ...a, notificaciones, svc: new ReservasAvisosService(a.prisma as never, a.mail as never, notificaciones as never, a.svc) };
  };
  it('un turno de afuera no suena en los otros barberos', async () => {
    const { svc, notificaciones, para } = armarAvisos();
    await svc.alNegocio('reserva_nueva', reserva(), 'Juan');
    expect(notificaciones.dispatch.mock.calls[0][2].celular).toMatchObject({ titulo: 'Nuevo turno: Ana Paz', salvo: ['m3'] });
    expect(para()).toEqual(['gaby', 'juan']);
  });
  it('lo que carga la recepción suena solo en quien atiende; lo que ya pasó, en nadie', async () => {
    const futura = reserva({ inicio: new Date(Date.now() + 86_400_000), fin: new Date(Date.now() + 88_200_000) });
    const { svc, notificaciones } = armarAvisos();
    await svc.alEquipo('reserva_cancelada', futura, 'Juan', 'm4', { titulo: 'Se canceló un turno' });
    expect(notificaciones.dispatch).toHaveBeenCalledTimes(1);
    expect(notificaciones.dispatch.mock.calls[0][2].celular).toMatchObject({ titulo: 'Se canceló un turno: Ana Paz', solo: ['m2'] });
    const pasada = armarAvisos();
    await pasada.svc.alEquipo('reserva_nueva', reserva({ inicio: new Date(0), fin: new Date(1) }), 'Juan', 'm4');
    expect(pasada.notificaciones.dispatch).not.toHaveBeenCalled();
    expect(pasada.para()).toEqual([]);
  });
});
