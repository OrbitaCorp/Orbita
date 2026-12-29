// "Mis turnos": qué reservas ve un cliente con su sesión y cómo se guardan en
// su cuenta. Lo que se cuida: nadie ve ni se queda con la reserva de otro.
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ReservasService } from '../../src/reservas/reservas.service';
import { ReservasPublicoController } from '../../src/reservas/reservas-publico.controller';

const AHORA = new Date('2026-12-01T15:00:00Z');
const TOKEN = 'Ab3_-9xKqLmNoPqRsTuVwXyZ01234567';

const reserva = (extra: Record<string, unknown> = {}) => ({
  id: 'r1', businessId: 'b1', recursoId: 'r-martin', servicioId: 's1', cuentaId: null, clienteId: 'ficha-de-otra-persona', tokenAcceso: TOKEN, codigo: 'ABC123', estado: 'CONFIRMADA',
  inicio: new Date('2026-12-03T13:00:00Z'), fin: new Date('2026-12-03T13:30:00Z'), fecha: '2026-12-03', precio: 12000,
  servicio: { id: 's1', nombre: 'Corte' }, clienteNombre: 'Ana', clienteTelefono: '3757000000', clienteEmail: 'ana@example.com',
  notas: 'A domicilio: Thames 1820', notaInterna: 'Paga tarde', recurso: { nombre: 'Martín' }, ...extra,
});

function armar() {
  const prisma = {
    reserva: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(), findFirst: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const service = new ReservasService(prisma as never, {} as never, {} as never, {} as never);
  const conToken = (...filas: unknown[]) => {
    const espia = jest.spyOn(service as never as { porTokenOFalla: () => Promise<unknown> }, 'porTokenOFalla');
    for (const f of filas) espia.mockResolvedValueOnce(f);
  };
  return { service, prisma, conToken };
}

describe('listar mis turnos', () => {
  it('busca solo por la cuenta que los guardó, nunca por la ficha del negocio (email o teléfono)', async () => {
    const { service, prisma } = armar();
    await service.misReservas('b1', 'cuenta-1', 'TURNOS', 1, AHORA);
    expect(prisma.reserva.findMany).toHaveBeenCalledTimes(2);
    for (const [consulta] of prisma.reserva.findMany.mock.calls) {
      expect(consulta.where).toMatchObject({ businessId: 'b1', cuentaId: 'cuenta-1', modulo: 'TURNOS' });
      expect(JSON.stringify(consulta.where)).not.toMatch(/clienteId|clienteEmail|clienteTelefono/);
    }
  });

  it('devuelve lo justo para la lista: ni notas, ni contacto, ni fichas', async () => {
    const { service, prisma } = armar();
    prisma.reserva.findMany.mockResolvedValueOnce([reserva()]).mockResolvedValueOnce([]);
    const { proximas } = await service.misReservas('b1', 'cuenta-1', 'TURNOS', 1, AHORA);
    expect(proximas).toEqual([{
      token: TOKEN, codigo: 'ABC123', estado: 'CONFIRMADA', fecha: '2026-12-03', inicioMinutos: 600, finMinutos: 630,
      servicio: 'Corte', recurso: 'Martín', precio: 12000, recursoId: 'r-martin', servicioIds: ['s1'],
    }]);
  });

  it('lo que vence o quedó a medias no aparece; lo confirmado que ya pasó va con las anteriores', async () => {
    const { service, prisma } = armar();
    await service.misReservas('b1', 'cuenta-1', 'TURNOS', 1, AHORA);
    const [proximas, anteriores] = prisma.reserva.findMany.mock.calls.map(([c]) => c);
    expect(proximas.where).toMatchObject({ estado: { in: ['CONFIRMADA', 'PENDIENTE'] }, fin: { gte: AHORA } });
    expect(anteriores.where.OR).toContainEqual({ estado: { in: ['CONFIRMADA', 'PENDIENTE'] }, fin: { lt: AHORA } });
    expect(JSON.stringify([proximas.where, anteriores.where])).not.toMatch(/RETENIDA|VENCIDA/);
  });

  it('las anteriores van de a 20 y avisa si hay más', async () => {
    const { service, prisma } = armar();
    prisma.reserva.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce(Array.from({ length: 21 }, (_, i) => reserva({ id: `r${i}` })));
    const r = await service.misReservas('b1', 'cuenta-1', 'TURNOS', 3, AHORA);
    expect(r.anteriores).toHaveLength(20);
    expect(r.hayMas).toBe(true);
    expect(prisma.reserva.findMany.mock.calls[1][0]).toMatchObject({ skip: 40, take: 21 });
  });
});

describe('guardar un turno en la cuenta', () => {
  it('lo guarda solo si nadie lo guardó antes (la condición va en la misma escritura)', async () => {
    const { service, prisma, conToken } = armar();
    conToken(reserva());
    await expect(service.guardarEnCuenta('b1', TOKEN, 'cuenta-1')).resolves.toEqual({ guardada: true });
    expect(prisma.reserva.updateMany).toHaveBeenCalledWith({ where: { id: 'r1', businessId: 'b1', cuentaId: null }, data: { cuentaId: 'cuenta-1' } });
  });

  it('repetirlo con la misma cuenta no falla ni escribe', async () => {
    const { service, prisma, conToken } = armar();
    conToken(reserva({ cuentaId: 'cuenta-1' }));
    await expect(service.guardarEnCuenta('b1', TOKEN, 'cuenta-1')).resolves.toEqual({ guardada: true });
    expect(prisma.reserva.updateMany).not.toHaveBeenCalled();
  });

  it('otra cuenta no se lo queda, aunque tenga el enlace', async () => {
    const { service, prisma, conToken } = armar();
    prisma.reserva.updateMany.mockResolvedValue({ count: 0 });
    conToken(reserva({ cuentaId: 'cuenta-2' }), reserva({ cuentaId: 'cuenta-2' }));
    await expect(service.guardarEnCuenta('b1', TOKEN, 'cuenta-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('si dos pedidos llegan juntos: de la misma cuenta, los dos salen bien; de otra, 409', async () => {
    const a = armar();
    a.prisma.reserva.updateMany.mockResolvedValue({ count: 0 });
    a.conToken(reserva(), reserva({ cuentaId: 'cuenta-1' }));
    await expect(a.service.guardarEnCuenta('b1', TOKEN, 'cuenta-1')).resolves.toEqual({ guardada: true });

    const b = armar();
    b.prisma.reserva.updateMany.mockResolvedValue({ count: 0 });
    b.conToken(reserva(), reserva({ cuentaId: 'cuenta-2' }));
    await expect(b.service.guardarEnCuenta('b1', TOKEN, 'cuenta-1')).rejects.toBeInstanceOf(ConflictException);
  });

  it.each(['RETENIDA', 'VENCIDA'])('una reserva %s no se guarda', async (estado) => {
    const { service, prisma, conToken } = armar();
    conToken(reserva({ estado }));
    await expect(service.guardarEnCuenta('b1', TOKEN, 'cuenta-1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.reserva.updateMany).not.toHaveBeenCalled();
  });
});

describe('el catálogo en la config pública', () => {
  const config = async (turnosAvanzado: boolean) => {
    const prisma = {
      business: { findUnique: jest.fn().mockResolvedValue({ isActive: true, isPaused: false, industry: 'turnos' }) },
      subscription: { findUnique: jest.fn().mockResolvedValue({ origin: 'PAID', turnosPlan: 'equipo', turnosAvanzado }) },
    };
    const guardada = { modulo: 'TURNOS', activo: true, senaOnline: false, datos: { publico: { plantilla: 'clara', catalogo: { activo: true, productos: [] } } } };
    const controller = new ReservasPublicoController(
      prisma as never, { resolveBusinessId: jest.fn().mockResolvedValue('b1') } as never, { configOFalla: jest.fn().mockResolvedValue(guardada) } as never,
      {} as never, {} as never, {} as never, {} as never, {} as never,
    );
    return (await controller.config('rios', { modulo: 'TURNOS' })).publico;
  };

  it('sale solo con el Avanzado; lo demás público sale igual', async () => {
    expect(await config(true)).toEqual({ plantilla: 'clara', catalogo: { activo: true, productos: [] } });
    expect(await config(false)).toEqual({ plantilla: 'clara' });
  });
});

describe('las rutas piden la sesión de un cliente de ese negocio', () => {
  const reservas = { misReservas: jest.fn().mockResolvedValue({}), guardarEnCuenta: jest.fn().mockResolvedValue({ guardada: true }) };
  const controller = new ReservasPublicoController(
    {} as never, { resolveBusinessId: jest.fn().mockResolvedValue('b1') } as never, {} as never, {} as never, reservas as never, {} as never, {} as never, {} as never,
  );
  const cliente = (businessId: string) => ({ type: 'customer', customerId: 'cuenta-1', businessId, businessMode: 'FULL' }) as never;
  beforeEach(() => jest.clearAllMocks());

  it('la cuenta sale de la sesión', async () => {
    await controller.mias('rios', cliente('b1'), { modulo: 'TURNOS' });
    expect(reservas.misReservas).toHaveBeenCalledWith('b1', 'cuenta-1', 'TURNOS', undefined);
    await controller.guardar('rios', TOKEN, cliente('b1'));
    expect(reservas.guardarEnCuenta).toHaveBeenCalledWith('b1', TOKEN, 'cuenta-1');
  });

  it('la sesión de otro negocio, o la del dueño, no sirve', async () => {
    const dueno = { type: 'member', memberId: 'm1', businessId: 'b1' } as never;
    for (const ctx of [cliente('b2'), dueno]) {
      await expect(controller.mias('rios', ctx, { modulo: 'TURNOS' })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(controller.guardar('rios', TOKEN, ctx)).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(reservas.misReservas).not.toHaveBeenCalled();
    expect(reservas.guardarEnCuenta).not.toHaveBeenCalled();
  });

  it('un token con otra forma es un 404, sin buscar nada', async () => {
    await expect(controller.guardar('rios', 'corto', cliente('b1'))).rejects.toBeInstanceOf(NotFoundException);
    expect(reservas.guardarEnCuenta).not.toHaveBeenCalled();
  });

  it('no son públicas ni de sesión opcional: sin sesión dan 401', () => {
    for (const ruta of [controller.mias, controller.guardar]) {
      const claves = Reflect.getMetadataKeys(ruta);
      expect(claves).not.toContain('isPublic');
      expect(claves).not.toContain('isOptionalAuth');
    }
    // El control: en las que sí lo son, la marca está (si cambia de nombre, esto avisa).
    expect(Reflect.getMetadataKeys(controller.miReserva)).toContain('isPublic');
    expect(Reflect.getMetadataKeys(controller.reservar)).toContain('isOptionalAuth');
  });
});
