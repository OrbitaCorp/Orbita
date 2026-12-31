import { dia, NegocioPos, uuid } from './helpers/negocio-pos';

// A quién se le compra, lo que se le debe, lo que cuesta tener abierto y por qué se movió el stock, contra Postgres.
const LARGO = 90_000;

describe('Punto de venta: proveedores, gastos y stock (e2e)', () => {
  const n = new NegocioPos();
  type P = { id: string; nombre: string; compras: number; total: number; debe: number; ultima: string | null };
  const proveedor = async (nombre: string): Promise<P> => (await n.ok('get', '/proveedores')).find((x: P) => x.nombre === nombre);
  const comprar = (cantidad: number, fecha: string, pagada = false) =>
    n.ok('post', '/compras', { proveedor: 'Norte', fecha, pagada, renglones: [{ varianteId: n.p.Lata, cantidad, costo: 100 }] });

  beforeAll(async () => {
    await n.crear();
    await n.cargar('Lata', { precio: 300, costo: 100, stock: 10 });
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
  }, LARGO);
  afterAll(() => n.borrar(), LARGO);

  it('un proveedor se carga, no se repite, y se borra solo si nunca se le compró', async () => {
    const { id } = await n.ok('post', '/proveedores', { nombre: 'Norte', telefono: '3757111111' });
    expect((await n.pedir('post', '/proveedores', { nombre: 'norte' })).status).toBe(409);
    const { id: otro } = await n.ok('post', '/proveedores', { nombre: 'Sur' });
    expect((await n.pedir('put', `/proveedores/${otro}`, { nombre: 'NORTE' })).status).toBe(409);
    await n.ok('put', `/proveedores/${id}`, { nombre: 'Norte', contacto: 'Ana' });
    expect(await proveedor('Norte')).toMatchObject({ contacto: 'Ana', telefono: null, compras: 0, debe: 0, ultima: null });
    await n.ok('delete', `/proveedores/${otro}`);
    expect(await proveedor('Sur')).toBeUndefined();
    expect((await n.pedir('delete', `/proveedores/${otro}`)).status).toBe(404);
  }, LARGO);

  it('un pago cubre primero lo más viejo, y no puede ser más de lo que se debe', async () => {
    const nueva = await comprar(3, dia(0));
    const vieja = await comprar(2, dia(-5));
    await comprar(1, dia(-1), true);
    const { id } = await proveedor('Norte');
    expect(await proveedor('Norte')).toMatchObject({ compras: 3, total: 600, debe: 500, ultima: dia(0) });
    expect((await n.pedir('post', `/proveedores/${id}/pagar`, { monto: 501 })).status).toBe(422);
    await n.ok('post', `/proveedores/${id}/pagar`, { monto: 250.5 });
    const pagado = async () => { const c = await n.ok('get', `/proveedores/${id}/compras`); return [vieja, nueva].map((x) => c.find((e: { id: string }) => e.id === x.id).pagado); };
    expect(await pagado()).toEqual([200, 50.5]);
    // Dos pagos a la vez por todo lo que falta: entra uno solo.
    const estados = (await Promise.all([1, 2].map(() => n.pedir('post', `/proveedores/${id}/pagar`, { monto: 249.5 })))).map((r) => r.status);
    expect(estados.filter((s) => s < 300)).toHaveLength(1);
    expect([await pagado(), (await proveedor('Norte')).debe]).toEqual([[200, 300], 0]);
    expect((await n.pedir('delete', `/proveedores/${id}`)).status).toBe(422);
  }, LARGO);

  it('los gastos se suman por categoría y llegan al reporte, sin mezclarse con las compras', async () => {
    const { id } = await n.ok('post', '/gastos', { fecha: dia(0), categoria: 'Luz', detalle: 'Bimestre', monto: 1000 });
    await n.ok('post', '/gastos', { fecha: dia(-1), categoria: 'luz', monto: 500.25 });
    await n.ok('post', '/gastos', { fecha: dia(-1), categoria: 'Alquiler', monto: 5000 });
    await n.ok('post', '/gastos', { fecha: dia(-40), categoria: 'Alquiler', monto: 4000 });
    expect((await n.pedir('post', '/gastos', { fecha: dia(0), categoria: 'Luz', monto: 0 })).status).toBe(400);
    const lista = await n.ok('get', `/gastos?desde=${dia(-10)}&hasta=${dia(0)}`);
    expect(lista).toMatchObject({ total: 6500.25, porCategoria: [{ nombre: 'Alquiler', total: 5000 }, { nombre: 'Luz', total: 1500.25 }] });
    expect(lista.gastos).toHaveLength(3);
    expect((await n.pedir('get', `/gastos?desde=${dia(0)}&hasta=${dia(-1)}`)).status).toBe(400);
    await n.ok('put', `/gastos/${id}`, { fecha: dia(0), categoria: 'Luz', monto: 2000 });
    expect(await n.ok('get', `/reportes?desde=${dia(-10)}&hasta=${dia(0)}`)).toMatchObject({ gastos: 7500.25, compras: 600, porGasto: [{ nombre: 'Alquiler', total: 5000 }, { nombre: 'Luz', total: 2500.25 }] });
    await n.ok('delete', `/gastos/${id}`);
    expect((await n.pedir('delete', `/gastos/${id}`)).status).toBe(404);
  }, LARGO);

  it('cada cosa que mueve el stock queda anotada, y las compras de un cliente en su cuenta', async () => {
    const cliente = uuid();
    await n.mandar([
      { tipo: 'cliente', id: cliente, nombre: 'Marta' },
      { tipo: 'venta', cajaId: n.caja, clienteId: cliente, renglones: [n.renglon('Lata', 2, 300)], pagos: [{ metodo: 'QR', monto: 600 }] },
    ]);
    await n.ok('post', '/merma', { varianteId: n.p.Lata, cantidad: 1, motivo: 'Se rompió' });
    const movimientos = await n.ok('get', `/productos/${n.p.Lata}/movimientos`);
    expect(movimientos.slice(0, 2).map((m: { cantidad: number }) => m.cantidad)).toEqual([-1, -2]);
    expect(movimientos[0].motivo).toContain('Se rompió');
    expect(movimientos.reduce((t: number, m: { cantidad: number }) => t + m.cantidad, 0)).toBe(await n.stock('Lata'));
    // Lo fiado también es parte de lo vendido.
    await n.mandar([{ tipo: 'venta', cajaId: n.caja, clienteId: cliente, renglones: [n.renglon('Lata', 1, 300)], pagos: [{ metodo: 'QR', monto: 100 }], fiado: 200 }]);
    const r = await n.ok('get', `/reportes?desde=${dia(-1)}&hasta=${dia(0)}`);
    expect([r.total, r.fiado, r.medios]).toEqual([900, 200, [{ metodo: 'QR', monto: 700 }]]);
    const { compras } = await n.ok('get', `/clientes/${cliente}`);
    expect(compras).toMatchObject({ cantidad: 2, total: 900, ultimas: [{ total: 300, detalle: '1 Lata' }, { total: 600, detalle: '2 Lata' }] });
  }, LARGO);

  it('quien solo vende no entra, y no se toca lo de otro negocio', async () => {
    for (const ruta of ['/proveedores', `/gastos?desde=${dia(0)}&hasta=${dia(0)}`, `/productos/${n.p.Lata}/movimientos`]) expect([ruta, (await n.pedir('get', ruta, undefined, n.cajero)).status]).toEqual([ruta, 403]);
    const ajeno = await n.prisma.business.create({ data: { name: 'Ajeno e2e', industry: 'pos', subrubros: ['super'], subdomain: `e2e-ajeno-${n.marca}`, mode: 'FULL', isActive: true, isTest: true } });
    try {
      const s = await n.prisma.supplier.create({ data: { businessId: ajeno.id, name: 'De otro' } });
      const g = await n.prisma.posGasto.create({ data: { businessId: ajeno.id, fecha: new Date(dia(0)), categoria: 'Luz', monto: 1 } });
      expect(await proveedor('De otro')).toBeUndefined();
      const pedidos: ['put' | 'post' | 'delete', string, object?][] = [
        ['put', `/proveedores/${s.id}`, { nombre: 'Mío' }], ['post', `/proveedores/${s.id}/pagar`, { monto: 1 }], ['delete', `/proveedores/${s.id}`],
        ['put', `/gastos/${g.id}`, { fecha: dia(0), categoria: 'X', monto: 9 }], ['delete', `/gastos/${g.id}`],
      ];
      for (const [m, ruta, cuerpo] of pedidos) expect([m, ruta, (await n.pedir(m, ruta, cuerpo)).status]).toEqual([m, ruta, 404]);
      expect(await n.ok('get', `/proveedores/${s.id}/compras`).catch(() => [])).toEqual([]);
      expect((await n.prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })).name).toBe('De otro');
      expect(Number((await n.prisma.posGasto.findUniqueOrThrow({ where: { id: g.id } })).monto)).toBe(1);
    } finally {
      await n.prisma.posGasto.deleteMany({ where: { businessId: ajeno.id } });
      await n.prisma.supplier.deleteMany({ where: { businessId: ajeno.id } });
      await n.prisma.business.delete({ where: { id: ajeno.id } });
    }
  }, LARGO);
});
