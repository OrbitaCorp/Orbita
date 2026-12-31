import { NegocioPos, uuid } from './helpers/negocio-pos';
import { CloverSimulado } from './helpers/clover-simulado';

// El importe mandado a un aparato Clover, contra Postgres y el simulador (test/helpers/clover-simulado.ts).
const LARGO = 90_000;
const FLEX = 'C030UQ71040001';
const MINI = 'C045UQ71040002';
const VUELTA = 'http://localhost:3000/api/v1/pos/clover/vuelta';

describe('Punto de venta: cobrar con Clover (e2e)', () => {
  const n = new NegocioPos();
  const cl = new CloverSimulado();
  const antes = { CLOVER_API_URL: process.env.CLOVER_API_URL, CLOVER_VUELTA: process.env.CLOVER_VUELTA };
  const pedir = (metodo: 'get' | 'post' | 'put' | 'delete', ruta: string, cuerpo?: object, token = n.cajero) => n.pedir(metodo, ruta, cuerpo, token);
  const ver = async (id: string) => (await pedir('get', `/cobros/${id}`)).body;
  const cobro = (monto: number, mas: object = {}) => ({ id: uuid(), monto, medio: 'DEBIT_CARD', proveedor: 'CLOVER', ...mas });
  const cobrar = async (monto: number, mas: object = {}) => {
    const cuerpo = cobro(monto, mas);
    const r = await pedir('post', '/cobros', cuerpo);
    expect(r).toMatchObject({ status: 200, body: { id: cuerpo.id, estado: 'PENDIENTE', proveedor: 'CLOVER', imagen: null, dudoso: false } });
    return cuerpo.id;
  };
  /** La respuesta de Clover se anota sola, un instante después. */
  const hasta = async (id: string, estado: string) => {
    for (let i = 0; i < 20; i++) { const c = await ver(id); if (c.estado === estado) return c; await new Promise((r) => { setTimeout(r, 200); }); }
    return ver(id);
  };
  const devolver = (id: string) => pedir('post', `/cobros/${id}/devolver`, {}, n.owner);
  const suBase = () => ({ where: { businessId: n.businessId } });
  const guardada = () => n.prisma.posClover.findUniqueOrThrow(suBase());
  const vencerPermiso = () => n.prisma.posClover.update({ ...suBase(), data: { vence: new Date(Date.now() - 1000) } });
  const abrir = (url: string, galleta = '') => n.http().get(new URL(url).pathname + new URL(url).search).set('Cookie', galleta).redirects(0);
  /** Lo que hace el navegador del propietario, hasta volver al panel. */
  const autorizar = async () => {
    const { ir } = (await pedir('get', '/clover/conectar', undefined, n.owner)).body;
    const uno = await abrir(ir);
    const galleta = String(uno.headers['set-cookie'][0]).split(';')[0];
    const dos = await fetch(uno.headers.location, { redirect: 'manual' });
    const tres = await abrir(dos.headers.get('location')!, galleta);
    const f = new URLSearchParams(new URL(tres.headers.location).hash.slice(1));
    return { uno, tres, galleta, datos: { vinculo: f.get('clover'), comercio: f.get('comercio'), code: f.get('code') } };
  };

  beforeAll(async () => {
    process.env.CLOVER_API_URL = await cl.prender();
    process.env.CLOVER_VUELTA = VUELTA;
    await n.crear();
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
  }, LARGO);
  afterAll(async () => {
    for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await cl.apagar();
    await n.borrar();
  }, LARGO);

  it('se vincula autorizando en Clover, con la sesión de quien empezó, y los permisos quedan cifrados', async () => {
    expect((await pedir('get', '/clover/conectar')).status).toBe(403);
    expect((await pedir('get', '/clover', undefined, n.owner)).body).toEqual({ disponible: true, conectada: false, cuenta: null, posnets: {} });
    const { uno, tres, galleta, datos } = await autorizar();
    expect(uno.headers['set-cookie'][0]).toMatch(/^__session=.+HttpOnly; SameSite=Lax/);
    expect(new URL(uno.headers.location).searchParams.get('redirect_uri')).toBe(VUELTA);
    expect(tres.headers.location).toContain('/panel/pos?vista=configuracion&en=cobros#clover=');
    // Recién instalada, Clover manda por el otro lado: hay que pedirle el permiso de nuevo.
    expect((await abrir(`${VUELTA}/abrir`, galleta)).headers.location).toContain('/oauth/v2/authorize');
    for (const sin of ['', '__session=otra.cosa']) expect((await abrir(`${VUELTA}/abrir`, sin)).headers.location).toMatch(/\/panel$/);
    expect((await abrir(`${VUELTA}/ir/inventado.x`)).headers.location).toMatch(/\/panel$/);
    expect((await abrir(`${VUELTA}?merchant_id=x&code=y`)).headers.location).toMatch(/\/panel$/);
    // Con el enlace de otro negocio no se vincula nada, y tampoco cambiándole el comercio.
    const otro = new NegocioPos();
    await otro.crear();
    try { expect((await pedir('post', '/clover', datos, otro.owner)).status).toBe(400); } finally {
      const { limpiarNegocios } = await import('./helpers/limpiar-negocio');
      await limpiarNegocios(n.prisma, [otro.businessId]);
    }
    expect((await pedir('post', '/clover', { ...datos, vinculo: 'x.y' }, n.owner)).status).toBe(400);
    expect((await pedir('post', '/clover', { ...datos, comercio: 'AJENO' }, n.owner)).status).toBe(422);
    expect(await n.prisma.posClover.count(suBase())).toBe(0);
    const { datos: bien } = await autorizar();
    expect((await pedir('post', '/clover', bien, n.owner)).body).toEqual({ disponible: true, conectada: true, cuenta: 'Comercio de prueba', posnets: {} });
    expect((await guardada()).renovacion).not.toContain(cl.renovacion!);
    expect((await pedir('post', '/clover', bien, n.owner)).status).toBe(422); // el código sirve una vez
  }, LARGO);

  it('cada caja tiene su aparato, y uno solo', async () => {
    expect((await pedir('post', '/cobros', cobro(100))).body.message).toContain('no tiene un Clover');
    expect((await pedir('get', '/clover/posnets', undefined, n.owner)).body).toEqual([{ serie: FLEX, nombre: 'Clover Flex 3 terminado en 0001', puestos: [] }, { serie: MINI, nombre: 'Clover Mini 3 terminado en 0002', puestos: [] }]);
    expect((await pedir('put', '/clover/posnets', { posnet: 'AJENO' }, n.owner)).status).toBe(422);
    await pedir('put', '/clover/posnets', { posnet: MINI }, n.owner);
    expect((await pedir('put', '/clover/posnets', { puesto: 'Barra', posnet: MINI }, n.owner)).body.posnets).toEqual({ Barra: MINI });
    expect((await pedir('put', '/clover/posnets', { posnet: FLEX }, n.owner)).body.posnets).toEqual({ Barra: MINI, '': FLEX });
    expect((await n.arranque(n.cajero)).posnets).toEqual(['CLOVER']);
  }, LARGO);

  it('manda el importe, la caja no se queda esperando, y anota la tarjeta que se usó', async () => {
    const a = await cobrar(1500.5);
    expect(cl.enCurso.get(FLEX)).toMatchObject({ monto: 150050, pos: 'ORBITA.simulada', cuerpo: { final: true, externalPaymentId: a.replace(/-/g, ''), deviceOptions: { disableCashback: true }, regionalExtras: { argentina: { numInstallments: 1 } } } });
    expect((await ver(a)).estado).toBe('PENDIENTE');
    cl.aprobar(FLEX, 'credito');
    expect(await hasta(a, 'PAGADO')).toMatchObject({ estado: 'PAGADO', medio: 'CREDIT_CARD' });
    const [v] = await n.mandar([{ tipo: 'venta', id: uuid(), cajaId: n.caja, renglones: [{ varianteId: null, nombre: 'Varios', cantidad: 1, precio: 1500.5 }], pagos: [{ metodo: 'CREDIT_CARD', monto: 1500.5 }], cobros: [a] }]);
    expect(v).toMatchObject({ estado: 'ok', avisos: [] });
    // Devolver: solo la venta anulada, y con el aparato prendido.
    expect((await devolver(a)).body.message).toContain('primero anulá la venta');
    await n.ok('post', `/ventas/${v.id}/anular`, {});
    cl.apagados.add(FLEX);
    expect(await devolver(a)).toMatchObject({ status: 422, body: { message: expect.stringContaining('Cloud Pay Display') } });
    cl.apagados.clear();
    // Se pierde la respuesta: ya está devuelto, y pedirlo de nuevo solo lo anota.
    cl.perderRespuesta = '/refunds';
    expect((await devolver(a)).status).toBe(503);
    expect((await devolver(a)).body).toMatchObject({ estado: 'DEVUELTO', devolviendo: false });
    expect(cl.pedidos.filter((x) => x.endsWith('/refunds'))).toHaveLength(2);
    const b = await cobrar(100, { medio: 'CREDIT_CARD' });
    expect(cl.enCurso.get(FLEX)!.cuerpo.regionalExtras.argentina).not.toHaveProperty('numInstallments');
    cl.aprobar(FLEX, 'qr');
    expect((await hasta(b, 'PAGADO')).medio).toBe('QR');
  }, LARGO);

  it('cancelado, rechazado y apagado: dice por qué, y no queda nada en el aparato', async () => {
    const a = await cobrar(200);
    expect((await pedir('post', `/cobros/${a}/cancelar`)).body).toMatchObject({ estado: 'CANCELADO', motivo: 'Se canceló y no se cobró.' });
    expect(cl.enCurso.size).toBe(0);
    const b = await cobrar(200);
    cl.cancelarAhi(FLEX);
    expect((await hasta(b, 'CANCELADO')).estado).toBe('CANCELADO');
    const c = await cobrar(200);
    cl.rechazar(FLEX);
    expect((await hasta(c, 'CANCELADO')).motivo).toBe('La tarjeta fue rechazada.');
    cl.apagados.add(FLEX);
    const d = cobro(200);
    expect(await pedir('post', '/cobros', d)).toMatchObject({ status: 422, body: { message: expect.stringContaining('Cloud Pay Display') } });
    expect((await ver(d.id)).estado).toBe('CANCELADO');
    cl.apagados.clear();
    // Justo pagaron: vale como pagado.
    const e = await cobrar(200);
    cl.aprobar(FLEX);
    expect((await pedir('post', `/cobros/${e}/cancelar`)).body.estado).toBe('PAGADO');
    // Ocupado con otro cobro.
    const f = await cobrar(200);
    expect(await pedir('post', '/cobros', cobro(300))).toMatchObject({ status: 422, body: { message: expect.stringContaining('ocupado') } });
    expect(cl.enCurso.get(FLEX)!.monto).toBe(20000);
    // Se cobró otro importe: no cierra la venta.
    cl.aprobar(FLEX, 'debito', 5000);
    expect(await hasta(f, 'CANCELADO')).toMatchObject({ estado: 'CANCELADO', motivo: expect.stringContaining('solo una parte') });
  }, LARGO);

  it('si se corta la respuesta, el pago se encuentra en la cuenta; y nunca se manda dos veces', async () => {
    const a = await cobrar(300);
    cl.perderRespuesta = '/connect/v1/payments';
    cl.aprobar(FLEX);
    expect((await hasta(a, 'PAGADO')).estado).toBe('PAGADO');
    const doble = cobro(320);
    const rs = await Promise.all([pedir('post', '/cobros', doble), pedir('post', '/cobros', doble)]);
    expect(rs.map((r) => [r.status, r.body.estado])).toEqual([[200, 'PENDIENTE'], [200, 'PENDIENTE']]);
    expect((await pedir('post', '/cobros', doble)).body.estado).toBe('PENDIENTE');
    cl.aprobar(FLEX);
    await hasta(doble.id, 'PAGADO');
    expect(cl.pagos.filter((p) => p.externo === doble.id.replace(/-/g, ''))).toHaveLength(1);
    // Se corta antes de saber nada: queda pendiente, y vence recién cuando el aparato ya no lo tiene.
    const c = cobro(330);
    cl.proximoError = { status: 500, en: '/connect/v1/payments' };
    expect((await pedir('post', '/cobros', c)).status).toBe(503);
    expect((await ver(c.id)).estado).toBe('PENDIENTE');
    await n.prisma.posCobro.update({ where: { id: c.id, businessId: n.businessId }, data: { vence: new Date(Date.now() - 60_000) } });
    // Mientras Clover no conteste, no se da por perdido.
    cl.proximoError = { status: 500, en: '/payments' };
    expect((await ver(c.id)).estado).toBe('PENDIENTE');
    expect((await ver(c.id)).estado).toBe('VENCIDO');
  }, LARGO);

  it('los permisos se renuevan solos, de a uno, y si se pierde la respuesta se recuperan', async () => {
    const veces = (r: string) => cl.pedidos.filter((x) => x === `POST /oauth/v2/${r}`).length;
    await vencerPermiso();
    const antes = veces('refresh');
    const rs = await Promise.all([1, 2, 3].map(() => pedir('get', '/clover/posnets', undefined, n.owner)));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(veces('refresh') - antes).toBe(1);
    await vencerPermiso();
    cl.perderRespuesta = '/refresh';
    expect((await pedir('get', '/clover/posnets', undefined, n.owner)).status).toBe(503);
    expect((await pedir('get', '/clover/posnets', undefined, n.owner)).status).toBe(200);
    expect(veces('recovery')).toBe(1);
    // Desinstalaron la app: se pide vincularla de nuevo, y la caja deja de ofrecerlo.
    await vencerPermiso();
    cl.desinstalar();
    expect((await pedir('get', '/clover/posnets', undefined, n.owner)).body.message).toContain('Volvé a conectarla');
    expect((await pedir('get', '/clover', undefined, n.owner)).body).toMatchObject({ conectada: false, posnets: { '': FLEX } });
    expect((await n.arranque()).posnets).toEqual([]);
    await pedir('post', '/clover', (await autorizar()).datos, n.owner);
    expect((await n.arranque()).posnets).toEqual(['CLOVER']); // la misma cuenta: siguen los aparatos
    expect((await pedir('delete', '/clover', undefined, n.owner)).body).toMatchObject({ conectada: false, posnets: {} });
  }, LARGO);
});
