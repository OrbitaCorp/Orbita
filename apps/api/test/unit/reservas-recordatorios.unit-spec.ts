// El recordatorio automático por email antes de cada reserva confirmada.
import { BadRequestException } from '@nestjs/common';
import { ReservasRecordatoriosService } from '../../src/reservas/reservas-recordatorios.service';
import { ReservasAvisosService } from '../../src/reservas/reservas-avisos.service';
import { ReservasCatalogoService } from '../../src/reservas/reservas-catalogo.service';
import { InternalCronController } from '../../src/internal-cron/internal-cron.controller';

const AHORA = new Date('2026-12-03T15:00:00Z');
const hs = (n: number) => new Date(AHORA.getTime() + n * 3_600_000);
const reserva = (id: string, inicioEn: number, creadaHace = 72, extra: object = {}) => ({
  id, businessId: 'b1', modulo: 'TURNOS', estado: 'CONFIRMADA', inicio: hs(inicioEn), fin: hs(inicioEn + 0.5), createdAt: hs(-creadaHace),
  clienteEmail: 'ana@example.com', recurso: { nombre: 'Martín' }, ...extra,
});

function armar(o: { configs?: object[]; reservas?: object[]; reclamo?: (id: string) => number } = {}) {
  const prisma = {
    reservaConfig: { findMany: jest.fn().mockResolvedValue(o.configs ?? [{ businessId: 'b1', modulo: 'TURNOS', recordatorioHoras: 24 }]) },
    reserva: {
      findMany: jest.fn().mockResolvedValue(o.reservas ?? []),
      updateMany: jest.fn(async ({ where }: { where: { id: string } }) => ({ count: o.reclamo ? o.reclamo(where.id) : 1 })),
    },
  };
  const avisos = { recordatorio: jest.fn().mockResolvedValue(undefined) };
  return { svc: new ReservasRecordatoriosService(prisma as never, avisos as never), prisma, avisos };
}

describe('enviarPendientes', () => {
  it('busca solo en los negocios con el recordatorio por email, las confirmadas con email dentro de sus horas', async () => {
    const { svc, prisma } = armar({ configs: [{ businessId: 'b1', modulo: 'TURNOS', recordatorioHoras: 24 }, { businessId: 'b2', modulo: 'ALQUILERES', recordatorioHoras: 2 }] });
    await svc.enviarPendientes(AHORA);
    expect(prisma.reservaConfig.findMany.mock.calls[0][0].where).toEqual({ activo: true, recordatorioCanal: 'EMAIL' });
    const [a, b] = prisma.reserva.findMany.mock.calls.map(([q]) => q.where);
    expect(a).toEqual({ businessId: 'b1', modulo: 'TURNOS', estado: 'CONFIRMADA', recordatorioEnviadoEn: null, clienteEmail: { not: null }, inicio: { gt: AHORA, lte: hs(24) } });
    expect(b).toMatchObject({ businessId: 'b2', modulo: 'ALQUILERES', inicio: { gt: AHORA, lte: hs(2) } });
  });

  it('manda el de cada reserva una vez, reclamándola antes de mandar', async () => {
    const { svc, prisma, avisos } = armar({ reservas: [reserva('r1', 20), reserva('r2', 23)] });
    expect(await svc.enviarPendientes(AHORA)).toEqual({ enviados: 2, salteados: 0 });
    expect(prisma.reserva.updateMany.mock.calls[0][0]).toEqual({ where: { id: 'r1', businessId: 'b1', estado: 'CONFIRMADA', recordatorioEnviadoEn: null }, data: { recordatorioEnviadoEn: AHORA } });
    expect(prisma.reserva.updateMany.mock.invocationCallOrder[0]).toBeLessThan(avisos.recordatorio.mock.invocationCallOrder[0]);
    expect(avisos.recordatorio).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), 'Martín');
  });

  it('si otra corrida ya la reclamó, no la manda de nuevo', async () => {
    const { svc, avisos } = armar({ reservas: [reserva('r1', 20), reserva('r2', 20)], reclamo: id => (id === 'r1' ? 0 : 1) });
    expect(await svc.enviarPendientes(AHORA)).toEqual({ enviados: 1, salteados: 0 });
    expect(avisos.recordatorio.mock.calls.map(([r]) => r.id)).toEqual(['r2']);
  });

  it('a quien reservó dentro de la ventana no le llega: acaba de recibir la confirmación', async () => {
    const { svc, prisma, avisos } = armar({ reservas: [reserva('r1', 3, 1)] });
    expect(await svc.enviarPendientes(AHORA)).toEqual({ enviados: 0, salteados: 1 });
    expect(prisma.reserva.updateMany).toHaveBeenCalledTimes(1); // marcada, para no volver a mirarla
    expect(avisos.recordatorio).not.toHaveBeenCalled();
  });

  it('sin negocios con el recordatorio prendido no busca reservas', async () => {
    const { svc, prisma } = armar({ configs: [] });
    expect(await svc.enviarPendientes(AHORA)).toEqual({ enviados: 0, salteados: 0 });
    expect(prisma.reserva.findMany).not.toHaveBeenCalled();
  });
});

describe('el email del recordatorio', () => {
  const r = (extra: object = {}) => ({
    id: 'r1', businessId: 'b1', modulo: 'TURNOS', codigo: 'ABC123', tokenAcceso: 'tok', inicio: new Date('2026-12-04T13:00:00Z'), fin: new Date('2026-12-04T13:30:00Z'),
    clienteNombre: 'Ana', clienteEmail: 'ana@example.com', clienteId: null, servicio: { nombre: 'Corte' }, precio: 12000, sena: 0, pagado: 0, ...extra,
  });
  function armarAvisos(subrubros: string[] = ['barberia']) {
    const prisma = {
      business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'Barbería Norte', subdomain: 'norte', industry: 'turnos', subrubros }) },
      reservaConfig: { findUnique: jest.fn().mockResolvedValue({ senaReembolsable: true, cancelacionHastaHoras: 24 }) },
    };
    const mail = { sendCustomEmail: jest.fn().mockResolvedValue(undefined) };
    return { svc: new ReservasAvisosService(prisma as never, mail as never), mail };
  }

  it('dice qué, cuándo y dónde, y lleva el enlace para cancelar o cambiar', async () => {
    const { svc, mail } = armarAvisos();
    await svc.recordatorio(r() as never, 'Martín');
    const [para, asunto, html] = mail.sendCustomEmail.mock.calls[0];
    expect(para).toBe('ana@example.com');
    expect(asunto).toBe('Te esperamos: tu turno en Barbería Norte');
    expect(html).toContain('Corte con Martín');
    expect(html).toContain('viernes, 4 de diciembre de 10:00 a 10:30');
    expect(html).toContain('https://norte.orbita.site/mi-turno/tok');
    expect(html).toContain('cancelalo o cambialo');
  });

  it('en psicología no nombra el servicio, como los demás emails', async () => {
    const { svc, mail } = armarAvisos(['psico']);
    await svc.recordatorio(r() as never, 'Lic. Gómez');
    expect(mail.sendCustomEmail.mock.calls[0][2]).not.toContain('Corte');
  });

  it('sin email del cliente no manda nada', async () => {
    const { svc, mail } = armarAvisos();
    await svc.recordatorio(r({ clienteEmail: null }) as never, 'Martín');
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });
});

describe('la config del recordatorio', () => {
  it('WhatsApp todavía no se puede elegir', async () => {
    const prisma = { reservaConfig: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn(), create: jest.fn() } };
    const svc = new ReservasCatalogoService(prisma as never);
    await expect(svc.guardarConfig('b1', 'm1', { modulo: 'TURNOS', recordatorioCanal: 'WHATSAPP' } as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.reservaConfig.create).not.toHaveBeenCalled();
  });
});

describe('el disparo de cada 5 minutos', () => {
  // El servicio va último en el constructor (los demás opcionales quedan vacíos).
  const ctrl = (recordatorios: object) => {
    const args = [{}, {}, {}, {}, ...Array<undefined>(InternalCronController.length - 5).fill(undefined), recordatorios]
    return new (InternalCronController as unknown as new (...a: unknown[]) => InternalCronController)(...args)
  };

  it('manda los recordatorios y, si fallan, sigue con lo demás', async () => {
    const ok = { enviarPendientes: jest.fn().mockResolvedValue({ enviados: 2, salteados: 0 }) };
    expect((await ctrl(ok).instagramCada5Minutos()).recordatorios).toEqual({ enviados: 2, salteados: 0 });
    const mal = { enviarPendientes: jest.fn().mockRejectedValue(new Error('sin base')) };
    await expect(ctrl(mal).instagramCada5Minutos()).resolves.toMatchObject({ recordatorios: undefined });
  });
});
