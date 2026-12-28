import { ConflictException } from '@nestjs/common';
import type { PlanMembresia } from '../../src/reservas/dominio/membresias-turnos';
import { ReservasMembresiasService } from '../../src/reservas/reservas-membresias.service';

// Membresías de Turnos: lo que hace el servicio con los pagos y con los turnos (la base, simulada).
jest.mock('../../src/subscriptions/limites-turnos', () => ({ tieneAvanzadoDeTurnos: jest.fn(async () => true) }));
const { tieneAvanzadoDeTurnos } = jest.requireMock('../../src/subscriptions/limites-turnos') as { tieneAvanzadoDeTurnos: jest.Mock };

const PLAN: PlanMembresia = { id: 'p1', nombre: 'Clásica', precio: 20000, incluye: [{ id: 'r1', servicios: ['corte'], cantidad: 2 }], dias: null, desde: null, hasta: null, recursos: null, seJuntan: false, descuento: 10, beneficios: '', activo: true };
const OTRO: PlanMembresia = { ...PLAN, id: 'p2', nombre: 'Completa', precio: 30000 };
const datos = (x: object = {}) => ({ turnos: { avanzado: { membresias: { activa: true, planes: [PLAN, OTRO], gracia: 3, comoPagar: 'Alias: corte.ya', ...x } } } });
const HOY = new Date('2026-12-28T15:00:00Z');
type Fila = Record<string, unknown>;

/** Una base chiquita en memoria: lo justo para una persona ("c1") y su membresía. */
function armar(o: { config?: object; turnos?: Fila[]; membresia?: Fila } = {}) {
  const membresias: Fila[] = o.membresia ? [{ id: 'm1', businessId: 'b', clienteId: 'c1', planId: 'p1', plan: PLAN, estado: 'ACTIVA', desde: null, meses: 0, hasta: null, tanda: 0, pausadaEl: null, createdAt: HOY, ...o.membresia }] : [];
  const pagos: Fila[] = [];
  const turnos = o.turnos ?? [];
  const viva = () => membresias.find((m) => m.estado !== 'CANCELADA') ?? null;
  const prisma: Fila = {
    reservaConfig: { findUnique: async () => ({ datos: datos(o.config) }) },
    business: { findUnique: async () => ({ name: 'Norte', subdomain: 'norte', isDemo: false }) },
    customer: { findFirst: async () => ({ firstName: 'Juan', email: 'juan@x.com' }) },
    // Las dos consultas a mano: tomar la ficha, y las marcas de los turnos.
    $queryRaw: async (q: TemplateStringsArray) => (q.join('').includes('FOR UPDATE') ? [{ id: 'c1' }]
      : turnos.filter((t) => (t.datos as Fila | null)?.membresia && t.estado !== 'CANCELADA').map((t) => ({ id: t.id, marca: (t.datos as Fila).membresia }))),
    turnosMembresia: {
      findFirst: async (a: { where: Fila }) => (a.where.id ? membresias.find((m) => m.id === a.where.id) ?? null : viva()),
      findFirstOrThrow: async (a: { where: Fila }) => membresias.find((m) => m.id === a.where.id),
      create: async (a: { data: Fila }) => { const m = { id: 'm1', estado: 'ACTIVA', desde: null, meses: 0, hasta: null, tanda: 0, ...a.data }; membresias.push(m); return m; },
      update: async (a: { where: Fila; data: Fila }) => Object.assign(membresias.find((m) => m.id === a.where.id)!, a.data),
      updateMany: async (a: { data: Fila }) => { membresias.forEach((m) => Object.assign(m, a.data)); return { count: membresias.length }; },
      findMany: async () => membresias,
    },
    turnosMembresiaPago: {
      findUnique: async (a: { where: { businessId_clave: { clave: string } } }) => pagos.find((p) => p.clave === a.where.businessId_clave.clave) ?? null,
      findFirst: async () => pagos[pagos.length - 1] ?? null,
      create: async (a: { data: Fila }) => { const p = { id: `pago${pagos.length + 1}`, ...a.data }; pagos.push(p); return p; },
      delete: async () => pagos.pop(),
    },
    reserva: {
      findMany: async () => turnos.filter((t) => t.estado === 'CONFIRMADA' && t.pagado === 0),
      updateMany: async (a: { where: Fila; data: Fila }) => { const t = turnos.find((x) => x.id === a.where.id)!; Object.assign(t, a.data, { version: 2 }); return { count: 1 }; },
    },
  };
  prisma.$transaction = async (f: (tx: unknown) => unknown) => f(prisma);
  const mail = { sendCustomEmail: jest.fn(async (..._a: unknown[]) => true) };
  return { svc: new ReservasMembresiasService(prisma as never, mail as never), membresias, pagos, turnos, mail };
}
const pago = (x: object = {}) => ({ clienteId: 'c1', planId: 'p1', meses: 1, monto: 20000, medio: 'transferencia' as const, clave: 'panel:1', ...x });
const turno = (id: string, fecha: string, x: Fila = {}): Fila => ({
  id, businessId: 'b', clienteId: 'c1', servicioId: 'corte', recursoId: 'ana', estado: 'CONFIRMADA', fecha, inicio: new Date(`${fecha}T15:00:00Z`), precio: 9000, sena: 0, pagado: 0, version: 1, servicio: { id: 'corte', nombre: 'Corte', precio: 9000 }, datos: null, ...x,
});

beforeEach(() => tieneAvanzadoDeTurnos.mockResolvedValue(true));

describe('anotar un pago', () => {
  it('a mano, sin Mercado Pago: le da la membresía, dice hasta cuándo y le manda el comprobante', async () => {
    const { svc, membresias, pagos, mail } = armar();
    expect(await svc.pagar('b', 'yo', pago({ nota: 'Alias' }), HOY)).toEqual({ membresiaId: 'm1', nuevo: true, hasta: '2027-01-27' });
    expect(membresias[0]).toMatchObject({ desde: '2026-12-28', meses: 1, hasta: '2027-01-27', planId: 'p1' });
    expect(pagos[0]).toMatchObject({ medio: 'transferencia', monto: 20000, nota: 'Alias', registradoPorMemberId: 'yo' });
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(1);
  });
  it('dos clics son un solo pago', async () => {
    const { svc, pagos } = armar();
    await svc.pagar('b', 'yo', pago(), HOY);
    expect((await svc.pagar('b', 'yo', pago(), HOY)).nuevo).toBe(false);
    expect(pagos).toHaveLength(1);
  });
  it('se puede anotar uno de otro día, pero no del futuro', async () => {
    const { svc, membresias } = armar();
    await svc.pagar('b', 'yo', pago({ fecha: '2026-12-20' }), HOY);
    expect(membresias[0].hasta).toBe('2027-01-19');
    await expect(svc.pagar('b', 'yo', pago({ fecha: '2026-12-29', clave: 'panel:2' }), HOY)).rejects.toThrow('todavía no llegó');
  });
  it('en pausa o con un plan que ya no está, no', async () => {
    await expect(armar({ membresia: { estado: 'PAUSADA', hasta: '2027-01-10' } }).svc.pagar('b', 'yo', pago(), HOY)).rejects.toThrow('en pausa');
    await expect(armar().svc.pagar('b', 'yo', pago({ planId: 'nada' }), HOY)).rejects.toThrow('ya no se ofrece');
  });
  it('sin el Avanzado no se usa', async () => {
    tieneAvanzadoDeTurnos.mockResolvedValue(false);
    await expect(armar().svc.pagar('b', 'yo', pago(), HOY)).rejects.toThrow('apagadas');
  });
  it('deshacer el último la deja como estaba; uno de Mercado Pago no se deshace', async () => {
    const { svc, membresias, pagos } = armar();
    await svc.pagar('b', 'yo', pago(), HOY);
    await svc.pagar('b', 'yo', pago({ clave: 'panel:2', planId: 'p2' }), HOY);
    expect(membresias[0]).toMatchObject({ planId: 'p2', tanda: 1 });
    await expect(svc.deshacerPago('b', 'yo', 'm1', 'pago1')).rejects.toThrow(ConflictException);
    await svc.deshacerPago('b', 'yo', 'm1', 'pago2');
    expect(membresias[0]).toMatchObject({ planId: 'p1', tanda: 0, hasta: '2027-01-27' });
    pagos[0].mpPaymentId = '99';
    await expect(svc.deshacerPago('b', 'yo', 'm1', 'pago1')).rejects.toThrow('Mercado Pago');
  });
});

describe('los turnos', () => {
  const alDia = { desde: '2026-12-28', meses: 1, hasta: '2027-01-27' };
  const pide = (svc: ReservasMembresiasService, x: object = {}) =>
    svc.paraTurno('b', datos(), { clienteId: 'c1', turno: { fecha: '2027-01-05', minutos: 720, servicioId: 'corte', recursoId: 'ana' }, precio: 9000, sena: 1000, ...x });

  it('el que entra sale 0 y dice cuántos le quedan', async () => {
    expect(await pide(armar({ membresia: alDia }).svc)).toMatchObject({ precio: 0, sena: 0, nota: 'Incluido en la membresía Clásica: le queda 1 este mes.', marca: { renglon: 'r1', precioLista: 9000, comision: 9000 } });
  });
  it('lo que no incluye va con descuento; sin pagar, nada', async () => {
    expect(await pide(armar({ membresia: alDia }).svc, { turno: { fecha: '2027-01-05', minutos: 720, servicioId: 'barba', recursoId: 'ana' } })).toMatchObject({ precio: 8100, sena: 900 });
    expect(await pide(armar({ membresia: {} }).svc)).toBeNull();
    expect(await pide(armar().svc)).toBeNull();
  });
  it('al pagar, los turnos que ya tenía dados pasan a estar incluidos, hasta los que entran', async () => {
    const x = armar({ turnos: [turno('a', '2026-12-30'), turno('b', '2027-01-06'), turno('c', '2027-01-13'), turno('d', '2027-03-01')] });
    await x.svc.pagar('b', 'yo', pago(), HOY);
    expect(x.turnos.map((t) => t.precio)).toEqual([0, 0, 8100, 9000]);
  });
  it('al darla de baja vuelven a su precio, y lo acordado a mano no se toca', async () => {
    const x = armar({ turnos: [turno('a', '2099-01-02'), turno('b', '2099-01-03', { precio: 5000 })], membresia: { desde: '2099-01-01', meses: 1, hasta: '2099-01-31' } });
    await x.svc.revisarTurnos('b', 'c1');
    expect(x.turnos.map((t) => t.precio)).toEqual([0, 5000]);
    await x.svc.cambiar('b', 'yo', 'm1', 'baja');
    expect(x.turnos.map((t) => [t.precio, t.datos])).toEqual([[9000, {}], [5000, null]]);
  });
});

describe('el aviso de vencimiento', () => {
  it('avisa una vez antes y una vez cuando venció, con cómo pagar', async () => {
    const x = armar({ membresia: { desde: '2026-11-30', meses: 1, hasta: '2026-12-29' } });
    expect(await x.svc.avisarVencimientos(HOY)).toEqual({ enviados: 1 });
    expect(await x.svc.avisarVencimientos(HOY)).toEqual({ enviados: 0 });
    expect(x.mail.sendCustomEmail.mock.calls[0][1]).toBe('Tu membresía en Norte vence el 29/12');
    expect(x.mail.sendCustomEmail.mock.calls[0][2]).toContain('Alias: corte.ya');
    expect(await x.svc.avisarVencimientos(new Date('2026-12-30T15:00:00Z'))).toEqual({ enviados: 1 });
    expect(x.mail.sendCustomEmail.mock.calls[1][1]).toBe('Tu membresía en Norte venció');
  });
});
