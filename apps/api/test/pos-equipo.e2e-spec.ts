import { dia, NegocioPos, uuid } from './helpers/negocio-pos';
import { MailService } from '../src/mail/mail.service';

// Una persona del equipo de punta a punta: la invitan, crea su contraseña, vende, le cambian el rol y la sacan. Los correos se
// miran en el camino y no salen.
const LARGO = 120_000;

describe('Punto de venta: el equipo (e2e)', () => {
  const n = new NegocioPos();
  const espias: jest.SpyInstance[] = [];
  let invitacion: jest.SpyInstance;
  let cambio: jest.SpyInstance;
  let salida: jest.SpyInstance;
  let cajero = { id: '', token: '', email: '' };
  const clave = `Prueba-${uuid()}`;

  const api = async (metodo: 'get' | 'post' | 'put' | 'delete', ruta: string, cuerpo?: object, token = n.owner) => {
    const r = await n.http()[metodo](`/api/v1${ruta}`).set(token ? { Authorization: `Bearer ${token}` } : {}).send(cuerpo);
    return { status: r.status, body: r.body };
  };
  const roles = async (): Promise<{ id: string; name: string }[]> => (await api('get', '/roles')).body;
  const vender = async (token: string) => {
    const id = uuid();
    const r = await n.pedir('post', '/sincronizar', { operaciones: [{ tipo: 'venta', id, fecha: new Date().toISOString(), cajaId: n.caja, descuento: 0, fiado: 0, promos: [], renglones: [n.renglon('Lata', 1, 100)], pagos: [{ metodo: 'CASH', monto: 100 }] }] }, token);
    return { id, estado: r.body.resultados?.[0]?.estado, status: r.status };
  };

  beforeAll(async () => {
    await n.crear();
    const mail = n.app.get(MailService);
    invitacion = jest.spyOn(mail, 'sendMemberInvitation').mockResolvedValue(true);
    cambio = jest.spyOn(mail, 'sendMemberRoleChanged').mockResolvedValue(true);
    salida = jest.spyOn(mail, 'sendMemberRemoved').mockResolvedValue(true);
    espias.push(invitacion, cambio, salida);
    await n.cargar('Lata', { precio: 100, costo: 60, stock: 3, stockMin: 2 });
    await n.mandar([{ tipo: 'abrir_caja', id: n.caja, montoInicial: 0 }]);
  }, LARGO);
  afterAll(async () => { espias.forEach((e) => e.mockRestore()); await n.borrar(); }, LARGO);

  it('la invitan por correo, crea su contraseña y entra', async () => {
    cajero.email = `ana@e2e-pos-${n.marca}.test`;
    const rol = (await roles()).find((r) => r.name === 'empleado')!;
    const r = await api('post', '/members/invite', { name: 'Ana', email: cajero.email, roleId: rol.id });
    expect(r.status).toBe(201);
    expect(invitacion).toHaveBeenCalledTimes(1);
    const [para, datos] = invitacion.mock.calls[0];
    expect(para).toBe(cajero.email);
    // Con el nombre del rol que muestra el panel.
    expect(datos.roleName).toBe('Cajero');
    expect(r.body.emailSent).toBe(true);
    const token = new URL(datos.panelUrl).searchParams.get('token')!;
    expect((await api('get', `/auth/invitation-info?token=${token}`, undefined, '')).body).toMatchObject({ memberName: 'Ana', roleName: 'Cajero' });
    const aceptada = await api('post', '/auth/accept-invitation', { token, newPassword: clave }, '');
    expect(aceptada.status).toBeLessThan(300);
    // El link sirve una sola vez.
    expect((await api('post', '/auth/accept-invitation', { token, newPassword: clave }, '')).status).toBe(400);
    const entra = await api('post', '/auth/login', { email: cajero.email, password: clave }, '');
    cajero = { ...cajero, id: r.body.id, token: entra.body.token };
    expect(cajero.token).toBeTruthy();
  }, LARGO);

  it('como cajero vende, y no puede tocar el equipo, los roles, los precios ni los reportes', async () => {
    expect(await vender(cajero.token)).toMatchObject({ estado: 'ok' });
    const rol = (await roles()).find((r) => r.name === 'empleado')!;
    const estados = await Promise.all([
      api('post', '/members/invite', { name: 'X', email: 'x@x.test', roleId: rol.id }, cajero.token),
      api('put', `/roles/${rol.id}`, { name: 'empleado', permissions: ['pos.sell', 'pos.manage'] }, cajero.token),
      api('put', `/members/${cajero.id}`, { roleId: (await roles()).find((r) => r.name === 'owner')!.id }, cajero.token),
      n.pedir('put', `/productos/${n.p.Lata}`, { nombre: 'Lata', precio: 1 }, cajero.token),
      n.pedir('get', `/reportes?desde=${dia(0)}&hasta=${dia(0)}`, undefined, cajero.token),
      n.pedir('put', '/config', { anchoTicket: 80 }, cajero.token),
    ]);
    expect(estados.map((e) => e.status)).toEqual([403, 403, 403, 403, 403, 403]);
  }, LARGO);

  it('le cambian el rol y vale en la sesión que ya tenía abierta', async () => {
    const r = await api('post', '/roles', { name: 'Encargada', permissions: ['pos.sell', 'pos.reports'], notificationEvents: [] });
    expect(r.status).toBe(201);
    expect((await api('put', `/members/${cajero.id}`, { roleId: r.body.id })).status).toBe(200);
    expect((await n.pedir('get', `/reportes?desde=${dia(0)}&hasta=${dia(0)}`, undefined, cajero.token)).status).toBe(200);
    expect((await n.pedir('put', '/config', { anchoTicket: 80 }, cajero.token)).status).toBe(403);
    expect(cambio).toHaveBeenCalledTimes(1);
    expect(cambio.mock.calls[0]).toMatchObject([cajero.email, { nombre: 'Ana', roleName: 'Encargada', queHace: 'Podés vender y manejar la caja, y también ver reportes y cierres.' }, { memberId: cajero.id }]);
    // Cambiarle solo el nombre no es algo para avisarle.
    await api('put', `/members/${cajero.id}`, { name: 'Ana' });
    expect(cambio).toHaveBeenCalledTimes(1);
  }, LARGO);

  it('la sacan después de vender: no entra más, y sus ventas quedan con su nombre', async () => {
    const antes = (await n.ok('get', '/ventas')).ventas;
    const r = await api('delete', `/members/${cajero.id}`);
    expect(r.status).toBe(200);
    expect((await n.pedir('get', '/ventas', undefined, cajero.token)).status).toBe(401);
    const despues = (await n.ok('get', '/ventas')).ventas;
    expect(despues).toHaveLength(antes.length);
    expect(despues.map((v: { quien: string | null }) => v.quien)).toContain('Ana');
    expect(salida.mock.calls[0].slice(0, 2)).toMatchObject([cajero.email, { nombre: 'Ana' }]);
    expect((await api('post', '/auth/login', { email: cajero.email, password: clave }, '')).status).toBe(401);
    expect((await api('get', '/members')).body.map((m: { name: string }) => m.name)).not.toContain('Ana');
    expect((await api('delete', `/members/${cajero.id}`)).status).toBe(404);
    expect((await api('post', `/members/${cajero.id}/reset-password`, { sendEmail: false })).status).toBe(404);
  }, LARGO);

  it('su rol se puede borrar, y se la puede volver a invitar con el mismo email', async () => {
    const suyo = (await api('get', '/roles')).body.find((r: { name: string }) => r.name === 'Encargada');
    expect(suyo.memberCount).toBe(0);
    expect((await api('delete', `/roles/${suyo.id}`)).status).toBe(200);
    const rol = (await roles()).find((r) => r.name === 'empleado')!;
    const r = await api('post', '/members/invite', { name: 'Ana', email: cajero.email, roleId: rol.id });
    expect(r.status).toBe(201);
    // Nunca entró: esta sí se borra, y no se le avisa.
    salida.mockClear();
    expect((await api('delete', `/members/${r.body.id}`)).status).toBe(200);
    expect(salida).not.toHaveBeenCalled();
    expect(await n.prisma.member.count({ where: { id: r.body.id } })).toBe(0);
  }, LARGO);
});
