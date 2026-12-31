import { ReservasTurnosPanelService } from '../../src/reservas/reservas-turnos-panel.service';
import { ReservasService } from '../../src/reservas/reservas.service';
import { DisponibilidadService } from '../../src/reservas/disponibilidad.service';
import { instante } from '../../src/reservas/dominio/tiempo';

// Turnos: lo que el negocio arregla desde el panel. Deshacer un «Atendido» o un «Ausente», sacar un cobro mal
// cargado, corregir a un cliente y anotar a quien vino sin turno.

const BIZ = 'biz-1';
const FICHA = '11111111-1111-4111-8111-111111111111';
const OTRA = '22222222-2222-4222-8222-222222222222';
const turno = (over: Record<string, unknown> = {}) => ({
  id: 't-1', businessId: BIZ, modulo: 'TURNOS', recursoId: 'r-juan', estado: 'COMPLETADA', version: 4, precio: 10000, pagado: 10000, pagoMetodo: 'EFECTIVO',
  inicio: instante('2026-11-10', 600), fin: instante('2026-11-10', 630), clienteId: FICHA, datos: null, ...over,
});
const cobro = (id: string, monto: number, metodo: string, over: Record<string, unknown> = {}) => ({ id, quien: 'NEGOCIO', datos: { monto, metodo }, ...over });

function armar(o: { turno?: Record<string, unknown>; factura?: unknown; otro?: unknown; pasos?: unknown[]; ficha?: unknown; repetida?: string | null; unidos?: Record<string, unknown>; ids?: { id: string }[] } = {}) {
  const prismaRef: { actual: unknown } = { actual: null };
  const prisma = {
    reserva: { findFirst: jest.fn().mockResolvedValue(o.otro ?? null), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    reservaHistorial: { create: jest.fn().mockResolvedValue({}), findMany: jest.fn().mockResolvedValue(o.pasos ?? []) },
    arcaComprobante: { findFirst: jest.fn().mockResolvedValue(o.factura ?? null) },
    customer: {
      findFirst: jest.fn().mockResolvedValue(o.ficha ?? null), create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: OTRA, ...data })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $queryRaw: jest.fn().mockResolvedValue(o.ids ?? [{ id: 'r-juan', cupo: 1, activo: true, nombre: 'Juan' }]),
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown): Promise<unknown> => fn(prismaRef.actual)),
  };
  prismaRef.actual = prisma;
  const reservas = { porIdOFalla: jest.fn().mockResolvedValue(turno(o.turno)), buscarFicha: jest.fn().mockResolvedValue(o.repetida ?? null) };
  const catalogo = { configOFalla: jest.fn().mockResolvedValue({ datos: { rubro: 'barberia', turnos: { unidos: o.unidos ?? {}, equipo: { roles: [] } } } }), guardarConfig: jest.fn().mockResolvedValue({}) };
  const puntos = { quitarDelTurno: jest.fn().mockResolvedValue(undefined) };
  const svc = new ReservasTurnosPanelService(prisma as never, reservas as never, catalogo as never, puntos as never, { registrar: jest.fn() } as never);
  return { svc, prisma, reservas, catalogo, puntos };
}

describe('Turnos · deshacer', () => {
  it('un atendido vuelve a confirmado y se le sacan los puntos', async () => {
    const a = armar();
    await a.svc.reabrir(BIZ, 't-1', 'm-1');
    expect(a.prisma.reserva.updateMany).toHaveBeenCalledWith({ where: { id: 't-1', businessId: BIZ, estado: 'COMPLETADA', version: 4 }, data: { estado: 'CONFIRMADA', completadaEn: null, version: { increment: 1 } } });
    expect(a.prisma.reservaHistorial.create.mock.calls[0][0].data).toMatchObject({ de: 'COMPLETADA', a: 'CONFIRMADA', memberId: 'm-1' });
    expect(a.puntos.quitarDelTurno).toHaveBeenCalledTimes(1);
  });
  it('un ausente también, sin tocar puntos', async () => {
    const a = armar({ turno: { estado: 'AUSENTE' } });
    await a.svc.reabrir(BIZ, 't-1', 'm-1');
    expect(a.prisma.reserva.updateMany).toHaveBeenCalled();
    expect(a.puntos.quitarDelTurno).not.toHaveBeenCalled();
  });
  it.each([
    ['facturado', { factura: { id: 'f-1' } }, /factura/],
    ['con otro turno en su lugar', { otro: { id: 't-2' } }, /ya hay otro turno/],
    ['cancelado', { turno: { estado: 'CANCELADA' } }, /nada que deshacer/],
    ['de otro módulo', { turno: { modulo: 'ALQUILERES' } }, /solo para un turno/],
  ])('no se puede si está %s', async (_n, o, error) => {
    const a = armar(o);
    await expect(a.svc.reabrir(BIZ, 't-1', 'm-1')).rejects.toThrow(error);
    expect(a.prisma.reserva.updateMany).not.toHaveBeenCalled();
  });
});

describe('Turnos · sacar un cobro', () => {
  const pasos = [cobro('p-1', 4000, 'TRANSFERENCIA'), cobro('p-2', 6000, 'EFECTIVO')];
  it('resta el monto, deja el medio del que queda y lo anota', async () => {
    const a = armar({ pasos });
    await a.svc.anularPago(BIZ, 't-1', 'p-2', 'm-1');
    expect(a.prisma.reserva.updateMany.mock.calls[0][0].data).toEqual({ pagado: 4000, pagoMetodo: 'TRANSFERENCIA' });
    expect(a.prisma.reservaHistorial.create.mock.calls[0][0].data.datos).toEqual({ anula: 'p-2', monto: 6000 });
  });
  it('sacarlo dos veces no resta dos veces', async () => {
    const a = armar({ pasos: [...pasos, { id: 'p-3', quien: 'NEGOCIO', datos: { anula: 'p-2', monto: 6000 } }] });
    await a.svc.anularPago(BIZ, 't-1', 'p-2', 'm-1');
    expect(a.prisma.reserva.updateMany).not.toHaveBeenCalled();
  });
  it('lo que entró por Mercado Pago no se saca, y con factura tampoco', async () => {
    await expect(armar({ pasos: [cobro('mp', 5000, 'MERCADOPAGO', { quien: 'SISTEMA' })] }).svc.anularPago(BIZ, 't-1', 'mp', 'm-1')).rejects.toThrow(/no lo cargó el negocio/);
    await expect(armar({ pasos, factura: { id: 'f' } }).svc.anularPago(BIZ, 't-1', 'p-2', 'm-1')).rejects.toThrow(/facturado/);
  });
});

describe('Turnos · clientes', () => {
  it('agrega a alguien; si ese teléfono ya está, lo dice', async () => {
    await expect(armar().svc.crearCliente(BIZ, 'm-1', { nombre: 'Ana María Paz', telefono: '3757 400000' })).resolves.toMatchObject({ clave: OTRA, nombre: 'Ana María Paz', visitas: 0 });
    await expect(armar({ repetida: FICHA, ficha: { firstName: 'Ana', lastName: 'Paz' } }).svc.crearCliente(BIZ, 'm-1', { nombre: 'Ana P', telefono: '3757 400000' })).rejects.toThrow('Ya está en tu lista: Ana Paz.');
  });
  it('corregir una ficha la cambia también en sus turnos', async () => {
    const a = armar({ ficha: { id: FICHA, email: null } });
    await expect(a.svc.editarCliente(BIZ, 'm-1', FICHA, { nombre: 'Ana Paz', telefono: '3757 411111' })).resolves.toEqual({ clave: FICHA });
    expect(a.prisma.customer.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: FICHA, businessId: BIZ }, data: { firstName: 'Ana', lastName: 'Paz', phone: '3757 411111' } });
    expect(a.prisma.reserva.updateMany.mock.calls[0][0]).toMatchObject({ where: { businessId: BIZ, clienteId: FICHA }, data: { clienteNombre: 'Ana Paz', clienteTelefono: '3757 411111' } });
  });
  it('el email de quien tiene cuenta no se toca desde el panel', async () => {
    const a = armar({ ficha: { id: FICHA, email: 'ana@ejemplo.com', passwordHash: 'x' } });
    await expect(a.svc.editarCliente(BIZ, 'm-1', FICHA, { nombre: 'Ana', email: 'otra@ejemplo.com' })).rejects.toThrow(/desde su cuenta/);
    await expect(a.svc.editarCliente(BIZ, 'm-1', FICHA, { nombre: 'Ana Paz', email: 'Ana@ejemplo.com' })).resolves.toEqual({ clave: FICHA });
  });
  it('quien no tenía ficha la estrena, y las fichas unidas siguen unidas', async () => {
    const a = armar({ ids: [{ id: 't-7' }, { id: 't-8' }], unidos: { 'tel:3757400000': { a: 'x', nombre: 'Ana', telefono: null }, y: { a: 'tel:3757400000', nombre: 'An', telefono: null } } });
    await expect(a.svc.editarCliente(BIZ, 'm-1', 'tel:3757400000', { nombre: 'Ana Paz', telefono: '3757 400001' })).resolves.toEqual({ clave: OTRA });
    expect(a.prisma.reserva.updateMany.mock.calls[0][0].where).toMatchObject({ businessId: BIZ, id: { in: ['t-7', 't-8'] } });
    const { datos } = a.catalogo.guardarConfig.mock.calls[0][2];
    expect(datos.turnos.unidos).toEqual({ [OTRA]: { a: 'x', nombre: 'Ana', telefono: null }, y: { a: OTRA, nombre: 'An', telefono: null } });
    expect(datos.rubro).toBe('barberia');
    expect(datos.turnos.equipo).toEqual({ roles: [] });
  });
  it('une y separa sin tocar el resto, y no deja dar la vuelta', async () => {
    const a = armar({ unidos: { b: { a: 'c', nombre: 'B', telefono: null } } });
    await expect(a.svc.unir(BIZ, 'm-1', { clave: 'd', a: 'c', nombre: 'D' })).resolves.toEqual({ unidos: { b: { a: 'c', nombre: 'B', telefono: null }, d: { a: 'c', nombre: 'D', telefono: null } } });
    await expect(a.svc.unir(BIZ, 'm-1', { clave: 'b' })).resolves.toEqual({ unidos: {} });
    await expect(a.svc.unir(BIZ, 'm-1', { clave: 'c', a: 'b' })).rejects.toThrow(/ya están unidas/);
  });
});

describe('Turnos · otro precio para un turno', () => {
  it('cambia el precio, también de uno atendido, y la seña no queda más grande que el total', async () => {
    const a = armar({ turno: { estado: 'COMPLETADA', precio: 10000, sena: 3000, pagado: 0 } });
    await a.svc.precio(BIZ, 't-1', 2000, 'm-1');
    expect(a.prisma.reserva.updateMany.mock.calls[0][0].data).toMatchObject({ precio: 2000, sena: 2000 });
  });
  it('no puede quedar por debajo de lo ya cobrado, ni cambiar el de un turno cancelado o de una membresía', async () => {
    await expect(armar({ turno: { precio: 10000, pagado: 5000 } }).svc.precio(BIZ, 't-1', 4000, 'm-1')).rejects.toThrow(/Ya pagó/);
    await expect(armar({ turno: { estado: 'CANCELADA' } }).svc.precio(BIZ, 't-1', 1, 'm-1')).rejects.toThrow(/precio no se cambia/);
    await expect(armar({ turno: { datos: { membresia: { id: 'm', planId: 'p', renglon: 'x', precioLista: 9000 } } } }).svc.precio(BIZ, 't-1', 1, 'm-1')).rejects.toThrow(/membresía/);
  });
});

describe('Turnos · la hora que el negocio quiera', () => {
  const AHORA = instante('2026-11-10', 14 * 60);
  const pedir = (modo: 'publico' | 'panel', fecha: string, inicioMinutos: number, modulo = 'TURNOS') => {
    const catalogo = {
      configOFalla: jest.fn().mockResolvedValue({ activo: true, modulo, senaPorcentaje: 0, senaMonto: null, margenMinutos: 15, anticipacionMinMinutos: 0, anticipacionMaxDias: 60, horario: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [[540, 1080]]])), datos: null }),
      recurso: jest.fn().mockResolvedValue({ id: 'r-juan', businessId: BIZ, modulo, tipo: 'PROFESIONAL', nombre: 'Juan', cupo: 1, activo: true, duracionMinutos: null, pasoMinutos: 30, margenMinutos: null, maximoSeguidos: 1, precio: null, horario: null, datos: null }),
      servicio: jest.fn().mockResolvedValue({ id: 's-1', modulo, nombre: 'Corte', duracionMinutos: 45, precio: 1000, recursoIds: [], activo: true, reservableOnline: true }),
    };
    const prisma = { reservaBloqueo: { findMany: jest.fn().mockResolvedValue([]) }, reserva: { findMany: jest.fn().mockResolvedValue([]) } };
    const svc = new ReservasService(prisma as never, catalogo as never, new DisponibilidadService(prisma as never, catalogo as never), {} as never, { registrar: jest.fn() } as never);
    return svc.resolverPedido(BIZ, { modulo, recursoId: 'r-juan', servicioId: 's-1', fecha, inicioMinutos } as never, modo, AHORA);
  };
  it('el panel da un turno a las 15:45; el sitio, solo en la grilla', async () => {
    await expect(pedir('panel', '2026-11-10', 945)).resolves.toMatchObject({ precio: 1000 });
    await expect(pedir('publico', '2026-11-10', 945)).rejects.toThrow(/arrancan cada 30/);
  });
  it('el panel anota a quien vino hasta una semana atrás', async () => {
    await expect(pedir('panel', '2026-11-05', 600)).resolves.toBeDefined();
    await expect(pedir('panel', '2026-11-02', 600)).rejects.toThrow(/ya pasó/);
  });
});
