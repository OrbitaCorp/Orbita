import { ForbiddenException } from '@nestjs/common';
import { ReservasFaltasService } from '../../src/reservas/reservas-faltas.service';

// El freno del módulo «Faltas» al reservar desde el sitio: qué consulta y cuándo corta.
const AHORA = new Date('2026-12-27T15:00:00.000Z');
const config = (modulos: object, faltas?: object) => ({ alquileres: { modulos, faltas } });
function armar(ausentes: object[], fichas: object[] = []) {
  const prisma = { alquilerRegistro: { findMany: jest.fn(async (_: unknown) => fichas.map((datos) => ({ datos }))) }, reserva: { findMany: jest.fn(async (_: unknown) => ausentes) } };
  return { prisma, s: new ReservasFaltasService(prisma as never) };
}
const ausente = (id: string) => ({ id, clienteId: 'c1', clienteTelefono: '3757 55-0101', clienteEmail: null });

describe('ReservasFaltasService', () => {
  it('con el módulo apagado no consulta nada', async () => {
    const { prisma, s } = armar([ausente('a'), ausente('b'), ausente('c')]);
    await s.exigirQuePueda('biz', config({}), { clienteId: 'c1' }, AHORA);
    expect(prisma.reserva.findMany).not.toHaveBeenCalled();
    expect(prisma.alquilerRegistro.findMany).not.toHaveBeenCalled();
  });
  it('al llegar al tope corta con 403, sin contar las faltas en el mensaje, y mira solo ese negocio y esos meses', async () => {
    const { prisma, s } = armar([ausente('a'), ausente('b')]);
    const e = await s.exigirQuePueda('biz', config({ faltas: true }, { tope: 2, meses: 6 }), { telefono: '+54 9 3757 550101' }, AHORA).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ForbiddenException);
    expect((e as Error).message).not.toMatch(/falt/i);
    expect(prisma.reserva.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { businessId: 'biz', modulo: 'ALQUILERES', estado: 'AUSENTE', inicio: { gte: new Date('2026-06-27T15:00:00.000Z') } } }));
  });
  it('deja pasar a quien no llegó y a otra persona; frena al bloqueado a mano', async () => {
    await expect(armar([ausente('a')]).s.exigirQuePueda('biz', config({ faltas: true }, { tope: 2, meses: 6 }), { clienteId: 'c1' }, AHORA)).resolves.toBeUndefined();
    await expect(armar([ausente('a'), ausente('b')]).s.exigirQuePueda('biz', config({ faltas: true }, { tope: 2, meses: 6 }), { clienteId: 'c2' }, AHORA)).resolves.toBeUndefined();
    await expect(armar([], [{ clienteId: 'c1', bloqueado: true }]).s.exigirQuePueda('biz', config({ faltas: true }, { tope: 0, meses: 6 }), { clienteId: 'c1' }, AHORA)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
