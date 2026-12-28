import { resultadosDelAvanzado } from '../../src/subscriptions/resultados-avanzado';

// Lo que se le muestra al dueño al terminar la prueba (src/subscriptions/resultados-avanzado.ts).
describe('resultadosDelAvanzado', () => {
  it('cuenta lo de este negocio y de este período, sin los turnos que se cayeron', async () => {
    const desde = new Date('2026-12-01T12:00:00.000Z');
    const prisma: any = {
      message: { count: jest.fn().mockResolvedValue(42) },
      reserva: { count: jest.fn().mockResolvedValueOnce(9).mockResolvedValueOnce(4).mockResolvedValueOnce(1) },
      reservaPuntos: { count: jest.fn().mockResolvedValue(3) },
      turnosMembresiaPago: { count: jest.fn().mockResolvedValue(6) },
    };
    await expect(resultadosDelAvanzado(prisma, 'b1', desde)).resolves.toEqual({ mensajes: 42, turnos: 9, avisos: 4, premios: 1, canjes: 3, membresias: 6 });
    expect(prisma.turnosMembresiaPago.count).toHaveBeenCalledWith({ where: { businessId: 'b1', createdAt: { gte: desde } } });
    expect(prisma.reservaPuntos.count).toHaveBeenCalledWith({ where: { businessId: 'b1', tipo: 'CANJE', createdAt: { gte: desde } } });
    expect(prisma.message.count).toHaveBeenCalledWith({ where: { viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId: 'b1' } } });
    for (const [a] of prisma.reserva.count.mock.calls) expect(a.where).toMatchObject({ businessId: 'b1', modulo: 'TURNOS' });
    expect(prisma.reserva.count.mock.calls[0][0].where).toMatchObject({ estado: { notIn: ['CANCELADA', 'VENCIDA'] }, datos: { path: ['canal'], equals: 'whatsapp' } });
  });
});
