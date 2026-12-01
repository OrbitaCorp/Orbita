// El resumen del panel: los totales de siempre y lo de cada recurso, con lo
// reservado y lo abierto. La consulta de verdad se prueba contra Postgres
// (test/reservas.e2e-spec.ts); acá, cómo se arma la respuesta.
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ReservasService } from '../../src/reservas/reservas.service';
import { instante } from '../../src/reservas/dominio/tiempo';

const D = (n: number | string) => new Prisma.Decimal(n);
const PARTIDO = [[540, 780], [960, 1200]];
const recurso = (id: string, over: object = {}) => ({ id, tipo: 'PROFESIONAL', horario: null, ...over });
const fila = (recursoId: string, estado: string, cantidad: number, minutos: number, precio: number | string, pagado: number | string = 0) =>
  ({ recursoId, estado, cantidad, minutos, precio: D(precio), pagado: D(pagado) });

function armar(o: { filas?: unknown[]; recursos?: unknown[]; bloqueos?: unknown[]; config?: unknown } = {}) {
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue(o.filas ?? []),
    reservaBloqueo: { findMany: jest.fn().mockResolvedValue(o.bloqueos ?? []) },
  };
  const catalogo = {
    // El 30/11/2026 es lunes: de lunes a viernes, 8 horas por día.
    config: jest.fn().mockResolvedValue(o.config === undefined ? { horario: { '1': PARTIDO, '2': PARTIDO, '3': PARTIDO, '4': PARTIDO, '5': PARTIDO } } : o.config),
    recursos: jest.fn().mockResolvedValue(o.recursos ?? [recurso('a'), recurso('b')]),
  };
  return { svc: new ReservasService(prisma as never, catalogo as never, {} as never, {} as never), prisma, catalogo };
}

const resumen = (o: Parameters<typeof armar>[0], desde = '2026-11-30', hasta = desde) => armar(o).svc.resumen('b1', 'TURNOS', desde, hasta);

describe('resumen', () => {
  it('los totales siguen como estaban: por estado, y la plata de las confirmadas y atendidas', async () => {
    const r = await resumen({ filas: [
      fila('a', 'CONFIRMADA', 2, 60, 20000, 5000), fila('b', 'COMPLETADA', 1, 45, 15000, 15000),
      fila('a', 'PENDIENTE', 1, 30, 9000), fila('b', 'CANCELADA', 3, 90, 30000, 1000), fila('b', 'CONFIRMADA', 1, 30, 10000),
    ] });
    expect(r).toMatchObject({ desde: '2026-11-30', hasta: '2026-11-30', porEstado: { CONFIRMADA: 3, COMPLETADA: 1, PENDIENTE: 1, CANCELADA: 3 }, ingresos: 45000, cobrado: 20000 });
  });

  it('lo de cada recurso sale de las mismas filas y suma lo mismo que el total', async () => {
    const filas = [fila('a', 'CONFIRMADA', 2, 60, 20000, 5000), fila('b', 'CONFIRMADA', 1, 30, 10000), fila('b', 'AUSENTE', 1, 45, 8000)];
    const r = await resumen({ filas });
    expect(r.porRecurso).toEqual([
      { recursoId: 'a', minutosAbiertos: 480, porEstado: { CONFIRMADA: { cantidad: 2, minutos: 60, precio: 20000, pagado: 5000 } } },
      { recursoId: 'b', minutosAbiertos: 480, porEstado: { CONFIRMADA: { cantidad: 1, minutos: 30, precio: 10000, pagado: 0 }, AUSENTE: { cantidad: 1, minutos: 45, precio: 8000, pagado: 0 } } },
    ]);
    const suma = r.porRecurso.reduce((s, x) => s + Object.values(x.porEstado).reduce((t, e) => t + e.cantidad, 0), 0);
    expect(suma).toBe(Object.values(r.porEstado).reduce((t, n) => t + n, 0));
  });

  it('la plata con centavos no arrastra restos', async () => {
    const r = await resumen({ filas: [fila('a', 'CONFIRMADA', 1, 30, '0.1', '0.1'), fila('b', 'CONFIRMADA', 1, 30, '0.2', '0.2')] });
    expect([r.ingresos, r.cobrado]).toEqual([0.3, 0.3]);
  });

  it('el tiempo abierto es el de cada agenda, dentro del horario del negocio', async () => {
    const r = await resumen({ recursos: [recurso('a', { horario: { '1': [[600, 840]], '0': [[540, 780]] } }), recurso('b')] }, '2026-11-30', '2026-12-06');
    expect(r.porRecurso.map((x) => x.minutosAbiertos)).toEqual([180, 5 * 480]);
  });

  it('un feriado del negocio descuenta a todos; el bloqueo de una agenda, solo a ella', async () => {
    const bloqueos = [
      { recursoId: null, inicio: instante('2026-12-01', 0), fin: instante('2026-12-01', 1440) },
      { recursoId: 'a', inicio: instante('2026-12-02', 540), fin: instante('2026-12-02', 600) },
    ];
    const r = await resumen({ bloqueos }, '2026-11-30', '2026-12-04');
    expect(r.porRecurso.map((x) => x.minutosAbiertos)).toEqual([4 * 480 - 60, 4 * 480]);
  });

  it('un recurso pausado o borrado con reservas va igual, sin tiempo abierto; una clase y un alojamiento no lo tienen', async () => {
    const r = await resumen({ filas: [fila('viejo', 'COMPLETADA', 1, 30, 5000, 5000)], recursos: [recurso('clase', { tipo: 'CLASE' }), recurso('cabana', { tipo: 'ALOJAMIENTO' })] });
    expect(r.porRecurso.map((x) => [x.recursoId, x.minutosAbiertos])).toEqual([['clase', null], ['cabana', null], ['viejo', null]]);
    expect(r.ingresos).toBe(5000);
  });

  it('sin config ni reservas contesta todo en cero', async () => {
    expect(await resumen({ config: null, recursos: [recurso('a')] })).toMatchObject({ porEstado: {}, ingresos: 0, cobrado: 0, porRecurso: [{ recursoId: 'a', minutosAbiertos: 0, porEstado: {} }] });
  });

  it('todo se busca en el negocio y el módulo que se piden, con los días como parámetros', async () => {
    const { svc, prisma, catalogo } = armar();
    await svc.resumen('b1', 'TURNOS', '2026-11-30', '2026-12-06');
    const [textos, ...valores] = prisma.$queryRaw.mock.calls[0] as [string[], ...unknown[]];
    expect(valores).toEqual(['b1', 'TURNOS', '2026-11-30', '2026-12-06']);
    expect(textos.join('?')).toContain('"business_id" = ?');
    expect(catalogo.config).toHaveBeenCalledWith('b1', 'TURNOS');
    expect(catalogo.recursos).toHaveBeenCalledWith('b1', 'TURNOS');
    expect(prisma.reservaBloqueo.findMany.mock.calls[0][0].where).toMatchObject({ businessId: 'b1', modulo: 'TURNOS', inicio: { lt: instante('2026-12-06', 1440) }, fin: { gt: instante('2026-11-30', 0) } });
  });

  it('rechaza fechas que no existen, al revés o de más de 400 días', async () => {
    for (const [d, h] of [['2026-02-31', '2026-03-01'], ['2026-12-02', '2026-12-01'], ['2025-01-01', '2026-12-01']]) {
      await expect(resumen({}, d, h)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
