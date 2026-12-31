import { dia, NegocioPos, uuid } from './helpers/negocio-pos';

// Varias sucursales y un depósito: cada una con su stock, su caja y sus ventas, y la mercadería que pasa entre ellas.
const LARGO = 120_000;
const hoy = `desde=${dia(0)}&hasta=${dia(0)}`;

describe('Punto de venta: sucursales y depósitos (e2e)', () => {
  const n = new NegocioPos();
  type Venta = { id: string };
  const ventas = async (): Promise<Venta[]> => (await n.ok('get', '/ventas')).ventas;
  const verVenta = async (id: string) => (await ventas()).find((v) => v.id === id);
  const vender = async (mas: object) => {
    const id = uuid();
    const [r] = await n.mandar([{ tipo: 'venta', id, descuento: 0, fiado: 0, promos: [], ...mas }]);
    if (r.estado !== 'ok') throw new Error(JSON.stringify(r));
    return id;
  };

  beforeAll(async () => {
    await n.crear();
    await n.cargar('Lata', { precio: 100, costo: 60, stock: 12 });
    await n.cargar('Queso', { precio: 8000, stock: 2.5, unidad: 'KG' });
    await n.cargar('Fernet', { precio: 9000, costo: 6000, stock: 4 });
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
    await vender({ cajaId: n.caja, renglones: [n.renglon('Lata', 1, 100)], pagos: [{ metodo: 'CASH', monto: 100 }] });
    await n.ok('post', '/vencimientos', { varianteId: n.p.Lata, vence: dia(20), cantidad: 6 });
  }, LARGO);
  afterAll(() => n.borrar(), LARGO);

  it('cada sucursal tiene su stock, su caja y sus ventas; la mercadería pasa de una a otra', async () => {
    const stock = (await n.stock('Lata'))!;
    const { id: centro } = await n.ok('post', '/sucursales', { nombre: 'Centro', direccion: 'Mitre 10', deposito: false });
    const { id: deposito } = await n.ok('post', '/sucursales', { nombre: 'Depósito', deposito: true });
    expect((await n.pedir('post', '/sucursales', { nombre: 'centro', deposito: false })).status).toBe(400);
    const { sucursal: principal, sucursales } = await n.arranque();
    expect(sucursales.map((s: { nombre: string }) => s.nombre)).toEqual(['Principal', 'Centro', 'Depósito']);

    const pase = (cantidad: number, desde = principal, hasta = centro) => n.pedir('post', '/pases', { desde, hasta, renglones: [{ varianteId: n.p.Lata, cantidad }] });
    expect((await pase(stock + 1)).status).toBe(422);
    expect((await pase(5, centro, principal)).status).toBe(422); // ahí no se le lleva el stock
    // Dos pases a la vez que juntos se pasan: entra uno solo.
    const estados = (await Promise.all([pase(stock - 2), pase(stock - 2)])).map((r) => r.status);
    expect(estados.sort()).toEqual([201, 422]);
    expect(await n.stock('Lata')).toBe(2);
    // Los vencimientos viajan con la mercadería.
    const vencen = async () => (await n.ok('get', '/vencimientos')).reduce((t: number, l: { queda: number }) => t + l.queda, 0);
    const aca = await vencen();
    n.sucursal = centro;
    expect(await vencen()).toBeGreaterThan(0);
    expect(aca).toBe(2);
    expect(await n.stock('Lata')).toBe(stock - 2);
    expect(await n.arranque()).toMatchObject({ sucursal: centro, caja: null, negocio: { direccion: 'Mitre 10' } });

    // Su propia caja principal, abierta a la vez que la otra.
    const caja = uuid();
    await n.mandar([{ tipo: 'abrir_caja', id: caja, montoInicial: 0 }]);
    const venta = await vender({ cajaId: caja, renglones: [n.renglon('Lata', 3, 100)], pagos: [{ metodo: 'CASH', monto: 300 }] });
    expect((await ventas()).map((v) => v.id)).toEqual([venta]);
    expect((await n.arranque()).caja).toMatchObject({ id: caja, sucursal: 'Centro', esperado: 300 });
    n.sucursal = '';
    expect(await verVenta(venta)).toBeUndefined();
    expect(await n.stock('Lata')).toBe(2);
    // Una venta hecha allá y mandada después, con la computadora ya puesta en la principal, va a donde se hizo.
    await vender({ sucursal: centro, cajaId: caja, renglones: [n.renglon('Lata', 1, 100)], pagos: [{ metodo: 'CASH', monto: 100 }] });
    expect(await n.stock('Lata')).toBe(2);
    expect(await n.ok('get', `/productos/${n.p.Lata}/sucursales`)).toMatchObject([{ stock: 2 }, { nombre: 'Centro', stock: stock - 6 }, { nombre: 'Depósito', stock: null }]);

    const { pases: _, ...reportes } = { pases: await n.ok('get', '/pases'), solo: await n.ok('get', `/reportes?${hoy}&sucursal=${centro}`), todo: await n.ok('get', `/reportes?${hoy}`) };
    expect(reportes.solo).toMatchObject({ ventas: 2, total: 400 });
    expect(reportes.todo.sucursales.map((s: { nombre: string }) => s.nombre).sort()).toEqual(['Centro', 'Principal']);
    // Ya se vendió una parte: no se puede deshacer entero.
    const [hecho] = await n.ok('get', '/pases');
    expect((await n.pedir('post', `/pases/${hecho.id}/deshacer`)).status).toBe(422);

    // Se cierra la sucursal solo sin caja abierta y sin mercadería.
    expect((await n.pedir('delete', `/sucursales/${centro}`)).status).toBe(422);
    n.sucursal = centro;
    await n.mandar([{ tipo: 'cerrar_caja', cajaId: caja, contado: 390 }]);
    n.sucursal = '';
    expect((await n.pedir('delete', `/sucursales/${centro}`)).status).toBe(422);
    const alDeposito = await pase(stock - 6, centro, deposito);
    expect(alDeposito.status).toBe(201);
    await n.ok('post', `/pases/${alDeposito.body.id}/deshacer`);
    await n.ok('post', `/pases/${alDeposito.body.id}/deshacer`); // otra vez: no hace nada
    expect((await pase(stock - 6, centro, deposito)).status).toBe(201);
    await n.ok('delete', `/sucursales/${centro}`);
    expect((await n.pedir('delete', `/sucursales/${principal}`)).status).toBe(400);
    // Una computadora que quedó en la que se cerró sigue andando, en la principal.
    n.sucursal = centro;
    expect((await n.arranque()).sucursal).toBe(principal);
    n.sucursal = '';

    expect(await n.ok('get', `/reportes/cajas?${hoy}`)).toMatchObject([{ sucursal: 'Centro', ventas: 2, total: 400, esperado: 400, contado: 390, diferencia: -10 }]);
    const mercaderia = await n.ok('get', `/reportes/stock?${hoy}`);
    expect(mercaderia.quietos.map((p: { nombre: string }) => p.nombre).sort()).toEqual(['Fernet', 'Queso']);
    expect(mercaderia).toMatchObject({ productos: 3, sinCosto: 1, costo: (stock - 4) * 60 + 24000 });
  }, LARGO);
});
