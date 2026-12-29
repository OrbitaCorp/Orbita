import { dia, NegocioPos, uuid } from './helpers/negocio-pos';

// Lo que entra y lo que se pierde sin ser una venta, contra Postgres: compras, vencimientos, merma, desposte y bolsas que se
// abren. También los reportes, que juntan todo.
const LARGO = 90_000;

describe('Punto de venta: mercadería y reportes (e2e)', () => {
  const n = new NegocioPos();

  beforeAll(async () => {
    await n.crear();
    await n.cargar('Lata', { precio: 1000, costo: 600, stock: 100, extra: { mayor: 800, docena: 10000, bultoUnidades: 24, bultoPrecio: 18000, envase: 300, pideSerie: false } });
    await n.cargar('Asado', { precio: 10000, unidad: 'KG', stock: 5 });
    await n.cargar('Osobuco', { precio: 5000, unidad: 'KG', stock: 0 });
    expect(await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 1000 }])).toMatchObject([{ estado: 'ok', cajaId: n.caja }]);
  }, LARGO);
  afterAll(() => n.borrar(), LARGO);

  it('una compra suma stock, cambia costo y precio, deja lo que se debe y se puede borrar', async () => {
    const compra = { proveedor: 'Distribuidora', comprobante: '0001-1', fecha: dia(0), pagada: false, renglones: [{ varianteId: n.p.Lata, cantidad: 10, costo: 650, precio: 1100, vence: dia(5) }, { varianteId: n.p.Asado, cantidad: 2.5, costo: 7000 }] };
    expect((await n.pedir('post', '/compras', compra, n.cajero)).status).toBe(403);
    expect((await n.pedir('post', '/compras', { ...compra, renglones: [{ varianteId: uuid(), cantidad: 1, costo: 1 }] })).status).toBe(404);
    expect((await n.pedir('post', '/compras', { ...compra, renglones: [{ varianteId: n.p.Lata, cantidad: 1.5, costo: 1 }] })).status).toBe(400);
    const [lata, asado] = [await n.stock('Lata'), await n.stock('Asado')];
    const { id, total } = await n.ok('post', '/compras', compra);
    expect(total).toBe(24000);
    expect(await n.producto('Lata')).toMatchObject({ stock: lata! + 10, costo: 650, precio: 1100 });
    expect(await n.producto('Asado')).toMatchObject({ stock: asado! + 2.5, costo: 7000, precio: 10000 });
    const deuda = async () => (await n.ok('get', '/compras')).proveedores.find((x: { nombre: string }) => x.nombre === 'Distribuidora').debe;
    expect(await deuda()).toBe(24000);
    await n.ok('post', `/compras/${id}/pagar`, { monto: 20000 });
    expect((await n.pedir('post', `/compras/${id}/pagar`, { monto: 4001 })).status).toBe(422);
    expect(await deuda()).toBe(4000);
    expect(await n.ok('get', '/vencimientos')).toMatchObject([{ varianteId: n.p.Lata, vence: dia(5), queda: 10 }]);
    await n.ok('delete', `/entradas/${id}`);
    expect([await n.stock('Lata'), await n.stock('Asado')]).toEqual([lata, asado]);
    expect(await n.ok('get', '/vencimientos')).toEqual([]);
    expect((await n.pedir('delete', `/entradas/${id}`)).status).toBe(404);
    await n.ok('post', '/precios', { precios: [{ id: n.p.Lata, precio: 1000 }] });
  }, LARGO);

  it('los vencimientos bajan con las ventas, y lo vencido que se tira queda como merma', async () => {
    await n.cargar('Yogur', { precio: 500, costo: 300, stock: 0 });
    const comprar = (cantidad: number, vence: string) => n.ok('post', '/compras', { fecha: dia(0), pagada: true, renglones: [{ varianteId: n.p.Yogur, cantidad, costo: 300, vence }] });
    await comprar(5, dia(-1));
    await comprar(5, dia(10));
    const quedan = async () => (await n.ok('get', '/vencimientos')).map((l: { vence: string; queda: number }) => [l.vence, l.queda]);
    expect(await quedan()).toEqual([[dia(-1), 5], [dia(10), 5]]);
    await n.mandar([{ tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Yogur', 3, 500)], pagos: [{ metodo: 'QR', monto: 1500 }] }]);
    expect(await quedan()).toEqual([[dia(-1), 2], [dia(10), 5]]);
    // Al entrar más, no reaparecen los que ya se vendieron.
    await comprar(4, dia(20));
    expect(await quedan()).toEqual([[dia(-1), 2], [dia(10), 5], [dia(20), 4]]);
    const [vencido] = await n.ok('get', '/vencimientos');
    await n.ok('post', `/vencimientos/${vencido.id}/tirar`);
    expect(await quedan()).toEqual([[dia(10), 5], [dia(20), 4]]);
    expect(await n.stock('Yogur')).toBe(9);
    await n.ok('post', '/merma', { varianteId: n.p.Yogur, cantidad: 1, motivo: 'Se rompió' });
    expect(await n.stock('Yogur')).toBe(8);
    expect((await n.ok('get', '/merma')).map((x: { motivo: string; cantidad: number; costo: number }) => [x.motivo, x.cantidad, x.costo])).toEqual([['Se rompió', 1, 300], ['Vencido', 2, 600]]);
    expect((await n.pedir('post', '/merma', { varianteId: n.p.Yogur, cantidad: 0.5, motivo: 'x' })).status).toBe(400);
  }, LARGO);

  it('el desposte suma los cortes y reparte el costo según lo que vale cada uno', async () => {
    const datos = { nombre: 'Media res', kilos: 100, costo: 400000, fecha: dia(0), cortes: [{ varianteId: n.p.Asado, cantidad: 20 }, { varianteId: n.p.Osobuco, cantidad: 40 }] };
    expect((await n.pedir('post', '/despostes', { ...datos, kilos: 50 })).status).toBe(400);
    expect((await n.pedir('post', '/despostes', { ...datos, cortes: [{ varianteId: n.p.Lata, cantidad: 1 }] })).status).toBe(400);
    const asado = (await n.stock('Asado'))!;
    const { id } = await n.ok('post', '/despostes', datos);
    // $200.000 y $200.000 de venta: a mitades. El asado, $10.000 el kilo; el osobuco, $5.000.
    expect(await n.producto('Asado')).toMatchObject({ stock: asado + 20, costo: 10000 });
    expect(await n.producto('Osobuco')).toMatchObject({ stock: 40, costo: 5000 });
    expect((await n.ok('get', '/despostes')).entradas).toMatchObject([{ id, nombre: 'Media res', kilos: 100, total: 400000 }]);
  }, LARGO);

  it('abrir una bolsa pasa los kilos al suelto; la abre quien está vendiendo', async () => {
    await n.cargar('Suelto', { precio: 3000, unidad: 'KG', stock: 1 });
    await n.cargar('Bolsa', { precio: 30000, stock: 2, extra: { sueltoId: n.p.Suelto, sueltoTrae: 15 } });
    await n.ok('post', `/productos/${n.p.Bolsa}/abrir`, { cantidad: 1 }, n.cajero);
    expect([await n.stock('Bolsa'), await n.stock('Suelto')]).toEqual([1, 16]);
    expect((await n.pedir('post', `/productos/${n.p.Bolsa}/abrir`, { cantidad: 2 })).status).toBe(422);
    expect((await n.pedir('post', `/productos/${n.p.Lata}/abrir`, { cantidad: 1 })).status).toBe(400);
    expect([await n.stock('Bolsa'), await n.stock('Suelto')]).toEqual([1, 16]);
  }, LARGO);

  it('el reporte da lo mismo que las ventas, sin las anuladas', async () => {
    const hoy = dia(0);
    const anulada = uuid();
    await n.mandar([
      { tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Lata', 12, 1000, { promo: 2000 })], promos: [{ id: n.p.Lata, nombre: 'Docena de Lata', monto: 2000 }], pagos: [{ metodo: 'QR', monto: 10000 }] },
      { tipo: 'venta', cajaId: n.caja, renglones: [n.renglon('Lata', 2, 800)], pagos: [{ metodo: 'CASH', monto: 1600 }] },
      { tipo: 'venta', cajaId: n.caja, renglones: [{ varianteId: null, nombre: 'Varios', cantidad: 1, precio: 700 }], pagos: [{ metodo: 'QR', monto: 700 }] },
      { tipo: 'venta', id: anulada, cajaId: n.caja, renglones: [n.renglon('Lata', 5, 1000)], pagos: [{ metodo: 'QR', monto: 5000 }] },
    ]);
    await n.ok('post', `/ventas/${anulada}/anular`, {});
    expect((await n.pedir('get', `/reportes?desde=${hoy}&hasta=${hoy}`, undefined, n.cajero)).status).toBe(403);
    expect((await n.pedir('get', `/reportes?desde=${hoy}&hasta=${dia(-1)}`)).status).toBe(400);
    expect((await n.pedir('get', `/reportes?desde=${dia(-500)}&hasta=${hoy}`)).status).toBe(400);
    const [r, { resumen, ventas }] = [await n.ok('get', `/reportes?desde=${dia(-1)}&hasta=${hoy}`), await n.ok('get', '/ventas')];
    const vigentes = ventas.filter((v: { anulada: unknown }) => !v.anulada) as { total: number; renglones: { varianteId: string; cantidad: number; precio: number }[] }[];
    expect([vigentes.length, ventas.length]).toEqual([4, 5]);
    expect(r).toMatchObject({ ventas: resumen.ventas, total: resumen.total, merma: 900 });
    expect(r.total).toBe(vigentes.reduce((t, v) => t + v.total, 0));
    // Hechas a mano desde los renglones: cuántas latas, y la ganancia de los yogures (3 a 500 con costo 300).
    const latas = vigentes.flatMap((v) => v.renglones).filter((x) => x.varianteId === n.p.Lata).reduce((t, x) => t + x.cantidad, 0);
    expect(latas).toBe(14);
    expect(r.productos.find((x: { id: string }) => x.id === n.p.Lata).cantidad).toBe(latas);
    expect(r.productos.find((x: { id: string }) => x.id === n.p.Yogur)).toMatchObject({ cantidad: 3, total: 1500, ganancia: 600 });
    expect(r.categorias.reduce((t: number, c: { total: number }) => t + c.total, 0)).toBe(r.total);
  }, LARGO);

  it('no toca lo de otro negocio', async () => {
    const ajeno = await n.prisma.productVariant.findFirst({ where: { deletedAt: null, product: { businessId: { not: n.businessId }, deletedAt: null } }, include: { stock: true } });
    if (!ajeno) return;
    const cuerpos: [string, object][] = [
      ['/merma', { varianteId: ajeno.id, cantidad: 1, motivo: 'x' }], ['/vencimientos', { varianteId: ajeno.id, vence: dia(1), cantidad: 1 }], [`/productos/${ajeno.id}/abrir`, { cantidad: 1 }],
      ['/compras', { fecha: dia(0), pagada: true, renglones: [{ varianteId: ajeno.id, cantidad: 1, costo: 1 }] }], [`/productos/${ajeno.productId}/variantes`, { variantes: [{ talle: 'S' }] }],
    ];
    for (const [ruta, cuerpo] of cuerpos) expect([ruta, (await n.pedir('post', ruta, cuerpo)).status]).toEqual([ruta, 404]);
    expect(await n.ok('post', '/precios', { precios: [{ id: ajeno.id, precio: 1 }] })).toEqual({ cambiados: 0 });
    expect(await n.ok('post', '/codigos', { ids: [ajeno.id] })).toEqual({ puestos: 0 });
    const despues = await n.prisma.productVariant.findUniqueOrThrow({ where: { id: ajeno.id }, include: { stock: true } });
    expect([Number(despues.price), despues.barcode, despues.stock.map((s) => s.quantity)]).toEqual([Number(ajeno.price), ajeno.barcode, ajeno.stock.map((s) => s.quantity)]);
  }, LARGO);
});
