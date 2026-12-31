import { CajaConMp } from './helpers/caja-con-mp';
import { uuid } from './helpers/negocio-pos';

// El importe mandado al posnet de Mercado Pago (Point), contra Postgres y el simulador (test/helpers/mp-simulado.ts).
const LARGO = 90_000;

describe('Punto de venta: cobrar con el posnet (e2e)', () => {
  const c = new CajaConMp();
  const { n, mp } = c;
  const [uno, suelto] = mp.posnets;
  const debito = { medio: 'DEBIT_CARD' as const };

  beforeAll(async () => { await c.prender(); await c.conectarCuenta(); }, LARGO);
  afterAll(() => c.apagar(), LARGO);

  it('cada caja elige su posnet: lo pone a recibir cobros, y al dejarlo vuelve a andar suelto', async () => {
    expect((await n.arranque()).posnets).toEqual([]);
    expect((await c.pedir('post', '/cobros', { id: uuid(), monto: 100, medio: 'DEBIT_CARD' })).body.message).toContain('no tiene un posnet elegido');
    expect((await c.pedir('get', '/mercadopago/posnets')).status).toBe(403);
    expect((await c.pedir('get', '/mercadopago/posnets', undefined, n.owner)).body).toMatchObject([{ id: uno.id, nombre: 'Posnet terminado en 0001', vinculado: true, puestos: [] }, { vinculado: false }]);
    expect((await c.pedir('put', '/mercadopago/posnets', { posnet: suelto.id }, n.owner)).body.message).toContain('todavía no está en una sucursal');
    expect((await c.pedir('put', '/mercadopago/posnets', { posnet: 'otro' }, n.owner)).status).toBe(404);
    expect((await c.pedir('put', '/mercadopago/posnets', {}, n.owner)).status).toBe(400);
    expect((await c.pedir('put', '/mercadopago/posnets', { posnet: uno.id }, n.owner)).body).toEqual({ ok: true, reiniciar: true });
    expect((await c.pedir('put', '/mercadopago/posnets', { puesto: 'Barra', posnet: uno.id }, n.owner)).body).toEqual({ ok: true, reiniciar: false });
    expect((await c.pedir('put', '/mercadopago/posnets', { puesto: 'Barra', posnet: null }, n.owner)).status).toBe(200);
    // Lo sigue usando la caja principal.
    expect(uno.operating_mode).toBe('PDV');
    // Con el posnet solo no alcanza para el QR, que pide el local.
    expect(await n.arranque(n.cajero)).toMatchObject({ posnets: ['MERCADOPAGO'], qr: false });
    expect((await c.pedir('put', '/mercadopago/posnets', { posnet: null }, n.owner)).status).toBe(200);
    expect(uno.operating_mode).toBe('STANDALONE');
    expect((await n.arranque()).posnets).toEqual([]);
    await c.pedir('put', '/mercadopago/posnets', { posnet: uno.id }, n.owner);
  }, LARGO);

  it('manda el importe, se entera del pago y anota la tarjeta que se usó de verdad', async () => {
    const a = await c.cobrar(1000, debito);
    expect(a.imagen).toBeNull();
    expect((await c.pedir('get', `/cobros/${a.id}`)).body).toMatchObject({ estado: 'PENDIENTE', enPosnet: true });
    // Mientras lo tiene en pantalla no toma otro.
    expect((await c.pedir('post', '/cobros', { id: uuid(), monto: 5, medio: 'CREDIT_CARD' })).body.message).toContain('otro cobro en pantalla');
    mp.pagar(a.orden, 'credit_card');
    expect((await c.pedir('get', `/cobros/${a.id}`)).body).toMatchObject({ estado: 'PAGADO', medio: 'CREDIT_CARD' });
    const v = await c.vender(1000, [a.id], 'CREDIT_CARD');
    expect(v).toMatchObject({ estado: 'ok', avisos: [] });
    expect((await n.ok('get', `/ventas?buscar=${v.numero}`)).ventas[0].cobros).toEqual([{ id: a.id, proveedor: 'MERCADOPAGO', monto: 1000, medio: 'CREDIT_CARD', devuelto: false }]);
    // Anotada con otro medio que el que se usó: entra, para revisar.
    const b = await c.cobrar(1000, debito);
    mp.pagar(b.orden);
    await c.pedir('get', `/cobros/${b.id}`);
    expect(await c.vender(1000, [b.id], 'CREDIT_CARD')).toMatchObject({ estado: 'ok', avisos: ['cobro'] });
  }, LARGO);

  it('rechazada dice por qué, y cancelar espera a que el posnet lo confirme', async () => {
    const a = await c.cobrar(300, debito);
    await c.pedir('get', `/cobros/${a.id}`);
    mp.rechazar(a.orden, 'insufficient_amount');
    expect((await c.pedir('get', `/cobros/${a.id}`)).body).toMatchObject({ estado: 'CANCELADO', motivo: 'La tarjeta no tiene fondos suficientes.' });
    // Ya en pantalla: Mercado Pago contesta que lo está cancelando, y recién después queda cancelado.
    const b = await c.cobrar(300, debito);
    await c.pedir('get', `/cobros/${b.id}`);
    expect((await c.pedir('post', `/cobros/${b.id}/cancelar`)).body.estado).toBe('PENDIENTE');
    expect((await c.pedir('get', `/cobros/${b.id}`)).body.estado).toBe('CANCELADO');
    // Apagado: espera, y se cancela en el momento.
    mp.posnetPrendido = false;
    const d = await c.cobrar(300, debito);
    expect((await c.pedir('get', `/cobros/${d.id}`)).body).toMatchObject({ estado: 'PENDIENTE', enPosnet: false });
    expect((await c.pedir('post', `/cobros/${d.id}/cancelar`)).body.estado).toBe('CANCELADO');
    mp.posnetPrendido = true;
  }, LARGO);

  it('si se corta la respuesta, pedirlo de nuevo sigue el mismo cobro', async () => {
    const id = uuid();
    const cuerpo = { id, monto: 200, medio: 'DEBIT_CARD' };
    mp.perderRespuesta = true;
    expect((await c.pedir('post', '/cobros', cuerpo)).status).toBe(503);
    const antes = mp.ordenes.size;
    expect((await c.pedir('post', '/cobros', cuerpo)).body.estado).toBe('PENDIENTE');
    expect(mp.ordenes.size).toBe(antes);
    mp.pagar(mp.deCobro(id)!.id);
    expect((await c.pedir('get', '/cobros/sueltos')).body).toMatchObject([{ id, monto: 200, medio: 'DEBIT_CARD' }]);
    // Hay tarjetas que solo se devuelven en el aparato: lo dice, y después alcanza con volver a tocar Devolver.
    mp.soloEnElPosnet = true;
    expect((await c.pedir('post', `/cobros/${id}/devolver`, {}, n.owner)).body.message).toContain('Devolvelo en el posnet');
    mp.deCobro(id)!.status = 'refunded';
    expect((await c.pedir('post', `/cobros/${id}/devolver`, {}, n.owner)).body.estado).toBe('DEVUELTO');
  }, LARGO);
});
