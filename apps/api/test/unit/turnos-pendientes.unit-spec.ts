// Los turnos sin confirmar y las señas sin pagar de Turnos (29/12): src/reservas/turnos-pendientes.service.ts.
// Los filtros contra la base se prueban aparte; acá, a quién se le avisa, una sola vez y a qué hora.
import { TurnosPendientesService } from '../../src/reservas/turnos-pendientes.service';

const MEDIODIA = new Date('2027-01-05T15:00:00Z'); // 12:00 en Argentina
const NOCHE = new Date('2027-01-05T05:00:00Z'); // 02:00
type Consulta = { where: Record<string, unknown>; distinct?: unknown };
const turno = (id: string, businessId = 'b1') => ({ id, businessId, recurso: { nombre: 'Juan' } });

function armar(o: { negocio?: unknown[]; cliente?: unknown[]; senas?: unknown[]; ganadas?: number } = {}) {
  const findMany = jest.fn().mockImplementation((q: Consulta) => {
    if (q.distinct) return Promise.resolve([...new Set((o.negocio ?? []).map((t) => (t as { businessId: string }).businessId))].map((businessId) => ({ businessId })));
    if ('avisoSenaEn' in q.where) return Promise.resolve(o.senas ?? []);
    if ('avisoSinConfirmarEn' in q.where) return Promise.resolve((o.negocio ?? []).filter((t) => (t as { businessId: string }).businessId === q.where.businessId));
    return Promise.resolve(o.cliente ?? []);
  });
  const updateMany = jest.fn().mockResolvedValue({ count: o.ganadas ?? 1 });
  const cliente = { nadieConfirmo: jest.fn().mockResolvedValue(undefined), faltaLaSenaDelTurno: jest.fn().mockResolvedValue(undefined) };
  const negocio = { sinConfirmar: jest.fn().mockResolvedValue(undefined) };
  const prisma = { reserva: { findMany, updateMany, fields: { sena: 'campo-sena' } } };
  return { svc: new TurnosPendientesService(prisma as never, cliente as never, negocio as never), findMany, updateMany, cliente, negocio };
}

describe('TurnosPendientesService', () => {
  it('al negocio, un correo por negocio con todos los que esperan', async () => {
    const { svc, negocio } = armar({ negocio: [turno('r1'), turno('r2'), turno('r3', 'b2')] });
    expect(await svc.revisar(MEDIODIA)).toEqual({ alNegocio: 3, sinConfirmar: 0, senas: 0 });
    expect(negocio.sinConfirmar.mock.calls.map(([b, l]) => [b, (l as { id: string }[]).map((t) => t.id)])).toEqual([['b1', ['r1', 'r2']], ['b2', ['r3']]]);
  });

  it('a quien reservó: el que nadie confirmó y la seña, cada uno por lo suyo', async () => {
    const { svc, cliente, updateMany } = armar({ cliente: [turno('r1')], senas: [turno('r2')] });
    expect(await svc.revisar(MEDIODIA)).toEqual({ alNegocio: 0, sinConfirmar: 1, senas: 1 });
    expect(cliente.nadieConfirmo).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), 'Juan');
    expect(cliente.faltaLaSenaDelTurno).toHaveBeenCalledWith(expect.objectContaining({ id: 'r2' }), 'Juan');
    expect(updateMany.mock.calls.map(([q]) => q.data)).toEqual([{ recordatorioEnviadoEn: MEDIODIA }, { avisoSenaEn: MEDIODIA }]);
  });

  it('si otra corrida ya lo reclamó, no se manda de nuevo', async () => {
    const { svc, cliente, negocio } = armar({ negocio: [turno('r1')], cliente: [turno('r1')], senas: [turno('r2')], ganadas: 0 });
    expect(await svc.revisar(MEDIODIA)).toEqual({ alNegocio: 0, sinConfirmar: 0, senas: 0 });
    expect(negocio.sinConfirmar).not.toHaveBeenCalled();
    expect(cliente.nadieConfirmo).not.toHaveBeenCalled();
    expect(cliente.faltaLaSenaDelTurno).not.toHaveBeenCalled();
  });

  it('de madrugada solo sale lo que no puede esperar', async () => {
    const { svc } = armar({ negocio: [turno('r1')], cliente: [turno('r1')], senas: [turno('r2')] });
    expect(await svc.revisar(NOCHE)).toEqual({ alNegocio: 0, sinConfirmar: 1, senas: 0 });
  });

  it('solo Turnos sacados desde el sitio, de negocios activos que no son la demo', async () => {
    const { svc, findMany } = armar();
    await svc.revisar(MEDIODIA);
    expect(findMany).toHaveBeenCalledTimes(3);
    for (const [q] of findMany.mock.calls) expect(q.where).toMatchObject({ modulo: 'TURNOS', origen: 'TIENDA', business: { isActive: true, deletedAt: null, isDemo: false } });
  });

  it('si uno falla, los otros salen', async () => {
    const { svc, findMany, cliente } = armar({ cliente: [turno('r1')] });
    findMany.mockRejectedValueOnce(new Error('sin base'));
    expect(await svc.revisar(MEDIODIA)).toMatchObject({ alNegocio: 0, sinConfirmar: 1 });
    expect(cliente.nadieConfirmo).toHaveBeenCalled();
  });
});
