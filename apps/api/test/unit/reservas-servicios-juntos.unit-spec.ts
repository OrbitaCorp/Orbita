import { BadRequestException } from '@nestjs/common';
import { DisponibilidadService } from '../../src/reservas/disponibilidad.service';
import { ReservasService } from '../../src/reservas/reservas.service';
import { puntosDelTurno } from '../../src/reservas/dominio/puntos-turnos';

// Turnos: varios servicios seguidos en un mismo turno. Es una sola reserva, con la suma de lo que duran y lo que salen.

const BIZ = 'biz-1';
const servicio = (id: string, over: Record<string, unknown> = {}) => ({ id, businessId: BIZ, modulo: 'TURNOS', nombre: id, duracionMinutos: 30, precio: 1000, recursoIds: [], reservableOnline: true, ...over });

function armar(servicios: ReturnType<typeof servicio>[]) {
  const catalogo = {
    configOFalla: jest.fn().mockResolvedValue({ modulo: 'TURNOS', margenMinutos: 0, horario: {}, datos: null }),
    recurso: jest.fn().mockResolvedValue({ id: 'r-1', businessId: BIZ, modulo: 'TURNOS', tipo: 'PERSONA', nombre: 'Juan', cupo: 1, duracionMinutos: null, pasoMinutos: null, margenMinutos: null, maximoSeguidos: 1, horario: null }),
    servicio: jest.fn(async (_b: string, id: string) => servicios.find((s) => s.id === id)),
  };
  return new DisponibilidadService({} as never, catalogo as never);
}

describe('servicios juntos', () => {
  it('suma lo que duran y lo que salen, y guarda las partes', async () => {
    const d = armar([servicio('Corte'), servicio('Barba', { duracionMinutos: 20, precio: 500 })]);
    const r = await d.reglasDe(BIZ, 'TURNOS', 'r-1', 'Corte', undefined, undefined, ['Barba']);
    expect(r).toMatchObject({ duracion: 50, paso: 30, servicio: { id: 'Corte', nombre: 'Corte + Barba' } });
    expect(Number(r.servicio!.precio)).toBe(1500);
    expect(r.partes!.map((p) => p.id)).toEqual(['Corte', 'Barba']);
  });

  it('uno solo, o el mismo repetido, es un turno común', async () => {
    const d = armar([servicio('Corte')]);
    expect((await d.reglasDe(BIZ, 'TURNOS', 'r-1', 'Corte', undefined, undefined, ['Corte'])).partes).toBeNull();
    expect((await d.reglasDe(BIZ, 'TURNOS', 'r-1', 'Corte')).servicio!.nombre).toBe('Corte');
  });

  it('esa persona tiene que hacer todos, y hay un tope', async () => {
    const d = armar([servicio('Corte'), servicio('Color', { recursoIds: ['r-2'] }), servicio('B'), servicio('C'), servicio('D')]);
    await expect(d.reglasDe(BIZ, 'TURNOS', 'r-1', 'Corte', undefined, undefined, ['Color'])).rejects.toThrow('Juan no hace Color.');
    await expect(d.reglasDe(BIZ, 'TURNOS', 'r-1', 'Corte', undefined, undefined, ['B', 'C', 'D'])).rejects.toBeInstanceOf(BadRequestException);
  });

  it('la membresía y la tarjeta miran solo el principal: el resto se cobra', async () => {
    const svc = new ReservasService({} as never, {} as never, {} as never, {} as never);
    const ajustar = jest.fn(async () => ({ precio: 0, sena: 0, pendiente: false, datos: { membresia: {} }, nota: null }));
    (svc as unknown as { avanzado: unknown }).avanzado = { ajustar };
    const partes = [{ id: 'a', nombre: 'Corte', duracionMinutos: 30, precio: 1000 }, { id: 'b', nombre: 'Barba', duracionMinutos: 20, precio: 500 }];
    const aj = await (svc as unknown as { ajustar: (...a: unknown[]) => Promise<{ precio: number; sena: number }> }).ajustar(BIZ, null, partes, { precio: 1500, sena: 750 });
    expect(ajustar).toHaveBeenCalledWith(BIZ, null, expect.objectContaining({ precio: 1000, sena: 500 }));
    expect(aj).toMatchObject({ precio: 500, sena: 250 });
  });

  it('los puntos se suman por cada servicio', () => {
    const conf = { porTurno: 10, servicios: { b: 5 } } as never;
    const partes = [{ id: 'a', nombre: 'A', duracionMinutos: 1, precio: 1 }, { id: 'b', nombre: 'B', duracionMinutos: 1, precio: 1 }];
    expect(puntosDelTurno(conf, { servicioId: 'a', servicio: { partes } })).toBe(15);
    expect(puntosDelTurno(conf, { servicioId: 'a', servicio: { id: 'a' } })).toBe(10);
  });
});
