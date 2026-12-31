import { CajaConMp } from './helpers/caja-con-mp';
import { NegocioPos, uuid } from './helpers/negocio-pos';

// El QR de Mercado Pago con el importe, contra Postgres y contra un Mercado Pago simulado por HTTP (test/helpers/mp-simulado.ts).
const LARGO = 90_000;

describe('Punto de venta: cobrar con QR (e2e)', () => {
  const c = new CajaConMp();
  const { n, mp } = c;
  const lugar = { calle: 'San Martín', numero: '100', ciudad: 'Puerto Iguazú', provincia: 'Misiones' };
  const qr = c.pedir.bind(c);
  const mostrar = (monto: number, puesto?: string) => c.cobrar(monto, { puesto });
  const vender = (monto: number, cobros: string[]) => c.vender(monto, cobros);

  beforeAll(() => c.prender(), LARGO);
  afterAll(() => c.apagar(), LARGO);

  it('sin cuenta conectada no ofrece el QR; con ella pide el local, y recién ahí queda listo', async () => {
    expect((await n.arranque()).qr).toBe(false);
    expect((await qr('get', '/mercadopago', undefined, n.owner)).body).toMatchObject({ conectada: false });
    expect((await qr('post', '/cobros', { id: uuid(), monto: 100 })).status).toBe(422);
    await c.conectarCuenta();
    expect((await n.arranque()).qr).toBe(false);
    expect((await qr('get', '/mercadopago', undefined, n.owner)).body).toEqual({ conectada: true, cuenta: 'Cuenta e2e', sucursal: null, sucursales: [] });
    expect((await qr('get', '/mercadopago')).status).toBe(403);
    expect((await qr('post', '/mercadopago/sucursal', lugar)).status).toBe(403);
    expect((await qr('post', '/mercadopago/sucursal', { ...lugar, ciudad: 'Ninguna' }, n.owner)).body.message).toContain('No encontramos esa ciudad');
    expect((await qr('post', '/mercadopago/sucursal', { ...lugar, ciudad: 'Rechazada' }, n.owner)).body.message).toContain('no aceptó esa dirección');
    expect((await qr('post', '/mercadopago/sucursal', lugar, n.owner)).status).toBe(200);
    // Otra vez la misma dirección usa la que ya creó.
    expect((await qr('post', '/mercadopago/sucursal', lugar, n.owner)).status).toBe(200);
    expect([mp.sucursales.length, mp.cajas.length]).toEqual([1, 1]);
    const { body } = await qr('get', '/mercadopago', undefined, n.owner);
    expect(body).toMatchObject({ sucursal: mp.sucursales[0].id, sucursales: [{ nombre: 'POS e2e', direccion: 'San Martín 100, Puerto Iguazú, Misiones' }] });
    expect((await qr('put', '/mercadopago/sucursal', { id: body.sucursal }, n.owner)).status).toBe(200);
    expect((await qr('put', '/mercadopago/sucursal', { id: '1' }, n.owner)).status).toBe(404);
    expect((await n.arranque(n.cajero)).qr).toBe(true);
  }, LARGO);

  it('muestra el QR, se entera del pago y lo une a la venta', async () => {
    const c = await mostrar(1000);
    expect(c.imagen).toMatch(/^data:image\/png;base64,/);
    // Reenviarlo no crea otra orden; con otro importe, no sirve.
    expect((await qr('post', '/cobros', { id: c.id, monto: 1000 })).body.estado).toBe('PENDIENTE');
    expect((await qr('post', '/cobros', { id: c.id, monto: 5 })).status).toBe(409);
    expect(mp.ordenes.size).toBe(1);
    expect((await qr('get', `/cobros/${c.id}`)).body.estado).toBe('PENDIENTE');
    mp.pagar(c.orden);
    expect((await qr('get', `/cobros/${c.id}`)).body).toMatchObject({ estado: 'PAGADO', imagen: null });
    expect((await qr('get', '/cobros/sueltos')).body).toMatchObject([{ id: c.id, monto: 1000 }]);
    const v = await vender(1000, [c.id]);
    expect(v).toMatchObject({ estado: 'ok', avisos: [] });
    expect((await qr('get', '/cobros/sueltos')).body).toEqual([]);
    const dia = await n.ok('get', `/ventas?buscar=${v.numero}`);
    expect(dia.ventas[0]).toMatchObject({ id: v.id, cobros: [{ id: c.id, proveedor: 'MERCADOPAGO', monto: 1000, medio: 'QR', devuelto: false }] });
    // El mismo pago en otra venta: se guarda, pero queda para revisar.
    expect(await vender(1000, [c.id])).toMatchObject({ estado: 'ok', avisos: ['cobro'] });
  }, LARGO);

  it('una venta con un QR sin pagar entra con aviso, y una sin QR de Mercado Pago, sin él', async () => {
    const c = await mostrar(1000);
    expect(await vender(1000, [c.id])).toMatchObject({ estado: 'ok', avisos: ['cobro'] });
    expect(await vender(1000, [uuid()])).toMatchObject({ estado: 'ok', avisos: ['cobro'] });
    expect(await vender(1000, [])).toMatchObject({ estado: 'ok', avisos: [] });
  }, LARGO);

  it('cancelar: si no se pagó queda cancelado, y si justo se pagó vuelve como pagado', async () => {
    const a = await mostrar(300);
    expect((await qr('post', `/cobros/${a.id}/cancelar`)).body.estado).toBe('CANCELADO');
    expect(mp.ordenes.get(a.orden)!.status).toBe('canceled');
    const b = await mostrar(300);
    mp.pagar(b.orden);
    expect((await qr('post', `/cobros/${b.id}/cancelar`)).body.estado).toBe('PAGADO');
    expect((await qr('get', '/cobros/sueltos')).body.map((x: { id: string }) => x.id)).toEqual([b.id]);
    // Uno que no quedó en ninguna venta se puede devolver, y solo quien administra.
    expect((await qr('post', `/cobros/${b.id}/devolver`)).status).toBe(403);
    expect((await qr('post', `/cobros/${b.id}/devolver`, {}, n.owner)).body.estado).toBe('DEVUELTO');
    expect((await qr('post', `/cobros/${b.id}/devolver`, {}, n.owner)).status).toBe(200);
    expect((await qr('post', `/cobros/${a.id}/devolver`, {}, n.owner)).status).toBe(422);
    const c = await mostrar(300);
    mp.vencer(c.orden);
    expect((await qr('get', `/cobros/${c.id}`)).body.estado).toBe('VENCIDO');
  }, LARGO);

  it('si Mercado Pago no contesta: al crear avisa, y al preguntar sigue esperando', async () => {
    const id = uuid();
    mp.proximoError = 500;
    expect((await qr('post', '/cobros', { id, monto: 200 })).status).toBe(503);
    // No se sabe si llegó a crearse: con el mismo id se sigue donde quedó.
    expect((await qr('post', '/cobros', { id, monto: 200 })).body.estado).toBe('PENDIENTE');
    await qr('post', `/cobros/${id}/cancelar`);
    const negado = uuid();
    mp.proximoError = 401;
    expect((await qr('post', '/cobros', { id: negado, monto: 200 })).body.message).toContain('volvé a conectar');
    expect((await qr('post', '/cobros', { id: negado, monto: 200 })).status).toBe(409);
    const c = await mostrar(200);
    mp.pagar(c.orden);
    mp.proximoError = 500;
    expect((await qr('get', `/cobros/${c.id}`)).body.estado).toBe('PENDIENTE');
    expect((await qr('get', `/cobros/${c.id}`)).body.estado).toBe('PAGADO');
    await vender(200, [c.id]);
  }, LARGO);

  it('la plata de una venta se devuelve recién cuando está anulada', async () => {
    const c = await mostrar(1000);
    mp.pagar(c.orden);
    await qr('get', `/cobros/${c.id}`);
    const v = await vender(1000, [c.id]);
    expect((await qr('post', `/cobros/${c.id}/devolver`, {}, n.owner)).body.message).toContain('primero anulá la venta');
    await n.ok('post', `/ventas/${v.id}/anular`, {});
    expect((await qr('post', `/cobros/${c.id}/devolver`, {}, n.owner)).body.estado).toBe('DEVUELTO');
    expect(mp.ordenes.get(c.orden)!.status).toBe('refunded');
  }, LARGO);

  it('cada caja tiene la suya, y otra cuenta obliga a elegir el local de nuevo', async () => {
    const c = await mostrar(500, 'Caja Ñ/2');
    await mostrar(500, 'Caja Ñ/2');
    expect(mp.cajas.map((x) => x.name)).toEqual(['Caja principal', 'Caja N 2']);
    expect((await qr('get', '/cobros/sueltos')).body).toEqual([]);
    mp.pagar(c.orden);
    expect((await qr('get', `/cobros/sueltos?puesto=${encodeURIComponent('Caja Ñ/2')}`)).body).toHaveLength(1);
    const otro = new NegocioPos();
    await otro.crear();
    try { expect((await qr('get', `/cobros/${c.id}`, undefined, otro.owner)).status).toBe(404); } finally {
      const { limpiarNegocios } = await import('./helpers/limpiar-negocio');
      await limpiarNegocios(n.prisma, [otro.businessId]);
    }
    await n.prisma.mpCredentials.update({ where: { businessId: n.businessId }, data: { mpUserId: '888' } });
    expect((await n.arranque()).qr).toBe(false);
    expect((await qr('post', '/cobros', { id: uuid(), monto: 100 })).status).toBe(422);
  }, LARGO);
});
