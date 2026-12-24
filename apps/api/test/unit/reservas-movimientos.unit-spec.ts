import { ReservasMovimientosService } from '../../src/reservas/reservas-movimientos.service';

// Gastos y adelantos de Turnos: quién ve y quién anota cada cosa.
const DATOS = {
  turnos: {
    equipo: {
      roles: [
        { id: 'barbero', permisos: { 'ganancias.ver': 'propio' } },
        { id: 'encargado', permisos: { 'ganancias.ver': 'todo', 'ganancias.liquidar': 'todo' } },
        { id: 'recepcion', permisos: { 'agenda.ver': 'todo' } },
      ],
      personas: [
        { id: 'p1', nombre: 'Dueña', rolId: 'nada', memberId: 'm-duena' },
        { id: 'p2', nombre: 'Lucas', rolId: 'barbero', memberId: 'm-lucas', recursoId: 'r2' },
        { id: 'p3', nombre: 'Sol', rolId: 'recepcion', memberId: 'm-sol' },
        { id: 'p4', nombre: 'Tami', rolId: 'encargado', memberId: 'm-tami' },
      ],
    },
  },
};
const AHORA = new Date('2026-12-22T15:00:00Z');
const base = { modulo: 'TURNOS' as const, fecha: '2026-12-20', concepto: 'Insumos', monto: 1500 };
const cuenta = (memberId: string, roleName = 'empleado') => ({ type: 'member', businessId: 'b1', memberId, roleName, permissions: ['reservas.view'] }) as never;

function armar(fila: Record<string, unknown> | null = null) {
  const prisma = {
    member: { findFirst: jest.fn(async () => ({ email: null })) },
    reservaMovimiento: {
      findMany: jest.fn(async () => []),
      findFirst: jest.fn(async () => fila),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'mov', ...data })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
  };
  const audit = { registrar: jest.fn(async () => undefined) };
  const s = new ReservasMovimientosService(prisma as never, { configOFalla: async () => ({ datos: DATOS }) } as never, audit as never);
  const filtro = () => (prisma.reservaMovimiento.findMany.mock.calls[0] as unknown as [{ where: { OR: unknown } }])[0].where.OR;
  return { s, prisma, audit, filtro };
}

describe('listar', () => {
  it('el dueño ve los del negocio y los adelantos, y de los propios solo los suyos', async () => {
    const { s, filtro } = armar();
    await s.listar(cuenta('m-duena', 'owner'), 'TURNOS', '2026-12-01', '2026-12-22');
    expect(filtro()).toEqual([{ tipo: { in: ['GASTO_NEGOCIO', 'ADELANTO'] } }, { tipo: 'GASTO_PROPIO', personaId: 'p1' }]);
  });
  it('quien atiende ve sus gastos y los adelantos que le dieron', async () => {
    const { s, filtro } = armar();
    await s.listar(cuenta('m-lucas'), 'TURNOS', '2026-12-01', '2026-12-22');
    expect(filtro()).toEqual([{ tipo: 'GASTO_PROPIO', personaId: 'p2' }, { tipo: 'ADELANTO', personaId: 'p2' }]);
  });
  it('sin permiso de ganancias, o sin ficha, no se busca nada', async () => {
    for (const m of ['m-sol', 'm-otro']) {
      const { s, prisma } = armar();
      expect(await s.listar(cuenta(m), 'TURNOS', '2026-12-01', '2026-12-22')).toEqual([]);
      expect(prisma.reservaMovimiento.findMany).not.toHaveBeenCalled();
    }
  });
  it('rechaza fechas al revés y rangos enormes', async () => {
    const { s } = armar();
    await expect(s.listar(cuenta('m-duena', 'owner'), 'TURNOS', '2026-12-22', '2026-12-01')).rejects.toThrow('Revisá las fechas');
    await expect(s.listar(cuenta('m-duena', 'owner'), 'TURNOS', '2024-12-22', '2026-12-01')).rejects.toThrow('días por vez');
  });
});

describe('crear', () => {
  it('un gasto propio va a nombre de quien lo anota, aunque pida otro, y no queda en la auditoría', async () => {
    const { s, audit } = armar();
    expect(await s.crear(cuenta('m-lucas'), { ...base, tipo: 'GASTO_PROPIO', personaId: 'p4' }, AHORA)).toMatchObject({ personaId: 'p2', monto: 1500 });
    expect(audit.registrar).not.toHaveBeenCalled();
  });
  it('quien atiende no anota gastos del negocio ni adelantos', async () => {
    const { s } = armar();
    await expect(s.crear(cuenta('m-lucas'), { ...base, tipo: 'GASTO_NEGOCIO' }, AHORA)).rejects.toThrow('no te deja');
    await expect(s.crear(cuenta('m-lucas'), { ...base, tipo: 'ADELANTO', personaId: 'p2' }, AHORA)).rejects.toThrow('no te deja');
  });
  it('quien liquida da adelantos a alguien del equipo, y queda registrado', async () => {
    const { s, audit } = armar();
    expect(await s.crear(cuenta('m-tami'), { ...base, tipo: 'ADELANTO', personaId: 'p2' }, AHORA)).toMatchObject({ tipo: 'ADELANTO', personaId: 'p2' });
    expect(audit.registrar).toHaveBeenCalledTimes(1);
    await expect(s.crear(cuenta('m-tami'), { ...base, tipo: 'ADELANTO', personaId: 'nadie' }, AHORA)).rejects.toThrow('a quién');
  });
  it('no acepta fechas que no llegaron ni que no existen', async () => {
    const { s } = armar();
    await expect(s.crear(cuenta('m-tami'), { ...base, tipo: 'GASTO_NEGOCIO', fecha: '2026-12-23' }, AHORA)).rejects.toThrow('todavía no llegó');
    await expect(s.crear(cuenta('m-tami'), { ...base, tipo: 'GASTO_NEGOCIO', fecha: '2026-02-30' }, AHORA)).rejects.toThrow('no existe');
  });
});

describe('borrar', () => {
  const fila = (tipo: string, personaId: string | null) => ({ id: 'mov', businessId: 'b1', modulo: 'TURNOS', tipo, personaId, fecha: '2026-12-20', concepto: 'x', monto: 10 });
  it('cada uno borra lo suyo; el dueño ni se entera de que existe', async () => {
    const a = armar(fila('GASTO_PROPIO', 'p2'));
    expect(await a.s.borrar(cuenta('m-lucas'), 'TURNOS', 'mov')).toEqual({ ok: true });
    const b = armar(fila('GASTO_PROPIO', 'p2'));
    await expect(b.s.borrar(cuenta('m-duena', 'owner'), 'TURNOS', 'mov')).rejects.toThrow('no existe');
    expect(b.prisma.reservaMovimiento.deleteMany).not.toHaveBeenCalled();
  });
  it('un adelanto no lo borra quien lo recibió', async () => {
    const { s } = armar(fila('ADELANTO', 'p2'));
    await expect(s.borrar(cuenta('m-lucas'), 'TURNOS', 'mov')).rejects.toThrow('no te deja');
  });
});
