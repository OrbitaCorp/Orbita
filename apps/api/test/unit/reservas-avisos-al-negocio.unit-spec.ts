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

  it('sin el motor (tests viejos que arman el servicio a mano) no hace nada', async () => {
    const svc = new ReservasAvisosService({} as never, {} as never);
    await expect(svc.alNegocio('reserva_nueva', reserva(), 'Juan')).resolves.toBeUndefined();
  });
});
