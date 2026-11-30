import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AlquileresIngresosService } from '../../src/alquileres/alquileres-ingresos.service';
import { AlquileresPanelController } from '../../src/alquileres/alquileres-panel.controller';
import { PERMISSION_KEY } from '../../src/common/decorators/require-permission.decorator';

// Importar las ganancias de Airbnb, sin base: qué queda guardado después de
// cada importación, y qué se rechaza sin guardar nada.

const BIZ = 'biz-1';
const AHORA = new Date('2026-11-26T13:00:00.000Z');
const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';
const AJENA = '99999999-9999-4999-8999-999999999999';
const CANCHA = '33333333-3333-4333-8333-333333333333';

type Fila = Record<string, unknown>;

/** Lo mínimo de los `where` de Prisma que usa el service: igualdad, in, lt/lte/gt/gte. */
function coincide(fila: Fila, where: Fila | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    const x = fila[k];
    if (v === null || typeof v !== 'object' || v instanceof Date) return x === v;
    const c = v as Record<string, never>;
    if ('in' in c && !(c.in as unknown[]).includes(x)) return false;
    if ('lt' in c && !((x as never) < c.lt)) return false;
    if ('lte' in c && !((x as never) <= c.lte)) return false;
    if ('gt' in c && !((x as never) > c.gt)) return false;
    if ('gte' in c && !((x as never) >= c.gte)) return false;
    return true;
  });
}

function tabla(filas: Fila[]) {
  let n = 0;
  const de = (a: { where?: Fila } = {}) => filas.filter((f) => coincide(f, a.where));
  return {
    filas,
    findMany: jest.fn(async (a: { where?: Fila } = {}) => de(a)),
    create: jest.fn(async (a: { data: Fila }) => { const f = { id: `id-${++n}`, ...a.data }; filas.push(f); return f; }),
    createMany: jest.fn(async (a: { data: Fila[] }) => { for (const d of a.data) filas.push({ id: `id-${++n}`, ...d }); return { count: a.data.length }; }),
    updateMany: jest.fn(async (a: { where?: Fila; data: Fila }) => { const r = de(a); r.forEach((f) => Object.assign(f, a.data)); return { count: r.length }; }),
    deleteMany: jest.fn(async (a: { where?: Fila } = {}) => { const fuera = de(a); fuera.forEach((f) => filas.splice(filas.indexOf(f), 1)); return { count: fuera.length }; }),
    aggregate: jest.fn(async (a: { where?: Fila } = {}) => {
      const r = de(a);
      const max = (k: string) => r.reduce<unknown>((m, f) => (m === null || (f[k] as never) > (m as never) ? f[k] : m), null);
      return { _count: { _all: r.length }, _max: { importadoEn: max('importadoEn'), salida: max('salida') } };
    }),
    groupBy: jest.fn(async (a: { by: string[]; where?: Fila }) => {
      const grupos = new Map<string, Fila & { _count: { _all: number } }>();
      for (const f of de(a)) {
        const clave = JSON.stringify(a.by.map((k) => f[k]));
        const g = grupos.get(clave) ?? { ...Object.fromEntries(a.by.map((k) => [k, f[k]])), _count: { _all: 0 } };
        g._count._all++;
        grupos.set(clave, g);
      }
      return [...grupos.values()];
    }),
  };
}

const CABECERA = 'Date,Type,Confirmation Code,Start Date,Nights,Guest,Listing,Details,Reference,Currency,Amount,Paid Out,Host Fee,Cleaning Fee';
const fila = (codigo: string, inicio: string, noches: number | string, aviso: string, moneda: string, monto: number, huesped = 'Ana', tipo = 'Reservation', fecha = '') =>
  `${fecha},${tipo},${codigo},${inicio},${noches},${huesped},${aviso},,,${moneda},${monto},,0,0`;
const csv = (...filas: string[]) => [CABECERA, ...filas].join('\n');
/** Dos estadías en pesos de la Cabaña y una en dólares del Depto. */
const TRES = csv(
  fila('HM1', '12/20/2026', 7, 'Cabaña del Monte', 'ARS', 580000),
  fila('HM2', '11/29/2026', 3, 'Cabaña del Monte', 'ARS', 120000, 'Luis'),
  fila('HM3', '12/28/2026', 2, 'Depto Centro', 'USD', 300, 'Sofía'),
);
const UNIONES = [{ nombre: 'Cabaña del Monte', recursoId: P1 }, { nombre: 'Depto Centro', recursoId: P2 }];

function armar(o: { ingresos?: Fila[]; avisos?: Fila[] } = {}) {
  const t = { alquilerIngresoExterno: tabla(o.ingresos ?? []), alquilerAvisoExterno: tabla(o.avisos ?? []) };
  const prisma = { ...t, $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)) } as Record<string, unknown>;
  const recursos: Record<string, Fila> = {
    [P1]: { id: P1, businessId: BIZ, modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO' },
    [P2]: { id: P2, businessId: BIZ, modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO' },
    [CANCHA]: { id: CANCHA, businessId: BIZ, modulo: 'ALQUILERES', tipo: 'CANCHA' },
    [AJENA]: { id: AJENA, businessId: 'otro-negocio', modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO' },
  };
  const catalogo = {
    recurso: jest.fn(async (businessId: string, id: string) => {
      const r = recursos[id];
      if (!r || r.businessId !== businessId) throw new NotFoundException('Ese recurso no existe.');
      return r;
    }),
  };
  const audit = { registrar: jest.fn().mockResolvedValue(undefined) };
  const svc = new AlquileresIngresosService(prisma as never, catalogo as never, audit as never);
  return { svc, t, audit, recursos };
}

describe('AlquileresIngresosService · vista previa', () => {
  it('cuenta estadías, rango y totales por moneda, y no guarda nada', async () => {
    const { svc, t } = armar();
    const v = await svc.vistaPrevia(BIZ, TRES);
    expect(v).toMatchObject({ estadias: 3, desde: '2026-11-29', hasta: '2026-12-30', descartadas: [], otrasFilas: 0, ajustes: 0 });
    expect(v.totales).toEqual([{ moneda: 'ARS', neto: 700000, estadias: 2 }, { moneda: 'USD', neto: 300, estadias: 1 }]);
    expect(t.alquilerIngresoExterno.filas).toEqual([]);
    expect(t.alquilerAvisoExterno.filas).toEqual([]);
  });

  it('trae cada aviso con la propiedad que ya tiene unida; una unión a una propiedad que ya no está no cuenta', async () => {
    const { svc, recursos } = armar({ avisos: [
      { id: 'a1', businessId: BIZ, canal: 'airbnb', nombreExterno: 'Cabaña del Monte', recursoId: P1 },
      { id: 'a2', businessId: BIZ, canal: 'airbnb', nombreExterno: 'Depto Centro', recursoId: P2 },
      { id: 'a3', businessId: 'otro-negocio', canal: 'airbnb', nombreExterno: 'Depto Centro', recursoId: AJENA },
    ] });
    delete recursos[P2]; // la borraron
    expect((await svc.vistaPrevia(BIZ, TRES)).avisos).toEqual([
      { nombre: 'Cabaña del Monte', estadias: 2, recursoId: P1 },
      { nombre: 'Depto Centro', estadias: 1, recursoId: null },
    ]);
  });

  it('un archivo que no se entiende es un 400 con el motivo del lector', async () => {
    const { svc } = armar();
    await expect(svc.vistaPrevia(BIZ, 'hola')).rejects.toThrow(BadRequestException);
    await expect(svc.vistaPrevia(BIZ, 'hola')).rejects.toThrow(/No parece el archivo de ganancias de Airbnb/);
  });
});

describe('AlquileresIngresosService · importar', () => {
  it('guarda una fila por estadía, con su propiedad, y la unión de cada aviso', async () => {
    const { svc, t, audit } = armar();
    expect(await svc.importar(BIZ, 'm-1', { texto: TRES, avisos: UNIONES }, AHORA)).toEqual({ creadas: 3, actualizadas: 0, sinImportar: 0 });
    expect(t.alquilerIngresoExterno.filas).toHaveLength(3);
    expect(t.alquilerIngresoExterno.filas.find((f) => f.codigoExterno === 'HM1')).toMatchObject({
      businessId: BIZ, recursoId: P1, canal: 'airbnb', entrada: '2026-12-20', salida: '2026-12-27', noches: 7, huesped: 'Ana', montoNeto: 580000, moneda: 'ARS', importadoEn: AHORA,
    });
    expect(t.alquilerIngresoExterno.filas.find((f) => f.codigoExterno === 'HM3')).toMatchObject({ recursoId: P2, moneda: 'USD', aviso: 'Depto Centro' });
    // Cada fila guarda sus movimientos: es lo que deja juntar después otro archivo sin duplicar ni pisar.
    expect(t.alquilerIngresoExterno.filas.find((f) => f.codigoExterno === 'HM1')?.movimientos).toEqual([expect.objectContaining({ neto: 580000, clave: expect.any(String) })]);
    expect(t.alquilerAvisoExterno.filas.map((a) => [a.businessId, a.canal, a.nombreExterno, a.recursoId])).toEqual([
      [BIZ, 'airbnb', 'Cabaña del Monte', P1], [BIZ, 'airbnb', 'Depto Centro', P2],
    ]);
    // Queda en el registro, sin nombres de huéspedes ni el texto del archivo.
    expect(audit.registrar).toHaveBeenCalledTimes(1);
    const registrado = JSON.stringify(audit.registrar.mock.calls[0][0]);
    expect(registrado).toContain('alquiler_ingresos');
    expect(registrado).not.toContain('Ana');
  });

  it('importar el mismo archivo otra vez no duplica ni cambia los montos', async () => {
    const { svc, t } = armar();
    await svc.importar(BIZ, 'm-1', { texto: TRES, avisos: UNIONES }, AHORA);
    expect(await svc.importar(BIZ, 'm-1', { texto: TRES, avisos: UNIONES }, AHORA)).toEqual({ creadas: 0, actualizadas: 3, sinImportar: 0 });
    expect(t.alquilerIngresoExterno.filas).toHaveLength(3);
    expect(t.alquilerAvisoExterno.filas).toHaveLength(2);
    expect(t.alquilerIngresoExterno.filas.find((f) => f.codigoExterno === 'HM1')?.montoNeto).toBe(580000);
  });

  // El archivo es un historial de movimientos y Airbnb lo da por período: una estadía puede estar repartida en dos.
  const del2026 = csv(fila('HM1', '12/20/2026', 7, 'Cabaña del Monte', 'ARS', 580000, 'Ana', 'Reservation', '12/21/2026'));
  const del2027 = csv(
    fila('HM1', '12/20/2026', 7, 'Cabaña del Monte', 'ARS', -50000, 'Ana', 'Resolution Adjustment', '01/05/2027'),
    fila('HM4', '01/10/2027', 2, 'Cabaña del Monte', 'ARS', 90000, 'Luis', 'Reservation', '01/11/2027'),
  );
  const netoDe = (t: ReturnType<typeof armar>['t'], codigo: string) => t.alquilerIngresoExterno.filas.find((f) => f.codigoExterno === codigo)?.montoNeto;

  it('un archivo de otro período con otro movimiento de la misma estadía se suma: no pisa lo que ya estaba', async () => {
    const { svc, t } = armar();
    await svc.importar(BIZ, 'm-1', { texto: del2026, avisos: [UNIONES[0]] }, AHORA);
    expect(await svc.importar(BIZ, 'm-1', { texto: del2027, avisos: [UNIONES[0]] }, AHORA)).toEqual({ creadas: 1, actualizadas: 1, sinImportar: 0 });
    expect(netoDe(t, 'HM1')).toBe(530000);
    expect(t.alquilerIngresoExterno.filas).toHaveLength(2);
    // Volver a importar cualquiera de los dos no cambia nada.
    await svc.importar(BIZ, 'm-1', { texto: del2026, avisos: [UNIONES[0]] }, AHORA);
    await svc.importar(BIZ, 'm-1', { texto: del2027, avisos: [UNIONES[0]] }, AHORA);
    expect(netoDe(t, 'HM1')).toBe(530000);
    expect(t.alquilerIngresoExterno.filas).toHaveLength(2);
  });

  it('da lo mismo en qué orden se importen los archivos', async () => {
    const { svc, t } = armar();
    await svc.importar(BIZ, 'm-1', { texto: del2027, avisos: [UNIONES[0]] }, AHORA);
    await svc.importar(BIZ, 'm-1', { texto: del2026, avisos: [UNIONES[0]] }, AHORA);
    expect(netoDe(t, 'HM1')).toBe(530000);
  });

  it('un ajuste suelto (sin los datos de la estadía) se suma a la que ya estaba importada; si no estaba, no se guarda nada suyo', async () => {
    const { svc, t } = armar();
    await svc.importar(BIZ, 'm-1', { texto: del2026, avisos: [UNIONES[0]] }, AHORA);
    const sueltos = csv(fila('HM1', '', '', '', 'ARS', -30000, '', 'Resolution Adjustment', '02/01/2027'), fila('HM-QUE-NO-ESTA', '', '', '', 'ARS', -999, '', 'Resolution Adjustment', '02/01/2027'));
    expect(await svc.vistaPrevia(BIZ, sueltos)).toMatchObject({ estadias: 0, ajustes: 1, otrasFilas: 1 });
    expect(await svc.importar(BIZ, 'm-1', { texto: sueltos, avisos: [] }, AHORA)).toEqual({ creadas: 0, actualizadas: 1, sinImportar: 0 });
    expect(netoDe(t, 'HM1')).toBe(550000);
    expect(t.alquilerIngresoExterno.filas.map((f) => f.codigoExterno)).toEqual(['HM1']);
    // La estadía sigue con su propiedad, sus fechas y su huésped.
    expect(t.alquilerIngresoExterno.filas[0]).toMatchObject({ recursoId: P1, entrada: '2026-12-20', salida: '2026-12-27', huesped: 'Ana', aviso: 'Cabaña del Monte' });
    await svc.importar(BIZ, 'm-1', { texto: sueltos, avisos: [] }, AHORA);
    expect(netoDe(t, 'HM1')).toBe(550000);
  });

  it('cambiar la unión de un aviso mueve también sus estadías de archivos anteriores', async () => {
    const { svc, t } = armar();
    await svc.importar(BIZ, 'm-1', { texto: del2026, avisos: [UNIONES[0]] }, AHORA);
    const otroArchivo = csv(fila('HM4', '01/20/2027', 2, 'Cabaña del Monte', 'ARS', 90000, 'Luis', 'Reservation', '01/21/2027'));
    await svc.importar(BIZ, 'm-1', { texto: otroArchivo, avisos: [{ nombre: 'Cabaña del Monte', recursoId: P2 }] }, AHORA);
    expect(t.alquilerIngresoExterno.filas.map((f) => [f.codigoExterno, f.recursoId])).toEqual(expect.arrayContaining([['HM1', P2], ['HM4', P2]]));
  });

  it('un aviso marcado "no importar" deja sus estadías afuera y se cuenta', async () => {
    const { svc, t } = armar();
    const r = await svc.importar(BIZ, 'm-1', { texto: TRES, avisos: [UNIONES[0], { nombre: 'Depto Centro', recursoId: null }] }, AHORA);
    expect(r).toEqual({ creadas: 2, actualizadas: 0, sinImportar: 1 });
    expect(t.alquilerIngresoExterno.filas.map((f) => f.codigoExterno).sort()).toEqual(['HM1', 'HM2']);
    expect(t.alquilerAvisoExterno.filas.map((a) => a.nombreExterno)).toEqual(['Cabaña del Monte']);
  });

  it('un aviso del archivo que no viene en la lista es un 400: hay que decidir cada uno', async () => {
    const { svc, t } = armar();
    await expect(svc.importar(BIZ, 'm-1', { texto: TRES, avisos: [UNIONES[0]] }, AHORA)).rejects.toThrow('Falta decir a qué propiedad corresponde "Depto Centro".');
    expect(t.alquilerIngresoExterno.filas).toEqual([]);
  });

  it('una propiedad de otro negocio, o que no es un alojamiento, es un rechazo y no se guarda nada', async () => {
    const ajena = armar();
    await expect(ajena.svc.importar(BIZ, 'm-1', { texto: TRES, avisos: [UNIONES[0], { nombre: 'Depto Centro', recursoId: AJENA }] }, AHORA)).rejects.toThrow(NotFoundException);
    expect(ajena.t.alquilerIngresoExterno.filas).toEqual([]);
    expect(ajena.t.alquilerAvisoExterno.filas).toEqual([]);
    const cancha = armar();
    await expect(cancha.svc.importar(BIZ, 'm-1', { texto: TRES, avisos: [UNIONES[0], { nombre: 'Depto Centro', recursoId: CANCHA }] }, AHORA)).rejects.toThrow('Las ganancias de Airbnb se unen a un alojamiento.');
    expect(cancha.t.alquilerIngresoExterno.filas).toEqual([]);
    expect(cancha.t.alquilerAvisoExterno.filas).toEqual([]);
  });

  it('cambiar la unión de un aviso al reimportar mueve sus estadías a la otra propiedad', async () => {
    const { svc, t } = armar();
    await svc.importar(BIZ, 'm-1', { texto: TRES, avisos: UNIONES }, AHORA);
    await svc.importar(BIZ, 'm-1', { texto: TRES, avisos: [{ nombre: 'Cabaña del Monte', recursoId: P2 }, UNIONES[1]] }, AHORA);
    expect(t.alquilerIngresoExterno.filas.find((f) => f.codigoExterno === 'HM1')?.recursoId).toBe(P2);
    expect(t.alquilerAvisoExterno.filas.find((a) => a.nombreExterno === 'Cabaña del Monte')?.recursoId).toBe(P2);
    expect(t.alquilerAvisoExterno.filas).toHaveLength(2);
  });

  it('un archivo que no se entiende no guarda nada', async () => {
    const { svc, t } = armar();
    await expect(svc.importar(BIZ, 'm-1', { texto: 'Date,Type\n1,2', avisos: [] }, AHORA)).rejects.toThrow(BadRequestException);
    expect(t.alquilerIngresoExterno.filas).toEqual([]);
  });
});

describe('AlquileresIngresosService · listar y borrar', () => {
  const guardada = (codigo: string, entrada: string, salida: string, over: Fila = {}): Fila => ({
    id: codigo, businessId: BIZ, recursoId: P1, canal: 'airbnb', codigoExterno: codigo, entrada, salida, noches: 2, huesped: null,
    montoBruto: { toString: () => '110.5' }, comision: { toString: () => '10.5' }, limpieza: { toString: () => '0' }, montoNeto: { toString: () => '100' }, moneda: 'ARS',
    importadoEn: new Date('2026-11-20T10:00:00.000Z'), aviso: 'Cabaña del Monte', ...over,
  });

  it('listar devuelve las que tocan el rango, con los montos como números, y el resumen de todo', async () => {
    const { svc } = armar({ ingresos: [
      guardada('SALE-EL-1', '2026-11-28', '2026-12-01'),
      guardada('SALE-EL-2', '2026-11-28', '2026-12-02'),
      guardada('ENTRA-EL-31', '2026-12-31', '2027-01-03', { importadoEn: new Date('2026-11-25T10:00:00.000Z') }),
      guardada('ENERO', '2027-01-01', '2027-01-04'),
      guardada('DE-OTRO', '2026-12-10', '2026-12-12', { businessId: 'otro-negocio' }),
    ] });
    const r = await svc.listar(BIZ, '2026-12-01', '2026-12-31');
    expect(r.filas.map((f) => f.codigo)).toEqual(['SALE-EL-2', 'ENTRA-EL-31']);
    expect(r.filas[0]).toEqual({
      id: 'SALE-EL-2', recursoId: P1, canal: 'airbnb', codigo: 'SALE-EL-2', entrada: '2026-11-28', salida: '2026-12-02', noches: 2, huesped: null,
      montoBruto: 110.5, comision: 10.5, limpieza: 0, montoNeto: 100, moneda: 'ARS',
    });
    expect(r.resumen).toEqual({ estadias: 4, ultimaImportacion: '2026-11-25T10:00:00.000Z', hasta: '2027-01-04', avisos: [{ nombre: 'Cabaña del Monte', recursoId: P1, estadias: 4 }] });
  });

  it('el resumen dice de qué avisos es lo importado, con su propiedad y cuántas estadías, por nombre', async () => {
    const { svc } = armar({ ingresos: [
      guardada('A', '2026-12-01', '2026-12-03', { aviso: 'Depto Centro', recursoId: P2 }),
      guardada('B', '2026-12-05', '2026-12-07'),
      guardada('C', '2026-12-08', '2026-12-09'),
      guardada('DE-OTRO', '2026-12-10', '2026-12-12', { businessId: 'otro-negocio', aviso: 'Ajeno' }),
    ] });
    expect((await svc.listar(BIZ, '2026-12-01', '2026-12-31')).resumen.avisos).toEqual([
      { nombre: 'Cabaña del Monte', recursoId: P1, estadias: 2 },
      { nombre: 'Depto Centro', recursoId: P2, estadias: 1 },
    ]);
  });

  it('sin nada importado, el resumen lo dice', async () => {
    expect((await armar().svc.listar(BIZ, '2026-12-01', '2026-12-31')).resumen).toEqual({ estadias: 0, ultimaImportacion: null, hasta: null, avisos: [] });
  });

  it('un rango que no son dos fechas en orden es un 400', async () => {
    const { svc } = armar();
    await expect(svc.listar(BIZ, 'ayer', '2026-12-31')).rejects.toThrow(BadRequestException);
    await expect(svc.listar(BIZ, '2026-12-31', '2026-12-01')).rejects.toThrow(BadRequestException);
  });

  it('borrar todo quita las estadías del canal y conserva las uniones; nada de otro negocio se toca', async () => {
    const { svc, t, audit } = armar({
      ingresos: [guardada('A', '2026-12-01', '2026-12-03'), guardada('B', '2026-12-05', '2026-12-07'), guardada('DE-OTRO', '2026-12-10', '2026-12-12', { businessId: 'otro-negocio' })],
      avisos: [{ id: 'a1', businessId: BIZ, canal: 'airbnb', nombreExterno: 'Cabaña del Monte', recursoId: P1 }],
    });
    expect(await svc.borrarTodo(BIZ, 'm-1', 'airbnb')).toEqual({ ok: true, borradas: 2 });
    expect(t.alquilerIngresoExterno.filas.map((f) => f.codigoExterno)).toEqual(['DE-OTRO']);
    expect(t.alquilerAvisoExterno.filas).toHaveLength(1);
    expect(audit.registrar).toHaveBeenCalledWith(expect.objectContaining({ businessId: BIZ, memberId: 'm-1', entityType: 'alquiler_ingresos', action: 'DELETE' }));
  });
});

describe('AlquileresIngresosService · borrar lo de un aviso', () => {
  const guardada = (codigo: string, aviso: string, over: Fila = {}): Fila => ({ id: codigo, businessId: BIZ, recursoId: P1, canal: 'airbnb', codigoExterno: codigo, aviso, ...over });
  const union = (nombreExterno: string, over: Fila = {}): Fila => ({ id: `u-${nombreExterno}`, businessId: BIZ, canal: 'airbnb', nombreExterno, recursoId: P1, ...over });

  it('quita las estadías de ese aviso y olvida su unión; lo de otro aviso y lo de otro negocio no se tocan', async () => {
    const { svc, t, audit } = armar({
      ingresos: [guardada('A', 'Cabaña del Monte'), guardada('B', 'Cabaña del Monte'), guardada('C', 'Depto Centro', { recursoId: P2 }), guardada('DE-OTRO', 'Cabaña del Monte', { businessId: 'otro-negocio' })],
      avisos: [union('Cabaña del Monte'), union('Depto Centro', { recursoId: P2 }), union('Cabaña del Monte', { id: 'u-otro', businessId: 'otro-negocio' })],
    });
    expect(await svc.borrarAviso(BIZ, 'm-1', 'airbnb', 'Cabaña del Monte')).toEqual({ ok: true, borradas: 2 });
    expect(t.alquilerIngresoExterno.filas.map((f) => f.codigoExterno)).toEqual(['C', 'DE-OTRO']);
    expect(t.alquilerAvisoExterno.filas.map((f) => f.id)).toEqual(['u-Depto Centro', 'u-otro']);
    expect(audit.registrar).toHaveBeenCalledWith(expect.objectContaining({ businessId: BIZ, memberId: 'm-1', entityType: 'alquiler_ingresos', action: 'DELETE' }));
    // El nombre del aviso no se escribe en el registro: alcanza con cuántas eran.
    expect(JSON.stringify(audit.registrar.mock.calls)).not.toContain('Cabaña del Monte');
  });

  it('un aviso del que no hay nada importado es un 404, y no se borra nada', async () => {
    const { svc, t } = armar({ ingresos: [guardada('A', 'Cabaña del Monte')], avisos: [union('Cabaña del Monte')] });
    await expect(svc.borrarAviso(BIZ, 'm-1', 'airbnb', 'Otro aviso')).rejects.toThrow(NotFoundException);
    expect(t.alquilerIngresoExterno.filas).toHaveLength(1);
    expect(t.alquilerAvisoExterno.filas).toHaveLength(1);
  });
});

describe('Ganancias de Airbnb · quién puede qué en el panel', () => {
  const permiso = (metodo: keyof AlquileresPanelController) => Reflect.getMetadata(PERMISSION_KEY, AlquileresPanelController.prototype[metodo] as object);

  it('ver pide reservas.view; vista previa, importar y borrar, reservas.config', () => {
    expect(permiso('ingresos')).toBe('reservas.view');
    expect(permiso('vistaPrevia')).toBe('reservas.config');
    expect(permiso('importar')).toBe('reservas.config');
    expect(permiso('borrar')).toBe('reservas.config');
    expect(permiso('borrarAviso')).toBe('reservas.config');
  });
});
