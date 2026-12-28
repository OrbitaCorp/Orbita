import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AlquileresRegistrosService } from '../../src/alquileres/alquileres-registros.service';
import { AlquileresSeriesService } from '../../src/alquileres/alquileres-series.service';
import { AlquileresPanelController } from '../../src/alquileres/alquileres-panel.controller';
import { AlquileresPublicoController } from '../../src/alquileres/alquileres-publico.controller';
import { PERMISSION_KEY } from '../../src/common/decorators/require-permission.decorator';

// Lo que anotan los módulos de Alquileres y los turnos fijos, sin base: una tabla en memoria que entiende los `where`
// que usan los services, con la clave única y un candado que hace esperar al segundo, como el de Postgres.

const BIZ = 'biz-1';
const OTRO = 'biz-2';
const YO = 'member-1';
const AHORA = new Date('2026-12-27T15:00:00.000Z'); // domingo, 12:00 de Argentina
const CANCHA = 'cancha-1';
const CASA = 'casa-1';

type Fila = Record<string, any>;

/** structuredClone de jest devuelve objetos de otro realm y isDeepStrictEqual los da por distintos. */
const copia = (x: any): any => (Array.isArray(x) ? x.map(copia) : x && typeof x === 'object' && !(x instanceof Date) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, copia(v)])) : x);

function coincide(fila: Fila | null | undefined, where: Fila | undefined): boolean {
  if (!where) return true;
  if (!fila) return false;
  return Object.entries(where).every(([k, v]) => {
    if (v === undefined) return true;
    if (k === 'OR') return (v as Fila[]).some((w) => coincide(fila, w));
    const x = fila[k];
    if (v === null || typeof v !== 'object' || v instanceof Date) return (x ?? null) === v;
    if ('path' in v) return (v.path as string[]).reduce((o: any, p) => o?.[p], x) === v.equals;
    if ('is' in v) return coincide(x, v.is);
    if ('isNot' in v) return !coincide(x, v.isNot);
    if (Object.keys(v).some((c) => !['in', 'not', 'startsWith', 'lt', 'lte', 'gt', 'gte'].includes(c))) return coincide(x, v);
    if ('in' in v && !v.in.includes(x)) return false;
    if ('not' in v && x === v.not) return false;
    if ('startsWith' in v && !String(x ?? '').startsWith(v.startsWith)) return false;
    if (x === null || x === undefined) return !['lt', 'lte', 'gt', 'gte'].some((c) => c in v);
    return (!('lt' in v) || x < v.lt) && (!('lte' in v) || x <= v.lte) && (!('gt' in v) || x > v.gt) && (!('gte' in v) || x >= v.gte);
  });
}

function armar() {
  let n = 0;
  const reservas: Fila[] = [];
  const registros: Fila[] = [];
  // Cada lectura devuelve una copia, como la base: si no, un cambio posterior se vería en algo ya leído.
  const vista = (f: Fila) => ({ ...copia(f), reserva: reservas.find((r) => r.id === f.reservaId) ?? null, business: { isActive: true } });
  const alquilerRegistro = {
    findMany: jest.fn(async (a: Fila) => {
      const l = registros.map(vista).filter((f) => coincide(f, a.where));
      return a.take ? l.slice(0, a.take) : l;
    }),
    findFirst: jest.fn(async (a: Fila) => registros.map(vista).find((f) => coincide(f, a.where)) ?? null),
    count: jest.fn(async (a: Fila) => registros.map(vista).filter((f) => coincide(f, a.where)).length),
    create: jest.fn(async ({ data }: Fila) => {
      if (data.clave && registros.some((f) => f.businessId === data.businessId && f.tipo === data.tipo && f.clave === data.clave)) {
        throw new Prisma.PrismaClientKnownRequestError('repetido', { code: 'P2002', clientVersion: 'x' });
      }
      const f = { id: `reg-${++n}`, recursoId: null, reservaId: null, fecha: null, clave: null, version: 1, createdAt: AHORA, updatedAt: AHORA, ...copia(data) };
      registros.push(f);
      return vista(f);
    }),
    updateMany: jest.fn(async ({ where, data }: Fila) => {
      const tocadas = registros.filter((f) => coincide(vista(f), where));
      for (const f of tocadas) {
        const { version, ...resto } = data;
        Object.assign(f, copia(resto), version ? { version: f.version + version.increment } : {});
      }
      return { count: tocadas.length };
    }),
    deleteMany: jest.fn(async ({ where }: Fila) => {
      const fuera = registros.filter((f) => coincide(vista(f), where));
      fuera.forEach((f) => registros.splice(registros.indexOf(f), 1));
      return { count: fuera.length };
    }),
  };
  const bloqueos: Fila[] = [];
  const candados = new Map<string, Promise<void>>();
  const prisma: Fila = {
    alquilerRegistro,
    reserva: {
      findFirst: jest.fn(async (a: Fila) => reservas.find((r) => coincide(r, a.where)) ?? null),
      findMany: jest.fn(async (a: Fila) => reservas.filter((r) => coincide(r, a.where)).map((r) => ({ ...r }))),
    },
    reservaRecurso: { findFirst: jest.fn(async (a: Fila) => { const r = recursos[a.where.id]; return r && r.businessId === a.where.businessId && r.tipo === a.where.tipo ? { id: r.id, datos: null } : null; }) },
    reservaBloqueo: {
      findFirst: jest.fn(async (a: Fila) => bloqueos.find((b) => coincide(b, a.where)) ?? null),
      upsert: jest.fn(async (a: Fila) => { const b = bloqueos.find((x) => x.id === a.where.id); if (b) Object.assign(b, a.update); else bloqueos.push({ origen: 'DUENO', ...a.create }); }),
      deleteMany: jest.fn(async (a: Fila) => { bloqueos.filter((b) => coincide(b, a.where)).forEach((b) => bloqueos.splice(bloqueos.indexOf(b), 1)); }),
    },
    $queryRaw: jest.fn(async (_sql: unknown, id: string) => [{ id, cupo: 1, activo: true, nombre: 'Casa' }]),
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      let soltar: (() => void) | undefined;
      const tx = {
        ...prisma,
        $executeRaw: async (_sql: unknown, clave: string) => {
          while (candados.has(clave)) await candados.get(clave);
          candados.set(clave, new Promise((r) => { soltar = () => { candados.delete(clave); r(); }; }));
        },
      };
      try { return await fn(tx); } finally { soltar?.(); }
    }),
  };
  const recursos: Fila = {
    [CANCHA]: { id: CANCHA, businessId: BIZ, modulo: 'ALQUILERES', tipo: 'CANCHA' },
    [CASA]: { id: CASA, businessId: BIZ, modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO' },
    clase: { id: 'clase', businessId: BIZ, modulo: 'GIMNASIO', tipo: 'CLASE' },
    ajena: { id: 'ajena', businessId: OTRO, modulo: 'ALQUILERES', tipo: 'CANCHA' },
  };
  const catalogo = {
    recurso: jest.fn(async (b: string, id: string) => {
      const r = recursos[id];
      if (!r || r.businessId !== b) throw new NotFoundException('Ese recurso no existe.');
      return r;
    }),
  };
  const audit = { registrar: jest.fn().mockResolvedValue(undefined) };

  /** El motor: una reserva por clave; `falla[fecha]` es lo que tira ese día. */
  const falla: Record<string, Error> = {};
  const motor = {
    crear: jest.fn(async (businessId: string, p: Fila, o: Fila, _ahora?: Date): Promise<Fila> => {
      const ya = reservas.find((r) => r.businessId === businessId && r.claveIdempotencia === o.clave);
      if (ya) return ya;
      if (falla[p.fecha]) throw falla[p.fecha];
      const inicio = new Date(new Date(`${p.fecha}T00:00:00-03:00`).getTime() + p.inicioMinutos * 60_000);
      const r = { id: `res-${p.fecha}`, businessId, modulo: p.modulo, recursoId: p.recursoId, estado: o.estado, inicio, fin: new Date(inicio.getTime() + p.duracionMinutos * 60_000), pagado: 0, precio: o.precioManual ?? 10000, claveIdempotencia: o.clave, clienteEmail: o.cliente.email ?? null, datos: p.datos };
      reservas.push(r);
      return r;
    }),
    cancelar: jest.fn(async (businessId: string, q: Fila, o: Fila, _ahora?: Date) => {
      const r = reservas.find((x) => x.id === q.id && x.businessId === businessId)!;
      if (o.soloSinPagos && r.pagado > 0) throw new ConflictException('Ya tiene un pago.');
      r.estado = 'CANCELADA';
      return { reserva: r };
    }),
  };
  const reserva = (id: string, desde: string, hasta: string, x: Fila = {}) =>
    reservas.push({ id, businessId: BIZ, modulo: 'ALQUILERES', recursoId: CANCHA, estado: 'CONFIRMADA', inicio: new Date(desde), fin: new Date(hasta), pagado: 0, precio: 1000, ...x });
  const svc = new AlquileresRegistrosService(prisma as never, catalogo as never, audit as never);
  const series = new AlquileresSeriesService(prisma as never, catalogo as never, motor as never, audit as never);
  return { svc, series, registros, reservas, reserva, bloqueos, audit, motor, falla };
}

const guia = { llegada: 'Portón', wifi: 'Red', claveWifi: 'secreta', acceso: '4821', normas: '', contacto: '', recomendaciones: '' };

describe('Registros · crear y ver', () => {
  it('guarda lo limpio con su estado de fábrica y devuelve la forma del contrato', async () => {
    const { svc } = armar();
    const r = await svc.crear(BIZ, YO, { tipo: 'producto', datos: { nombre: ' Agua ', precio: 100, x: 1 } });
    expect(r).toEqual({ id: 'reg-1', tipo: 'producto', estado: 'activo', recursoId: null, reservaId: null, fecha: null, datos: { nombre: 'Agua', precio: 100 }, version: 1, creado: AHORA.toISOString() });
  });

  it('rechaza una serie, un estado de otro tipo y datos que no cierran, sin guardar nada', async () => {
    const { svc, registros } = armar();
    await expect(svc.crear(BIZ, YO, { tipo: 'serie', recursoId: CANCHA, datos: {} })).rejects.toThrow(BadRequestException);
    await expect(svc.crear(BIZ, YO, { tipo: 'producto', estado: 'roto', datos: { nombre: 'a', precio: 1 } })).rejects.toThrow(BadRequestException);
    await expect(svc.crear(BIZ, YO, { tipo: 'producto', datos: { nombre: 'a', precio: -1 } })).rejects.toThrow(/precio/);
    await expect(svc.crear(BIZ, YO, { tipo: 'hoja', datos: { campos: {}, tareas: [] } })).rejects.toThrow('Elegí la reserva.');
    expect(registros).toEqual([]);
  });

  it('la unidad y la reserva tienen que ser del negocio y de Alquileres', async () => {
    const { svc, reserva, registros } = armar();
    reserva('de-otro', '2026-12-28T20:00:00Z', '2026-12-28T21:00:00Z', { businessId: OTRO });
    reserva('de-gimnasio', '2026-12-28T20:00:00Z', '2026-12-28T21:00:00Z', { modulo: 'GIMNASIO' });
    await expect(svc.crear(BIZ, YO, { tipo: 'guia', recursoId: 'ajena', datos: guia })).rejects.toThrow(NotFoundException);
    await expect(svc.crear(BIZ, YO, { tipo: 'guia', recursoId: 'clase', datos: guia })).rejects.toThrow(BadRequestException);
    for (const reservaId of ['de-otro', 'de-gimnasio', 'no-existe']) {
      await expect(svc.crear(BIZ, YO, { tipo: 'hoja', reservaId, datos: { campos: {}, tareas: [] } })).rejects.toThrow(NotFoundException);
    }
    expect(registros).toEqual([]);
  });

  it('una sola hoja por reserva y una limpieza por unidad y día', async () => {
    const { svc, reserva } = armar();
    reserva('r1', '2026-12-28T20:00:00Z', '2026-12-28T21:00:00Z');
    const hoja = { tipo: 'hoja' as const, reservaId: 'r1', datos: { campos: {}, tareas: [] } };
    const l = await Promise.allSettled([svc.crear(BIZ, YO, hoja), svc.crear(BIZ, YO, hoja)]);
    expect(l.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((l.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
    const limpieza = (fecha: string) => svc.crear(BIZ, YO, { tipo: 'limpieza', recursoId: CASA, reservaId: 'r1', fecha, datos: {} });
    await limpieza('2026-12-28');
    await limpieza('2026-12-29');
    await expect(limpieza('2026-12-28')).rejects.toThrow(/Ya hay una limpieza/);
  });

  it('lista lo del negocio: de lo viejo con fecha falta solo lo que ya se cerró, y dice desde cuándo', async () => {
    const { svc, registros } = armar();
    const f = (id: string, tipo: string, estado: string, x: Fila = {}) => registros.push({ id, businessId: BIZ, tipo, estado, recursoId: null, reservaId: null, fecha: '2026-01-10', datos: {}, version: 1, createdAt: AHORA, ...x });
    // Lo que vuelve siempre.
    f('sin-cobrar', 'cargo', 'abierto', { datos: { pagado: false } });
    f('uso-pedido', 'uso', 'pedido'); f('uso-roto', 'uso', 'roto'); f('adentro', 'entrada', 'adentro'); f('sucia', 'limpieza', 'pendiente'); f('arreglo', 'arreglo', 'encurso');
    f('consulta', 'presupuesto', 'consulta'); f('enviado', 'presupuesto', 'enviado'); f('terminado', 'contrato', 'terminado'); f('pack', 'pack', 'activo', { datos: { pagado: true } }); f('huesped', 'huesped', 'activo');
    f('jugadores-viejos', 'jugadores', 'abierto', { fecha: null, reservaId: 'una-de-enero' });
    f('gasto-nuevo', 'gasto', 'activo', { fecha: '2026-12-10' });
    const vuelven = registros.map((r) => r.id);
    // Lo cerrado de hace mucho, y lo ajeno.
    f('gasto-viejo', 'gasto', 'activo'); f('cobrado', 'cargo', 'abierto', { datos: { pagado: true } }); f('devuelto', 'uso', 'devuelto'); f('resuelto', 'arreglo', 'resuelto');
    f('ajeno', 'producto', 'activo', { businessId: OTRO, fecha: null });
    const l = await svc.listar(BIZ, AHORA);
    expect(l.data.map((r) => r.id)).toEqual(vuelven);
    expect(l.desde).toBe('2026-06-20');
  });
});

describe('Registros · cambiar y borrar', () => {
  it('sube la versión; sobre una vieja es 409 y no pisa nada', async () => {
    const { svc, registros } = armar();
    const r = await svc.crear(BIZ, YO, { tipo: 'arreglo', datos: { titulo: 'Luz' } });
    expect(await svc.cambiar(BIZ, YO, r.id, { version: 1, estado: 'resuelto', fecha: '2026-12-27' })).toMatchObject({ version: 2, estado: 'resuelto', fecha: '2026-12-27', datos: { titulo: 'Luz' } });
    await expect(svc.cambiar(BIZ, YO, r.id, { version: 1, datos: { titulo: 'Otra' } })).rejects.toThrow(ConflictException);
    expect(registros[0]).toMatchObject({ version: 2, datos: { titulo: 'Luz' } });
  });

  it('dos cambios a la vez sobre la misma versión: entra uno', async () => {
    const { svc } = armar();
    const r = await svc.crear(BIZ, YO, { tipo: 'arreglo', datos: { titulo: 'Luz' } });
    const l = await Promise.allSettled(['A', 'B'].map((titulo) => svc.cambiar(BIZ, YO, r.id, { version: 1, datos: { titulo } })));
    expect(l.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });

  it('lo de otro negocio no existe', async () => {
    const { svc, registros } = armar();
    const r = await svc.crear(BIZ, YO, { tipo: 'producto', datos: { nombre: 'Agua', precio: 1 } });
    await expect(svc.cambiar(OTRO, YO, r.id, { version: 1, datos: { nombre: 'x', precio: 1 } })).rejects.toThrow(NotFoundException);
    await expect(svc.borrar(OTRO, YO, r.id)).rejects.toThrow(NotFoundException);
    expect(registros).toHaveLength(1);
  });

  it('mover una limpieza de día mueve su clave', async () => {
    const { svc, registros } = armar();
    const r = await svc.crear(BIZ, YO, { tipo: 'limpieza', recursoId: CASA, fecha: '2026-12-28', datos: {} });
    await svc.cambiar(BIZ, YO, r.id, { version: 1, fecha: '2026-12-29' });
    expect(registros[0].clave).toBe(`${CASA}:2026-12-29`);
    await expect(svc.cambiar(BIZ, YO, r.id, { version: 2, fecha: null })).rejects.toThrow('Elegí la fecha.');
  });

  it('borrar un producto no toca los cargos que salieron de él', async () => {
    const { svc, registros } = armar();
    const p = await svc.crear(BIZ, YO, { tipo: 'producto', datos: { nombre: 'Agua', precio: 100 } });
    const c = await svc.crear(BIZ, YO, { tipo: 'cargo', datos: { concepto: 'Agua', cantidad: 1, precio: 100, productoId: p.id } });
    await svc.borrar(BIZ, YO, p.id);
    expect(registros.map((r) => r.id)).toEqual([c.id]);
    await expect(svc.cambiar(BIZ, YO, c.id, { version: 1, datos: { ...c.datos, pagado: true, metodo: 'EFECTIVO' } })).resolves.toMatchObject({ version: 2 });
  });

  it('en auditoría queda qué se tocó, no lo que decía', async () => {
    const { svc, audit } = armar();
    const r = await svc.crear(BIZ, YO, { tipo: 'guia', recursoId: CASA, datos: guia });
    await svc.cambiar(BIZ, YO, r.id, { version: 1, datos: { ...guia, claveWifi: 'nueva-clave' } });
    await svc.borrar(BIZ, YO, r.id);
    expect(audit.registrar.mock.calls.map(([e]) => e.action)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
    const texto = JSON.stringify(audit.registrar.mock.calls);
    expect(texto).toContain('claveWifi');
    expect(texto).not.toMatch(/nueva-clave|secreta|4821/);
  });
});

describe('Registros · equipos', () => {
  async function conPaletas(cantidad = 2) {
    const a = armar();
    a.reserva('r1', '2026-12-28T20:00:00Z', '2026-12-28T21:00:00Z');
    a.reserva('r2', '2026-12-28T20:30:00Z', '2026-12-28T21:30:00Z');
    a.reserva('caida', '2026-12-28T20:00:00Z', '2026-12-28T21:00:00Z', { estado: 'CANCELADA' });
    const e = await a.svc.crear(BIZ, YO, { tipo: 'equipo', datos: { nombre: 'Paleta', cantidad, precio: 0 } });
    const pedir = (reservaId: string, n: number) => a.svc.crear(BIZ, YO, { tipo: 'uso', reservaId, fecha: '2026-12-28', datos: { equipoId: e.id, cantidad: n } });
    return { ...a, e, pedir };
  }

  it('no deja pasar de lo que hay a esa hora', async () => {
    const { pedir } = await conPaletas();
    await pedir('r1', 1);
    await expect(pedir('r2', 2)).rejects.toThrow('De Paleta queda 1 para ese horario.');
    await pedir('r2', 1);
    await expect(pedir('r1', 1)).rejects.toThrow('No queda Paleta para ese horario.');
    await expect(pedir('caida', 1)).rejects.toThrow(/cancelada/);
  });

  it('dos piden la última a la vez: entra una', async () => {
    const { pedir, registros } = await conPaletas(1);
    const l = await Promise.allSettled([pedir('r1', 1), pedir('r2', 1)]);
    expect(l.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(registros.filter((r) => r.tipo === 'uso')).toHaveLength(1);
  });

  it('cambiar la cantidad mira lo mismo; devolver, romper o pedir menos no se frena', async () => {
    const { svc, e, pedir, registros } = await conPaletas();
    const u = await pedir('r1', 1);
    await pedir('r2', 1);
    await expect(svc.cambiar(BIZ, YO, u.id, { version: 1, datos: { equipoId: e.id, cantidad: 2 } })).rejects.toThrow(/queda 1/);
    // El dueño baja el stock por debajo de lo prestado: lo ya anotado se puede seguir cerrando.
    registros.find((r) => r.id === e.id)!.datos.cantidad = 0;
    await expect(svc.cambiar(BIZ, YO, u.id, { version: 1, estado: 'roto' })).resolves.toMatchObject({ estado: 'roto' });
    await expect(svc.cambiar(BIZ, YO, u.id, { version: 2, estado: 'devuelto' })).resolves.toMatchObject({ estado: 'devuelto' });
    await expect(svc.cambiar(BIZ, YO, u.id, { version: 3, estado: 'pedido' })).rejects.toThrow(/No queda/);
  });

  it('un equipo sin devolver no se borra; devuelto (o de una reserva cancelada) sí, y su uso sigue ahí', async () => {
    const { svc, e, pedir, registros, reservas } = await conPaletas();
    const u = await pedir('r1', 1);
    const v = await pedir('r2', 1);
    await expect(svc.borrar(BIZ, YO, e.id)).rejects.toThrow(/en 2 reservas y todavía no se devolvió/);
    await svc.cambiar(BIZ, YO, u.id, { version: 1, estado: 'devuelto' });
    reservas.find((r) => r.id === 'r2')!.estado = 'CANCELADA';
    await svc.borrar(BIZ, YO, e.id);
    expect(registros.map((r) => r.id)).toEqual([u.id, v.id]);
  });

  it('un equipo que no es del negocio no existe', async () => {
    const { svc, e, registros } = await conPaletas();
    registros.find((r) => r.id === e.id)!.businessId = OTRO;
    await expect(svc.crear(BIZ, YO, { tipo: 'uso', reservaId: 'r1', datos: { equipoId: e.id, cantidad: 1 } })).rejects.toThrow(NotFoundException);
  });
});

describe('Registros · contratos', () => {
  const contrato = (inquilino: string, inicio: string, fin?: string) => ({ inquilino, telefono: '', inicio, ...(fin ? { fin } : {}), diaPago: 10, precios: [{ desde: inicio.slice(0, 7), monto: 1000 }], cadaMeses: 0, indice: '', deposito: 0, pagos: [] });
  const crear = (a: ReturnType<typeof armar>, datos: Fila, x: Fila = {}) => a.svc.crear(BIZ, YO, { tipo: 'contrato', recursoId: CASA, datos, ...x });

  it('dos vigentes que se pisan en la misma unidad: 400 con quién; en otra unidad, o cuando termina el primero, sí', async () => {
    const a = armar();
    await crear(a, contrato('Lucía', '2026-01-01', '2027-01-01'));
    await expect(crear(a, contrato('Matías', '2026-12-31'))).rejects.toThrow(/contrato vigente en esas fechas, con Lucía/);
    await crear(a, contrato('Matías', '2026-12-31'), { recursoId: CANCHA });
    await crear(a, contrato('Matías', '2027-01-01'));
    await crear(a, contrato('De antes', '2026-02-01', '2026-03-01'), { estado: 'terminado' });
  });

  it('dos a la vez: entra uno', async () => {
    const a = armar();
    const l = await Promise.allSettled([crear(a, contrato('A', '2026-01-01')), crear(a, contrato('B', '2026-01-01'))]);
    expect(l.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('al cambiar las fechas o reactivarlo mira lo mismo; anotar un pago no se frena', async () => {
    const a = armar();
    const uno = await crear(a, contrato('Lucía', '2026-01-01', '2027-01-01'));
    const dos = await crear(a, contrato('Matías', '2027-01-01'));
    await expect(a.svc.cambiar(BIZ, YO, dos.id, { version: 1, datos: { ...dos.datos, inicio: '2026-12-01' } })).rejects.toThrow(/Lucía/);
    await expect(a.svc.cambiar(BIZ, YO, uno.id, { version: 1, datos: { ...uno.datos, fin: '2027-06-01' } })).rejects.toThrow(/Matías/);
    await a.svc.cambiar(BIZ, YO, uno.id, { version: 1, estado: 'terminado', datos: { ...uno.datos, terminadoEl: '2026-06-01' } });
    await a.svc.cambiar(BIZ, YO, dos.id, { version: 1, datos: { ...dos.datos, inicio: '2026-07-01' } });
    await expect(a.svc.cambiar(BIZ, YO, uno.id, { version: 2, estado: 'vigente', datos: uno.datos })).rejects.toThrow(/Matías/);
    // Aunque ya hubiera dos que se pisan (cargados antes de esta regla), cobrar anda.
    a.registros[0].estado = 'vigente';
    const pagos = [{ id: 'p', periodo: '2026-07', monto: 1000, metodo: 'EFECTIVO', fecha: '2026-07-10' }];
    await expect(a.svc.cambiar(BIZ, YO, dos.id, { version: 2, datos: { ...a.registros[1].datos, pagos } })).resolves.toMatchObject({ version: 3 });
  });
});

describe('Un contrato ocupa el calendario de su alojamiento', () => {
  const contrato = (o: Fila = {}) => ({ inquilino: 'Lucía', telefono: '', inicio: '2027-01-05', diaPago: 10, precios: [{ desde: '2027-01', monto: 1000 }], cadaMeses: 0, indice: '', deposito: 0, pagos: [], ...o });
  const crear = (a: ReturnType<typeof armar>, o: Fila = {}, x: Fila = {}) => a.svc.crear(BIZ, YO, { tipo: 'contrato', recursoId: CASA, datos: contrato(o), ...x });
  beforeAll(() => { jest.useFakeTimers({ now: AHORA, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }); });
  afterAll(() => { jest.useRealTimers(); });

  it('deja un bloqueo con su mismo id, de la hora de entrada a la de salida; sin fin, por años', async () => {
    const a = armar();
    const c = await crear(a, { fin: '2027-07-05' });
    expect(a.bloqueos).toEqual([expect.objectContaining({ id: c.id, businessId: BIZ, recursoId: CASA, modulo: 'ALQUILERES', motivo: 'Por mes: Lucía' })]);
    expect(a.bloqueos[0].inicio.toISOString()).toBe('2027-01-05T17:00:00.000Z');
    expect(a.bloqueos[0].fin.toISOString()).toBe('2027-07-05T13:00:00.000Z');
    const b = armar();
    await crear(b);
    expect(b.bloqueos[0].fin.getUTCFullYear()).toBeGreaterThan(2035);
  });
  it('lo que no es un alojamiento no se bloquea', async () => {
    const a = armar();
    await crear(a, {}, { recursoId: CANCHA });
    expect(a.bloqueos).toEqual([]);
  });
  it('si ya hay una reserva en el medio, 400 con quién y nada ocupado; una cancelada o una que ya pasó no frena', async () => {
    const a = armar();
    a.reserva('r1', '2027-02-10T17:00:00Z', '2027-02-12T13:00:00Z', { recursoId: CASA, clienteNombre: 'Camila', fecha: '2027-02-10' });
    await expect(crear(a)).rejects.toThrow(/reserva de Camila, desde el 10\/02\/2027/);
    expect(a.bloqueos).toEqual([]);
    // La tabla en memoria no deshace la transacción que falló (la base sí): se prueba en una limpia.
    const c = armar();
    c.reserva('r1', '2027-02-10T17:00:00Z', '2027-02-12T13:00:00Z', { recursoId: CASA });
    await expect(crear(c, { fin: '2027-02-10' })).resolves.toBeDefined();
    const b = armar();
    b.reserva('r2', '2027-02-10T17:00:00Z', '2027-02-12T13:00:00Z', { recursoId: CASA, estado: 'CANCELADA' });
    b.reserva('r3', '2026-12-10T17:00:00Z', '2026-12-12T13:00:00Z', { recursoId: CASA });
    await expect(crear(b, { inicio: '2026-12-01' })).resolves.toBeDefined();
  });
  it('una reserva de Airbnb también frena; un bloqueo del dueño, no', async () => {
    const a = armar();
    a.bloqueos.push({ id: 'x', businessId: BIZ, recursoId: CASA, origen: 'DUENO', externoTipo: null, inicio: new Date('2027-03-01'), fin: new Date('2027-03-03') });
    await expect(crear(a, { fin: '2027-03-20' })).resolves.toBeDefined();
    const b = armar();
    b.bloqueos.push({ id: 'y', businessId: BIZ, recursoId: CASA, origen: 'ICAL', externoTipo: 'RESERVADO', inicio: new Date('2027-03-01'), fin: new Date('2027-03-03') });
    await expect(crear(b)).rejects.toThrow(/Airbnb/);
  });
  it('al terminarlo se libera desde ese día; al borrarlo, del todo; anotar un pago no lo toca', async () => {
    const a = armar();
    const c = await crear(a, { inicio: '2026-10-01' });
    const pagos = [{ id: 'p', periodo: '2026-10', monto: 1000, metodo: 'EFECTIVO', fecha: '2026-10-05' }];
    const antes = a.bloqueos[0].fin;
    const p = await a.svc.cambiar(BIZ, YO, c.id, { version: 1, datos: { ...c.datos, pagos } });
    expect(a.bloqueos[0].fin).toBe(antes);
    await a.svc.cambiar(BIZ, YO, c.id, { version: 2, estado: 'terminado', datos: { ...p.datos, terminadoEl: '2026-12-20' } });
    expect(a.bloqueos[0].fin.toISOString()).toBe('2026-12-20T13:00:00.000Z');
    await a.svc.borrar(BIZ, YO, c.id);
    expect(a.bloqueos).toEqual([]);
  });
});

describe('Turnos fijos', () => {
  // Los martes de 21 a 22: 29/12, 5/1, 12/1, 19/1, 26/1, 2/2, 9/2 y 16/2.
  const MARTES = { recursoId: CANCHA, clienteNombre: 'Los Nísperos', dia: 1, inicio: 1260, fin: 1320, desde: '2026-12-27' };
  const MANANA = new Date('2027-01-05T15:00:00.000Z');
  const crear = (a: ReturnType<typeof armar>, x: Fila = {}) => a.series.crear(BIZ, YO, { ...MARTES, ...x }, AHORA);

  it('una reserva por semana, con su clave, su serie y el precio acordado, y sin email', async () => {
    const a = armar();
    const s = await crear(a, { precio: 18000 });
    expect(s).toMatchObject({ tipo: 'serie', estado: 'activa', recursoId: CANCHA, datos: { telefono: '' } });
    expect((s.datos.turnos as Fila[]).map((t) => t.fecha)).toEqual(['2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26', '2027-02-02', '2027-02-09', '2027-02-16']);
    expect(a.reservas).toHaveLength(8);
    expect(a.motor.crear).toHaveBeenNthCalledWith(1, BIZ,
      { modulo: 'ALQUILERES', recursoId: CANCHA, fecha: '2026-12-29', inicioMinutos: 1260, duracionMinutos: 60, datos: { serieId: s.id } },
      expect.objectContaining({ estado: 'CONFIRMADA', origen: 'PANEL', actor: 'NEGOCIO', memberId: YO, clave: `serie:${s.id}:2026-12-29`, precioManual: 18000, seguidos: 12 }), AHORA);
    // El motor manda el correo al email de la reserva: sin email no sale ninguno.
    expect(a.reservas.every((r) => r.clienteEmail === null)).toBe(true);
  });

  it('la que choca o está cerrada queda con su motivo y las demás siguen', async () => {
    const a = armar();
    a.falla['2027-01-05'] = new ConflictException('Ese horario se acaba de ocupar. Elegí otro.');
    a.falla['2027-01-12'] = new BadRequestException('Ese día está cerrado.');
    const turnos = (await crear(a)).datos.turnos as Fila[];
    expect(turnos).toHaveLength(8);
    expect(turnos[1]).toEqual({ fecha: '2027-01-05', motivo: 'Ese horario se acaba de ocupar. Elegí otro.' });
    expect(turnos[2]).toEqual({ fecha: '2027-01-12', motivo: 'Ese día está cerrado.' });
    expect(turnos[3].reservaId).toBe('res-2027-01-19');
  });

  it('si no se pudo ninguna, 400 con el motivo y no queda la serie', async () => {
    const a = armar();
    a.motor.crear.mockRejectedValue(new BadRequestException('Ese día está cerrado.'));
    await expect(crear(a)).rejects.toThrow('No se pudo reservar ninguna fecha. Ese día está cerrado.');
    expect(a.registros).toEqual([]);
  });

  it('un error inesperado corta, cancela lo que se llegó a crear y no deja la serie', async () => {
    const a = armar();
    a.falla['2027-01-12'] = new Error('sin base');
    await expect(crear(a)).rejects.toThrow('sin base');
    expect(a.reservas.map((r) => r.estado)).toEqual(['CANCELADA', 'CANCELADA']);
    expect(a.registros).toEqual([]);
  });

  it('solo canchas del negocio, y fechas en las que caiga alguno', async () => {
    const a = armar();
    await expect(crear(a, { recursoId: CASA })).rejects.toThrow(BadRequestException);
    await expect(crear(a, { recursoId: 'ajena' })).rejects.toThrow(NotFoundException);
    await expect(crear(a, { hasta: '2026-12-28' })).rejects.toThrow(/no cae ningún turno/);
    await expect(crear(a, { hasta: '2026-12-20' })).rejects.toThrow(/después de la que empieza/);
    expect(a.registros).toEqual([]);
  });

  it('hoy, si la hora ya pasó, no se reserva', async () => {
    const a = armar();
    // Domingo a las 10 (son las 12).
    const s = await crear(a, { dia: 6, inicio: 600, fin: 660 });
    expect((s.datos.turnos as Fila[])[0].fecha).toBe('2027-01-03');
  });

  it('por el PATCH común no se tocan los turnos, el precio ni el día; el teléfono sí', async () => {
    const a = armar();
    const s = await crear(a);
    const cambiar = (datos: Fila, x: Fila = {}) => a.svc.cambiar(BIZ, YO, s.id, { version: s.version, datos: { ...s.datos, ...datos }, ...x });
    await expect(cambiar({ turnos: [] })).rejects.toThrow(/arma el sistema/);
    await expect(cambiar({ precio: 1 })).rejects.toThrow(/terminá este turno fijo/);
    await expect(cambiar({ dia: 3 })).rejects.toThrow(/terminá este turno fijo/);
    await expect(cambiar({}, { estado: 'terminada' })).rejects.toThrow(/terminá este turno fijo/);
    await expect(cambiar({ telefono: '3757000000' })).resolves.toMatchObject({ datos: { telefono: '3757000000' } });
    await expect(a.svc.borrar(BIZ, YO, s.id)).rejects.toThrow(/Primero terminá/);
  });

  describe('terminar', () => {
    it('cancela las que vienen sin pagos, deja las pagadas y las pasadas, y marca hasta cuándo fue', async () => {
      const a = armar();
      const s = await crear(a);
      a.reservas[3].pagado = 5000;
      const t = await a.series.terminar(BIZ, YO, s.id, MANANA);
      expect(t).toMatchObject({ estado: 'terminada', datos: { hasta: '2027-01-05' } });
      expect(a.reservas.map((r) => r.estado)).toEqual(['CONFIRMADA', 'CANCELADA', 'CANCELADA', 'CONFIRMADA', 'CANCELADA', 'CANCELADA', 'CANCELADA', 'CANCELADA']);
      expect(a.motor.cancelar.mock.calls.every(([, , o]) => o.soloSinPagos && o.memberId === YO)).toBe(true);
      // Repetirlo no rompe nada.
      await expect(a.series.terminar(BIZ, YO, s.id, MANANA)).resolves.toMatchObject({ version: t.version });
      await expect(a.series.terminar(OTRO, YO, s.id, MANANA)).rejects.toThrow(NotFoundException);
    });

    it('si entra un pago justo antes de cancelar, esa queda', async () => {
      const a = armar();
      const s = await crear(a);
      a.motor.cancelar.mockRejectedValueOnce(new ConflictException('Ya tiene un pago.'));
      await a.series.terminar(BIZ, YO, s.id, AHORA);
      expect(a.reservas.filter((r) => r.estado === 'CONFIRMADA')).toHaveLength(1);
    });
  });

  describe('la corrida automática', () => {
    it('una vez por día, solo las semanas que faltan, y nunca una que el dueño canceló', async () => {
      const a = armar();
      await crear(a);
      expect(await a.series.extenderPendientes(AHORA)).toEqual({ revisadas: 0, creadas: 0, fallidas: 0 });
      a.reservas[4].estado = 'CANCELADA';
      // El 5/1 al mediodía la primera fecha que cuenta es ese mismo martes: falta solo el 23/2.
      expect(await a.series.extenderPendientes(MANANA)).toEqual({ revisadas: 1, creadas: 1, fallidas: 0 });
      expect(a.reservas).toHaveLength(9);
      expect(a.reservas[8].id).toBe('res-2027-02-23');
      expect(a.reservas[4].estado).toBe('CANCELADA');
      expect(a.registros[0].datos.turnos).toHaveLength(9);
      expect(await a.series.extenderPendientes(MANANA)).toMatchObject({ revisadas: 0 });
    });

    it('dos corridas a la vez no crean dos', async () => {
      const a = armar();
      await crear(a);
      await Promise.all([a.series.extenderPendientes(MANANA), a.series.extenderPendientes(MANANA)]);
      expect(a.reservas).toHaveLength(9);
    });

    it('una que falla no frena a las demás', async () => {
      const a = armar();
      await crear(a);
      await crear(a, { dia: 2 });
      a.falla['2027-03-02'] = new Error('sin base');
      // Jueves 7/1: a la de los martes le faltan el 23/2 y el 2/3; a la de los miércoles, el 24/2 y el 3/3.
      expect(await a.series.extenderPendientes(new Date('2027-01-07T10:00:00Z'))).toEqual({ revisadas: 2, creadas: 2, fallidas: 1 });
      // Lo que la primera llegó a crear antes de cortarse quedó anotado.
      expect(a.registros[0].datos.turnos.at(-1)).toEqual({ fecha: '2027-02-23', reservaId: 'res-2027-02-23' });
    });

    it('la que ya llegó a su fecha queda terminada sola', async () => {
      const a = armar();
      await crear(a, { hasta: '2027-01-05' });
      await a.series.extenderPendientes(new Date('2027-01-06T10:00:00Z'));
      expect(a.registros[0].estado).toBe('terminada');
      expect(a.reservas.map((r) => r.estado)).toEqual(['CONFIRMADA', 'CONFIRMADA']);
    });

    it('si la terminan mientras se extiende, lo recién creado se cancela', async () => {
      const a = armar();
      await crear(a);
      const original = a.motor.crear.getMockImplementation()!;
      a.motor.crear.mockImplementationOnce(async (...x) => {
        const r = await original(...x);
        a.registros[0].estado = 'terminada';
        return r;
      });
      expect(await a.series.extenderPendientes(MANANA)).toMatchObject({ creadas: 0 });
      expect(a.reservas[8].estado).toBe('CANCELADA');
    });
  });
});

describe('La guía del huésped en el sitio', () => {
  const TOKEN = 'a'.repeat(32);
  const ENTRADA = new Date('2027-01-10T17:00:00Z');
  function sitio(x: Fila = {}) {
    const a = armar();
    const r = { id: 'r1', businessId: BIZ, modulo: 'ALQUILERES', estado: 'CONFIRMADA', recursoId: CASA, inicio: ENTRADA, fin: new Date('2027-01-12T13:00:00Z'), pagado: new Prisma.Decimal(1000), precio: new Prisma.Decimal(1000), ...x };
    const motor = { porTokenOFalla: jest.fn(async (b: string, t: string) => { if (b !== BIZ || t !== TOKEN) throw new NotFoundException('Esa reserva no existe.'); return r; }) };
    const ctrl = new AlquileresPublicoController({ resolveBusinessId: async (s: string) => (s === 'casa' ? BIZ : OTRO) } as never, motor as never, a.svc, {} as never, {} as never);
    return { ...a, r, ctrl, motorPublico: motor };
  }

  it('sin guía cargada, o con la reserva sin confirmar, null', async () => {
    expect(await sitio().ctrl.guia('casa', TOKEN)).toEqual({ guia: null });
    for (const estado of ['PENDIENTE', 'RETENIDA', 'CANCELADA', 'VENCIDA', 'COMPLETADA']) {
      const { svc, ctrl } = sitio({ estado });
      await svc.crear(BIZ, YO, { tipo: 'guia', recursoId: CASA, datos: guia });
      expect(await ctrl.guia('casa', TOKEN)).toEqual({ guia: null });
    }
  });

  it('lejos de la fecha va sin la llave; cerca y pagada, completa', async () => {
    const { svc, r } = sitio();
    await svc.crear(BIZ, YO, { tipo: 'guia', recursoId: CASA, datos: guia });
    expect(await svc.guiaDelHuesped(BIZ, r as never, AHORA)).toEqual({ llegada: 'Portón', normas: '', contacto: '', recomendaciones: '', wifi: null, claveWifi: null, acceso: null, faltaPara: 'fecha' });
    expect(await svc.guiaDelHuesped(BIZ, r as never, ENTRADA)).toMatchObject({ claveWifi: 'secreta', acceso: '4821', faltaPara: null });
    expect(await svc.guiaDelHuesped(BIZ, { ...r, pagado: new Prisma.Decimal(500) } as never, ENTRADA)).toMatchObject({ claveWifi: null, acceso: null, faltaPara: 'pago' });
  });

  it('solo por el token, y del negocio del slug', async () => {
    const { ctrl, motorPublico } = sitio();
    await expect(ctrl.guia('casa', 'ABC123')).rejects.toThrow(NotFoundException);
    expect(motorPublico.porTokenOFalla).not.toHaveBeenCalled();
    await expect(ctrl.guia('otra', TOKEN)).rejects.toThrow(NotFoundException);
  });
});

describe('Quién puede qué', () => {
  const permiso = (metodo: keyof AlquileresPanelController) => Reflect.getMetadata(PERMISSION_KEY, AlquileresPanelController.prototype[metodo] as object);

  it('ver pide reservas.view; todo lo que escribe, reservas.manage', () => {
    expect(permiso('listarRegistros')).toBe('reservas.view');
    for (const m of ['crearRegistro', 'cambiarRegistro', 'borrarRegistro', 'crearSerie', 'terminarSerie'] as const) expect(permiso(m)).toBe('reservas.manage');
  });

  it('un precio acordado pide además reservas.config; el negocio sale del token', () => {
    const series = { crear: jest.fn() };
    const ctrl = new AlquileresPanelController({} as never, {} as never, series as never);
    const ctx = (roleName: string, permissions: string[]) => ({ type: 'member', businessId: BIZ, memberId: YO, roleName, permissions }) as never;
    const dto = { recursoId: CANCHA, precio: 100 } as never;
    expect(() => ctrl.crearSerie(ctx('empleado', ['reservas.manage']), dto)).toThrow(ForbiddenException);
    void ctrl.crearSerie(ctx('empleado', ['reservas.manage']), { recursoId: CANCHA } as never);
    void ctrl.crearSerie(ctx('empleado', ['reservas.manage', 'reservas.config']), dto);
    void ctrl.crearSerie(ctx('owner', []), dto);
    expect(series.crear).toHaveBeenCalledTimes(3);
    expect(series.crear).toHaveBeenCalledWith(BIZ, YO, dto);
    expect(() => ctrl.crearSerie({ type: 'customer', businessId: BIZ } as never, dto)).toThrow(ForbiddenException);
  });
});
