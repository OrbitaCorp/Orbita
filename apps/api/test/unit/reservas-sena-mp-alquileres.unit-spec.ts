// Alquileres: la seña pagada con Mercado Pago confirma la reserva, el link vence con el lugar y el negocio se entera.
import { ConflictException } from '@nestjs/common';
import { Preference } from 'mercadopago';
import { MercadopagoService } from '../../src/mercadopago/mercadopago.service';
import { ReservasSenaService } from '../../src/reservas/reservas-sena.service';
import { avisoAlNegocio } from '../../src/reservas/avisos-al-negocio';

const AHORA = new Date('2026-12-23T13:40:00Z');
const VENCE = new Date('2026-12-25T13:40:00Z');
const reserva = (over: object = {}) => ({
  id: 'r1', businessId: 'b1', modulo: 'ALQUILERES', estado: 'PENDIENTE', tokenAcceso: 'tok', servicioId: null, recursoId: 'c1', clienteNombre: 'Ana', servicio: null, fecha: '2027-01-10',
  inicio: new Date('2027-01-10T18:00:00Z'), fin: new Date('2027-01-12T13:00:00Z'), precio: 100000, sena: 30000, pagado: 0, retenidaHasta: VENCE, ...over,
});

function armar(lecturas: object[] = [reserva()], conteos: number[] = [1], monto = 30000) {
  const tx = {
    reserva: { updateMany: jest.fn() },
    reservaHistorial: { create: jest.fn().mockResolvedValue({}) },
  };
  for (const count of conteos) tx.reserva.updateMany.mockResolvedValueOnce({ count });
  const findFirst = jest.fn().mockResolvedValue(lecturas[lecturas.length - 1]);
  for (const l of lecturas) findFirst.mockResolvedValueOnce(l);
  const prisma = {
    reserva: { findFirst }, reservaHistorial: { findFirst: jest.fn().mockResolvedValue(null) },
    reservaConfig: { findFirst: jest.fn().mockResolvedValue({ senaOnline: true }) },
    business: { findUnique: jest.fn().mockResolvedValue({ subdomain: 'cab', name: 'Cabañas' }) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const mp = {
    getStatus: jest.fn().mockResolvedValue({ connected: true }), baseDeRetorno: () => 'https://cab.orbita.site',
    createReservaSenaPreference: jest.fn().mockResolvedValue({ initPoint: 'https://mp.invalid' }),
    pagoDeReserva: jest.fn().mockResolvedValue({ estado: 'approved', monto, moneda: 'ARS' }),
  };
  const avisos = { confirmada: jest.fn().mockResolvedValue(undefined), alNegocio: jest.fn().mockResolvedValue(undefined), senaRecibida: jest.fn().mockResolvedValue(undefined) };
  const svc = new ReservasSenaService(prisma as never, mp as never, { recurso: jest.fn().mockResolvedValue({ nombre: 'Cabaña' }) } as never, avisos as never);
  return { svc, tx, mp, avisos };
}

describe('acreditar la seña de Alquileres', () => {
  it('la seña entera confirma, saca el plazo y avisa a los dos', async () => {
    const { svc, tx, avisos } = armar();
    expect(await svc.acreditar('b1', 'r1', '9')).toBe(true);
    const { where, data } = tx.reserva.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: 'r1', businessId: 'b1', pagado: 0, estado: 'PENDIENTE' });
    expect(data).toMatchObject({ pagado: 30000, estado: 'CONFIRMADA', retenidaHasta: null, recordatorioEnviadoEn: null, confirmadaEn: expect.any(Date) });
    expect(tx.reservaHistorial.create.mock.calls[0][0].data).toMatchObject({ de: 'PENDIENTE', a: 'CONFIRMADA' });
    const [r] = avisos.confirmada.mock.calls[0];
    expect([r.estado, Number(r.pagado)]).toEqual(['CONFIRMADA', 30000]);
    expect(avisos.alNegocio).toHaveBeenCalledWith('sena_pagada', expect.objectContaining({ estado: 'CONFIRMADA' }), 'Cabaña');
  });

  it('un pago que no cubre la seña se anota pero no confirma', async () => {
    const { svc, tx, avisos } = armar([reserva()], [1], 10000);
    await svc.acreditar('b1', 'r1', '9');
    expect(tx.reserva.updateMany.mock.calls[0][0].data).toEqual({ pagado: 10000, pagoMetodo: 'mercadopago' });
    expect(avisos.confirmada).not.toHaveBeenCalled();
    expect(avisos.alNegocio).toHaveBeenCalledTimes(1);
  });

  it('si se cancela justo antes, no la revive: anota la plata y le avisa al negocio', async () => {
    const { svc, tx, avisos } = armar([reserva(), reserva({ estado: 'CANCELADA', retenidaHasta: null })], [0, 1]);
    expect(await svc.acreditar('b1', 'r1', '9')).toBe(true);
    expect(tx.reserva.updateMany.mock.calls[1][0]).toEqual({ where: { id: 'r1', businessId: 'b1', pagado: 0, estado: 'CANCELADA' }, data: { pagado: 30000, pagoMetodo: 'mercadopago' } });
    expect(avisos.confirmada).not.toHaveBeenCalled();
    expect(avisos.alNegocio).toHaveBeenCalledWith('sena_pagada', expect.objectContaining({ estado: 'CANCELADA' }), 'Cabaña');
  });

  it('en Turnos no confirma ni avisa al negocio: al cliente le llega el comprobante de la seña', async () => {
    const { svc, tx, avisos } = armar([reserva({ modulo: 'TURNOS' })]);
    await svc.acreditar('b1', 'r1', '9');
    expect(tx.reserva.updateMany.mock.calls[0][0]).toEqual({ where: { id: 'r1', businessId: 'b1', pagado: 0 }, data: { pagado: 30000, pagoMetodo: 'mercadopago' } });
    expect(avisos.alNegocio).not.toHaveBeenCalled();
    expect(avisos.senaRecibida).toHaveBeenCalledTimes(1);
  });
});

describe('el link de pago', () => {
  it('vence con el plazo y nombra lo que se reservó', async () => {
    const { svc, mp } = armar();
    await svc.pagar('b1', reserva() as never, undefined, AHORA);
    expect(mp.createReservaSenaPreference).toHaveBeenCalledWith('b1', { reservaId: 'r1', monto: 30000, vence: VENCE, titulo: 'Seña · Cabaña · Cabañas', volverA: 'https://cab.orbita.site/mi-reserva/tok?sena=mp' });
  });

  it('pasado el plazo no hay link, aunque todavía no se haya liberado', async () => {
    await expect(armar().svc.pagar('b1', reserva() as never, undefined, new Date(VENCE.getTime() + 1))).rejects.toThrow(ConflictException);
  });

  it('sin plazo, o con algo ya pagado, el link no vence', async () => {
    for (const r of [reserva({ retenidaHasta: null }), reserva({ pagado: 1000 }), reserva({ estado: 'CONFIRMADA', retenidaHasta: null })]) {
      const { svc, mp } = armar();
      await svc.pagar('b1', r as never, undefined, AHORA);
      expect(mp.createReservaSenaPreference.mock.calls[0][1]).not.toHaveProperty('vence');
    }
  });
});

describe('Mercado Pago', () => {
  const valores: Record<string, string> = { MERCADOPAGO_CLIENT_ID: 'x', MERCADOPAGO_CLIENT_SECRET: 'x', MERCADOPAGO_REDIRECT_URI: 'https://api.orbita.site/x', MERCADOPAGO_TOKEN_KEY: 'x', JWT_SECRET: 'test-secret-de-al-menos-32-caracteres' };
  const armarMp = (industry: string) => new MercadopagoService(
    { business: { findUnique: jest.fn().mockResolvedValue({ industry }) } } as never,
    { getOrThrow: (k: string) => valores[k], get: (k: string) => (k === 'FRONTEND_URL' ? 'https://orbita.site' : undefined) } as never, {} as never, {} as never,
  );
  afterEach(() => jest.restoreAllMocks());

  it('con plazo manda la vigencia en hora argentina y sin efectivo; sin plazo, nada de eso', async () => {
    const svc = armarMp('alquileres');
    jest.spyOn(svc as never as { getValidAccessToken: () => Promise<string> }, 'getValidAccessToken').mockResolvedValue('t');
    const crear = jest.spyOn(Preference.prototype, 'create').mockResolvedValue({ id: 'p', init_point: 'https://mp.invalid' } as never);
    const o = { reservaId: 'r1', titulo: 'Seña', monto: 1, volverA: 'https://x' };
    await svc.createReservaSenaPreference('b1', { ...o, vence: VENCE });
    await svc.createReservaSenaPreference('b1', o);
    const [con, sin] = crear.mock.calls.map(([c]) => c.body);
    expect(con).toMatchObject({ expires: true, expiration_date_to: '2026-12-25T10:40:00.000-03:00', payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] } });
    expect(sin).not.toHaveProperty('expires');
    expect(sin).not.toHaveProperty('payment_methods');
  });

  it('después de conectar la cuenta vuelve a Pagos del panel de cada módulo', async () => {
    expect(await armarMp('alquileres').panelDeReservas('b1', 'cab')).toBe('https://cab.orbita.site/panel/alquileres?vista=pagos&mp=connected');
    expect(await armarMp('turnos').panelDeReservas('b1', 'rios')).toBe('https://rios.orbita.site/panel/turnos?vista=pagos&mp=connected');
    expect(await armarMp('ropa').panelDeReservas('b1', 'x')).toBeNull();
  });
});

describe('el aviso al negocio', () => {
  const aviso = (estado: string) => avisoAlNegocio({ evento: 'sena_pagada', reserva: reserva({ estado }) as never, recursoNombre: 'Cabaña', subrubros: [] });
  it('dice que pagaron, y si ya no está activa, que hay que resolverlo', () => {
    expect(aviso('CONFIRMADA').title).toBe('Pagaron la seña: Ana');
    expect(aviso('CANCELADA').title).toBe('Pagaron una reserva que ya no está activa: Ana');
    expect(aviso('CANCELADA').body).toMatch(/devolverle la seña o volver a reservarle\.$/);
  });
});
