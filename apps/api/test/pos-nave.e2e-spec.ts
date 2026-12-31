import { NegocioPos, uuid } from './helpers/negocio-pos';
import { NaveSimulado } from './helpers/nave-simulado';

// El importe mandado a un Nave Point, contra Postgres y el simulador (test/helpers/nave-simulado.ts).
const LARGO = 90_000;
const PUNTO = '11111111-1111-4111-8111-111111111111';
const OTRO_PUNTO = '22222222-2222-4222-8222-222222222222';

describe('Punto de venta: cobrar con Nave Point (e2e)', () => {
  const n = new NegocioPos();
  const nv = new NaveSimulado();
  const antes = process.env.NAVE_API_URL;
  const pedir = (metodo: 'get' | 'post' | 'put', ruta: string, cuerpo?: object, token = n.cajero) => n.pedir(metodo, ruta, cuerpo, token);
  const ver = async (id: string) => (await pedir('get', `/cobros/${id}`)).body;
  const sueltos = async () => (await pedir('get', '/cobros/sueltos')).body.map((x: { id: string }) => x.id);
  const cobro = (monto: number, mas: object = {}) => ({ id: uuid(), monto, medio: 'DEBIT_CARD', proveedor: 'NAVE', ...mas });
  const cobrar = async (monto: number, mas: object = {}) => {
    const cuerpo = cobro(monto, mas);
    const r = await pedir('post', '/cobros', cuerpo);
    expect(r).toMatchObject({ status: 200, body: { id: cuerpo.id, estado: 'PENDIENTE', proveedor: 'NAVE', imagen: null, dudoso: false } });
    return { id: cuerpo.id, orden: nv.deCobro(cuerpo.id)[0].id };
  };
  const vender = async (monto: number, cobros: string[], metodo = 'DEBIT_CARD') =>
    (await n.mandar([{ tipo: 'venta', id: uuid(), cajaId: n.caja, renglones: [{ varianteId: null, nombre: 'Varios', cantidad: 1, precio: monto }], pagos: [{ metodo, monto }], cobros }]))[0];
  const vencer = (id: string) => n.prisma.posCobro.update({ where: { id, businessId: n.businessId }, data: { vence: new Date(Date.now() - 1000) } });
  const enBase = (id: string) => n.prisma.posCobro.findUniqueOrThrow({ where: { id, businessId: n.businessId } });
  // Como lo manda Nave: de afuera y sin sesión.
  const avisar = (cuerpo: object) => n.http().post('/api/v1/pos/cobros/avisos/nave').send(cuerpo);
  const devolver = (id: string) => pedir('post', `/cobros/${id}/devolver`, {}, n.owner);

  beforeAll(async () => {
    process.env.NAVE_API_URL = await nv.prender();
    await n.crear();
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
  }, LARGO);
  afterAll(async () => {
    if (antes === undefined) delete process.env.NAVE_API_URL; else process.env.NAVE_API_URL = antes;
    await nv.apagar();
    await n.borrar();
  }, LARGO);

  it('cada caja tiene su punto de venta, y lo elige quien administra', async () => {
    expect((await pedir('get', '/nave')).status).toBe(403);
    expect((await pedir('get', '/nave', undefined, n.owner)).body).toEqual({ disponible: true, puntos: {} });
    expect((await n.arranque()).posnets).toEqual([]);
    expect((await pedir('post', '/cobros', cobro(100))).body.message).toContain('no tiene un Nave Point');
    expect((await pedir('put', '/nave/punto', { punto: 'abc' }, n.owner)).status).toBe(400);
    expect((await pedir('put', '/nave/punto', {}, n.owner)).status).toBe(400);
    expect((await pedir('put', '/nave/punto', { punto: PUNTO })).status).toBe(403);
    await pedir('put', '/nave/punto', { punto: PUNTO }, n.owner);
    expect((await pedir('put', '/nave/punto', { puesto: 'Barra', punto: OTRO_PUNTO }, n.owner)).body.puntos).toEqual({ '': PUNTO, Barra: OTRO_PUNTO });
    expect((await n.arranque(n.cajero)).posnets).toEqual(['NAVE']);
    // Uno que Nave no conoce: se ve al cobrar, y no queda nada esperando.
    await pedir('put', '/nave/punto', { puesto: 'Barra', punto: uuid() }, n.owner);
    const malo = cobro(100, { puesto: 'Barra' });
    expect((await pedir('post', '/cobros', malo)).body.message).toContain('ID del punto de venta');
    expect((await enBase(malo.id)).estado).toBe('CANCELADO');
    await pedir('put', '/nave/punto', { puesto: 'Barra', punto: null }, n.owner);
  }, LARGO);

  it('si Nave no acepta la credencial de Órbita, no le pide al comercio que la arregle', async () => {
    nv.permisos.clear();
    nv.credencialMala = true;
    const r = await pedir('post', '/cobros', cobro(100));
    nv.credencialMala = false;
    expect(r).toMatchObject({ status: 422, body: { message: expect.stringContaining('Cobrá de otra forma') } });
  }, LARGO);

  it('manda el importe y anota la tarjeta que se usó', async () => {
    const a = await cobrar(1500.5);
    expect(nv.intenciones.get(a.orden)).toMatchObject({ monto: '1500.50', segundos: 300, punto: PUNTO });
    expect(await ver(a.id)).toMatchObject({ estado: 'PENDIENTE', enPosnet: false });
    nv.tomar(a.orden);
    expect(await ver(a.id)).toMatchObject({ estado: 'PENDIENTE', enPosnet: true });
    await nv.aprobar(a.orden, 'credito');
    expect(await ver(a.id)).toMatchObject({ estado: 'PAGADO', medio: 'CREDIT_CARD' });
    const v = await vender(1500.5, [a.id], 'CREDIT_CARD');
    expect(v).toMatchObject({ estado: 'ok', avisos: [] });
    expect((await n.ok('get', `/ventas?buscar=${v.numero}`)).ventas[0].cobros).toEqual([{ id: a.id, proveedor: 'NAVE', monto: 1500.5, medio: 'CREDIT_CARD', devuelto: false }]);
    const b = await cobrar(100);
    await nv.aprobar(b.orden, 'qr');
    expect(await ver(b.id)).toMatchObject({ estado: 'PAGADO', medio: 'QR' });
    // Un permiso dura un día: no se saca uno por cobro.
    expect(nv.permisos.size).toBeLessThanOrEqual(5);
    nv.permisos.clear();
    const c = await cobrar(100);
    expect(nv.permisos.size).toBe(1);
    expect((await pedir('post', `/cobros/${c.id}/cancelar`)).body.estado).toBe('CANCELADO');
  }, LARGO);

  it('si se pierde la respuesta al pedirlo no lo manda dos veces: lo cierra el aviso de Nave', async () => {
    const cuerpo = cobro(200);
    nv.perderRespuesta = '/smart_pos';
    expect((await pedir('post', '/cobros', cuerpo)).body).toMatchObject({ estado: 'PENDIENTE', dudoso: true });
    expect((await pedir('post', '/cobros', cuerpo)).body).toMatchObject({ estado: 'PENDIENTE', dudoso: true });
    expect(nv.deCobro(cuerpo.id)).toHaveLength(1);
    const { id: orden } = nv.deCobro(cuerpo.id)[0];
    // Una tarjeta rechazada no lo termina: pueden probar con otra.
    await nv.rechazar(orden);
    const rechazo = nv.intenciones.get(orden)!.pagos[0].id;
    expect((await avisar({ payment_id: rechazo, external_payment_id: cuerpo.id })).status).toBe(200);
    expect(await ver(cuerpo.id)).toMatchObject({ estado: 'PENDIENTE', dudoso: true });
    await nv.aprobar(orden);
    const pago = nv.intenciones.get(orden)!.pagos[1].id;
    // Si Nave no contesta cuando se le pregunta, que avise de nuevo.
    nv.proximoError = { status: 503, en: pago };
    expect((await avisar({ payment_id: pago, external_payment_id: cuerpo.id })).status).toBe(503);
    expect((await avisar({ payment_id: pago, external_payment_id: cuerpo.id })).status).toBe(200);
    expect(await ver(cuerpo.id)).toMatchObject({ estado: 'PAGADO', medio: 'DEBIT_CARD', dudoso: false });
    // Con solo el pago también se devuelve.
    expect(await sueltos()).toContain(cuerpo.id);
    expect((await devolver(cuerpo.id)).body.estado).toBe('DEVUELTO');
    expect(nv.pagos.get(pago)!.estado).toBe('CANCELLED');
    // Lo dieron de baja en el aparato.
    const otro = cobro(210);
    nv.perderRespuesta = '/smart_pos';
    await pedir('post', '/cobros', otro);
    const { id: suya } = nv.deCobro(otro.id)[0];
    await nv.baja(suya);
    await avisar({ payment_request_id: suya, status: 'DISABLED', external_payment_id: otro.id });
    expect((await ver(otro.id)).estado).toBe('CANCELADO');
  }, LARGO);

  it('si es seguro que no llegó, se puede pedir de nuevo; y el mismo pedido dos veces a la vez es uno', async () => {
    nv.permisos.clear();
    nv.proximoError = { status: 429, en: '/smart_pos' };
    const lleno = cobro(220);
    expect(await pedir('post', '/cobros', lleno)).toMatchObject({ status: 422, body: { message: expect.stringContaining('no está contestando') } });
    expect((await enBase(lleno.id)).estado).toBe('CANCELADO');
    const doble = cobro(220);
    nv.demora = 150;
    const rs = await Promise.all([pedir('post', '/cobros', doble), pedir('post', '/cobros', doble)]);
    nv.demora = 0;
    expect(rs.map((r) => [r.status, r.body.estado, r.body.dudoso])).toEqual([[200, 'PENDIENTE', false], [200, 'PENDIENTE', false]]);
    expect(nv.deCobro(doble.id)).toHaveLength(1);
    await pedir('post', `/cobros/${doble.id}/cancelar`);
  }, LARGO);

  it('el aviso no se cree: se le pregunta a Nave, y tiene que ser de ese cobro', async () => {
    const mio = cobro(230);
    nv.perderRespuesta = '/smart_pos';
    await pedir('post', '/cobros', mio);
    const ajeno = await cobrar(5);
    await nv.aprobar(ajeno.orden);
    const pago = nv.intenciones.get(ajeno.orden)!.pagos[0].id;
    for (const aviso of [
      { external_payment_id: mio.id, payment_id: pago }, // el pago de otro cobro
      { external_payment_id: mio.id, payment_request_id: ajeno.orden },
      { external_payment_id: mio.id, payment_id: uuid() }, // no existe
      { external_payment_id: mio.id, status: 'APPROVED' },
      { external_payment_id: uuid(), payment_id: pago },
      { external_payment_id: 'pedido-1' }, {},
    ]) expect({ aviso, ...(await avisar(aviso)).body }).toEqual({ aviso, ok: true });
    expect((await ver(mio.id)).estado).toBe('PENDIENTE');
    // El de uno que se conoce lo cierra sin que la caja pregunte.
    const b = await cobrar(240);
    await nv.aprobar(b.orden);
    await avisar({ external_payment_id: b.id, payment_id: nv.intenciones.get(b.orden)!.pagos[0].id });
    expect((await enBase(b.id)).estado).toBe('PAGADO');
  }, LARGO);

  it('rechazada dice por qué y la saca del aparato; lo que se está pagando no se cancela', async () => {
    const a = await cobrar(300);
    await nv.rechazar(a.orden);
    expect(await ver(a.id)).toMatchObject({ estado: 'CANCELADO', motivo: 'No hay fondos suficientes.' });
    expect(nv.intenciones.get(a.orden)!.estado).toBe('DISABLED');
    // La rechazaron y ya están probando con otra: no se corta, y vale lo que pase después.
    const b = await cobrar(300);
    await nv.rechazar(b.orden);
    nv.tomar(b.orden);
    expect((await pedir('post', `/cobros/${b.id}/cancelar`)).body).toMatchObject({ estado: 'PENDIENTE', enPosnet: true });
    await nv.aprobar(b.orden);
    expect((await pedir('post', `/cobros/${b.id}/cancelar`)).body.estado).toBe('PAGADO');
    expect(await sueltos()).toContain(b.id);
    const c = await cobrar(300);
    expect((await pedir('post', `/cobros/${c.id}/cancelar`)).body).toMatchObject({ estado: 'CANCELADO', motivo: 'Se canceló y no se cobró.' });
    expect(nv.intenciones.get(c.orden)!.estado).toBe('DISABLED');
    // Venció en Nave, y venció sin que Nave lo cerrara: tampoco queda para pagar.
    const d = await cobrar(300);
    nv.intenciones.get(d.orden)!.estado = 'EXPIRED';
    expect((await ver(d.id)).estado).toBe('VENCIDO');
    const e = await cobrar(300);
    await vencer(e.id);
    expect((await ver(e.id)).estado).toBe('VENCIDO');
    expect(nv.intenciones.get(e.orden)!.estado).toBe('DISABLED');
  }, LARGO);

  it('devuelve desde la caja, sin el aparato, y solo una venta anulada', async () => {
    const a = await cobrar(1000);
    await nv.aprobar(a.orden);
    await ver(a.id);
    const v = await vender(1000, [a.id]);
    expect((await devolver(a.id)).body.message).toContain('primero anulá la venta');
    await n.ok('post', `/ventas/${v.id}/anular`, {});
    expect((await pedir('post', `/cobros/${a.id}/devolver`)).status).toBe(403);
    nv.sinDevoluciones = true;
    expect(await devolver(a.id)).toMatchObject({ status: 422, body: { message: expect.stringContaining('no tiene habilitadas las devoluciones') } });
    nv.sinDevoluciones = false;
    // Se pierde la respuesta: ya está devuelto, y pedirlo de nuevo solo lo anota.
    nv.perderRespuesta = '/refunds';
    expect((await devolver(a.id)).status).toBe(503);
    expect((await devolver(a.id)).body).toMatchObject({ estado: 'DEVUELTO', devolviendo: false });
    expect(nv.pedidos.filter((x) => x.endsWith('/refunds'))).toHaveLength(3); // el del aviso, el que no dejó y este
    // Queda en proceso: no se anota hasta que Nave lo confirma.
    const b = await cobrar(500);
    await nv.aprobar(b.orden);
    await ver(b.id);
    nv.devolucionLenta = true;
    expect((await devolver(b.id)).body).toMatchObject({ estado: 'PAGADO', devolviendo: false, motivo: expect.stringContaining('todavía no la confirmó') });
    nv.devolucionLenta = false;
    await devolver(b.id);
    expect((await devolver(b.id)).body.estado).toBe('DEVUELTO');
  }, LARGO);

  it('es de cada negocio, y sin punto de venta no se ofrece', async () => {
    const a = await cobrar(600);
    const otro = new NegocioPos();
    await otro.crear();
    try { expect((await pedir('get', `/cobros/${a.id}`, undefined, otro.owner)).status).toBe(404); } finally {
      const { limpiarNegocios } = await import('./helpers/limpiar-negocio');
      await limpiarNegocios(n.prisma, [otro.businessId]);
    }
    expect((await pedir('put', '/nave/punto', { punto: null }, n.owner)).body.puntos).toEqual({});
    expect((await n.arranque()).posnets).toEqual([]);
    expect((await ver(a.id)).estado).toBe('PENDIENTE');
  }, LARGO);
});
