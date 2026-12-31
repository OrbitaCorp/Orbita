import { dia, NegocioPos, uuid } from './helpers/negocio-pos';
import { MailService } from '../src/mail/mail.service';
import { PosAvisosService } from '../src/pos/pos-avisos.service';
import { WeeklyReportsService } from '../src/weekly-reports/weekly-reports.service';

// Los correos del punto de venta contra la base: qué junta el de la mañana, a quién le llega cada parte, y el del cierre con
// diferencia. Los correos se miran y no salen, y se arma solo lo de este negocio.
const LARGO = 120_000;
const HORA = 3_600_000;

describe('Punto de venta: los avisos (e2e)', () => {
  const n = new NegocioPos();
  let manana: jest.SpyInstance;
  let cierre: jest.SpyInstance;
  let stock = '';
  const correo = (quien: string) => `${quien}@e2e-pos-${n.marca}.test`;
  const hace = (horas: number) => new Date(Date.now() - horas * HORA);
  /** A quién le llegó y qué partes. */
  const deHoy = async (ahora = new Date()) => {
    manana.mockClear();
    await n.app.get(PosAvisosService).deLaManana(n.businessId, ahora);
    return Object.fromEntries(manana.mock.calls.map(([para, d]) => [para.split('@')[0], d.partes.map((p: { aviso: string }) => p.aviso)]));
  };
  const parte = (quien: string, aviso: string) => manana.mock.calls.find(([para]) => para === correo(quien))![1].partes.find((p: { aviso: string }) => p.aviso === aviso);

  beforeAll(async () => {
    await n.crear();
    const mail = n.app.get(MailService);
    manana = jest.spyOn(mail, 'sendPosManana').mockResolvedValue(true);
    cierre = jest.spyOn(mail, 'sendPosCierreConDiferencia').mockResolvedValue(true);
    stock = await n.entrar('stock', ['pos.sell', 'pos.products']);
    await n.cargar('Lata', { precio: 1000, costo: 600, stock: 5, stockMin: 3 });
    await n.cargar('Yogur', { precio: 900, costo: 500, stock: 0, stockMin: 0 });
    await n.prisma.stockMovement.updateMany({ where: { businessId: n.businessId }, data: { createdAt: hace(48) } });
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
  }, LARGO);
  afterAll(async () => { manana?.mockRestore(); cierre?.mockRestore(); await n.borrar(); }, LARGO);

  it('sin nada nuevo no sale ningún correo', async () => {
    // El yogur está en su mínimo desde antes: ya no es novedad.
    expect(await deHoy()).toEqual({});
  }, LARGO);

  it('junta lo de hoy en un correo por persona, con lo que puede ver cada una', async () => {
    await n.ok('put', '/config', { anchoTicket: 80, modulos: ['fiado', 'venc', 'encargos', 'prov'] });
    await n.mandar([
      { tipo: 'venta', cajaId: n.caja, descuento: 0, fiado: 0, promos: [], renglones: [n.renglon('Lata', 2, 1000)], pagos: [{ metodo: 'CASH', monto: 2000 }] },
      { tipo: 'documento', clase: 'ENCARGO', cajaId: n.caja, nombre: 'Marta', telefono: null, entrega: new Date().toISOString(), renglones: [n.renglon('Lata', 1, 1000)] },
    ]);
    await n.ok('post', '/compras', { fecha: dia(0), pagada: false, proveedor: 'Lácteos', renglones: [{ varianteId: n.p.Yogur, cantidad: 10, costo: 300, vence: dia(3) }] });
    await n.prisma.posCaja.update({ where: { id: n.caja }, data: { abiertaEn: hace(20) } });
    await n.prisma.posCobro.create({ data: { id: uuid(), businessId: n.businessId, monto: 1500, estado: 'PAGADO', pagadoEn: hace(2), vence: hace(1) } });
    expect(await deHoy()).toEqual({
      owner: ['caja', 'cobros', 'encargos', 'vencimientos', 'reponer'],
      // La abrió el cajero: le llega aunque no vea los cierres.
      empleado: ['caja'],
      stock: ['encargos', 'vencimientos', 'reponer'],
    });
    expect(parte('owner', 'reponer').filas).toEqual([{ nombre: 'Lata', dato: 'quedan 3' }]);
    expect(parte('owner', 'vencimientos').filas).toMatchObject([{ nombre: 'Yogur', dato: expect.stringMatching(/en 3 días · quedan 10$/) }]);
    expect(parte('owner', 'encargos').filas).toMatchObject([{ nombre: 'Marta', dato: expect.stringContaining('falta cobrar $1.000') }]);
    expect(parte('owner', 'cobros').filas[0].nombre).toBe('$1.500 con QR');
    const [, datos] = manana.mock.calls.find(([para]) => para === correo('owner'))!;
    expect(datos.asunto).toBe('POS e2e: 1 caja sin cerrar, 1 cobro para revisar y algo más');
    expect(datos.partes[0].url).toBe(`https://e2e-pos-${n.marca}.orbita.site/panel/pos?vista=caja`);
  }, LARGO);

  it('los lunes suma el fiado y los proveedores', async () => {
    const lunes = new Date();
    while (new Date(lunes.getTime() - 3 * HORA).getUTCDay() !== 1) lunes.setTime(lunes.getTime() + 24 * HORA);
    const { owner, stock: deStock } = await deHoy(lunes);
    expect(owner).toContain('proveedores');
    expect(parte('owner', 'proveedores').titulo).toBe('Les debés $3.000 a tus proveedores');
    expect(deStock ?? []).not.toContain('proveedores');
  }, LARGO);

  it('cada quien apaga lo suyo, y el dueño lo de todos', async () => {
    const mios = await n.ok('get', '/mis-avisos', undefined, stock);
    expect(mios).toEqual([{ id: 'caja', prendido: true }, { id: 'encargos', prendido: true }, { id: 'vencimientos', prendido: true }, { id: 'reponer', prendido: true }]);
    await n.ok('put', '/mis-avisos', { apagados: ['reponer'] }, stock);
    expect((await deHoy())).toMatchObject({ stock: ['encargos', 'vencimientos'], owner: expect.arrayContaining(['reponer']) });
    await n.ok('put', '/config', { anchoTicket: 80, avisosApagados: ['encargos', 'semana'] });
    expect((await deHoy())).toMatchObject({ stock: ['vencimientos'], owner: expect.not.arrayContaining(['encargos']) });
    expect((await n.ok('get', '/mis-avisos', undefined, stock)).map((a: { id: string }) => a.id)).toEqual(['caja', 'vencimientos', 'reponer']);
    expect((await n.arranque()).config.avisosApagados).toEqual(['encargos', 'semana']);
    expect((await n.pedir('put', '/mis-avisos', { apagados: ['otra'] }, stock)).status).toBe(400);
    await n.ok('put', '/config', { anchoTicket: 80, avisosApagados: [] });
  }, LARGO);

  it('un cierre con diferencia avisa a quien ve los cierres y no lo hizo; uno que da bien, no', async () => {
    // Se vendieron 2000 en efectivo.
    await n.mandar([{ tipo: 'cerrar_caja', cajaId: n.caja, contado: 1200, nota: 'faltó' }]);
    expect(cierre.mock.calls.map(([para]) => para)).toEqual([correo('owner')]);
    expect(cierre.mock.calls[0][1]).toMatchObject({ falta: true, monto: '$800', esperado: '$2.000', contado: '$1.200', nota: 'faltó', caja: 'Caja principal' });
    cierre.mockClear();
    const otra = uuid();
    await n.mandar([{ tipo: 'abrir_caja', id: otra, montoInicial: 1000 }, { tipo: 'cerrar_caja', cajaId: otra, contado: 900, nota: null }]);
    expect(cierre).not.toHaveBeenCalled();
  }, LARGO);

  it('el reporte de la semana sale de sus ventas', async () => {
    const hoy = dia(0);
    const { data } = await n.app.get(WeeklyReportsService).generar(n.businessId, hoy);
    expect(data).toMatchObject({ ventas: { total: 2000, pedidos: 1 }, pos: { ganancia: 800, medios: [{ metodo: 'CASH', monto: 2000 }], cajasConDiferencia: [-800], masVendidos: [{ nombre: 'Lata', cantidad: 2 }], faltan: { cuantos: 1, primero: 'Lata' } } });
    expect(data.negocio.urlTienda).toBe(`https://e2e-pos-${n.marca}.orbita.site/panel/pos`);
  }, LARGO);
});
