import { Prisma } from '@prisma/client';
import { AlquileresEsperaService } from '../../src/alquileres/alquileres-espera.service';

type Fila = Record<string, any>;
const AHORA = new Date('2026-12-27T15:00:00Z'); // 12:00 en Argentina
const CANCHA = '11111111-1111-4111-8111-111111111111';
const CASA = '22222222-2222-4222-8222-222222222222';

function armar(o: { ocupado?: boolean; modulos?: Fila; subrubros?: string[]; suyos?: number } = {}) {
  const filas: Fila[] = [];
  const prisma = {
    reservaConfig: { findFirst: jest.fn(async () => ({ activo: true, datos: { alquileres: { modulos: o.modulos } } })) },
    business: { findUnique: jest.fn(async () => ({ subrubros: o.subrubros ?? ['canchas'] })) },
    reserva: { findFirst: jest.fn(async (_a: Fila) => (o.ocupado === false ? null : { id: 'r' })) },
    reservaBloqueo: { findFirst: jest.fn(async () => null) },
    alquilerRegistro: {
      count: jest.fn(async (a: Fila) => (a.where.clave ? o.suyos ?? 0 : filas.length)),
      create: jest.fn(async ({ data }: Fila) => {
        if (filas.some((f) => f.clave === data.clave)) throw new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: '1' });
        filas.push(data);
      }),
      updateMany: jest.fn(async ({ where, data }: Fila) => { for (const f of filas) if (f.clave === where.clave) Object.assign(f, { estado: data.estado, datos: data.datos }); }),
    },
  };
  const catalogo = { recurso: jest.fn(async (_b: string, id: string) => ({ id, modulo: 'ALQUILERES', activo: true, tipo: id === CASA ? 'ALOJAMIENTO' : 'CANCHA', datos: null })) };
  const svc = new AlquileresEsperaService(prisma as never, catalogo as never);
  const pedir = (x: Fila = {}) => svc.pedir('biz', { recursoId: CANCHA, fecha: '2026-12-28', inicio: 1200, fin: 1260, nombre: 'Ana', telefono: '3757 55-0101', ...x } as never, AHORA);
  return { svc, prisma, filas, pedir };
}

describe('Avisame si se libera', () => {
  it('guarda el pedido de un horario ocupado; el mismo teléfono escrito distinto no lo repite', async () => {
    const a = armar();
    await a.pedir();
    await a.pedir({ telefono: '+54 9 3757 550101', nombre: 'Ana Paz' });
    expect(a.filas).toEqual([expect.objectContaining({ tipo: 'espera', estado: 'esperando', recursoId: CANCHA, fecha: '2026-12-28', datos: { inicio: 1200, fin: 1260, nombre: 'Ana Paz', telefono: '+54 9 3757 550101' } })]);
  });
  it('si está libre lo dice en vez de anotarlo', async () => {
    const a = armar({ ocupado: false });
    await expect(a.pedir()).rejects.toThrow(/Está libre/);
    expect(a.filas).toEqual([]);
  });
  it('con Llenar huecos apagado, o en un rubro que no lo trae, no se ofrece ni se guarda', async () => {
    for (const o of [{ modulos: { huecos: false } }, { subrubros: ['cabana'] }]) {
      const a = armar(o);
      expect(await a.svc.abierta('biz')).toBe(false);
      await expect(a.pedir()).rejects.toThrow(/no toma pedidos/);
    }
    expect(await armar({ subrubros: ['cabana'], modulos: { huecos: true } }).svc.abierta('biz')).toBe(true);
  });
  it('ni lo que pasó, ni a más de un año, ni sin horario', async () => {
    const a = armar();
    await expect(a.pedir({ fecha: '2026-12-27', inicio: 600, fin: 660 })).rejects.toThrow(/ya pasó/);
    await expect(a.pedir({ fecha: '2028-01-01' })).rejects.toThrow(/muy lejos/);
    await expect(a.pedir({ inicio: undefined })).rejects.toThrow(/qué hora/);
  });
  it('un alojamiento pide el día de salida y mira desde la entrada hasta la salida', async () => {
    const a = armar();
    await expect(a.pedir({ recursoId: CASA })).rejects.toThrow(/te irías/);
    await expect(a.pedir({ recursoId: CASA, salida: '2026-12-28' })).rejects.toThrow(/salida/);
    await a.pedir({ recursoId: CASA, inicio: undefined, fin: undefined, salida: '2026-12-30' });
    expect(a.filas[0].datos).toEqual({ salida: '2026-12-30', nombre: 'Ana', telefono: '3757 55-0101' });
    expect((a.prisma.reserva.findFirst.mock.calls.at(-1)![0] as Fila).where.fin.gt.toISOString()).toBe('2026-12-28T17:00:00.000Z');
  });
  it('un teléfono con cinco pedidos en pie no suma otro', async () => {
    await expect(armar({ suyos: 5 }).pedir()).rejects.toThrow(/varios avisos/);
  });
});
