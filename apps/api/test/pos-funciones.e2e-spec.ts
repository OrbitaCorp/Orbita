import { NegocioPos, uuid, type Producto } from './helpers/negocio-pos';

// Lo de cada rubro que pasa al vender, contra Postgres: talles, precios por cantidad, serie, cambios, encargos, varias cajas y
// factura. La base común (vender, caja, fiado) está en pos.e2e-spec.ts, y lo que entra y se pierde, en pos-mercaderia.
const LARGO = 90_000;

describe('Punto de venta: vender según el rubro (e2e)', () => {
  const n = new NegocioPos();

  beforeAll(async () => {
    await n.crear();
    await n.cargar('Lata', { precio: 1000, costo: 600, stock: 100, extra: { mayor: 800, docena: 10000, bultoUnidades: 24, bultoPrecio: 18000, envase: 300, pideSerie: false } });
    await n.cargar('Celular', { precio: 50000, stock: 2, extra: { pideSerie: true } });
    await n.cargar('Asado', { precio: 10000, unidad: 'KG', stock: 5 });
    await n.cargar('Osobuco', { precio: 5000, unidad: 'KG', stock: 0 });
    expect(await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 1000 }])).toMatchObject([{ estado: 'ok', cajaId: n.caja }]);
  }, LARGO);
  afterAll(() => n.borrar(), LARGO);

  it('talles y colores: una variante por combinación, con los precios del producto, y se suman después', async () => {
    const r = await n.ok('post', '/productos', { nombre: 'Remera', precio: 9000, extra: { mayor: 7000 }, variantes: [{ talle: 'S', color: 'Rojo', stock: 2 }, { talle: 'M', color: 'Rojo', stock: 1 }, { talle: 's', color: 'rojo', stock: 9 }] });
    const suyos = async (): Promise<Producto[]> => (await n.arranque()).productos.filter((x: Producto) => x.productoId === r.productoId);
    expect((await suyos()).map((x) => [x.detalle, x.stock, x.mayor])).toEqual([['S / Rojo', 2, 7000], ['M / Rojo', 1, 7000]]);
    await n.ok('post', `/productos/${r.productoId}/variantes`, { variantes: [{ talle: 'M', color: 'Rojo', stock: 5 }, { talle: 'L', color: 'Azul', stock: null }] });
    expect((await suyos()).map((x) => [x.detalle, x.stock, x.mayor])).toEqual([['S / Rojo', 2, 7000], ['M / Rojo', 1, 7000], ['L / Azul', null, 7000]]);
    expect((await n.pedir('post', `/productos/${r.productoId}/variantes`, { variantes: [{ talle: 'XL' }] })).status).toBe(400);
    [n.p.RemeraS, n.p.RemeraM, n.p.RemeraL] = (await suyos()).map((x) => x.id);
    // El precio, también el mayorista, a todos los talles de una vez.
    await n.ok('put', `/productos/${n.p.RemeraS}`, { nombre: 'Remera', precio: 9500, extra: { mayor: 7500 }, todos: true });
    expect((await suyos()).map((x) => [x.precio, x.mayor])).toEqual([[9500, 7500], [9500, 7500], [9500, 7500]]);
    await n.ok('put', `/productos/${n.p.RemeraS}`, { nombre: 'Remera', precio: 9000, extra: {}, todos: true });
    expect((await suyos()).map((x) => [x.precio, x.mayor])).toEqual([[9000, null], [9000, null], [9000, null]]);
  }, LARGO);

  it('lo propio del mostrador se guarda entero y se valida', async () => {
    expect((await n.arranque()).productos.find((x: Producto) => x.id === n.p.Lata)).toMatchObject({ mayor: 800, docena: 10000, bulto: { unidades: 24, precio: 18000 }, envase: 300, pideSerie: false, suelto: null });
    const mal = async (extra: object) => (await n.pedir('put', `/productos/${n.p.Celular}`, { nombre: 'Celular', precio: 50000, extra })).status;
    expect([await mal({ bultoUnidades: 6 }), await mal({ sueltoId: n.p.Asado }), await mal({ sueltoId: n.p.Celular, sueltoTrae: 1 })]).toEqual([400, 400, 400]);
    // Sin mandarlo (una pantalla vieja) queda como estaba.
    await n.ok('put', `/productos/${n.p.Celular}`, { nombre: 'Celular', precio: 50000 });
    expect((await n.arranque()).productos.find((x: Producto) => x.id === n.p.Celular)).toMatchObject({ pideSerie: true });
  }, LARGO);

  it('cambia varios precios juntos y pone códigos propios, sin pisar los que ya tienen', async () => {
    expect((await n.pedir('post', '/precios', { precios: [{ id: n.p.Lata, precio: 1 }] }, n.cajero)).status).toBe(403);
    expect(await n.ok('post', '/precios', { precios: [{ id: n.p.Osobuco, precio: 6000 }, { id: n.p.RemeraL, precio: 9100 }, { id: uuid(), precio: 5 }] })).toEqual({ cambiados: 2 });
    expect([(await n.producto('Osobuco')).precio, (await n.producto('RemeraL')).precio, (await n.producto('RemeraS')).precio]).toEqual([6000, 9100, 9000]);
    // La lista del proveedor trae el costo: va con el mismo pedido, y sin mandarlo queda el que estaba.
    await n.ok('post', '/precios', { precios: [{ id: n.p.Osobuco, precio: 6000, costo: 3200 }] });
    expect((await n.producto('Osobuco')).costo).toBe(3200);
    await n.ok('post', '/precios', { precios: [{ id: n.p.Osobuco, precio: 5000 }] });
    expect((await n.producto('Osobuco')).costo).toBe(3200);
    expect(Number((await n.prisma.product.findFirst({ where: { businessId: n.businessId, name: 'Osobuco' } }))!.basePrice)).toBe(5000);
    const ids = [n.p.RemeraS, n.p.RemeraM];
    expect(await n.ok('post', '/codigos', { ids })).toEqual({ puestos: 2 });
    const antes = (await n.producto('RemeraS')).codigo;
    expect(await n.ok('post', '/codigos', { ids: [...ids, n.p.RemeraL] })).toEqual({ puestos: 1 });
    const codigos = await Promise.all(['RemeraS', 'RemeraM', 'RemeraL'].map(async (x) => (await n.producto(x)).codigo));
    expect(codigos[0]).toBe(antes);
    expect(new Set(codigos).size).toBe(3);
    for (const c of codigos) expect(c).toMatch(/^04\d{11}$/);
  }, LARGO);

  it('la docena y el mayorista entran sin aviso; otro precio, con aviso', async () => {
    const [docena, mayor, otro] = await n.mandar([
      { tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Lata', 12, 1000, { promo: 2000 })], promos: [{ id: n.p.Lata, nombre: 'Docena de Lata', monto: 2000 }], pagos: [{ metodo: 'QR', monto: 10000 }] },
      { tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Lata', 2, 800)], pagos: [{ metodo: 'QR', monto: 1600 }] },
      { tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Lata', 1, 700)], pagos: [{ metodo: 'QR', monto: 700 }] },
    ]);
    expect([docena.avisos, mayor.avisos, otro.avisos]).toEqual([[], [], ['precio']]);
    expect(await n.stock('Lata')).toBe(85);
  }, LARGO);

  it('el número de serie se guarda y se encuentra la venta de cualquier día', async () => {
    const [r] = await n.mandar([{ tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Celular', 1, 50000, { serie: `IMEI-${n.marca}` })], pagos: [{ metodo: 'DEBIT_CARD', monto: 50000 }] }]);
    const { ventas } = await n.ok('get', `/ventas?buscar=imei-${n.marca}`, undefined, n.cajero);
    expect(ventas).toMatchObject([{ numero: r.numero, renglones: [{ serie: `IMEI-${n.marca}` }] }]);
    expect((await n.ok('get', '/ventas?buscar=nada-de-nada')).ventas).toEqual([]);
  }, LARGO);

  it('un cambio: vuelve una prenda, sale otra, y anularlo deja todo como estaba', async () => {
    const id = uuid();
    const devueltos = [{ varianteId: n.p.RemeraS, nombre: 'Remera', detalle: 'S / Rojo', cantidad: 1, precio: 9000 }];
    const [r] = await n.mandar([{ tipo: 'venta', id, cajaId: n.caja, renglones: [n.renglon('RemeraM', 1, 9000)], devueltos, cambio: 9000, pagos: [] }]);
    expect(r).toMatchObject({ estado: 'ok', avisos: [] });
    expect([await n.stock('RemeraS'), await n.stock('RemeraM')]).toEqual([3, 0]);
    expect((await n.ok('get', '/ventas')).ventas.find((v: { id: string }) => v.id === id)).toMatchObject({ total: 9000, cambio: 9000, devueltos: [{ cantidad: 1, precio: 9000 }] });
    await n.ok('post', `/ventas/${id}/anular`, {});
    expect([await n.stock('RemeraS'), await n.stock('RemeraM')]).toEqual([2, 1]);
  }, LARGO);

  it('un encargo con seña: se cobra el resto, anular la venta lo deja pendiente y se puede cancelar', async () => {
    const id = uuid();
    const encargo = { tipo: 'documento', id, clase: 'ENCARGO', cajaId: n.caja, nombre: 'Marta', renglones: [n.renglon('Lata', 10, 1000)], sena: { metodo: 'CASH', monto: 2000 }, entrega: new Date(Date.now() + 86_400_000).toISOString() };
    const antes = (await n.arranque()).caja.esperado;
    const pendientes = async () => (await n.arranque(n.cajero)).documentos.filter((d: { id: string }) => d.id === id);
    expect((await n.mandar([encargo, encargo])).map((r) => r.estado)).toEqual(['ok', 'ok']);
    expect(await pendientes()).toMatchObject([{ clase: 'ENCARGO', nombre: 'Marta', total: 10000, sena: { metodo: 'CASH', monto: 2000 } }]);
    expect((await n.arranque()).caja).toMatchObject({ efectivoSenas: 2000, esperado: antes + 2000 });
    // Subió de precio: se cobra lo que se le dijo, y no es un aviso.
    await n.ok('post', '/precios', { precios: [{ id: n.p.Lata, precio: 1500 }] });
    const venta = { tipo: 'venta', id: uuid(), cajaId: n.caja, documentoId: id, sena: 2000, renglones: encargo.renglones, pagos: [{ metodo: 'CASH', monto: 8000 }] };
    const [v] = await n.mandar([venta]);
    expect(v).toMatchObject({ estado: 'ok', avisos: [] });
    await n.ok('post', '/precios', { precios: [{ id: n.p.Lata, precio: 1000 }] });
    expect(await pendientes()).toEqual([]);
    expect((await n.ok('get', '/documentos', undefined, n.cajero)).find((d: { id: string }) => d.id === id)).toMatchObject({ estado: 'HECHO', venta: v.numero });
    expect((await n.arranque()).caja.esperado).toBe(antes + 10000);
    // Cobrarlo de nuevo con la misma seña entra igual, con aviso.
    const [doble] = await n.mandar([{ ...venta, id: uuid() }]);
    expect(doble).toMatchObject({ estado: 'ok', avisos: ['sena'] });
    expect((await n.mandar([{ tipo: 'cancelar_documento', documentoId: id }]))[0]).toMatchObject({ estado: 'rechazada' });
    await n.ok('post', `/ventas/${venta.id}/anular`, {});
    expect(await pendientes()).toHaveLength(1);
    expect((await n.mandar([{ tipo: 'cancelar_documento', documentoId: id }, { tipo: 'cancelar_documento', documentoId: uuid() }])).map((r) => r.estado)).toEqual(['ok', 'rechazada']);
    expect(await pendientes()).toEqual([]);
  }, LARGO);

  it('varias cajas: cada una con su plata, y no se saca una que está abierta', async () => {
    const config = (puestos: string[]) => n.pedir('put', '/config', { anchoTicket: 80, puestos });
    expect((await config(['Caja 2'])).status).toBe(200);
    const otra = uuid();
    const [abierta] = await n.mandar([{ tipo: 'abrir_caja', id: otra, montoInicial: 500, puesto: 'Caja 2' }]);
    expect(abierta).toMatchObject({ estado: 'ok', cajaId: otra });
    expect(abierta.avisos ?? []).toEqual([]);
    const antes = (await n.arranque()).caja;
    expect(antes.id).toBe(n.caja);
    // Sin decir la caja, va a la abierta de su puesto.
    const [v] = await n.mandar([{ tipo: 'venta', puesto: 'Caja 2', renglones: [n.renglon('Lata', 1, 1000)], pagos: [{ metodo: 'CASH', monto: 1000 }] }]);
    expect(v.cajaId).toBe(otra);
    expect((await n.arranque(n.cajero, 'Caja 2')).caja).toMatchObject({ id: otra, puesto: 'Caja 2', esperado: 1500 });
    const base = await n.arranque();
    expect(base.caja.esperado).toBe(antes.esperado);
    expect(base.otrasCajas).toMatchObject([{ id: otra, esperado: 1500 }]);
    expect((await n.arranque(n.cajero)).otrasCajas).toEqual([]);
    expect((await config([])).status).toBe(422);
    await n.mandar([{ tipo: 'cerrar_caja', cajaId: otra, contado: 1500, puesto: 'Caja 2' }]);
    expect((await config([])).status).toBe(200);
  }, LARGO);

  it('la factura: sin ARCA cargada no se ofrece, y los datos fiscales son de quien administra', async () => {
    const arca = (ruta: string, token: string) => n.http().get(`/api/v1/arca/pos${ruta}`).set({ Authorization: `Bearer ${token}` });
    const { ventas } = await n.ok('get', '/ventas');
    expect((await arca(`/ventas/${ventas[0].id}`, n.cajero).expect(200)).body).toEqual({ activa: false });
    await arca(`/ventas/${uuid()}`, n.cajero).expect(404);
    await arca('/estado', n.cajero).expect(403);
    await arca('/estado', n.owner).expect(200);
  }, LARGO);
});
