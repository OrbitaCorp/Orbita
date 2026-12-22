// Las notificaciones de la app de celular (src/notificaciones-app): qué dice y
// adónde lleva cada aviso, cómo se habla con Expo y qué teléfonos lo reciben.
import {
  armarMensaje,
  canalDelAviso,
  CELULAR_POR_DEFECTO,
  leCorresponde,
  rutaDelAviso,
  TOKEN_DE_EXPO,
  vaAlCelular,
} from '../../src/notificaciones-app/avisos';
import { ExpoPush } from '../../src/notificaciones-app/expo-push';
import { NotificacionesAppService } from '../../src/notificaciones-app/notificaciones-app.service';
import { NOTIFICATION_EVENTS } from '../../src/notifications/notification-events';
import { createHash } from 'crypto';

const TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';
const TOKEN_2 = 'ExponentPushToken[yyyyyyyyyyyyyyyyyyyyyy]';

describe('avisos al celular (lógica pura)', () => {
  it('cada evento del motor tiene su valor por defecto para el celular', () => {
    for (const e of NOTIFICATION_EVENTS) expect(typeof CELULAR_POR_DEFECTO[e]).toBe('boolean');
  });

  it('lo urgente sale prendido y los resúmenes y la cuenta de Órbita, apagados', () => {
    expect(vaAlCelular('nuevo_pedido', undefined)).toBe(true);
    expect(vaAlCelular('reserva_nueva', undefined)).toBe(true);
    expect(vaAlCelular('resumen_diario', undefined)).toBe(false);
    expect(vaAlCelular('cobro_suscripcion', undefined)).toBe(false);
    expect(vaAlCelular('un_evento_que_no_existe', undefined)).toBe(false);
  });

  it('lo que guardó el dueño gana sobre el default, en los dos sentidos', () => {
    expect(vaAlCelular('nuevo_pedido', false)).toBe(false);
    expect(vaAlCelular('resumen_diario', true)).toBe(true);
  });

  it('cada aviso lleva a su pantalla del panel', () => {
    expect(rutaDelAviso('nuevo_pedido', 'order', 'o-1')).toBe('/admin/ventas/pedidos?vista=detalle&id=o-1');
    expect(rutaDelAviso('cliente_nuevo', 'customer', 'c 1')).toBe('/admin/ventas/clientes?vista=detalle&id=c%201');
    // El id de una cancelación pedida es el de la solicitud, no el del pedido: va a la lista.
    expect(rutaDelAviso('cancelacion_pedida', 'order', 'sol-1')).toBe('/admin/ventas/pedidos?vista=devoluciones');
    expect(rutaDelAviso('orbi_necesita_atencion', 'conversation', 'x')).toBe('/admin/ventas/mensajes');
    expect(rutaDelAviso('stock_critico', 'variant', 'v')).toBe('/admin/ventas/catalogo');
    expect(rutaDelAviso('resumen_diario')).toBe('/admin/ventas/dashboard');
  });

  it('los canales de Android son tres y fijos (la app los crea con esos nombres)', () => {
    expect(canalDelAviso('nuevo_pedido')).toBe('pedidos');
    expect(canalDelAviso('reserva_cancelada')).toBe('reservas');
    expect(canalDelAviso('stock_critico')).toBe('avisos');
    expect(canalDelAviso('cualquiera')).toBe('avisos');
  });

  it('por rol: el propietario todo, un rol sin lista todo, uno con lista solo lo suyo', () => {
    expect(leCorresponde({ name: 'owner', notificationEvents: ['nuevo_pedido'] }, 'stock_critico')).toBe(true);
    expect(leCorresponde({ name: 'Ventas', notificationEvents: null }, 'stock_critico')).toBe(true);
    expect(leCorresponde({ name: 'Ventas', notificationEvents: ['nuevo_pedido'] }, 'nuevo_pedido')).toBe(true);
    expect(leCorresponde({ name: 'Ventas', notificationEvents: ['nuevo_pedido'] }, 'stock_critico')).toBe(false);
  });

  it('el mensaje para Expo: recortado, con su canal, la ruta y el negocio para la app', () => {
    const m = armarMensaje(TOKEN, { evento: 'nuevo_pedido', titulo: 'x'.repeat(150), cuerpo: '  Ana\n\n compró   algo ', ruta: '/admin/ventas/pedidos' }, 'tienda1');
    expect(m.to).toBe(TOKEN);
    expect(m.title).toHaveLength(100);
    expect(m.title.endsWith('…')).toBe(true);
    expect(m.body).toBe('Ana compró algo');
    expect(m).toMatchObject({ channelId: 'pedidos', sound: 'default', priority: 'high', data: { ir: '/admin/ventas/pedidos', negocio: 'tienda1', evento: 'nuevo_pedido' } });
    expect(m.ttl).toBe(3 * 24 * 60 * 60);
    // Entra en el tope de Expo (4096 bytes) con holgura.
    expect(Buffer.byteLength(JSON.stringify(m))).toBeLessThan(1200);
  });

  it('solo acepta tokens con la forma de Expo', () => {
    expect(TOKEN_DE_EXPO.test(TOKEN)).toBe(true);
    expect(TOKEN_DE_EXPO.test('ExpoPushToken[abcdefgh]')).toBe(true);
    expect(TOKEN_DE_EXPO.test('ExponentPushToken[]')).toBe(false);
    expect(TOKEN_DE_EXPO.test('fcm:abc')).toBe(false);
    expect(TOKEN_DE_EXPO.test(`${TOKEN} `)).toBe(false);
  });
});

// ─── Expo ─────────────────────────────────────────────────────────────────────

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(cuerpo) } as unknown as Response;
}

function expoCon(env: Record<string, string> = {}) {
  return new ExpoPush({ get: (k: string) => env[k] } as never);
}

const mensaje = (to: string) => armarMensaje(to, { evento: 'nuevo_pedido', titulo: 't', cuerpo: 'c', ruta: '/' }, 'n');

describe('ExpoPush', () => {
  const fetchOriginal = global.fetch;
  afterEach(() => { global.fetch = fetchOriginal; jest.useRealTimers(); });

  it('manda de a 100 y devuelve un ticket por mensaje, en orden', async () => {
    const pedidos: unknown[][] = [];
    global.fetch = jest.fn(async (_url: string, init: RequestInit) => {
      const lote = JSON.parse(String(init.body)) as unknown[];
      pedidos.push(lote);
      return respuesta(200, { data: lote.map((_, i) => ({ status: 'ok', id: `t${pedidos.length}-${i}` })) });
    }) as never;
    const tickets = await expoCon().enviar(Array.from({ length: 150 }, (_, i) => mensaje(`ExponentPushToken[${String(i).padStart(8, '0')}]`)));
    expect(pedidos.map((p) => p.length)).toEqual([100, 50]);
    expect(tickets).toHaveLength(150);
    expect(tickets[149]).toEqual({ status: 'ok', id: 't2-49' });
  });

  it('con un solo mensaje Expo puede devolver el ticket suelto', async () => {
    global.fetch = jest.fn(async () => respuesta(200, { data: { status: 'ok', id: 'unico' } })) as never;
    expect(await expoCon().enviar([mensaje(TOKEN)])).toEqual([{ status: 'ok', id: 'unico' }]);
  });

  it('usa la dirección y el token de acceso configurados', async () => {
    const fetchMock = jest.fn(async () => respuesta(200, { data: [{ status: 'ok', id: 'a' }] }));
    global.fetch = fetchMock as never;
    await expoCon({ EXPO_PUSH_API: 'http://localhost:9999/push/', EXPO_ACCESS_TOKEN: 'secreto' }).enviar([mensaje(TOKEN)]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:9999/push/send');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secreto');
  });

  it('sin token de acceso no manda Authorization', async () => {
    const fetchMock = jest.fn(async () => respuesta(200, { data: [{ status: 'ok', id: 'a' }] }));
    global.fetch = fetchMock as never;
    await expoCon().enviar([mensaje(TOKEN)]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('reintenta un 429 o un 5xx y después sigue', async () => {
    let veces = 0;
    global.fetch = jest.fn(async () => (++veces < 3 ? respuesta(veces === 1 ? 429 : 503, {}) : respuesta(200, { data: [{ status: 'ok', id: 'x' }] }))) as never;
    expect(await expoCon().enviar([mensaje(TOKEN)])).toEqual([{ status: 'ok', id: 'x' }]);
    expect(veces).toBe(3);
  });

  it('un 400 no se reintenta: los tickets quedan vacíos y no tira', async () => {
    let veces = 0;
    global.fetch = jest.fn(async () => { veces++; return respuesta(400, { errors: [{ code: 'VALIDATION_ERROR', message: 'mal' }] }); }) as never;
    expect(await expoCon().enviar([mensaje(TOKEN), mensaje(TOKEN_2)])).toEqual([null, null]);
    expect(veces).toBe(1);
  });

  it('sin red, después de los reintentos, devuelve null sin tirar', async () => {
    global.fetch = jest.fn(async () => { throw new Error('ECONNRESET'); }) as never;
    expect(await expoCon().enviar([mensaje(TOKEN)])).toEqual([null]);
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });

  it('los recibos, por id', async () => {
    global.fetch = jest.fn(async () => respuesta(200, { data: { a: { status: 'ok' }, b: { status: 'error', details: { error: 'DeviceNotRegistered' } } } })) as never;
    expect(await expoCon().recibos(['a', 'b'])).toEqual({ a: { status: 'ok' }, b: { status: 'error', details: { error: 'DeviceNotRegistered' } } });
  });
});

// ─── Los teléfonos ────────────────────────────────────────────────────────────

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const REFRESH = 'r'.repeat(64);
const MINUTO = 60_000;

function armar(op: {
  sesion?: Record<string, unknown> | null;
  miembroActivo?: boolean;
  dispositivos?: Record<string, unknown>[];
  tickets?: unknown[];
  recibos?: Record<string, unknown>;
} = {}) {
  const sesion = op.sesion === undefined
    ? { id: 'rt-1', tokenHash: hash(REFRESH), userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) }
    : op.sesion;
  const prisma = {
    refreshToken: { findUnique: jest.fn().mockResolvedValue(sesion) },
    member: { findFirst: jest.fn().mockResolvedValue(op.miembroActivo === false ? null : { id: 'm-1' }) },
    dispositivoApp: {
      upsert: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue(op.dispositivos?.[0] ?? null),
      findMany: jest.fn().mockResolvedValue(op.dispositivos ?? []),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const expo = {
    enviar: jest.fn().mockResolvedValue(op.tickets ?? (op.dispositivos ?? []).map((_, i) => ({ status: 'ok', id: `tk-${i}` }))),
    recibos: jest.fn().mockResolvedValue(op.recibos ?? {}),
  };
  const svc = new NotificacionesAppService(prisma as never, expo as never);
  return { svc, prisma, expo };
}

const dispositivo = (over: Record<string, unknown> = {}) => ({
  id: 'd-1', token: TOKEN, ticketId: null, ticketEn: null,
  member: { role: { name: 'owner', notificationEvents: null } },
  business: { subdomain: 'tienda1' },
  ...over,
});

const aviso = { evento: 'nuevo_pedido', titulo: 'Nuevo pedido #1', cuerpo: 'Ana', ruta: '/admin/ventas/pedidos' };

describe('NotificacionesAppService: registrar', () => {
  it('ata el teléfono a la sesión del panel (negocio, persona y refresh token)', async () => {
    const { svc, prisma } = armar();
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android', version: '1.0.0' });
    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith({ where: { tokenHash: hash(REFRESH) } });
    const fila = { plataforma: 'android', versionApp: '1.0.0', businessId: 'b-1', memberId: 'm-1', refreshTokenId: 'rt-1' };
    expect(prisma.dispositivoApp.upsert).toHaveBeenCalledWith({ where: { token: TOKEN }, create: { token: TOKEN, ...fila }, update: fila });
  });

  it('un token que no es de Expo se rechaza sin tocar la base', async () => {
    const { svc, prisma } = armar();
    await expect(svc.registrar(REFRESH, { token: 'cualquiera', plataforma: 'ios' })).rejects.toThrow('no es válido');
    expect(prisma.dispositivoApp.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['revocada', { revokedAt: new Date() }],
    ['vencida', { expiresAt: new Date(Date.now() - 1000) }],
    ['de un cliente de la tienda', { userType: 'CUSTOMER' }],
    ['del superadmin (sin negocio)', { userType: 'PLATFORM_ADMIN', businessId: null }],
  ])('con una sesión %s no registra nada', async (_caso, cambio) => {
    const { svc, prisma } = armar({ sesion: { id: 'rt-1', userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000), ...cambio } });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'ios' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoApp.upsert).not.toHaveBeenCalled();
  });

  it('una persona que ya no está activa en el negocio no registra', async () => {
    const { svc } = armar({ miembroActivo: false });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'ios' })).rejects.toThrow('La sesión venció');
  });
});

describe('NotificacionesAppService: enviar', () => {
  it('manda a cada teléfono vivo del negocio y anota el ticket', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    await svc.enviar('b-1', aviso);
    const [mensajes] = expo.enviar.mock.calls[0];
    expect(mensajes).toEqual([expect.objectContaining({ to: TOKEN, title: 'Nuevo pedido #1', data: { ir: '/admin/ventas/pedidos', negocio: 'tienda1', evento: 'nuevo_pedido' } })]);
    // Solo teléfonos de personas activas con la sesión viva (o recién rotada).
    const where = prisma.dispositivoApp.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ businessId: 'b-1', member: { is: { status: 'ACTIVE' } } });
    expect(where.refreshToken.is.OR[0]).toEqual({ revokedAt: null });
    expect(prisma.dispositivoApp.update).toHaveBeenCalledWith({ where: { id: 'd-1', businessId: expect.any(String) }, data: { ticketId: 'tk-0', ticketEn: expect.any(Date) } });
  });

  it('respeta los avisos del rol', async () => {
    const { svc, expo } = armar({ dispositivos: [dispositivo({ member: { role: { name: 'Depósito', notificationEvents: ['stock_critico'] } } })] });
    await svc.enviar('b-1', aviso);
    expect(expo.enviar).not.toHaveBeenCalled();
  });

  it('si Expo dice que la app ya no está, el teléfono se borra', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()], tickets: [{ status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } }] });
    await svc.enviar('b-1', aviso);
    expect(prisma.dispositivoApp.deleteMany).toHaveBeenCalledWith({ where: { businessId: expect.any(String), id: { in: ['d-1'] } } });
  });

  it('mira el recibo del envío anterior pasados 15 minutos y borra el teléfono que ya no está', async () => {
    const viejo = dispositivo({ ticketId: 'tk-viejo', ticketEn: new Date(Date.now() - 20 * MINUTO) });
    const reciente = dispositivo({ id: 'd-2', token: TOKEN_2, ticketId: 'tk-reciente', ticketEn: new Date(Date.now() - 2 * MINUTO) });
    const { svc, prisma, expo } = armar({ dispositivos: [viejo, reciente], recibos: { 'tk-viejo': { status: 'error', details: { error: 'DeviceNotRegistered' } } } });
    await svc.enviar('b-1', aviso);
    expect(expo.recibos).toHaveBeenCalledWith(['tk-viejo']);
    expect(prisma.dispositivoApp.deleteMany).toHaveBeenCalledWith({ where: { businessId: expect.any(String), id: { in: ['d-1'] } } });
  });

  it('el envío sale antes que la limpieza de sesiones muertas', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    await svc.enviar('b-1', aviso);
    const ordenEnvio = expo.enviar.mock.invocationCallOrder[0];
    const ordenLimpieza = prisma.dispositivoApp.deleteMany.mock.invocationCallOrder.at(-1)!;
    expect(ordenEnvio).toBeLessThan(ordenLimpieza);
    expect(prisma.dispositivoApp.deleteMany.mock.calls.at(-1)![0].where.businessId).toBe('b-1');
  });

  it('nunca tira: un aviso que no sale no puede voltear el pedido', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    prisma.dispositivoApp.findMany.mockRejectedValue(new Error('se cayó la base'));
    await expect(svc.enviar('b-1', aviso)).resolves.toBeUndefined();
  });
});

describe('NotificacionesAppService: la sesión del teléfono', () => {
  it('cuando el refresh token rota, los teléfonos pasan a la sesión nueva', async () => {
    const { svc, prisma } = armar();
    await svc.seguirSesion('b-1', 'rt-viejo', 'rt-nuevo');
    expect(prisma.dispositivoApp.updateMany).toHaveBeenCalledWith({ where: { businessId: 'b-1', refreshTokenId: 'rt-viejo' }, data: { refreshTokenId: 'rt-nuevo' } });
  });

  it('al cerrar sesión se borran los de esa sesión y, si vino, ese teléfono de esa persona', async () => {
    const { svc, prisma } = armar();
    await svc.olvidarSesion({ id: 'rt-1', memberId: 'm-1', businessId: 'b-1' }, TOKEN);
    expect(prisma.dispositivoApp.deleteMany).toHaveBeenCalledWith({ where: { businessId: 'b-1', OR: [{ refreshTokenId: 'rt-1' }, { token: TOKEN, memberId: 'm-1' }] } });
    await svc.olvidarSesion({ id: 'rt-1', memberId: 'm-1', businessId: 'b-1' });
    expect(prisma.dispositivoApp.deleteMany).toHaveBeenLastCalledWith({ where: { businessId: 'b-1', OR: [{ refreshTokenId: 'rt-1' }] } });
  });

  it('"Probar en este teléfono" manda solo a ese teléfono, y solo si es de la persona de la sesión', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: true });
    expect(prisma.dispositivoApp.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { token: TOKEN, memberId: 'm-1', businessId: 'b-1' } }));
    expect(expo.enviar.mock.calls[0][0]).toHaveLength(1);

    const sinRegistrar = armar({ dispositivos: [] });
    expect(await sinRegistrar.svc.probar(REFRESH, TOKEN)).toEqual({ enviado: false, motivo: 'sin-registrar' });
    expect(sinRegistrar.expo.enviar).not.toHaveBeenCalled();
  });
});
