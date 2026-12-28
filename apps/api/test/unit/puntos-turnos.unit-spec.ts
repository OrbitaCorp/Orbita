import { fichasDeLaPersona, leerPuntos, paraAvisar, porVencer, puntosDelServicio, PUNTOS_DE_FABRICA, saldoDe, ultimoDia, venceEl, type MovimientoPuntos } from '../../src/reservas/dominio/puntos-turnos';
import { ReservasAvanzadoService } from '../../src/reservas/reservas-avanzado.service';
import { ReservasPuntosService } from '../../src/reservas/reservas-puntos.service';

// Puntos y premios de Turnos (Avanzado → Tarjeta de fidelidad): las cuentas y lo que hace el servicio con ellas.
jest.mock('../../src/subscriptions/limites-turnos', () => ({ tieneAvanzadoDeTurnos: jest.fn(async () => true) }));
const { tieneAvanzadoDeTurnos } = jest.requireMock('../../src/subscriptions/limites-turnos') as { tieneAvanzadoDeTurnos: jest.Mock };

const d = (s: string) => new Date(`${s}T15:00:00Z`);
let n = 0;
const mov = (puntos: number, cuando: string, vence: string | null = null, extra: Partial<MovimientoPuntos> = {}): MovimientoPuntos =>
  ({ id: `m${++n}`, tipo: puntos > 0 ? 'TURNO' : 'CANJE', puntos, venceEn: vence ? d(vence) : null, avisadoEn: null, createdAt: d(cuando), ...extra });

describe('leerPuntos', () => {
  it('sin nada guardado, de fábrica', () => expect(leerPuntos(undefined)).toEqual(PUNTOS_DE_FABRICA));
  it('saca lo que no tiene forma y deja lo demás', () => {
    const c = leerPuntos({
      porTurno: 50, bienvenida: -1, venceMeses: 3, servicios: { corte: 100, barba: 0, color: 1.5 },
      premios: [{ id: 'a', nombre: ' Pomada ', puntos: 500 }, { id: 'a', nombre: 'Repetido', puntos: 1 }, { id: 'b', nombre: '', puntos: 10 }, { id: 'c', nombre: 'Gratis', puntos: 0 }, null],
    });
    expect(c).toEqual({ porTurno: 50, bienvenida: 0, venceMeses: 12, servicios: { corte: 100, barba: 0 }, premios: [{ id: 'a', nombre: 'Pomada', puntos: 500 }] });
    expect([puntosDelServicio(c, 'corte'), puntosDelServicio(c, 'barba'), puntosDelServicio(c, 'nuevo'), puntosDelServicio(c, null)]).toEqual([100, 0, 50, 50]);
  });
});

describe('venceEl', () => {
  it('vale hasta el final del mismo día, tantos meses después', () => {
    expect(venceEl(d('2026-12-24'), 6)!.toISOString()).toBe('2027-06-25T03:00:00.000Z');
    expect(ultimoDia(venceEl(d('2026-12-24'), 6)!)).toBe('2027-06-24');
    expect(ultimoDia(venceEl(d('2026-12-24'), 12)!)).toBe('2027-12-24');
  });
  it('si ese mes no tiene el día, el último; y 0 no vence', () => {
    expect(ultimoDia(venceEl(d('2026-08-31'), 6)!)).toBe('2027-02-28');
    expect(venceEl(d('2026-08-31'), 0)).toBeNull();
  });
  it('a la noche cuenta el día de Argentina, no el de Londres', () => expect(ultimoDia(venceEl(new Date('2026-12-25T01:30:00Z'), 6)!)).toBe('2027-06-24'));
});

describe('saldoDe', () => {
  it('lo que se usa sale de lo que vence antes', () => {
    const s = saldoDe([mov(100, '2026-01-01', '2027-01-01'), mov(100, '2026-02-01', '2026-08-01'), mov(-120, '2026-03-01')], d('2026-04-01'));
    expect(s.saldo).toBe(80);
    expect(s.lotes.map((l) => l.puntos)).toEqual([80]);
    expect(porVencer(s)).toEqual({ puntos: 80, en: d('2027-01-01') });
  });
  it('lo vencido no cuenta, y lo que se usó antes de vencer no se vence dos veces', () => {
    const s = saldoDe([mov(100, '2026-01-01', '2026-07-01'), mov(-30, '2026-02-01'), mov(50, '2026-08-01', '2027-02-01')], d('2026-09-01'));
    expect(s.saldo).toBe(50);
    expect(s.vencidos).toEqual([{ puntos: 70, en: d('2026-07-01') }]);
  });
  it('un canje posterior al vencimiento sale de los nuevos', () => {
    expect(saldoDe([mov(100, '2026-01-01', '2026-07-01'), mov(50, '2026-08-01'), mov(-40, '2026-08-02')], d('2026-09-01')).saldo).toBe(10);
  });
  it('los que no vencen se usan al final; nunca queda en negativo', () => {
    const s = saldoDe([mov(100, '2026-01-01'), mov(100, '2026-02-01', '2027-02-01'), mov(-100, '2026-03-01')], d('2026-04-01'));
    expect(porVencer(s)).toBeNull();
    expect(saldoDe([mov(10, '2026-01-01'), mov(-50, '2026-01-02')], d('2026-04-01')).saldo).toBe(0);
  });
});

describe('paraAvisar', () => {
  const lista = (avisadoEn: Date | null) => [mov(100, '2026-01-01', '2026-07-01', { avisadoEn }), mov(100, '2026-01-08', '2026-07-08')];
  const avisa = (l: MovimientoPuntos[], cuando: string) => paraAvisar(saldoDe(l, d(cuando)), l, d(cuando)).length;
  it('con un mes de anticipación y no antes', () => {
    expect(avisa(lista(null), '2026-05-20')).toBe(0);
    expect(avisa(lista(null), '2026-06-02')).toBe(1);
    expect(avisa(lista(null), '2026-06-15')).toBe(2);
  });
  it('con un aviso reciente espera, y si ya se avisó todo no repite', () => {
    expect(avisa(lista(d('2026-06-05')), '2026-06-10')).toBe(0);
    expect(avisa(lista(d('2026-06-05')), '2026-06-20')).toBe(2);
    expect(avisa([mov(100, '2026-01-01', '2026-07-01', { avisadoEn: d('2026-06-01') })], '2026-06-25')).toBe(0);
  });
});

describe('fichasDeLaPersona', () => {
  const datos = { turnos: { unidos: { c2: { a: 'c1' }, 'tel:1155': { a: 'c2' }, c9: { a: 'c8' } } } };
  it('la principal primero, con todas las unidas y sin las claves que no son una ficha', () => {
    expect(fichasDeLaPersona(datos, 'c1')).toEqual(['c1', 'c2']);
    expect(fichasDeLaPersona(datos, 'c2')).toEqual(['c1', 'c2']);
    expect(fichasDeLaPersona(datos, 'tel:1155')).toEqual(['c1', 'c2']);
    expect(fichasDeLaPersona(null, 'c5')).toEqual(['c5']);
    expect(fichasDeLaPersona(null, 'tel:99')).toEqual([]);
  });
  it('dos fichas que se apuntan entre sí no lo cuelgan', () => {
    expect(fichasDeLaPersona({ turnos: { unidos: { a: { a: 'b' }, b: { a: 'a' } } } }, 'a').length).toBeGreaterThan(0);
  });
});

// ─── El servicio ─────────────────────────────────────────────────────────────

const AHORA = d('2026-12-24');
const PREMIOS = [{ id: 'cafe', nombre: 'Café', puntos: 150 }, { id: 'pomada', nombre: 'Pomada', puntos: 50 }];
const config = (fidelidad: Record<string, unknown> = {}, puntos: Record<string, unknown> = {}) => ({
  turnos: {
    avanzado: { fidelidad: { activa: true, modo: 'puntos', ...fidelidad, puntos: { porTurno: 100, bienvenida: 20, venceMeses: 6, premios: PREMIOS, servicios: { barba: 0 }, ...puntos } } },
    unidos: { c2: { a: 'c1' } },
  },
});

function armar(datos: unknown = config(), filas: Record<string, unknown>[] = []) {
  const tabla = filas;
  const tx = (): unknown => prisma;
  const prisma = {
    reservaConfig: { findUnique: jest.fn(async () => ({ datos })) },
    business: { findUnique: jest.fn(async () => ({ name: 'Barbería <Sur>', subdomain: 'sur', subrubros: [] })) },
    customer: { findMany: jest.fn(async () => [{ id: 'c1', firstName: 'Ana', email: 'ana@test.com' }]) },
    reserva: { updateMany: jest.fn(async () => ({ count: 1 })) },
    reservaPuntos: {
      findMany: jest.fn(async ({ where }: { where: { clienteId?: { in: string[] } } }) => tabla.filter((f) => !where.clienteId || where.clienteId.in.includes(f.clienteId as string))),
      findFirst: jest.fn(async ({ where }: { where: { clienteId: { in: string[] } } }) => tabla.find((f) => where.clienteId.in.includes(f.clienteId as string)) ?? null),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => { const f = { id: `p${tabla.length}`, avisadoEn: null, ...data }; tabla.push(f); return f; }),
      createMany: jest.fn(async ({ data }: { data: Record<string, unknown>[] }) => {
        const nuevas = data.filter((x) => !tabla.some((f) => f.clave === x.clave)).map((x, i) => ({ id: `p${tabla.length + i}`, avisadoEn: null, ...x }));
        tabla.push(...nuevas);
        return { count: nuevas.length };
      }),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    $queryRaw: jest.fn(async () => [{ id: 'c1' }, { id: 'c2' }]),
    $transaction: jest.fn(async (f: (tx: unknown) => unknown): Promise<unknown> => f(tx())),
  };
  const mail = { sendCustomEmail: jest.fn(async (..._a: unknown[]) => undefined) };
  const audit = { registrar: jest.fn(async () => undefined) };
  const s = new ReservasPuntosService(prisma as never, new ReservasAvanzadoService(prisma as never), mail as never, audit as never);
  return { s, prisma, tabla, mail, audit };
}
const turno = (extra: Record<string, unknown> = {}) => ({ id: 'r1', businessId: 'b1', modulo: 'TURNOS', clienteId: 'c1', servicioId: 'corte', servicio: { nombre: 'Corte' }, datos: { canal: 'whatsapp' }, ...extra }) as never;

describe('sumarPorTurno', () => {
  it('suma lo del servicio y, la primera vez, la bienvenida; marca el turno sin perder sus datos', async () => {
    const { s, tabla, prisma } = armar();
    await s.sumarPorTurno(turno(), 'm1', AHORA);
    expect(tabla.map((f) => [f.tipo, f.puntos, f.concepto])).toEqual([['BIENVENIDA', 20, 'Puntos de bienvenida'], ['TURNO', 100, 'Corte']]);
    expect(prisma.reserva.updateMany).toHaveBeenCalledWith({ where: { id: 'r1', businessId: 'b1' }, data: { datos: { canal: 'whatsapp', fidelidad: { puntos: 100 } } } });
    await s.sumarPorTurno(turno({ id: 'r2' }), 'm1', AHORA);
    expect(tabla).toHaveLength(3);
  });
  it('el mismo turno dos veces suma una', async () => {
    const { s, tabla } = armar();
    await s.sumarPorTurno(turno(), 'm1', AHORA);
    await s.sumarPorTurno(turno(), 'm1', AHORA);
    expect(tabla.filter((f) => f.tipo === 'TURNO')).toHaveLength(1);
  });
  it('en una ficha unida, los puntos van a la principal', async () => {
    const { s, tabla } = armar();
    await s.sumarPorTurno(turno({ clienteId: 'c2' }), 'm1', AHORA);
    expect(tabla.every((f) => f.clienteId === 'c1')).toBe(true);
  });
  it('no suma con sellos, apagado, sin ficha, en un turno de premio ni en un servicio que no da', async () => {
    for (const [datos, t] of [
      [config({ modo: 'sellos' }), turno()], [config({ activa: false }), turno()], [config(), turno({ clienteId: null })],
      [config(), turno({ datos: { fidelidad: { canje: true } } })], [config({}, { bienvenida: 0 }), turno({ servicioId: 'barba' })],
    ] as const) {
      const { s, tabla } = armar(datos);
      await s.sumarPorTurno(t, 'm1', AHORA);
      expect(tabla).toHaveLength(0);
    }
  });
  it('sin el Avanzado no suma', async () => {
    tieneAvanzadoDeTurnos.mockResolvedValueOnce(false);
    const { s, tabla } = armar();
    await s.sumarPorTurno(turno(), 'm1', AHORA);
    expect(tabla).toHaveLength(0);
  });
  it('si la base falla, no tira: el turno queda atendido', async () => {
    const { s, prisma } = armar();
    prisma.$transaction.mockRejectedValueOnce(new Error('se cayó'));
    await expect(s.sumarPorTurno(turno(), 'm1', AHORA)).resolves.toBeUndefined();
  });
});

describe('canjear y ajustar', () => {
  const con = (puntos: number) => [{ id: 'x', clienteId: 'c2', tipo: 'TURNO', puntos, concepto: 'Corte', venceEn: null, avisadoEn: null, clave: 'turno:x', createdAt: d('2026-12-01') }];

  it('descuenta el premio, junta lo de las fichas unidas y lo deja anotado', async () => {
    const { s, audit } = armar(config(), con(200));
    const r = await s.canjear('b1', 'm1', { clave: 'c1', premioId: 'cafe', puntos: 150, intento: 'i1' }, AHORA);
    expect(r.saldo).toBe(50);
    expect(r.movimientos[0]).toMatchObject({ tipo: 'CANJE', puntos: -150, concepto: 'Café' });
    expect(r.premios.map((p) => p.id)).toEqual(['pomada', 'cafe']);
    expect(audit.registrar).toHaveBeenCalledTimes(1);
  });
  it('dos clics son un solo canje', async () => {
    const { s, tabla } = armar(config(), con(400));
    const x = { clave: 'c1', premioId: 'cafe', puntos: 150, intento: 'i1' };
    await s.canjear('b1', 'm1', x, AHORA);
    expect((await s.canjear('b1', 'm1', x, AHORA)).saldo).toBe(250);
    expect(tabla).toHaveLength(2);
  });
  it('no deja si no le alcanza, si cambió el precio, si el premio ya no está o si están apagados', async () => {
    const x = { clave: 'c1', premioId: 'cafe', puntos: 150, intento: 'i1' };
    await expect(armar(config(), con(149)).s.canjear('b1', 'm1', x, AHORA)).rejects.toThrow('No le alcanza: tiene 149 puntos.');
    await expect(armar(config(), con(500)).s.canjear('b1', 'm1', { ...x, puntos: 100 }, AHORA)).rejects.toThrow('Ahora ese premio cuesta 150 puntos');
    await expect(armar(config(), con(500)).s.canjear('b1', 'm1', { ...x, premioId: 'otro' }, AHORA)).rejects.toThrow('ya no está');
    await expect(armar(config({ modo: 'sellos' }), con(500)).s.canjear('b1', 'm1', x, AHORA)).rejects.toThrow('apagados');
  });
  it('un ajuste suma con vencimiento, y no resta más de lo que hay', async () => {
    const { s, tabla } = armar(config(), con(30));
    expect((await s.ajustar('b1', 'm1', { clave: 'c1', puntos: 70, motivo: 'Trajo a un amigo', intento: 'i1' }, AHORA)).saldo).toBe(100);
    expect(tabla[1].venceEn).toEqual(venceEl(AHORA, 6));
    await expect(s.ajustar('b1', 'm1', { clave: 'c1', puntos: -101, motivo: 'Error', intento: 'i2' }, AHORA)).rejects.toThrow('Tiene 100 puntos');
  });
  it('sin ficha, lo dice', async () => {
    const { s } = armar();
    await expect(s.ajustar('b1', 'm1', { clave: 'tel:1155', puntos: 10, motivo: 'Hola', intento: 'i1' }, AHORA)).rejects.toThrow('todavía no tiene ficha');
  });
});

describe('ver', () => {
  it('desde el turno: lo que va a dar, o lo que ya dio', async () => {
    const { s } = armar();
    expect(await s.deReserva('b1', turno(), AHORA)).toMatchObject({ saldo: 0, delTurno: 100, sumados: false });
    expect(await s.deReserva('b1', turno({ datos: { fidelidad: { puntos: 80 } } }), AHORA)).toMatchObject({ delTurno: 80, sumados: true });
    expect(await armar(config({ modo: 'sellos' })).s.deReserva('b1', turno(), AHORA)).toBeNull();
  });
  it('los vencidos figuran en el historial', async () => {
    const { s } = armar(config(), [{ id: 'x', clienteId: 'c1', tipo: 'TURNO', puntos: 40, concepto: 'Corte', venceEn: d('2026-06-01'), avisadoEn: null, clave: null, createdAt: d('2026-01-01') }]);
    const p = await s.de('b1', 'c1', AHORA);
    expect(p!.saldo).toBe(0);
    expect(p!.movimientos[0]).toMatchObject({ tipo: 'VENCIMIENTO', puntos: -40 });
  });
});

describe('avisarVencimientos', () => {
  const vence = (clienteId: string, id: string) => ({ id, businessId: 'b1', clienteId, tipo: 'TURNO', puntos: 100, concepto: 'Corte', venceEn: venceEl(d('2026-07-10'), 6), avisadoEn: null, clave: id, createdAt: d('2026-07-10') });
  it('un correo por persona, aunque tenga dos fichas, y lo deja marcado', async () => {
    const { s, mail, prisma } = armar(config(), [vence('c1', 'x'), vence('c2', 'y')]);
    expect(await s.avisarVencimientos(AHORA)).toEqual({ enviados: 1 });
    const [email, , html] = mail.sendCustomEmail.mock.calls[0] as string[];
    expect(email).toBe('ana@test.com');
    expect(html).toContain('200 puntos');
    expect(html).toContain('10/1');
    expect(html).toContain('Barbería &lt;Sur&gt;');
    expect(prisma.reservaPuntos.updateMany).toHaveBeenCalledWith({ where: { businessId: 'b1', id: { in: ['x', 'y'] } }, data: { avisadoEn: AHORA } });
  });
  it('si el correo no sale, no queda marcado', async () => {
    const { s, mail, prisma } = armar(config(), [vence('c1', 'x')]);
    mail.sendCustomEmail.mockRejectedValueOnce(new Error('sin red'));
    expect(await s.avisarVencimientos(AHORA)).toEqual({ enviados: 0 });
    expect(prisma.reservaPuntos.updateMany).not.toHaveBeenCalled();
  });
});
