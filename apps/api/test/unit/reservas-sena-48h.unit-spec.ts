// Las reservas de Alquileres del sitio sin la seña se liberan solas a las 48 horas, con un aviso un día antes.
import { ConflictException } from '@nestjs/common';
import { plazoDeLaSena } from '../../src/reservas/dominio/plazo-sena';
import { ReservasMantenimientoService } from '../../src/reservas/reservas-mantenimiento.service';
import { ReservasAvisosService } from '../../src/reservas/reservas-avisos.service';
import { avisoAlNegocio } from '../../src/reservas/avisos-al-negocio';

const AHORA = new Date('2026-12-23T13:40:00Z');
const hs = (n: number) => new Date(AHORA.getTime() + n * 3_600_000);

describe('plazoDeLaSena', () => {
  const r = (over: object = {}) => ({ modulo: 'ALQUILERES', origen: 'TIENDA', estado: 'PENDIENTE', inicio: hs(24 * 20), sena: 30000, ...over }) as never;
  it('48 horas desde que se reservó', () => expect(plazoDeLaSena(r(), AHORA)).toEqual(hs(48)));
  it.each([
    ['otro módulo', { modulo: 'TURNOS' }],
    ['la cargó el negocio', { origen: 'PANEL' }],
    ['ya está confirmada', { estado: 'CONFIRMADA' }],
    ['no lleva seña', { sena: 0 }],
    ['empieza antes de que se cumpla el plazo', { inicio: hs(30) }],
  ])('no vence: %s', (_n, over) => expect(plazoDeLaSena(r(over), AHORA)).toBeNull());
});

describe('liberarSinSena', () => {
  function armar(o: { porVencer?: object[]; vencidas?: object[]; reclamo?: number; cancelar?: jest.Mock } = {}) {
    const prisma = {
      reserva: {
        findMany: jest.fn().mockResolvedValueOnce(o.porVencer ?? []).mockResolvedValueOnce(o.vencidas ?? []),
        updateMany: jest.fn().mockResolvedValue({ count: o.reclamo ?? 1 }),
      },
    };
    const reservas = { cancelar: o.cancelar ?? jest.fn(async (_b: string, q: { id: string }) => ({ reserva: { id: q.id, canceladaPor: 'SISTEMA' } })) };
    const avisos = { faltaLaSena: jest.fn().mockResolvedValue(undefined), alNegocio: jest.fn().mockResolvedValue(undefined) };
    return { svc: new ReservasMantenimientoService(prisma as never, reservas as never, avisos as never), prisma, reservas, avisos };
  }
  const fila = (id: string) => ({ id, businessId: 'b1', recurso: { nombre: 'Cabaña' } });

  it('busca solo pendientes de Alquileres sin ningún pago, con plazo y que no empezaron', async () => {
    const { svc, prisma } = armar();
    await svc.liberarSinSena(AHORA);
    const [avisar, liberar] = prisma.reserva.findMany.mock.calls.map(([q]) => q.where);
    const base = { modulo: 'ALQUILERES', estado: 'PENDIENTE', pagado: 0, inicio: { gt: AHORA } };
    expect(avisar).toEqual({ ...base, recordatorioEnviadoEn: null, clienteEmail: { not: null }, retenidaHasta: { gt: AHORA, lte: hs(24) } });
    // Una sin plazo (retenidaHasta null: las de antes) no entra en `lt`.
    expect(liberar).toEqual({ ...base, retenidaHasta: { lt: AHORA } });
  });

  it('avisa una sola vez: si otra corrida la reclamó, no manda', async () => {
    const una = armar({ porVencer: [fila('r1')] });
    expect(await una.svc.liberarSinSena(AHORA)).toEqual({ avisadas: 1, liberadas: 0 });
    expect(una.avisos.faltaLaSena).toHaveBeenCalledTimes(1);
    const otra = armar({ porVencer: [fila('r1')], reclamo: 0 });
    expect(await otra.svc.liberarSinSena(AHORA)).toEqual({ avisadas: 0, liberadas: 0 });
    expect(otra.avisos.faltaLaSena).not.toHaveBeenCalled();
  });

  it('libera las vencidas y le avisa al negocio; si a una le entró el pago, sigue con las demás', async () => {
    const cancelar = jest.fn(async (_b: string, q: { id: string }) => {
      if (q.id === 'r1') throw new ConflictException('La reserva está pendiente');
      return { reserva: { id: q.id, canceladaPor: 'SISTEMA' } };
    });
    const { svc, avisos } = armar({ vencidas: [fila('r1'), fila('r2')], cancelar });
    expect(await svc.liberarSinSena(AHORA)).toEqual({ avisadas: 0, liberadas: 1 });
    expect(cancelar).toHaveBeenCalledWith('b1', { id: 'r2' }, expect.objectContaining({ actor: 'SISTEMA', siVencioLaSena: true }), AHORA);
    expect(avisos.alNegocio).toHaveBeenCalledTimes(1);
  });

  it('si justo la canceló otra persona, no la cuenta ni avisa', async () => {
    const { svc, avisos } = armar({ vencidas: [fila('r1')], cancelar: jest.fn().mockResolvedValue({ reserva: { id: 'r1', canceladaPor: 'CLIENTE' } }) });
    expect(await svc.liberarSinSena(AHORA)).toEqual({ avisadas: 0, liberadas: 0 });
    expect(avisos.alNegocio).not.toHaveBeenCalled();
  });
});

describe('los avisos', () => {
  const r = (over: object = {}) => ({
    id: 'r1', businessId: 'b1', modulo: 'ALQUILERES', codigo: 'ABC123', tokenAcceso: 'tok', estado: 'PENDIENTE', fecha: '2027-01-10',
    inicio: new Date('2027-01-10T18:00:00Z'), fin: new Date('2027-01-12T13:00:00Z'), clienteNombre: 'Ana', clienteEmail: 'ana@example.com', clienteId: null,
    servicio: null, precio: 100000, sena: 30000, pagado: 0, retenidaHasta: hs(48), canceladaPor: null, motivoCancelacion: null, ...over,
  }) as never;
  function armar() {
    const prisma = {
      business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'Cabañas', subdomain: 'cab', industry: 'alquileres', subrubros: [] }) },
      reservaConfig: { findUnique: jest.fn().mockResolvedValue({ senaReembolsable: true, cancelacionHastaHoras: 48 }) },
    };
    const mail = { sendCustomEmail: jest.fn().mockResolvedValue(undefined) };
    return { svc: new ReservasAvisosService(prisma as never, mail as never), mail };
  }

  it('el pedido y el aviso dicen hasta cuándo se guarda el lugar, en hora de Argentina', async () => {
    const { svc, mail } = armar();
    await svc.pendiente(r(), 'Cabaña del Monte');
    await svc.faltaLaSena(r(), 'Cabaña del Monte');
    for (const [, , html] of mail.sendCustomEmail.mock.calls) expect(html).toContain('viernes, 25 de diciembre a las 10:40');
    expect(mail.sendCustomEmail.mock.calls[1][1]).toBe('Falta la seña de tu reserva en Cabañas');
  });

  it('sin plazo, el pedido no promete ninguno', async () => {
    const { svc, mail } = armar();
    await svc.pendiente(r({ retenidaHasta: null }), 'Cabaña');
    expect(mail.sendCustomEmail.mock.calls[0][2]).not.toContain('Te guardamos el lugar');
  });

  it('al liberarse no dice que la canceló la persona, ni en el email ni al negocio', async () => {
    const { svc, mail } = armar();
    await svc.cancelada(r({ estado: 'CANCELADA', canceladaPor: 'SISTEMA', retenidaHasta: null }), 'Cabaña', 'SIN_SENA');
    expect(mail.sendCustomEmail.mock.calls[0][1]).toBe('Se liberó tu reserva en Cabañas');
    expect(mail.sendCustomEmail.mock.calls[0][2]).not.toContain('cancelaste');
    expect(avisoAlNegocio({ evento: 'reserva_cancelada', reserva: r({ canceladaPor: 'SISTEMA' }), recursoNombre: 'Cabaña', subrubros: [] }).title).toBe('Se liberó sin seña: Ana');
  });
});
