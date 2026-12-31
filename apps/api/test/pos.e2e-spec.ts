import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { createTestApp, closeTestApp } from './helpers/test-app';
import { SEED_USERS } from './helpers/test-users';
import { PrismaService } from '../src/prisma/prisma.service';

// El punto de venta contra Postgres de verdad: lo que ningún mock prueba.
//
// - Reenviar lo mismo no lo repite, tampoco si llega dos veces a la vez.
// - Muchas ventas a la vez: cada una con su número y el stock justo.
// - Una sola caja abierta, y la cuenta de la caja aunque una venta llegue después del cierre.
// - El fiado, la anulación (stock, plata y cuenta) y los permisos.
// - Que un negocio no toque lo de otro.
//
// Usa el negocio seed: le prende el POS y borra todo lo que creó en afterAll.
const POS = '/api/v1/pos';
const uuid = () => crypto.randomUUID();
const LARGO = 90_000;
type Resultado = { id: string; estado: string; motivo?: string; numero?: number; cajaId?: string | null; avisos?: string[] };

describe('Punto de venta (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerToken: string;
  let employeeToken: string;
  let businessId: string;
  let teniaPos = false;
  const productos: Record<string, string> = {}; // nombre → variante
  const ventas: string[] = [];
  const cliente = uuid();
  const caja = uuid();
  const ids: string[] = [cliente];

  const http = () => request(app.getHttpServer());
  const con = (token: string) => ({ Authorization: `Bearer ${token}` });
  const mandar = async (operaciones: Record<string, unknown>[], token = employeeToken): Promise<Resultado[]> => {
    const res = await http().post(`${POS}/sincronizar`).set(con(token)).send({ operaciones: operaciones.map((o) => ({ fecha: new Date().toISOString(), ...o })) });
    expect(res.status).toBe(200);
    return res.body.resultados;
  };
  const venta = (renglones: [string, number, number][], over: Record<string, unknown> = {}) => {
    const total = renglones.reduce((t, [, c, p]) => t + c * p, 0) - Number(over.descuento ?? 0);
    const id = uuid();
    ventas.push(id);
    return {
      tipo: 'venta', id, cajaId: caja, pagos: [{ metodo: 'CASH', monto: total }],
      renglones: renglones.map(([nombre, cantidad, precio]) => ({ varianteId: productos[nombre] ?? null, nombre: `[e2e] ${nombre}`, cantidad, precio })), ...over,
    };
  };
  const stock = async (nombre: string) => (await prisma.variantStock.findFirst({ where: { variantId: productos[nombre] } }))?.quantity ?? null;
  const arranque = async (token = ownerToken) => (await http().get(`${POS}/arranque`).set(con(token)).expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    const entrar = async (u: { email: string; password: string }) => (await http().post('/api/v1/auth/login').send({ email: u.email, password: u.password })).body;
    const o = await entrar(SEED_USERS.owner);
    ownerToken = o.token; businessId = o.business.id;
    employeeToken = (await entrar(SEED_USERS.employee)).token;
    teniaPos = !!(await prisma.posConfig.findUnique({ where: { businessId } }));
  }, LARGO);

  afterAll(async () => {
    if (businessId) {
      const orders = await prisma.posVenta.findMany({ where: { businessId, id: { in: ventas } }, select: { orderId: true } });
      const orderIds = orders.map((x) => x.orderId);
      await prisma.posFiadoMovimiento.deleteMany({ where: { businessId, customerId: { in: ids } } });
      await prisma.stockMovement.deleteMany({ where: { businessId, OR: [{ orderId: { in: orderIds } }, { variantId: { in: Object.values(productos) } }] } });
      await prisma.order.deleteMany({ where: { businessId, id: { in: orderIds } } });
      await prisma.posPromo.deleteMany({ where: { businessId, nombre: { startsWith: '[e2e]' } } });
      await prisma.posCaja.deleteMany({ where: { businessId } });
      await prisma.customer.deleteMany({ where: { businessId, id: { in: ids } } });
      const libre = (await prisma.posConfig.findUnique({ where: { businessId } }))?.varianteLibreId;
      await prisma.product.deleteMany({ where: { businessId, OR: [{ name: { startsWith: '[e2e] POS' } }, ...(libre && !teniaPos ? [{ variants: { some: { id: libre } } }] : [])] } });
      await prisma.category.deleteMany({ where: { businessId, slug: 'e2e-pos' } });
      if (!teniaPos) await prisma.posConfig.deleteMany({ where: { businessId } });
    }
    await closeTestApp();
  }, LARGO);

  it('sin el POS prendido, el módulo no existe', async () => {
    if (!teniaPos) await http().get(`${POS}/arranque`).set(con(ownerToken)).expect(404);
    await http().get(`${POS}/arranque`).expect(401);
    if (!teniaPos) await prisma.posConfig.create({ data: { businessId } });
  });

  it('carga productos con código, y el código no se repite', async () => {
    for (const [nombre, precio, cant, codigo] of [['Gaseosa', 1000, 100, 'e2e-1'], ['Alfajor', 500, 3, 'e2e-2'], ['Fotocopia', 50, null, null]] as const) {
      const res = await http().post(`${POS}/productos`).set(con(ownerToken)).send({ nombre: `[e2e] POS ${nombre}`, precio, stock: cant, codigo, categoria: 'E2E POS' });
      expect(res.status).toBe(201);
      productos[nombre] = res.body.id;
    }
    const otro = await http().post(`${POS}/productos`).set(con(ownerToken)).send({ nombre: '[e2e] POS Copia', precio: 1, codigo: ' e2e-1 ' });
    expect(otro.status).toBe(400);
    expect(otro.body.message).toContain('Gaseosa');
    const a = await arranque();
    expect(a.productos.find((p: { id: string }) => p.id === productos.Gaseosa)).toMatchObject({ codigo: 'e2e-1', precio: 1000, stock: 100 });
    expect(a.productos.find((p: { id: string }) => p.id === productos.Fotocopia)).toMatchObject({ codigo: null, stock: null });
    expect(await prisma.category.count({ where: { businessId, slug: 'e2e-pos' } })).toBe(1);
    // En borrador: no sale en ninguna vidriera.
    expect((await prisma.productVariant.findUnique({ where: { id: productos.Gaseosa }, include: { product: true } }))?.product.status).toBe('DRAFT');
  }, LARGO);

  it('abre la caja una sola vez; otra que se abre a la vez se suma a la que está', async () => {
    expect(await mandar([{ tipo: 'abrir_caja', id: caja, montoInicial: 10000 }])).toMatchObject([{ estado: 'ok', cajaId: caja }]);
    expect(await mandar([{ tipo: 'abrir_caja', id: caja, montoInicial: 10000 }])).toMatchObject([{ estado: 'ok', cajaId: caja }]);
    expect(await mandar([{ tipo: 'abrir_caja', id: uuid(), montoInicial: 5 }])).toMatchObject([{ estado: 'ok', cajaId: caja, avisos: ['caja_ya_abierta'] }]);
    expect(await prisma.posCaja.count({ where: { businessId, cerradaEn: null } })).toBe(1);
  }, LARGO);

  it('vende, descuenta stock y repetir la misma venta no la duplica, tampoco dos veces a la vez', async () => {
    const v = venta([['Gaseosa', 2, 1000], ['Fotocopia', 3, 50]], { recibido: 5000 });
    const [a, b] = await Promise.all([mandar([v]), mandar([v])]);
    const [c] = await mandar([v]);
    expect([a[0].estado, b[0].estado, c.estado]).toEqual(['ok', 'ok', 'ok']);
    expect(new Set([a[0].numero, b[0].numero, c.numero]).size).toBe(1);
    expect(await stock('Gaseosa')).toBe(98);
    expect(await stock('Fotocopia')).toBeNull(); // no se le lleva: no se inventa una fila
    expect(await prisma.payment.count({ where: { businessId, order: { posVenta: { id: v.id } } } })).toBe(1);
  }, LARGO);

  it('diez ventas a la vez: diez números distintos y el stock justo', async () => {
    const antes = (await stock('Gaseosa'))!;
    const rs = (await Promise.all(Array.from({ length: 5 }, () => mandar([venta([['Gaseosa', 1, 1000]]), venta([['Gaseosa', 1, 1000]])])))).flat();
    // Si alguna no consiguió número, la caja la reintenta: acá también.
    const faltan = rs.filter((r) => r.estado !== 'ok');
    expect(faltan).toEqual([]);
    expect(new Set(rs.map((r) => r.numero)).size).toBe(10);
    expect(await stock('Gaseosa')).toBe(antes - 10);
  }, LARGO);

  it('no rechaza una venta por el estado del negocio: la guarda con avisos', async () => {
    const [r] = await mandar([venta([['Alfajor', 5, 400]], { descuento: 100, sinConexion: true })]);
    expect(r.estado).toBe('ok');
    expect([...r.avisos!].sort()).toEqual(['descuento', 'precio', 'stock']);
    expect(await stock('Alfajor')).toBe(-2);
  }, LARGO);

  it('las promociones: se cargan, viajan a la caja y la venta guarda qué descontó cada una', async () => {
    const cuerpo = { nombre: ' [e2e] 2x1 ', lleva: 2, paga: 1, descuento: 100, combina: false, variantes: [productos.Gaseosa, uuid()], categorias: [], desde: null, hasta: null, dias: [], activa: true };
    const guardar = (over: object = {}, token = ownerToken) => http().post(`${POS}/promos`).set(con(token)).send({ ...cuerpo, ...over });
    await guardar({}, employeeToken).expect(403);
    await guardar({ paga: 2 }).expect(400);
    await guardar({ variantes: [uuid()] }).expect(400);
    await guardar({ desde: '2027-02-31' }).expect(400);
    await guardar({ desde: '2027-01-10', hasta: '2027-01-09' }).expect(400);
    const { id } = (await guardar().expect(201)).body;
    try {
      const mia = async () => (await arranque(employeeToken)).promos.find((p: { id: string }) => p.id === id);
      // El producto que no existe se descarta.
      expect(await mia()).toMatchObject({ nombre: '[e2e] 2x1', variantes: [productos.Gaseosa], desde: null, activa: true });

      const vender = async (cantidad: number, promo: number, over: object = {}) => {
        const v = venta([['Gaseosa', cantidad, 1000]], { pagos: [{ metodo: 'CASH', monto: cantidad * 1000 - promo }], promos: [{ id, nombre: '2x1', monto: promo }], ...over });
        Object.assign(v.renglones[0], { promo });
        const [r] = await mandar([v], employeeToken);
        return { v, r };
      };
      const { v, r } = await vender(3, 1000);
      // Quien solo vende no hace descuentos, pero una promoción no es un descuento suyo.
      expect(r).toMatchObject({ estado: 'ok', avisos: [] });
      const orden = await prisma.order.findFirst({ where: { posVenta: { id: v.id } }, include: { items: true } });
      expect([Number(orden!.subtotal), Number(orden!.discountTotal), Number(orden!.total), Number(orden!.items[0].discountAmount)]).toEqual([3000, 1000, 2000, 1000]);
      const { body } = await http().get(`${POS}/ventas`).set(con(ownerToken)).expect(200);
      expect(body.ventas.find((x: { id: string }) => x.id === v.id)).toMatchObject({ subtotal: 3000, descuento: 0, total: 2000, promos: [{ id, nombre: '2x1', monto: 1000 }] });

      // Más de lo que da la promoción: entra igual, con aviso.
      expect((await vender(3, 2000)).r).toMatchObject({ estado: 'ok', avisos: ['promo'] });
      await http().put(`${POS}/promos/${id}`).set(con(ownerToken)).send({ ...cuerpo, desde: '2027-01-01', hasta: '2027-01-31', dias: [6, 0], activa: false }).expect(200);
      expect(await mia()).toMatchObject({ desde: '2027-01-01', hasta: '2027-01-31', dias: [0, 6], activa: false });
      expect((await vender(2, 1000)).r).toMatchObject({ estado: 'ok', avisos: ['promo'] });
      await http().put(`${POS}/promos/${uuid()}`).set(con(ownerToken)).send(cuerpo).expect(404);
      await http().delete(`${POS}/promos/${id}`).set(con(employeeToken)).expect(403);
    } finally {
      await http().delete(`${POS}/promos/${id}`).set(con(ownerToken)).expect(200);
    }
    expect((await arranque()).promos.some((p: { id: string }) => p.id === id)).toBe(false);
  }, LARGO);

  it('por kilo: el stock se lleva en kilos, la venta guarda el peso y anularla lo devuelve', async () => {
    const guardar = (over: object = {}) => ({ nombre: '[e2e] POS Asado', precio: 9876, costo: null, codigo: null, categoria: null, unidad: 'KG', stockMin: 1.5, ...over });
    const { id } = (await http().post(`${POS}/productos`).set(con(ownerToken)).send(guardar({ stock: 10.5 })).expect(201)).body;
    productos.Asado = id;
    const mio = async () => (await arranque()).productos.find((p: { id: string }) => p.id === id);
    expect(await mio()).toMatchObject({ unidad: 'KG', stock: 10.5, stockMin: 1.5 });
    const pesada = (importe: number, milesimas: number) => {
      const v = venta([['Asado', 1, importe]]);
      Object.assign(v.renglones[0], { medida: { unidad: 'KG', milesimas, precio: 9876 } });
      return v;
    };
    const a = pesada(12345, 1250);
    expect((await mandar([a, pesada(5000, 506)])).map((r) => [r.estado, r.avisos])).toEqual([['ok', []], ['ok', []]]);
    expect(await mio()).toMatchObject({ stock: 8.744 });
    expect(await stock('Asado')).toBe(8744);
    const { body } = await http().get(`${POS}/ventas`).set(con(ownerToken)).expect(200);
    expect(body.ventas.find((x: { id: string }) => x.id === a.id)).toMatchObject({ total: 12345, renglones: [{ cantidad: 1, precio: 12345, medida: { unidad: 'KG', milesimas: 1250, precio: 9876 } }] });
    await http().post(`${POS}/ventas/${a.id}/anular`).set(con(ownerToken)).expect((r) => expect(r.status).toBeLessThan(300));
    expect(await mio()).toMatchObject({ stock: 9.994 });
    // El número de la balanza es el mismo con ceros adelante.
    await http().put(`${POS}/productos/${id}`).set(con(ownerToken)).send(guardar({ codigo: '98071' })).expect(200);
    await http().post(`${POS}/productos`).set(con(ownerToken)).send(guardar({ codigo: '098071' })).expect(400);
    // Contar en kilos, y pasar a unidades: 7 siguen siendo 7.
    await http().post(`${POS}/productos/${id}/stock`).set(con(ownerToken)).send({ accion: 'contar', cantidad: 7 }).expect((r) => expect(r.body.stock).toBe(7));
    await http().put(`${POS}/productos/${id}`).set(con(ownerToken)).send(guardar({ unidad: null, stockMin: 2 })).expect(200);
    expect(await mio()).toMatchObject({ unidad: null, stock: 7, stockMin: 2 });
    await http().post(`${POS}/productos/${id}/stock`).set(con(ownerToken)).send({ accion: 'sumar', cantidad: 1.5 }).expect(400);
  }, LARGO);

  it('las etiquetas de la balanza se guardan con la configuración y viajan a la caja', async () => {
    const balanza = [{ prefijo: '20', codigo: 4, dato: 'peso', decimales: 3 }];
    const poner = (b: unknown) => http().put(`${POS}/config`).set(con(ownerToken)).send({ anchoTicket: 80, balanza: b });
    await poner([{ ...balanza[0], codigo: 9 }]).expect(400);
    await poner([balanza[0], balanza[0]]).expect(400);
    await poner(balanza).expect(200);
    expect((await arranque(employeeToken)).config.balanza).toEqual(balanza);
    await poner(undefined).expect(200);
    expect((await arranque()).config.balanza).toEqual(balanza);
    await poner([]).expect(200);
  }, LARGO);

  it('un importe libre y un producto que ya no existe entran igual, sin tocar stock', async () => {
    const v = venta([['Libre', 1, 700]]);
    const fantasma = venta([['Libre', 1, 300]]);
    fantasma.renglones[0].varianteId = uuid() as never;
    const rs = await mandar([v, fantasma]);
    expect(rs.map((r) => r.estado)).toEqual(['ok', 'ok']);
    expect(rs[1].avisos).toContain('producto');
    const items = await prisma.orderItem.findMany({ where: { order: { posVenta: { id: { in: [v.id, fantasma.id] } } } } });
    expect(items.every((i) => i.isConcept)).toBe(true);
    // La variante escondida no se ofrece para vender.
    expect((await arranque()).productos.some((p: { nombre: string }) => p.nombre === 'Importe libre')).toBe(false);
  }, LARGO);

  it('una operación mala no frena a las demás', async () => {
    const buena = venta([['Gaseosa', 1, 1000]]);
    const rs = await mandar([{ tipo: 'venta', id: uuid(), renglones: [] }, { basura: true }, buena]);
    expect(rs.map((r) => r.estado)).toEqual(['rechazada', 'rechazada', 'ok']);
    expect(rs[0].motivo).toBe('La venta no tiene productos.');
  }, LARGO);

  it('fía a un cliente nuevo cargado sin internet, cobra una parte y la cuenta da', async () => {
    const v = venta([['Gaseosa', 5, 1000]], { clienteId: cliente, fiado: 3000, pagos: [{ metodo: 'TRANSFER', monto: 2000 }] });
    const cobro = { tipo: 'cobro_fiado', id: uuid(), clienteId: cliente, cajaId: caja, monto: 1000, metodo: 'CASH' };
    const rs = await mandar([{ tipo: 'cliente', id: cliente, nombre: '[e2e] Vecina' }, v, cobro, cobro]);
    expect(rs.map((r) => r.estado)).toEqual(['ok', 'ok', 'ok', 'ok']);
    const { body } = await http().get(`${POS}/clientes/${cliente}`).set(con(employeeToken)).expect(200);
    expect(body.cliente).toMatchObject({ saldo: 2000 });
    expect(body.movimientos.map((m: { tipo: string; monto: number }) => [m.tipo, m.monto]).sort()).toEqual([['CARGO', 3000], ['PAGO', -1000]]);
    // Con límite, pasarse queda avisado.
    await http().put(`${POS}/clientes/${cliente}`).set(con(ownerToken)).send({ nombre: '[e2e] Vecina', limite: 2500 }).expect(200);
    const [r] = await mandar([venta([['Gaseosa', 1, 1000]], { clienteId: cliente, fiado: 1000, pagos: [] })]);
    expect(r).toMatchObject({ estado: 'ok', avisos: ['limite'] });
  }, LARGO);

  it('anular devuelve stock, plata y fiado, una sola vez; y solo quien gestiona', async () => {
    const v = venta([['Gaseosa', 4, 1000]], { clienteId: cliente, fiado: 1500, pagos: [{ metodo: 'CASH', monto: 2500 }] });
    await mandar([v]);
    const antes = { stock: (await stock('Gaseosa'))!, caja: (await arranque()).caja.esperado };
    await http().post(`${POS}/ventas/${v.id}/anular`).set(con(employeeToken)).expect(403);
    const dos = await Promise.all([1, 2].map(() => http().post(`${POS}/ventas/${v.id}/anular`).set(con(ownerToken))));
    expect(dos.map((x) => x.status)).toEqual([200, 200]);
    expect(await stock('Gaseosa')).toBe(antes.stock + 4);
    const a = await arranque();
    expect(a.caja.esperado).toBe(antes.caja - 2500);
    expect(a.clientes.find((c: { id: string }) => c.id === cliente).saldo).toBe(3000);
  }, LARGO);

  it('la caja: movimientos, cierre, y una venta que llega después del cierre', async () => {
    await mandar([
      { tipo: 'movimiento', id: uuid(), cajaId: caja, clase: 'INGRESO', monto: 2000, concepto: 'Cambio' },
      { tipo: 'movimiento', id: uuid(), cajaId: caja, clase: 'RETIRO', monto: 500, concepto: 'Hielo' },
    ]);
    const { caja: c } = await arranque();
    // Recontado a mano desde la base, sin pasar por el resumen.
    const pagos = await prisma.payment.findMany({ where: { businessId, method: 'CASH', order: { posVenta: { cajaId: caja, anuladaEn: null } } } });
    expect(c.esperado).toBe(10000 + pagos.reduce((t, p) => t + Number(p.amount), 0) + 1000 + 2000 - 500);

    await mandar([{ tipo: 'cerrar_caja', id: uuid(), cajaId: caja, contado: c.esperado - 200, nota: 'Falta' }]);
    const cierre = async () => (await http().get(`${POS}/cajas`).set(con(ownerToken)).expect(200)).body.find((x: { id: string }) => x.id === caja);
    expect(await cierre()).toMatchObject({ contado: c.esperado - 200, diferencia: -200 });
    expect((await arranque()).caja).toBeNull();

    // Estaba en la cola de una caja sin internet: es de esa caja, y la diferencia se corrige sola.
    const [tarde] = await mandar([venta([['Gaseosa', 1, 1000]], { sinConexion: true })]);
    expect(tarde).toMatchObject({ estado: 'ok', cajaId: caja });
    expect(await cierre()).toMatchObject({ diferencia: -1200 });

    // Sin ninguna caja abierta, la venta entra igual y avisa.
    const [suelta] = await mandar([venta([['Gaseosa', 1, 1000]], { cajaId: null })]);
    expect(suelta).toMatchObject({ estado: 'ok', cajaId: null, avisos: ['caja'] });
  }, LARGO);

  it('las ventas del día suman lo que se vendió, sin las anuladas', async () => {
    const { body } = await http().get(`${POS}/ventas`).set(con(employeeToken)).expect(200);
    const mias = body.ventas.filter((v: { id: string }) => ventas.includes(v.id));
    expect(mias.filter((v: { anulada: unknown }) => v.anulada)).toHaveLength(2);
    expect(body.resumen.total).toBe(body.ventas.filter((v: { anulada: unknown }) => !v.anulada).reduce((t: number, v: { total: number }) => t + v.total, 0));
  }, LARGO);

  it('el stock se suma, se cuenta y se deja de llevar', async () => {
    const mover = (cuerpo: object, token = ownerToken) => http().post(`${POS}/productos/${productos.Alfajor}/stock`).set(con(token)).send(cuerpo);
    expect((await mover({ accion: 'sumar', cantidad: 12 })).body.stock).toBe(10);
    expect((await mover({ accion: 'contar', cantidad: 7 })).body.stock).toBe(7);
    expect((await mover({ accion: 'dejar' })).body.stock).toBeNull();
    expect((await mover({ accion: 'sumar', cantidad: 1 }, employeeToken)).status).toBe(403);
    const mov = await prisma.stockMovement.findMany({ where: { variantId: productos.Alfajor }, orderBy: { createdAt: 'desc' }, take: 2 });
    expect(mov.map((x) => [x.type, x.quantity])).toEqual([['AJUSTE', -3], ['ENTRADA', 12]]);
  }, LARGO);

  it('no toca lo de otro negocio: ni un id ajeno ni un cliente ajeno', async () => {
    const ajeno = await prisma.customer.findFirst({ where: { businessId: { not: businessId } }, select: { id: true } });
    const producto = await prisma.productVariant.findFirst({ where: { product: { businessId: { not: businessId }, deletedAt: null } }, include: { stock: true } });
    if (ajeno) {
      expect(await mandar([{ tipo: 'cliente', id: ajeno.id, nombre: 'x' }])).toMatchObject([{ estado: 'rechazada' }]);
      expect(await mandar([{ tipo: 'cobro_fiado', id: uuid(), clienteId: ajeno.id, monto: 1, metodo: 'CASH' }])).toMatchObject([{ estado: 'rechazada' }]);
      await http().get(`${POS}/clientes/${ajeno.id}`).set(con(ownerToken)).expect(404);
    }
    if (producto) {
      const v = venta([['Libre', 1, 10]]);
      v.renglones[0].varianteId = producto.id as never;
      expect((await mandar([v]))[0].avisos).toContain('producto');
      const despues = await prisma.productVariant.findUnique({ where: { id: producto.id }, include: { stock: true } });
      expect(despues?.stock.map((s) => s.quantity)).toEqual(producto.stock.map((s) => s.quantity));
      await http().put(`${POS}/productos/${producto.id}`).set(con(ownerToken)).send({ nombre: 'x', precio: 1 }).expect(404);
    }
  }, LARGO);

  it('el subrubro, las funciones y los datos del negocio se cambian desde el panel; quien solo vende no puede', async () => {
    const antes = await arranque();
    const tel = (await prisma.businessConfig.findUnique({ where: { businessId } }))?.whatsapp ?? null;
    const poner = (ruta: string, cuerpo: Record<string, unknown>, token = ownerToken) => http().put(`${POS}/${ruta}`).set(con(token)).send(cuerpo);
    try {
      await poner('config', { anchoTicket: 58, leyendaTicket: null, subrubros: ['verduleria', 'kiosco'], modulos: ['peso', 'fiado'], vista: 'lista' }).expect(200);
      const b = await arranque();
      expect(b.negocio.subrubros).toEqual(['verduleria', 'kiosco']);
      expect(b.config).toEqual({ anchoTicket: 58, leyendaTicket: null, balanza: [], puestos: [], modulos: ['peso', 'fiado'], vista: 'lista', avisosApagados: [] });
      // Lo que no viene queda igual.
      await poner('config', { anchoTicket: 80 }).expect(200);
      expect((await arranque()).config.modulos).toEqual(['peso', 'fiado']);
      await poner('config', { anchoTicket: 80, subrubros: [] }).expect(400);
      await poner('config', { anchoTicket: 80, modulos: ['cualquiera'] }).expect(400);
      await poner('negocio', { nombre: ' [e2e] Nombre ', direccion: 'Av. Siempre Viva 1', telefono: null }).expect(200);
      expect((await arranque()).negocio).toMatchObject({ nombre: '[e2e] Nombre', direccion: 'Av. Siempre Viva 1', telefono: null });
      await poner('negocio', { nombre: ' ' }).expect(400);
      await poner('negocio', { nombre: 'Otro' }, employeeToken).expect(403);
      await poner('config', { anchoTicket: 80 }, employeeToken).expect(403);
    } finally {
      await poner('negocio', { nombre: antes.negocio.nombre, direccion: antes.negocio.direccion, telefono: tel }).expect(200);
      await prisma.business.update({ where: { id: businessId }, data: { subrubros: antes.negocio.subrubros } });
    }
  }, LARGO);

  it('borrar un producto lo saca de la caja y conserva sus ventas', async () => {
    await http().delete(`${POS}/productos/${productos.Fotocopia}`).set(con(ownerToken)).expect(200);
    expect((await arranque()).productos.some((p: { id: string }) => p.id === productos.Fotocopia)).toBe(false);
    expect(await prisma.orderItem.count({ where: { variantId: productos.Fotocopia } })).toBe(1);
  }, LARGO);
});
