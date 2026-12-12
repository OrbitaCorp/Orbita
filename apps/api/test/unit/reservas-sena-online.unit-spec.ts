import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { ReservasSenaService } from '../../src/reservas/reservas-sena.service';

// La seña online (reservas-sena.service.ts): el link de pago y la acreditación
// de lo que Mercado Pago dice que se pagó, una sola vez por pago.

const reserva = (extra: Record<string, unknown> = {}) => ({
  id: 'r1', businessId: 'b1', modulo: 'TURNOS', estado: 'CONFIRMADA', tokenAcceso: 'tok', servicioId: null,
  precio: 20000, sena: 6000, pagado: 0, ...extra,
});

function armar(o: { pago?: { estado: string | null; monto: number; moneda: string | null } | null; yaAcreditado?: boolean; senaOnline?: boolean; conectado?: boolean; r?: Record<string, unknown> } = {}) {
  const r = reserva(o.r);
  const tx = {
    reserva: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    reservaHistorial: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    reserva: { findFirst: jest.fn((q: { where: { businessId: string } }) => Promise.resolve(q.where.businessId === r.businessId ? r : null)) },
    reservaHistorial: { findFirst: jest.fn().mockResolvedValue(o.yaAcreditado ? { id: 'h1' } : null) },
    reservaConfig: { findFirst: jest.fn().mockResolvedValue({ senaOnline: o.senaOnline ?? true }) },
    business: { findUnique: jest.fn().mockResolvedValue({ subdomain: 'rios', name: 'Ríos Barbería' }) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const mp = {
    registrarPagoDeReserva: jest.fn(),
    getStatus: jest.fn().mockResolvedValue({ connected: o.conectado ?? true }),
    baseDeRetorno: jest.fn().mockReturnValue('https://rios.orbita.site'),
    createReservaSenaPreference: jest.fn().mockResolvedValue({ initPoint: 'https://mp.invalid/pagar' }),
    pagoDeReserva: jest.fn().mockResolvedValue(o.pago === undefined ? { estado: 'approved', monto: 6000, moneda: 'ARS' } : o.pago),
  };
  const catalogo = { servicio: jest.fn() };
  const service = new ReservasSenaService(prisma as never, mp as never, catalogo as never);
  return { service, prisma, mp, tx, r };
}

describe('seña online: el link de pago', () => {
  it('cobra lo que falta de la seña y vuelve a la reserva', async () => {
    const { service, mp, r } = armar({ r: { pagado: 1000 } });
    const res = await service.pagar('b1', r as never, 'https://rios.orbita.site');
    expect(res).toEqual({ url: 'https://mp.invalid/pagar', monto: 5000 });
    expect(mp.createReservaSenaPreference).toHaveBeenCalledWith('b1', expect.objectContaining({
      reservaId: 'r1', monto: 5000, volverA: 'https://rios.orbita.site/mi-turno/tok?sena=mp',
    }));
  });

  it('no hay link si la seña ya está paga, la reserva no está activa o el negocio no cobra online', async () => {
    await expect(armar().service.pagar('b1', reserva({ pagado: 6000 }) as never)).rejects.toBeInstanceOf(ConflictException);
    await expect(armar().service.pagar('b1', reserva({ estado: 'CANCELADA' }) as never)).rejects.toBeInstanceOf(ConflictException);
    await expect(armar({ senaOnline: false }).service.pagar('b1', reserva() as never)).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(armar({ conectado: false }).service.pagar('b1', reserva() as never)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

describe('seña online: acreditar el pago', () => {
  it('un pago aprobado se suma a lo pagado y queda en el historial con su id', async () => {
    const { service, tx } = armar();
    await expect(service.acreditar('b1', 'r1', '123')).resolves.toBe(true);
    expect(tx.reserva.updateMany).toHaveBeenCalledWith({ where: { id: 'r1', businessId: 'b1', pagado: 0 }, data: { pagado: 6000, pagoMetodo: 'mercadopago' } });
    expect(tx.reservaHistorial.create).toHaveBeenCalledWith({ data: expect.objectContaining({ quien: 'CLIENTE', datos: expect.objectContaining({ mpPaymentId: '123', monto: 6000 }) }) });
  });

  it('el mismo pago dos veces no suma dos veces', async () => {
    const { service, mp, tx } = armar({ yaAcreditado: true });
    await expect(service.acreditar('b1', 'r1', '123')).resolves.toBe(true);
    expect(mp.pagoDeReserva).not.toHaveBeenCalled();
    expect(tx.reserva.updateMany).not.toHaveBeenCalled();
  });

  it('una reserva de otro negocio no se toca', async () => {
    const { service, mp, tx } = armar();
    await expect(service.acreditar('b2', 'r1', '123')).resolves.toBe(false);
    expect(mp.pagoDeReserva).not.toHaveBeenCalled();
    expect(tx.reserva.updateMany).not.toHaveBeenCalled();
  });

  it('nunca pasa del precio', async () => {
    const { service, tx } = armar({ r: { pagado: 18000 } });
    await service.acreditar('b1', 'r1', '123');
    expect(tx.reserva.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { pagado: 20000, pagoMetodo: 'mercadopago' } }));
  });

  it.each([
    ['pendiente en MP', { estado: 'pending', monto: 6000, moneda: 'ARS' }],
    ['en otra moneda', { estado: 'approved', monto: 6000, moneda: 'USD' }],
    ['de otra reserva (MP no lo devuelve)', null],
  ])('un pago %s no se acredita', async (_n, pago) => {
    const { service, tx } = armar({ pago });
    await expect(service.acreditar('b1', 'r1', '123')).resolves.toBe(false);
    expect(tx.reserva.updateMany).not.toHaveBeenCalled();
  });
});
