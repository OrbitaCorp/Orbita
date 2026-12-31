import { NegocioPos, uuid } from './helpers/negocio-pos';
import { PaywaySimulado } from './helpers/payway-simulado';

// El importe mandado a la terminal de Payway, contra Postgres y el simulador (test/helpers/payway-simulado.ts).
const LARGO = 90_000;
const TERMINAL = '38010829';

describe('Punto de venta: cobrar con la terminal de Payway (e2e)', () => {
  const n = new NegocioPos();
  const pw = new PaywaySimulado();
  const antes = process.env.PAYWAY_API_URL;
  const claves = { cuit: '20-12345678-6', clavePublica: 'publica', claveSecreta: 'muy-secreta' };
  const pedir = (metodo: 'get' | 'post' | 'put' | 'delete', ruta: string, cuerpo?: object, token = n.cajero) => n.pedir(metodo, ruta, cuerpo, token);
  const ver = async (id: string) => (await pedir('get', `/cobros/${id}`)).body;
  const cobro = (monto: number, mas: object = {}) => ({ id: uuid(), monto, medio: 'DEBIT_CARD', proveedor: 'PAYWAY', ...mas });
  const cobrar = async (monto: number, mas: object = {}) => {
    const cuerpo = cobro(monto, mas);
    const r = await pedir('post', '/cobros', cuerpo);
    expect(r).toMatchObject({ status: 200, body: { id: cuerpo.id, estado: 'PENDIENTE', proveedor: 'PAYWAY', imagen: null } });
    return { id: cuerpo.id, pago: pw.deCobro(cuerpo.id)[0].datos.payment_id };
  };
  const vender = async (monto: number, cobros: string[], metodo = 'DEBIT_CARD') =>
    (await n.mandar([{ tipo: 'venta', id: uuid(), cajaId: n.caja, renglones: [{ varianteId: null, nombre: 'Varios', cantidad: 1, precio: monto }], pagos: [{ metodo, monto }], cobros }]))[0];
  const vencer = (id: string) => n.prisma.posCobro.update({ where: { id, businessId: n.businessId }, data: { vence: new Date(Date.now() - 1000) } });

  beforeAll(async () => {
    process.env.PAYWAY_API_URL = await pw.prender();
    await n.crear();
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
  }, LARGO);
  afterAll(async () => {
    if (antes === undefined) delete process.env.PAYWAY_API_URL; else process.env.PAYWAY_API_URL = antes;
    await pw.apagar();
    await n.borrar();
  }, LARGO);

  it('guarda las claves solo si Payway las acepta, cifradas, y no las muestra nunca más', async () => {
    expect((await pedir('get', '/payway')).status).toBe(403);
    expect((await pedir('get', '/payway', undefined, n.owner)).body).toEqual({ disponible: true, conectada: false, cuit: null, terminales: {} });
    expect((await pedir('put', '/payway', { ...claves, cuit: '20-12345678-1' }, n.owner)).body.message).toContain('CUIT no es válido');
    expect((await pedir('put', '/payway', { ...claves, claveSecreta: 'mala' }, n.owner)).body.message).toContain('no aceptó esas claves');
    expect((await pedir('put', '/payway/terminal', { terminal: TERMINAL }, n.owner)).body.message).toContain('Primero cargá las claves');
    const r = await pedir('put', '/payway', claves, n.owner);
    expect(r.body).toEqual({ disponible: true, conectada: true, cuit: '20-12345678-6', terminales: {} });
    const fila = await n.prisma.posPayway.findUniqueOrThrow({ where: { businessId: n.businessId } });
    expect(fila.claveSecreta).not.toContain('muy-secreta');
    const historial = await n.prisma.auditLog.findMany({ where: { businessId: n.businessId, entityType: 'pos_config' } });
    expect(JSON.stringify(historial)).not.toContain('muy-secreta');
  }, LARGO);

  it('cada caja tiene su terminal, y con otro CUIT hay que elegirla de nuevo', async () => {
    expect((await n.arranque()).posnets).toEqual([]);
    expect((await pedir('post', '/cobros', cobro(100))).body.message).toContain('no tiene una terminal de Payway');
    expect((await pedir('put', '/payway/terminal', { terminal: 'abc' }, n.owner)).status).toBe(400);
    expect((await pedir('put', '/payway/terminal', {}, n.owner)).status).toBe(400);
    await pedir('put', '/payway/terminal', { terminal: TERMINAL }, n.owner);
    expect((await pedir('put', '/payway/terminal', { puesto: 'Barra', terminal: '38010830' }, n.owner)).body.terminales).toEqual({ '': TERMINAL, Barra: '38010830' });
    expect((await n.arranque(n.cajero)).posnets).toEqual(['PAYWAY']);
    // Cambiar las claves deja las terminales; otro CUIT, no.
    expect((await pedir('put', '/payway', claves, n.owner)).body.terminales).toEqual({ '': TERMINAL, Barra: '38010830' });
    expect((await pedir('put', '/payway', { ...claves, cuit: '30-71234567-1' }, n.owner)).body.terminales).toEqual({});
    await pedir('put', '/payway', claves, n.owner);
    await pedir('put', '/payway/terminal', { terminal: TERMINAL }, n.owner);
    // Un número que Payway no conoce: se ve al cobrar.
    await pedir('put', '/payway/terminal', { puesto: 'Barra', terminal: '11111111' }, n.owner);
    expect((await pedir('post', '/cobros', cobro(100, { puesto: 'Barra' }))).body.message).toContain('número de terminal');
    await pedir('put', '/payway/terminal', { puesto: 'Barra', terminal: null }, n.owner);
  }, LARGO);

  it('manda el importe, confirma lo que aprobó el banco y recién ahí lo da por pagado', async () => {
    const a = await cobrar(1500.5);
    expect(pw.pagos.get(a.pago)!.pedido).toMatchObject({ payment_amount: '150050', installments_number: 1, terminal_menu_text: '$1.500,50' });
    expect(await ver(a.id)).toMatchObject({ estado: 'PENDIENTE', enPosnet: true });
    pw.aprobar(a.pago, 'credito');
    // Lo confirma y todavía no está firme.
    expect(await ver(a.id)).toMatchObject({ estado: 'PENDIENTE', aprobado: true });
    expect(await ver(a.id)).toMatchObject({ estado: 'PAGADO', medio: 'CREDIT_CARD', aprobado: false });
    expect(pw.pedidos.filter((x) => x.endsWith('/confirmations'))).toHaveLength(1);
    const v = await vender(1500.5, [a.id], 'CREDIT_CARD');
    expect(v).toMatchObject({ estado: 'ok', avisos: [] });
    expect((await n.ok('get', `/ventas?buscar=${v.numero}`)).ventas[0].cobros).toEqual([{ id: a.id, proveedor: 'PAYWAY', monto: 1500.5, medio: 'CREDIT_CARD', devuelto: false }]);
    // Un permiso alcanza para todo eso.
    expect(pw.permisos.size).toBeLessThanOrEqual(4);
  }, LARGO);

  it('si se corta justo al confirmar no lo da por pagado, y lo termina después', async () => {
    const a = await cobrar(400);
    pw.aprobar(a.pago);
    pw.perderRespuesta = '/confirmations';
    expect(await ver(a.id)).toMatchObject({ estado: 'PENDIENTE' });
    // La caja se cerró en el medio: el próximo cobro lo encuentra pagado y sin venta.
    await pedir('get', '/cobros/sueltos');
    expect((await pedir('get', '/cobros/sueltos')).body).toMatchObject([{ id: a.id, proveedor: 'PAYWAY', monto: 400, medio: 'DEBIT_CARD' }]);
    expect((await vender(400, [a.id])).avisos).toEqual([]);
    // Aprobado, sin internet, y nadie llegó a confirmarlo: Payway lo deshace y no hay venta.
    const b = await cobrar(400);
    pw.aprobar(b.pago);
    pw.proximoError = 503;
    expect(await ver(b.id)).toMatchObject({ estado: 'PENDIENTE' });
    pw.deshacer(b.pago);
    expect(await ver(b.id)).toMatchObject({ estado: 'CANCELADO', motivo: 'Se canceló y no se cobró.' });
  }, LARGO);

  it('si se pierde la respuesta al pedirlo, lo encuentra: nunca lo manda dos veces', async () => {
    const cuerpo = cobro(200);
    pw.perderRespuesta = '/payments';
    expect((await pedir('post', '/cobros', cuerpo)).status).toBe(503);
    expect((await pedir('post', '/cobros', cuerpo)).body.estado).toBe('PENDIENTE');
    expect(pw.deCobro(cuerpo.id)).toHaveLength(1);
    pw.aprobar(pw.deCobro(cuerpo.id)[0].datos.payment_id);
    await ver(cuerpo.id);
    expect((await ver(cuerpo.id)).estado).toBe('PAGADO');
    // Sin volver a pedirlo también aparece: se cerró la caja y alguien lo pagó.
    const otro = cobro(210);
    pw.perderRespuesta = '/payments';
    await pedir('post', '/cobros', otro);
    pw.aprobar(pw.deCobro(otro.id)[0].datos.payment_id);
    await pedir('get', '/cobros/sueltos');
    expect((await pedir('get', '/cobros/sueltos')).body.map((x: { monto: number }) => x.monto).sort()).toEqual([200, 210]);
    // El mismo cobro pedido dos veces a la vez.
    const doble = cobro(220);
    pw.demora = 150;
    const rs = await Promise.all([pedir('post', '/cobros', doble), pedir('post', '/cobros', doble)]);
    pw.demora = 0;
    expect(rs.map((r) => [r.status, r.body.estado])).toEqual([[200, 'PENDIENTE'], [200, 'PENDIENTE']]);
    expect(pw.deCobro(doble.id)).toHaveLength(1);
    pw.deshacer(pw.deCobro(doble.id)[0].datos.payment_id);
    // Nunca llegó: con el tiempo queda vencido, no colgado.
    const nada = cobro(230);
    pw.proximoError = 500;
    expect((await pedir('post', '/cobros', nada)).status).toBe(503);
    expect((await ver(nada.id)).estado).toBe('PENDIENTE');
    await vencer(nada.id);
    expect((await ver(nada.id)).estado).toBe('VENCIDO');
  }, LARGO);

  it('rechazada dice por qué, y lo que está en la terminal se corta ahí', async () => {
    const a = await cobrar(300);
    pw.rechazar(a.pago);
    expect(await ver(a.id)).toMatchObject({ estado: 'CANCELADO', motivo: 'La tarjeta no tiene fondos suficientes.' });
    const b = await cobrar(300);
    await ver(b.id);
    expect((await pedir('post', `/cobros/${b.id}/cancelar`)).body).toMatchObject({ estado: 'PENDIENTE', enPosnet: true });
    // Justo lo aprobaron: cancelar no lo pierde.
    pw.aprobar(b.pago);
    await pedir('post', `/cobros/${b.id}/cancelar`);
    expect((await ver(b.id)).estado).toBe('PAGADO');
    // Quedó suelto. Mientras se devuelve no se ofrece para otra venta; si no sale, vuelve a aparecer.
    const sueltos = async () => (await pedir('get', '/cobros/sueltos')).body.map((x: { id: string }) => x.id);
    expect(await sueltos()).toContain(b.id);
    expect((await pedir('post', `/cobros/${b.id}/devolver`, {}, n.owner)).body.devolviendo).toBe(true);
    expect(await sueltos()).not.toContain(b.id);
    pw.terminarDevolucion(b.pago, 'REVERSAL_DECLINED');
    expect(await sueltos()).toContain(b.id);
    pw.terminalPrendida = false;
    const c = await cobrar(300);
    expect(await ver(c.id)).toMatchObject({ estado: 'PENDIENTE', enPosnet: false });
    expect((await pedir('post', `/cobros/${c.id}/cancelar`)).body.estado).toBe('CANCELADO');
    expect(pw.pagos.get(c.pago)!.datos.payment_status).toBe('UNDONE');
    // Venció sin que la terminal lo tomara: se saca, para que nadie lo pague después.
    const d = await cobrar(300);
    await vencer(d.id);
    expect((await ver(d.id)).estado).toBe('VENCIDO');
    expect(pw.pagos.get(d.pago)!.datos.payment_status).toBe('UNDONE');
    pw.terminalPrendida = true;
  }, LARGO);

  it('la devolución termina en la terminal: no se anota hasta que la plata vuelve', async () => {
    const a = await cobrar(1000);
    pw.aprobar(a.pago);
    await ver(a.id);
    await ver(a.id);
    const v = await vender(1000, [a.id]);
    expect((await pedir('post', `/cobros/${a.id}/devolver`, {}, n.owner)).body.message).toContain('primero anulá la venta');
    await n.ok('post', `/ventas/${v.id}/anular`, {});
    expect((await pedir('post', `/cobros/${a.id}/devolver`)).status).toBe(403);
    // Se pierde la respuesta: pedirlo de nuevo sigue esa devolución.
    pw.perderRespuesta = '/reversals';
    expect((await pedir('post', `/cobros/${a.id}/devolver`, {}, n.owner)).status).toBe(503);
    expect((await pedir('post', `/cobros/${a.id}/devolver`, {}, n.owner)).body).toMatchObject({ estado: 'PAGADO', devolviendo: true });
    expect(pw.pagos.get(a.pago)!.anulaciones).toHaveLength(1);
    expect(await ver(a.id)).toMatchObject({ estado: 'PAGADO', devolviendo: true, enPosnet: true });
    pw.terminarDevolucion(a.pago, 'REVERSAL_DECLINED');
    expect(await ver(a.id)).toMatchObject({ estado: 'PAGADO', devolviendo: false, motivo: 'El banco rechazó la tarjeta.' });
    // Se prueba de nuevo, y sale.
    expect((await pedir('post', `/cobros/${a.id}/devolver`, {}, n.owner)).body.devolviendo).toBe(true);
    pw.terminarDevolucion(a.pago);
    expect(await ver(a.id)).toMatchObject({ estado: 'DEVUELTO', devolviendo: false });
    expect(pw.pagos.get(a.pago)!.anulaciones).toHaveLength(2);
  }, LARGO);

  it('entiende las consultas en lista, y renueva el permiso si venció', async () => {
    pw.enLista = true;
    const a = await cobrar(500);
    pw.permisos.clear();
    pw.aprobar(a.pago, 'qr');
    await ver(a.id);
    expect(await ver(a.id)).toMatchObject({ estado: 'PAGADO', medio: 'QR' });
    pw.enLista = false;
  }, LARGO);

  it('manda las cuotas que se eligieron, y el QR lo muestra la terminal', async () => {
    const pedido = (pago: string) => pw.pagos.get(pago)!.pedido;
    const a = await cobrar(900, { medio: 'CREDIT_CARD', cuotas: 3 });
    expect(pedido(a.pago)).toMatchObject({ installments_number: 3, terminal_operation_method: 'CARD' });
    // Sin elegirlas, una. En débito no hay.
    const b = await cobrar(900, { medio: 'CREDIT_CARD' });
    const c = await cobrar(900, { cuotas: 3 });
    expect([b, c].map((x) => pedido(x.pago).installments_number)).toEqual([1, 1]);
    const d = await cobrar(900, { medio: 'QR', cuotas: 6 });
    expect(pedido(d.pago)).toMatchObject({ installments_number: 6, terminal_operation_method: 'QR_CODE' });
    pw.aprobar(d.pago, 'qr');
    expect((await pedir('post', '/cobros', cobro(100, { cuotas: 0 }))).status).toBe(400);
    for (const x of [a, b, c]) pw.deshacer(x.pago);
    await ver(d.id);
    expect(await ver(d.id)).toMatchObject({ estado: 'PAGADO', medio: 'QR' });
  }, LARGO);

  it('al cerrar la caja se cierra el lote: sin eso Payway no acredita', async () => {
    const lote = async () => (await pedir('get', '/payway/lote')).body.estado;
    const cerrar = async (mas: object = {}) => (await pedir('post', '/payway/lote', mas)).body.estado;
    const { PaywayLotes } = await import('../src/pos-cobros/payway.lotes');
    const lotes = n.app.get(PaywayLotes);
    const cierres = () => [...pw.cierres.values()];
    const pagar = async () => { const x = await cobrar(100); pw.aprobar(x.pago); await ver(x.id); expect((await ver(x.id)).estado).toBe('PAGADO'); };

    // Con la caja abierta no se toca la terminal, ni desde la pantalla ni solo.
    expect(await lote()).toBe('FALTA');
    expect(await cerrar()).toBe('FALTA');
    await lotes.cerrarPendientes();
    expect(cierres()).toHaveLength(0);

    await n.mandar([{ tipo: 'cerrar_caja', id: uuid(), cajaId: n.caja, contado: 0, nota: null }]);
    // Dos a la vez: uno solo.
    const juntas = await Promise.all([cerrar(), cerrar()]);
    expect(juntas).toContain('CERRANDO');
    expect(cierres()).toHaveLength(1);
    await lote();
    expect(await lote()).toBe('AL_DIA');
    expect(await cerrar()).toBe('AL_DIA');
    await lotes.cerrarPendientes();
    expect(cierres()).toHaveLength(1);

    // Falla: se avisa, no insiste enseguida, y se puede repetir a mano.
    await pagar();
    pw.cierreSale = 'DECLINED';
    await cerrar();
    await lote();
    expect(await lote()).toBe('FALLO');
    await lotes.cerrarPendientes();
    expect(cierres()).toHaveLength(2);
    pw.cierreSale = 'CONFIRMED';
    expect(await cerrar()).toBe('CERRANDO');
    await lote();
    expect(await lote()).toBe('AL_DIA');

    // Se corta la respuesta: lo encuentra, no lo pide dos veces.
    await pagar();
    pw.perderRespuesta = '/settlements';
    expect(await cerrar()).toBe('CERRANDO');
    await lote();
    expect(await lote()).toBe('AL_DIA');
    expect(cierres()).toHaveLength(4);

    // Nadie lo pidió desde la caja (se cerró sin internet): lo hace la tarea automática. Con el posnet apagado, lo espera.
    await pagar();
    pw.terminalPrendida = false;
    await lotes.cerrarPendientes();
    expect(cierres()).toHaveLength(5);
    expect(await lote()).toBe('CERRANDO');
    // Lo cerraron en el aparato.
    expect(await cerrar({ aMano: true })).toBe('AL_DIA');
    pw.terminalPrendida = true;

    // Una caja que nunca se cierra: al otro día se cierra igual.
    await pagar();
    const otra = uuid();
    await n.mandar([{ tipo: 'abrir_caja', id: otra, montoInicial: 0 }]);
    await lotes.cerrarPendientes();
    expect(cierres()).toHaveLength(5);
    await lotes.cerrarPendientes(new Date(Date.now() + 21 * 3_600_000));
    expect(cierres()).toHaveLength(6);
  }, LARGO);

  it('es de cada negocio, y sin claves no se ofrece', async () => {
    const a = await cobrar(600);
    const otro = new NegocioPos();
    await otro.crear();
    try { expect((await pedir('get', `/cobros/${a.id}`, undefined, otro.owner)).status).toBe(404); } finally {
      const { limpiarNegocios } = await import('./helpers/limpiar-negocio');
      await limpiarNegocios(n.prisma, [otro.businessId]);
    }
    expect((await pedir('delete', '/payway', undefined, n.owner)).body.conectada).toBe(false);
    expect((await n.arranque()).posnets).toEqual([]);
    // El que quedó en camino no se pierde: sigue pendiente hasta que vuelvan las claves.
    expect((await ver(a.id)).estado).toBe('PENDIENTE');
  }, LARGO);
});
