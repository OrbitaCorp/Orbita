import { HttpException, HttpStatus } from '@nestjs/common';
import { ReservasPanelController } from '../../src/reservas/reservas-panel.controller';
import { RetencionesPorIp } from '../../src/reservas/retenciones-por-ip';
import { reservaDto } from '../../src/reservas/reservas.types';
import { instante } from '../../src/reservas/dominio/tiempo';

// Lo que la auditoría de seguridad de Gimnasio (29/11/2026) cerró en el motor
// compartido, sin base:
// - con cuántos lugares guardados sin confirmar puede quedarse un visitante;
// - qué ve el sitio de una reserva (ni la ficha del cliente ni el plan con que
//   se pagó un lugar);
// - que la ruta del motor en el panel no acepte `datos.gimnasio` (lo escribe
//   solo GimnasioService, con sus cuentas).
// Lo que hace el servicio (datos del sitio, soltar un lugar retenido, Gimnasio
// sin reprogramar desde el sitio) está en reservas.service.unit-spec.ts; los
// emails, en reservas-avisos.unit-spec.ts; y el camino entero contra Postgres,
// en test/gimnasio.e2e-spec.ts.

const NEGOCIO = 'biz-1';
const AHORA = Date.UTC(2026, 10, 29, 22, 0);
const enMinutos = (m: number) => new Date(AHORA + m * 60_000);

describe('RetencionesPorIp: lugares guardados sin confirmar por visitante', () => {
  it('en Gimnasio, el cuarto lugar a la vez del mismo visitante en el mismo negocio es 429', () => {
    const r = new RetencionesPorIp();
    for (const t of ['t1', 't2', 't3']) {
      r.verificar('GIMNASIO', NEGOCIO, '200.1.1.1', AHORA);
      r.anotar('GIMNASIO', NEGOCIO, '200.1.1.1', t, enMinutos(10));
    }
    expect(r.abiertasDe(NEGOCIO, '200.1.1.1', AHORA)).toBe(3);
    let error: unknown;
    try { r.verificar('GIMNASIO', NEGOCIO, '200.1.1.1', AHORA); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect((error as HttpException).message).toMatch(/lugares guardados sin confirmar/);
  });

  it('otro visitante, otro negocio u otro módulo no se cuentan juntos', () => {
    const r = new RetencionesPorIp();
    for (const t of ['t1', 't2', 't3']) r.anotar('GIMNASIO', NEGOCIO, '200.1.1.1', t, enMinutos(10));
    expect(() => r.verificar('GIMNASIO', NEGOCIO, '200.2.2.2', AHORA)).not.toThrow();
    expect(() => r.verificar('GIMNASIO', 'otro-negocio', '200.1.1.1', AHORA)).not.toThrow();
    // Turnos y Alquileres todavía no tienen el tope (su sitio no suelta el lugar al cambiar de horario).
    expect(() => r.verificar('TURNOS', NEGOCIO, '200.1.1.1', AHORA)).not.toThrow();
    r.anotar('ALQUILERES', NEGOCIO, '200.3.3.3', 'a1', enMinutos(10));
    expect(r.abiertasDe(NEGOCIO, '200.3.3.3', AHORA)).toBe(0);
  });

  it('confirmar o soltar un lugar lo descuenta; lo vencido deja de contar solo', () => {
    const r = new RetencionesPorIp();
    r.anotar('GIMNASIO', NEGOCIO, 'ip', 't1', enMinutos(10));
    r.anotar('GIMNASIO', NEGOCIO, 'ip', 't2', enMinutos(10));
    r.anotar('GIMNASIO', NEGOCIO, 'ip', 't3', enMinutos(2));
    r.olvidar('t1');
    expect(r.abiertasDe(NEGOCIO, 'ip', AHORA)).toBe(2);
    expect(r.abiertasDe(NEGOCIO, 'ip', AHORA + 3 * 60_000)).toBe(1);
    expect(() => r.verificar('GIMNASIO', NEGOCIO, 'ip', AHORA + 3 * 60_000)).not.toThrow();
    // Olvidar algo que no estaba no hace nada.
    expect(() => r.olvidar('no-existe')).not.toThrow();
  });

  it('repetir el mismo pedido (la misma clave devuelve el mismo token) no suma otro lugar', () => {
    const r = new RetencionesPorIp();
    r.anotar('GIMNASIO', NEGOCIO, 'ip', 't1', enMinutos(10));
    r.anotar('GIMNASIO', NEGOCIO, 'ip', 't1', enMinutos(10));
    expect(r.abiertasDe(NEGOCIO, 'ip', AHORA)).toBe(1);
  });

  it('sin IP conocida, todos los pedidos sin IP comparten una cuenta (no se saltea el tope)', () => {
    const r = new RetencionesPorIp();
    for (const t of ['t1', 't2', 't3']) r.anotar('GIMNASIO', NEGOCIO, undefined, t, enMinutos(10));
    expect(() => r.verificar('GIMNASIO', NEGOCIO, undefined, AHORA)).toThrow(HttpException);
  });
});

const fila = (over: Record<string, unknown> = {}) => ({
  id: 'res-1', businessId: NEGOCIO, modulo: 'GIMNASIO', recursoId: 'r-1', servicioId: null, codigo: 'ABC234', tokenAcceso: 't'.repeat(32),
  estado: 'CONFIRMADA', origen: 'PANEL', inicio: instante('2026-12-01', 1140), fin: instante('2026-12-01', 1200), fecha: '2026-12-01', cantidad: 1,
  exclusivo: false, retenidaHasta: null, clienteId: 'c-1', clienteNombre: 'Ana', clienteTelefono: '3764 123456', clienteEmail: null, notas: null,
  notaInterna: 'debe la cuota', servicio: null, extras: null, datos: { gimnasio: { pago: 'plan', suscripcionId: 'susc-del-alumno', planId: 'plan-del-alumno' }, origen: 'mostrador' },
  precio: 0, sena: 0, pagado: 0, pagoMetodo: null, confirmadaEn: new Date(AHORA), completadaEn: null, canceladaEn: null, canceladaPor: null,
  motivoCancelacion: null, reprogramaciones: 0, claveIdempotencia: null, version: 1, creadaPorMemberId: 'm-1', createdAt: new Date(AHORA), updatedAt: new Date(AHORA),
  ...over,
}) as never;

describe('reservaDto: lo que ve el sitio de una reserva', () => {
  it('sin la ficha del cliente, la nota interna ni el plan o la suscripción con que se pagó', () => {
    const r = reservaDto(fila(), { panel: false });
    expect(r.clienteId).toBeNull();
    expect(r).not.toHaveProperty('notaInterna');
    expect(r.datos).toEqual({ origen: 'mostrador' });
    expect(JSON.stringify(r)).not.toMatch(/susc-del-alumno|plan-del-alumno/);
  });

  it('el panel lo ve todo', () => {
    const r = reservaDto(fila(), { panel: true });
    expect(r.clienteId).toBe('c-1');
    expect(r.notaInterna).toBe('debe la cuota');
    expect(r.datos).toEqual({ gimnasio: { pago: 'plan', suscripcionId: 'susc-del-alumno', planId: 'plan-del-alumno' }, origen: 'mostrador' });
  });

  it('con solo lo del módulo, el sitio recibe datos en null', () => {
    expect(reservaDto(fila({ datos: { gimnasio: { pago: 'prueba' } } }), { panel: false }).datos).toBeNull();
  });
});

describe('POST /reservas (la ruta del motor en el panel) no acepta datos.gimnasio', () => {
  it('lo saca antes de llegar al motor y deja lo demás', async () => {
    const reservas = { crear: jest.fn(async () => fila({ datos: null })) };
    // El alcance por persona es de Turnos (reservas-alcance.service.ts): para Gimnasio no restringe nada.
    const alcance = { de: jest.fn(async () => null), exige: jest.fn() };
    const controller = new ReservasPanelController({} as never, {} as never, reservas as never, {} as never, alcance as never, {} as never, {} as never, {} as never, {} as never);
    const ctx = { type: 'member', businessId: NEGOCIO, memberId: 'm-1', roleName: 'empleado', permissions: ['reservas.manage'] };
    await controller.crear(ctx as never, {
      modulo: 'GIMNASIO', recursoId: '6f1d6d3e-6f0a-4e0e-9d2b-1f6a4a1b2c3d', fecha: '2026-12-01', inicioMinutos: 1140,
      cliente: { nombre: 'Ana' }, datos: { gimnasio: { pago: 'plan', suscripcionId: 's-ajena' }, origen: 'mostrador' },
    } as never);
    const pedido = (reservas.crear.mock.calls[0] as unknown[])[1] as { datos?: unknown };
    expect(pedido.datos).toEqual({ origen: 'mostrador' });
  });
});
