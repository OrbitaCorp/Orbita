// Turnos, Alquileres y Gimnasio (07/12): cuando alguien reserva, cancela o
// cambia el horario desde el sitio, al negocio le llega una notificación al
// celular (src/reservas/avisos-al-negocio.ts). Antes no se enteraba de nada.
import { avisoAlNegocio, rutaDeLaReserva } from '../../src/reservas/avisos-al-negocio';
import { ReservasAvisosService } from '../../src/reservas/reservas-avisos.service';
import { cuandoEs } from '../../src/reservas/dominio/tiempo';

// El día sale con el mismo formato que los emails de la reserva (cuandoEs): acá no se fija a mano.
const cuando = (inicio: string, fin: string) => cuandoEs({ inicio: new Date(inicio), fin: new Date(fin) });
const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1);
const LUNES = cuando('2026-11-30T13:00:00Z', '2026-11-30T13:30:00Z');

const reserva = (over: Record<string, unknown> = {}) => ({
  id: 'r1', businessId: 'b1', modulo: 'TURNOS', estado: 'CONFIRMADA', clienteNombre: 'Ana  Paz',
  // 13:00 UTC = 10:00 en Argentina.
  inicio: new Date('2026-11-30T13:00:00Z'), fin: new Date('2026-11-30T13:30:00Z'), fecha: '2026-11-30',
  servicio: { nombre: 'Corte' }, ...over,
}) as never;

describe('avisoAlNegocio', () => {
  it('Turnos: quién, qué y cuándo, y abre la agenda', () => {
    const a = avisoAlNegocio({ evento: 'reserva_nueva', reserva: reserva(), recursoNombre: 'Juan', subrubros: ['barberia'] });
    expect(a.celular).toEqual({
      titulo: 'Nuevo turno: Ana Paz',
      cuerpo: `Corte con Juan · ${mayuscula(LUNES)}`,
      ruta: '/panel/turnos?vista=agenda',
    });
  });

  it('una reserva que el negocio tiene que confirmar lo dice', () => {
    const a = avisoAlNegocio({ evento: 'reserva_nueva', reserva: reserva({ estado: 'PENDIENTE' }), recursoNombre: 'Juan', subrubros: ['barberia'] });
    expect(a.celular?.titulo).toBe('Turno para confirmar: Ana Paz');
    expect(a.celular?.cuerpo).toMatch(/Confirmala desde el panel\.$/);
  });

  it('psicología: sin el nombre del paciente ni el servicio (pasa por Google y Apple y se ve bloqueado)', () => {
    const a = avisoAlNegocio({ evento: 'reserva_nueva', reserva: reserva({ servicio: { nombre: 'Terapia de pareja' } }), recursoNombre: 'Lic. Sosa', subrubros: ['psico'] });
    expect(a.celular?.titulo).toBe('Nuevo turno');
    expect(a.celular?.cuerpo).toBe(`Con Lic. Sosa · ${mayuscula(LUNES)}`);
    expect(LUNES).toMatch(/30 de noviembre de 10:00 a 10:30$/);
    expect(JSON.stringify(a)).not.toContain('Ana');
    expect(JSON.stringify(a)).not.toContain('pareja');
  });

  it('Alquileres: una estadía se dice por días y abre las reservas', () => {
    const a = avisoAlNegocio({
      evento: 'reserva_cancelada',
      reserva: reserva({ modulo: 'ALQUILERES', servicio: null, inicio: new Date('2026-12-20T17:00:00Z'), fin: new Date('2026-12-23T13:00:00Z'), fecha: '2026-12-20' }),
      recursoNombre: 'Cabaña del lago', subrubros: [],
    });
    expect(a.celular?.titulo).toBe('Cancelaron una reserva: Ana Paz');
    expect(a.celular?.cuerpo).toBe(`Cabaña del lago · ${mayuscula(cuando('2026-12-20T17:00:00Z', '2026-12-23T13:00:00Z'))}`);
    expect(a.celular?.cuerpo).toMatch(/^Cabaña del lago · Del domingo,? 20 de diciembre al miércoles,? 23 de diciembre$/);
    expect(a.celular?.ruta).toBe('/panel/alquileres?vista=reservas');
  });

  it('Gimnasio: abre las clases del día de la reserva', () => {
    const a = avisoAlNegocio({ evento: 'reserva_nueva', reserva: reserva({ modulo: 'GIMNASIO', servicio: null }), recursoNombre: 'Crossfit 10 h', subrubros: ['crossfit'] });
    expect(a.celular?.titulo).toBe('Reservaron un lugar: Ana Paz');
    expect(a.celular?.ruta).toBe('/panel/gimnasio?vista=clases&dia=2026-11-30');
  });

  it('un cambio de horario dice cuándo era', () => {
    const a = avisoAlNegocio({
      evento: 'reserva_reprogramada', reserva: reserva(), recursoNombre: 'Juan', subrubros: ['barberia'],
      antes: { inicio: new Date('2026-11-28T13:00:00Z'), fin: new Date('2026-11-28T13:30:00Z') },
    });
    expect(a.celular?.titulo).toBe('Cambiaron un turno: Ana Paz');
    expect(a.celular?.cuerpo).toBe(`Corte con Juan · ${mayuscula(LUNES)} (antes: ${cuando('2026-11-28T13:00:00Z', '2026-11-28T13:30:00Z')})`);
  });

  it('las rutas de los tres paneles', () => {
    expect(rutaDeLaReserva('TURNOS', '2026-01-01')).toBe('/panel/turnos?vista=agenda');
    expect(rutaDeLaReserva('ALQUILERES', '2026-01-01')).toBe('/panel/alquileres?vista=reservas');
    expect(rutaDeLaReserva('GIMNASIO', '2026-01-01')).toBe('/panel/gimnasio?vista=clases&dia=2026-01-01');
  });
});

describe('ReservasAvisosService.alNegocio', () => {
  function armar(dispatch: jest.Mock) {
    const prisma = { business: { findUnique: jest.fn().mockResolvedValue({ subrubros: ['barberia'] }) } };
    const svc = new ReservasAvisosService(prisma as never, {} as never, { dispatch } as never);
    return svc;
  }

  it('pasa por el motor de avisos con el evento y el negocio de la reserva', async () => {
    const dispatch = jest.fn().mockResolvedValue(undefined);
    await armar(dispatch).alNegocio('reserva_nueva', reserva(), 'Juan');
    expect(dispatch).toHaveBeenCalledWith('reserva_nueva', 'b1', expect.objectContaining({ celular: expect.objectContaining({ titulo: 'Nuevo turno: Ana Paz' }) }));
  });

  it('no tira si el motor falla', async () => {
    const dispatch = jest.fn().mockRejectedValue(new Error('sin base'));
    await expect(armar(dispatch).alNegocio('reserva_nueva', reserva(), 'Juan')).resolves.toBeUndefined();
  });

  it('no demora la reserva más de 2,5 segundos aunque Expo no conteste', async () => {
    jest.useFakeTimers();
    try {
      const dispatch = jest.fn(() => new Promise(() => undefined));
      let listo = false;
      const espera = armar(dispatch).alNegocio('reserva_nueva', reserva(), 'Juan').then(() => { listo = true; });
      await jest.advanceTimersByTimeAsync(2400);
      expect(listo).toBe(false);
      await jest.advanceTimersByTimeAsync(200);
      await espera;
      expect(listo).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  describe('el correo al dueño de Alquileres', () => {
    const estadia = (over: Record<string, unknown> = {}) => reserva({
      modulo: 'ALQUILERES', estado: 'PENDIENTE', servicio: null, clienteNombre: 'Ana www.trampa.com', clienteTelefono: '3757 55-0101', clienteEmail: null,
      inicio: new Date('2026-12-20T17:00:00Z'), fin: new Date('2026-12-23T13:00:00Z'), fecha: '2026-12-20', precio: 300000, sena: 90000, pagado: 0,
      retenidaHasta: new Date('2026-12-10T15:00:00Z'), ...over,
    });
    function conCorreo(negocio: Record<string, unknown> = {}, enviar = jest.fn().mockResolvedValue(undefined)) {
      const prisma = {
        business: { findUnique: jest.fn().mockResolvedValue({ subrubros: ['cabana'], subdomain: 'bosque', isActive: true, deletedAt: null, isDemo: false, ...negocio }) },
        member: { findMany: jest.fn().mockResolvedValue([{ email: 'duena@bosque.test' }, { email: 'socio@bosque.test' }]) },
      };
      const dispatch = jest.fn().mockResolvedValue(undefined);
      return { svc: new ReservasAvisosService(prisma as never, { sendCustomEmail: enviar } as never, { dispatch } as never), enviar, prisma };
    }

    it('a cada dueño: quién, contacto, plata, plazo y el enlace a esa reserva', async () => {
      const { svc, enviar, prisma } = conCorreo();
      await svc.alNegocio('reserva_nueva', estadia(), 'Cabaña del lago');
      expect(enviar.mock.calls.map((c) => c[0])).toEqual(['duena@bosque.test', 'socio@bosque.test']);
      expect(prisma.member.findMany.mock.calls[0][0].where).toMatchObject({ businessId: 'b1', status: 'ACTIVE', role: { name: { in: ['owner', 'admin'] } } });
      const [, asunto, html] = enviar.mock.calls[0];
      expect(asunto).toContain('Reserva para confirmar');
      expect(html).toContain('Cabaña del lago');
      expect(html).toContain('3757 55-0101');
      expect(html).toContain('se libera sola');
      expect(html).toContain('https://bosque.orbita.site/panel/alquileres?vista=reservas&amp;reserva=r1');
      // Lo que escribió quien reservó no se vuelve un enlace.
      expect(html).not.toContain('www.trampa.com');
      expect(asunto).not.toContain('www.trampa.com');
    });

    it('también cuando pagan la seña, y ahí no habla de liberarla', async () => {
      const { svc, enviar } = conCorreo();
      await svc.alNegocio('sena_pagada', estadia({ estado: 'CONFIRMADA', pagado: 90000 }), 'Cabaña del lago');
      expect(enviar.mock.calls[0][1]).toContain('Pagaron la seña');
      expect(enviar.mock.calls[0][2]).not.toContain('se libera sola');
    });

    it('si un correo falla, el otro sale igual y la reserva sigue', async () => {
      const enviar = jest.fn().mockRejectedValueOnce(new Error('rebotó')).mockResolvedValue(undefined);
      const { svc } = conCorreo({}, enviar);
      await expect(svc.alNegocio('reserva_cancelada', estadia(), 'Cabaña')).resolves.toBeUndefined();
      expect(enviar).toHaveBeenCalledTimes(2);
    });

    it('una demo o un negocio apagado no mandan nada, y Gimnasio tampoco', async () => {
      const demo = conCorreo({ isDemo: true });
      await demo.svc.alNegocio('reserva_nueva', estadia(), 'Cabaña');
      const apagado = conCorreo({ isActive: false });
      await apagado.svc.alNegocio('reserva_nueva', estadia(), 'Cabaña');
      const gimnasio = conCorreo();
      await gimnasio.svc.alNegocio('reserva_nueva', estadia({ modulo: 'GIMNASIO' }), 'Crossfit');
      for (const x of [demo, apagado, gimnasio]) expect(x.enviar).not.toHaveBeenCalled();
    });
  });

  it('sin el motor (tests viejos que arman el servicio a mano) no hace nada', async () => {
    const svc = new ReservasAvisosService({} as never, {} as never);
    await expect(svc.alNegocio('reserva_nueva', reserva(), 'Juan')).resolves.toBeUndefined();
  });
});
