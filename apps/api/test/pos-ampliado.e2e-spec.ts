import sharp from 'sharp';
import { dia, NegocioPos, uuid } from './helpers/negocio-pos';

// Marcas, planillas, devolver una parte, devolver al proveedor, cupones y permisos por tarea, contra Postgres. Las sucursales: pos-sucursales.e2e-spec.ts.
const LARGO = 120_000;
const hoy = `desde=${dia(0)}&hasta=${dia(0)}`;

describe('Punto de venta: lo que se amplió (e2e)', () => {
  const n = new NegocioPos();
  type Venta = { id: string; numero: number; total: number; avisos: string[]; descuento: number; cupon: unknown; sucursal: string | null; renglones: { id: string; vale: number; devuelto: number; nombre: string }[]; devoluciones: { monto: number; fiado: number; metodo: string | null }[] };
  const ventas = async (): Promise<Venta[]> => (await n.ok('get', '/ventas')).ventas;
  const verVenta = async (id: string): Promise<Venta> => (await ventas()).find((v) => v.id === id)!;
  const vender = async (mas: object) => {
    const id = uuid();
    const [r] = await n.mandar([{ tipo: 'venta', id, cajaId: n.sucursal ? null : n.caja, descuento: 0, fiado: 0, promos: [], ...mas }]);
    if (r.estado !== 'ok') throw new Error(JSON.stringify(r));
    return id;
  };
  const devolver = (venta: string, cuerpo: object) => n.pedir('post', `/ventas/${venta}/devolver`, { id: uuid(), metodo: 'CASH', repone: true, ...cuerpo });

  beforeAll(async () => {
    await n.crear();
    await n.cargar('Lata', { precio: 100, costo: 60, stock: 50, marca: 'Quilmes' });
    await n.cargar('Pan', { precio: 200, costo: 50 });
    await n.cargar('Asado', { precio: 1000, costo: 700, stock: 10, unidad: 'KG' });
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 1000 }]);
  }, LARGO);
  afterAll(() => n.borrar(), LARGO);

  it('una planilla crea lo nuevo, actualiza lo que está y dice qué no pudo', async () => {
    const filas = [
      { nombre: 'Fernet', precio: 9000, costo: 6000, codigo: '7790001', categoria: 'Bebidas', marca: 'Branca', stock: 4, stockMin: 2 },
      { nombre: 'Queso', precio: 8000.5, unidad: 'KG', stock: 2.5, categoria: 'bebidas' },
      { nombre: 'lata', codigo: '7790002', costo: 65, stock: 48 },
      { nombre: 'Vino' },
      { nombre: 'Medio', precio: 10, stock: 1.5 },
    ];
    const r = await n.ok('post', '/productos/importar', { filas });
    expect(r).toMatchObject({ creados: 2, actualizados: 1 });
    expect(r.errores.map((e: { fila: number }) => e.fila)).toEqual([3, 4]);
    const { productos, categorias } = await n.arranque();
    const de = (nombre: string) => productos.find((p: { nombre: string }) => p.nombre.toLowerCase() === nombre);
    expect(categorias).toHaveLength(1);
    expect(de('fernet')).toMatchObject({ precio: 9000, costo: 6000, codigo: '7790001', marca: 'Branca', stock: 4, stockMin: 2, categoriaId: categorias[0].id });
    expect(de('queso')).toMatchObject({ precio: 8000.5, unidad: 'KG', stock: 2.5 });
    // Lo que no vino (precio, marca, mínimo) queda como estaba.
    expect(de('lata')).toMatchObject({ precio: 100, costo: 65, codigo: '7790002', marca: 'Quilmes', stock: 48 });
    expect((await n.ok('get', `/productos/${n.p.Lata}/movimientos`))[0]).toMatchObject({ cantidad: -2, motivo: 'Importado de Excel' });
    // Otra vez la misma: no crea nada de nuevo ni mueve el stock.
    expect(await n.ok('post', '/productos/importar', { filas: filas.slice(0, 3) })).toEqual({ creados: 0, actualizados: 3, errores: [] });
    expect(await n.ok('get', `/productos/${n.p.Lata}/movimientos`)).toHaveLength(2);
    await n.ok('post', `/productos/${n.p.Lata}/stock`, { accion: 'contar', cantidad: 50 });
    await n.ok('put', `/productos/${n.p.Lata}`, { nombre: 'Lata', precio: 100, costo: 60, codigo: '7790002', marca: 'Quilmes' });
  }, LARGO);

  it('devuelve una parte: vuelve el stock, sale la plata de la caja y no se puede devolver dos veces', async () => {
    // 5 latas a 100 y un pan a 200, con 70 de descuento: 630.
    const venta = await vender({ renglones: [n.renglon('Lata', 5, 100), n.renglon('Pan', 1, 200)], descuento: 70, pagos: [{ metodo: 'CASH', monto: 630 }] });
    const antes = await verVenta(venta);
    expect(antes.renglones.reduce((t, r) => t + r.vale, 0)).toBe(630);
    const lata = antes.renglones.find((r) => r.nombre === 'Lata')!;
    expect(lata.vale).toBe(450);
    expect(await n.stock('Lata')).toBe(45);

    const id = uuid();
    const cuerpo = { id, renglones: [{ itemId: lata.id, cantidad: 2 }], monto: 180 };
    // El mismo pedido dos veces a la vez: se devuelve una sola.
    expect((await Promise.all([devolver(venta, cuerpo), devolver(venta, cuerpo)])).map((r) => r.status)).toEqual([200, 200]);
    expect(await n.stock('Lata')).toBe(47);
    expect((await verVenta(venta)).devoluciones).toHaveLength(1);
    expect((await n.arranque()).caja).toMatchObject({ devueltoEfectivo: 180, esperado: 1000 + 630 - 180 });

    expect((await devolver(venta, { renglones: [{ itemId: lata.id, cantidad: 4 }], monto: 100 })).status).toBe(400);
    expect((await devolver(venta, { renglones: [{ itemId: lata.id, cantidad: 1 }], monto: 451 })).status).toBe(400);
    expect((await n.pedir('post', `/ventas/${venta}/anular`, {})).status).toBe(422);
    expect((await n.pedir('post', `/ventas/${venta}/devolver`, { id: uuid(), renglones: [{ itemId: lata.id, cantidad: 1 }], monto: 1, metodo: 'CASH', repone: true }, n.cajero)).status).toBe(403);

    // Una rota: vuelve la plata pero no al estante, y queda como merma.
    expect((await devolver(venta, { renglones: [{ itemId: lata.id, cantidad: 1 }], monto: 90, repone: false })).status).toBe(200);
    expect(await n.stock('Lata')).toBe(47);
    expect((await n.ok('get', '/merma'))[0]).toMatchObject({ nombre: 'Lata', cantidad: 1 });
    const rep = await n.ok('get', `/reportes?${hoy}`);
    expect(rep.horas.reduce((t: number, h: { total: number }) => t + h.total, 0)).toBe(rep.dias[0].total);
    // Ganó 630 − 350 de costo; devolvió 270 que habían costado 180.
    expect(rep).toMatchObject({ total: 630, devuelto: 270, ganancia: 630 - 350 - (270 - 180) });
    expect(rep.marcas).toEqual(expect.arrayContaining([{ nombre: 'Quilmes', total: 500 }]));
  }, LARGO);

  it('lo fiado se descuenta de la deuda antes de dar plata, y lo pesado vuelve en kilos', async () => {
    const cliente = uuid();
    await n.mandar([{ tipo: 'cliente', id: cliente, nombre: 'Rosa' }]);
    const venta = await vender({ clienteId: cliente, renglones: [n.renglon('Asado', 1, 1500, { medida: { unidad: 'KG', milesimas: 1500, precio: 1000 } }), n.renglon('Lata', 2, 100)], fiado: 300, pagos: [{ metodo: 'DEBIT_CARD', monto: 1400 }] });
    expect(await n.stock('Asado')).toBe(8.5);
    const v = await verVenta(venta);
    expect((await devolver(venta, { renglones: [{ itemId: v.renglones.find((r) => r.nombre === 'Asado')!.id, cantidad: 1 }], monto: 1500, metodo: 'DEBIT_CARD' })).status).toBe(200);
    expect(await n.stock('Asado')).toBe(10);
    expect((await verVenta(venta)).devoluciones).toMatchObject([{ monto: 1500, fiado: 300, metodo: 'DEBIT_CARD' }]);
    expect((await n.ok('get', `/clientes/${cliente}`)).cliente.saldo).toBe(0);
    expect((await n.arranque()).caja.porMedio).toEqual(expect.arrayContaining([{ metodo: 'DEBIT_CARD', monto: 200 }]));
    expect((await n.ok('get', `/reportes?${hoy}`)).clientes).toMatchObject([{ nombre: 'Rosa', ventas: 1, total: 1700, fiado: 300 }]);
  }, LARGO);

  it('un cupón descuenta, se cuenta y avisa cuando no correspondía', async () => {
    const { id } = await n.ok('post', '/cupones', { codigo: ' verano 10 ', porcentaje: 10, minimo: 500, usosMax: 1, activo: true });
    expect((await n.pedir('post', '/cupones', { codigo: 'VERANO10', monto: 5, activo: true })).status).toBe(400);
    expect((await n.pedir('post', '/cupones', { codigo: 'DOS', monto: 5, porcentaje: 5, activo: true })).status).toBe(400);
    expect((await n.arranque(n.cajero)).cupones).toMatchObject([{ codigo: 'VERANO10', porcentaje: 10, usos: 0 }]);
    const con = (cupon: number) => ({ renglones: [n.renglon('Lata', 6, 100)], cupon: { id, codigo: 'VERANO10', monto: cupon }, pagos: [{ metodo: 'CASH', monto: 600 - cupon }] });
    const bien = await vender(con(60));
    expect(await verVenta(bien)).toMatchObject({ total: 540, descuento: 0, cupon: { codigo: 'VERANO10', monto: 60 }, avisos: [] });
    // Otra computadora sin internet lo usó igual: la venta entra, con aviso.
    const demas = await vender(con(60));
    expect((await verVenta(demas)).avisos).toEqual(['cupon']);
    expect((await n.arranque()).cupones[0].usos).toBe(2);
    await n.ok('post', `/ventas/${demas}/anular`, {});
    expect((await n.arranque()).cupones[0].usos).toBe(1);
    await n.ok('delete', `/cupones/${id}`);
    expect(await verVenta(bien)).toMatchObject({ cupon: { codigo: 'VERANO10', monto: 60 } });
  }, LARGO);

  it('devolver al proveedor baja el stock y la deuda; lo que ya estaba pago queda a favor', async () => {
    const comprar = async (cantidad: number, pagada: boolean) => (await n.ok('post', '/compras', { proveedor: 'Norte', fecha: dia(0), pagada, renglones: [{ varianteId: n.p.Lata, cantidad, costo: 60, vence: dia(30) }] })).id;
    const debe = async () => (await n.ok('get', '/proveedores')).find((p: { nombre: string }) => p.nombre === 'Norte').debe;
    const stock = (await n.stock('Lata'))!;
    const paga = await comprar(10, true);
    const debida = await comprar(5, false);
    expect(await debe()).toBe(300);
    // Se devuelven 2 de la que se debía: se debe menos.
    await n.ok('post', `/compras/${debida}/devolver`, { renglones: [{ varianteId: n.p.Lata, cantidad: 2 }], reembolso: false });
    expect([await debe(), await n.stock('Lata')]).toEqual([180, stock + 13]);
    // 4 de la que ya estaba paga: esos 240 cubren los 180 y quedan 60 a favor.
    await n.ok('post', `/compras/${paga}/devolver`, { renglones: [{ varianteId: n.p.Lata, cantidad: 4 }], reembolso: false });
    expect(await debe()).toBe(-60);
    expect((await n.pedir('post', `/compras/${paga}/devolver`, { renglones: [{ varianteId: n.p.Lata, cantidad: 7 }], reembolso: false })).status).toBe(400);
    // Una compra nueva usa lo que había a favor.
    await comprar(2, false);
    expect(await debe()).toBe(60);
    // Con reembolso no queda nada a favor.
    await n.ok('post', `/compras/${paga}/devolver`, { renglones: [{ varianteId: n.p.Lata, cantidad: 1 }], reembolso: true });
    expect(await debe()).toBe(60);
    expect(await n.stock('Lata')).toBe(stock + 10 + 5 + 2 - 2 - 4 - 1);
    expect((await n.ok('get', `/reportes?${hoy}`)).proveedores).toMatchObject([{ nombre: 'Norte', compras: 3, total: 600, debe: 60 }]);
    await n.ok('delete', `/entradas/${paga}`);
    expect(await n.stock('Lata')).toBe(stock + 5 + 2 - 2);
  }, LARGO);

  it('la foto se guarda, se cambia y se quita', async () => {
    const cuadrado = (color: string) => sharp({ create: { width: 40, height: 40, channels: 3, background: color } }).png().toBuffer();
    const subir = async (archivo: Buffer, token = n.owner) => n.http().post(`/api/v1/pos/productos/${n.p.Lata}/foto`).set({ Authorization: `Bearer ${token}` }).attach('file', archivo, 'foto.png');
    const foto = async () => (await n.arranque()).productos.find((p: { id: string }) => p.id === n.p.Lata).foto;
    expect((await subir(await cuadrado('red'), n.cajero)).status).toBe(403);
    expect((await subir(Buffer.from('no es una foto'))).status).toBe(400);
    expect(await foto()).toBeNull();
    const primera = await subir(await cuadrado('red'));
    expect(primera.status).toBe(200);
    expect(await foto()).toBe(primera.body.foto);
    const segunda = await subir(await cuadrado('blue'));
    expect(segunda.body.foto).not.toBe(primera.body.foto);
    expect(await foto()).toBe(segunda.body.foto);
    expect(await n.ok('delete', `/productos/${n.p.Lata}/foto`)).toEqual({ foto: null });
    expect(await foto()).toBeNull();
  }, LARGO);

  it('cada permiso abre lo suyo y nada más', async () => {
    const repositor = await n.entrar('repositor', ['pos.sell', 'pos.products']);
    expect((await n.arranque(repositor)).permisos).toEqual({ gestiona: false, descuentos: false, devoluciones: false, productos: true, compras: false, clientes: false, reportes: false });
    expect((await n.arranque(n.cajero)).productos[0].costo).toBeNull();
    const estado = async (metodo: 'get' | 'post' | 'put', ruta: string, cuerpo?: object) => (await n.pedir(metodo, ruta, cuerpo, repositor)).status;
    expect(await estado('get', '/merma')).toBe(200);
    expect(await estado('get', `/productos/${n.p.Lata}/movimientos`)).toBe(200);
    expect(await estado('get', '/compras')).toBe(403);
    expect(await estado('get', `/reportes?${hoy}`)).toBe(403);
    expect(await estado('put', '/config', { anchoTicket: 80 })).toBe(403);
    expect(await estado('post', '/sucursales', { nombre: 'X', deposito: false })).toBe(403);
    // El descuento lo hace quien puede; el del que no puede queda avisado.
    expect((await verVenta(await vender({ renglones: [n.renglon('Lata', 1, 100)], descuento: 10, pagos: [{ metodo: 'CASH', monto: 90 }] }))).avisos).toEqual(['descuento']);
  }, LARGO);
});
