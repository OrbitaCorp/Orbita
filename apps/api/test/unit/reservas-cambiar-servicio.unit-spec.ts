import { BadRequestException, ConflictException } from '@nestjs/common';
import { ReservasService } from '../../src/reservas/reservas.service';
import { DisponibilidadService } from '../../src/reservas/disponibilidad.service';
import { instante } from '../../src/reservas/dominio/tiempo';

// Turnos: el negocio le cambia el servicio a un turno ya dado. Sigue a la misma hora y con la misma agenda; el precio,
// la seña y lo que dura salen del servicio nuevo.

const BIZ = 'biz-1';
const AHORA = instante('2026-11-09', 10 * 60);
const DIA = '2026-11-10'; // martes, abierto de 9 a 18

const servicio = (over: Record<string, unknown> = {}) => ({ id: 's-barba', businessId: BIZ, modulo: 'TURNOS', nombre: 'Corte y barba', duracionMinutos: 60, precio: 15000, recursoIds: [], ...over });
const turno = (over: Record<string, unknown> = {}) => ({
  id: 't-1', businessId: BIZ, modulo: 'TURNOS', recursoId: 'r-juan', servicioId: 's-corte', servicio: { id: 's-corte', nombre: 'Corte', duracionMinutos: 30, precio: 10000 },
  estado: 'CONFIRMADA', origen: 'TIENDA', inicio: instante(DIA, 600), fin: instante(DIA, 630), fecha: DIA, cantidad: 1, extras: null, datos: null,
  precio: 10000, sena: 5000, pagado: 0, clienteId: 'c-1', clienteNombre: 'Ana', version: 3, ...over,
});

function armar(o: { turno?: Record<string, unknown>; servicio?: Record<string, unknown>; ocupadas?: unknown[]; ajuste?: Record<string, unknown> } = {}) {
  const r = turno(o.turno);
  const reserva: Record<'findFirst' | 'findFirstOrThrow' | 'findMany' | 'updateMany', jest.Mock> = {
    findFirst: jest.fn().mockResolvedValue(r),
    findFirstOrThrow: jest.fn(async () => ({ ...r, ...(reserva.updateMany.mock.calls.at(-1)?.[0].data ?? {}) })),
    findMany: jest.fn().mockResolvedValue(o.ocupadas ?? []),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const prisma: Record<string, unknown> = {
    reserva,
    reservaHistorial: { create: jest.fn().mockResolvedValue({}), createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    reservaBloqueo: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'r-juan', cupo: 1, activo: true, nombre: 'Juan' }]),
  };
  const catalogo = {
    configOFalla: jest.fn().mockResolvedValue({ modulo: 'TURNOS', senaPorcentaje: 50, senaMonto: null, margenMinutos: 0, horario: { '2': [[540, 1080]] }, datos: null }),
    recurso: jest.fn().mockResolvedValue({ id: 'r-juan', businessId: BIZ, modulo: 'TURNOS', tipo: 'PERSONA', nombre: 'Juan', cupo: 1, duracionMinutos: null, pasoMinutos: 30, margenMinutos: null, maximoSeguidos: 1, horario: null }),
    servicio: jest.fn().mockResolvedValue(servicio(o.servicio)),
  };
  const avisos = { cambioElServicio: jest.fn().mockResolvedValue(undefined), alEquipo: jest.fn().mockResolvedValue(undefined), reprogramada: jest.fn() };
  const audit = { registrar: jest.fn().mockResolvedValue(undefined) };
  const ajustar = jest.fn(async (_b: string, _d: unknown, x: { precio: number; sena: number }) => ({ precio: x.precio, sena: x.sena, pendiente: false, datos: null, nota: null, ...(o.ajuste ?? {}) }));
  const svc = new ReservasService(prisma as never, catalogo as never, new DisponibilidadService(prisma as never, catalogo as never), avisos as never, audit as never);
  (svc as unknown as { avanzado: unknown }).avanzado = { ajustar };
  const guardado = () => reserva.updateMany.mock.calls.at(-1)?.[0];
  const cambiar = (c: Record<string, unknown> = {}) => svc.cambiarServicio(BIZ, 't-1', { servicioId: 's-barba', ...c }, 'm-1', AHORA);
  return { svc, prisma, reserva, avisos, audit, ajustar, guardado, cambiar };
}

describe('ReservasService · cambiarServicio', () => {
  it('sigue a la misma hora, con el precio, la seña y la duración del servicio nuevo', async () => {
    const a = armar();
    await a.cambiar();
    const { where, data } = a.guardado();
    expect(where).toMatchObject({ id: 't-1', businessId: BIZ, version: 3 });
    expect(data).toMatchObject({ servicioId: 's-barba', servicio: { nombre: 'Corte y barba', precio: 15000, duracionMinutos: 60 }, precio: 15000, sena: 7500 });
    expect(data.fin).toEqual(instante(DIA, 660));
    expect(data).not.toHaveProperty('inicio');
    expect(data).not.toHaveProperty('recordatorioEnviadoEn');
  });

  it('queda en el historial y avisa al cliente y a quien atiende, sin decir que cambió el horario', async () => {
    const a = armar();
    await a.cambiar();
    const h = (a.prisma.reservaHistorial as { create: jest.Mock }).create.mock.calls[0][0].data;
    expect(h).toMatchObject({ de: 'CONFIRMADA', a: 'CONFIRMADA', quien: 'NEGOCIO', memberId: 'm-1', motivo: 'Cambio de servicio: Corte → Corte y barba.' });
    expect(a.avisos.cambioElServicio).toHaveBeenCalledTimes(1);
    expect(a.avisos.reprogramada).not.toHaveBeenCalled();
    expect(a.avisos.alEquipo).toHaveBeenCalledWith('reserva_reprogramada', expect.anything(), 'Juan', 'm-1', { titulo: 'Cambió el servicio de un turno' });
  });

  it('si se pisa con el turno que sigue no se guarda y lo dice', async () => {
    const a = armar({ ocupadas: [{ cantidad: 1 }] });
    await expect(a.cambiar()).rejects.toThrow(/Corte y barba no entra: se superpone/);
    expect(a.reserva.updateMany.mock.calls.some(([x]: [{ data?: Record<string, unknown> }]) => x.data?.servicioId)).toBe(false);
    expect(a.avisos.cambioElServicio).not.toHaveBeenCalled();
  });

  it('si termina después del cierre no se puede', async () => {
    const a = armar({ turno: { inicio: instante(DIA, 1050), fin: instante(DIA, 1080) } });
    await expect(a.cambiar()).rejects.toThrow(/después del cierre/);
  });

  it('un turno que ya estaba fuera de horario se puede cambiar igual', async () => {
    const a = armar({ turno: { inicio: instante(DIA, 1200), fin: instante(DIA, 1230) } });
    await a.cambiar();
    expect(a.guardado().data.fin).toEqual(instante(DIA, 1260));
  });

  it('uno más corto no necesita lugar', async () => {
    const a = armar({ servicio: { nombre: 'Barba', duracionMinutos: 15, precio: 6000 }, ocupadas: [{ cantidad: 1 }] });
    await a.cambiar();
    expect(a.guardado().data).toMatchObject({ fin: instante(DIA, 615), precio: 6000 });
  });

  it('la seña ya paga no se vuelve a pedir, y no queda más alta que el precio', async () => {
    const mas = armar({ turno: { pagado: 5000 } });
    await mas.cambiar();
    expect(mas.guardado().data).toMatchObject({ precio: 15000, sena: 5000 });
    const menos = armar({ turno: { pagado: 5000 }, servicio: { duracionMinutos: 15, precio: 4000 } });
    await menos.cambiar();
    expect(menos.guardado().data).toMatchObject({ precio: 4000, sena: 4000 });
  });

  it('la membresía se calcula de nuevo con el servicio nuevo, sin contar este mismo turno', async () => {
    const a = armar({ turno: { precio: 0, sena: 0, datos: { membresia: { id: 'vieja' }, otra: 1 } }, ajuste: { precio: 0, sena: 0, datos: { membresia: { id: 'nueva' } } } });
    await a.cambiar();
    expect(a.ajustar).toHaveBeenCalledWith(BIZ, null, expect.objectContaining({ servicioId: 's-barba', precio: 15000, salvo: 't-1' }));
    expect(a.guardado().data).toMatchObject({ precio: 0, datos: { otra: 1, membresia: { id: 'nueva' } } });
  });

  it('si el servicio nuevo no está en la membresía, el turno vuelve a tener precio y pierde la marca', async () => {
    const a = armar({ turno: { precio: 0, sena: 0, datos: { membresia: { id: 'vieja' }, otra: 1 } } });
    await a.cambiar();
    expect(a.guardado().data).toMatchObject({ precio: 15000, datos: { otra: 1 } });
    expect(a.guardado().data.datos).not.toHaveProperty('membresia');
  });

  it('ya empezado se corrige sin avisarle a nadie', async () => {
    const a = armar({ turno: { inicio: instante('2026-11-09', 570), fin: instante('2026-11-09', 600), fecha: '2026-11-09' }, servicio: { duracionMinutos: 30 } });
    await a.cambiar();
    expect(a.guardado().data.servicioId).toBe('s-barba');
    expect(a.avisos.cambioElServicio).not.toHaveBeenCalled();
    expect(a.avisos.alEquipo).not.toHaveBeenCalled();
  });

  it('no vale con el turno cerrado, si no es de Turnos, si lo cambió otro o si esa persona no lo hace', async () => {
    await expect(armar({ turno: { estado: 'COMPLETADA' } }).cambiar()).rejects.toBeInstanceOf(ConflictException);
    await expect(armar({ turno: { modulo: 'ALQUILERES' } }).cambiar()).rejects.toBeInstanceOf(BadRequestException);
    await expect(armar().cambiar({ version: 2 })).rejects.toBeInstanceOf(ConflictException);
    await expect(armar({ servicio: { recursoIds: ['r-otro'] } }).cambiar()).rejects.toThrow(/Juan no hace/);
  });

  describe('lo cambia quien reservó, desde su enlace', () => {
    const SITIO = { reservableOnline: true };
    const cliente = (a: ReturnType<typeof armar>) => a.svc.cambiarServicio(BIZ, 't-1', { servicioId: 's-barba' }, null, AHORA);
    const conPolitica = (a: ReturnType<typeof armar>, politica: Record<string, unknown>) => jest.spyOn(a.svc, 'politica').mockReturnValue({ puedeReprogramar: true, motivo: null, ...politica } as never);

    it('cuenta como uno de sus cambios, queda a su nombre y se le avisa al negocio', async () => {
      const a = armar({ servicio: SITIO });
      (a.avisos as Record<string, unknown>).alNegocio = jest.fn();
      conPolitica(a, {});
      await cliente(a);
      expect(a.guardado().data).toMatchObject({ servicioId: 's-barba', reprogramaciones: { increment: 1 } });
      expect((a.prisma.reservaHistorial as { create: jest.Mock }).create.mock.calls[0][0].data).toMatchObject({ quien: 'CLIENTE', memberId: null });
      expect((a.avisos as unknown as { alNegocio: jest.Mock }).alNegocio).toHaveBeenCalledTimes(1);
      expect(a.avisos.alEquipo).not.toHaveBeenCalled();
      expect(a.audit.registrar).not.toHaveBeenCalled();
    });

    it('con el plazo vencido o un servicio que no se reserva online, no', async () => {
      const tarde = armar({ servicio: SITIO });
      conPolitica(tarde, { puedeReprogramar: false, motivo: 'Se podía reprogramar hasta 24 horas antes.' });
      await expect(cliente(tarde)).rejects.toThrow(/24 horas antes/);
      const oculto = armar({ servicio: { reservableOnline: false } });
      conPolitica(oculto, {});
      await expect(cliente(oculto)).rejects.toThrow(/solo por el negocio/);
    });

    it('si no entra a esa hora, le dice que cambie el horario', async () => {
      const a = armar({ servicio: SITIO, ocupadas: [{ cantidad: 1 }] });
      conPolitica(a, {});
      await expect(cliente(a)).rejects.toThrow(/Cambiá primero el horario/);
    });
  });

  it('el mismo servicio no hace nada', async () => {
    const a = armar();
    await a.cambiar({ servicioId: 's-corte' });
    expect(a.reserva.updateMany).not.toHaveBeenCalled();
  });
});
