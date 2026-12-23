// Las notificaciones de la app del equipo de Órbita (src/notificaciones-app,
// avisos-del-equipo.ts y NotificacionesEquipoService): a quién le llega cada
// aviso, adónde lleva, y qué teléfonos lo reciben.
import { createHash } from 'crypto';
import {
  armarMensajeAlEquipo,
  EVENTOS_DEL_EQUIPO,
  leCorrespondeAlRol,
  type AvisoAlEquipo,
  type EventoDelEquipo,
} from '../../src/notificaciones-app/avisos-del-equipo';
import { NotificacionesEquipoService } from '../../src/notificaciones-app/notificaciones-equipo.service';
import { NotificacionesAppController } from '../../src/notificaciones-app/notificaciones-app.controller';

const TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';
const TOKEN_2 = 'ExponentPushToken[yyyyyyyyyyyyyyyyyyyyyy]';

describe('avisos al equipo (lógica pura)', () => {
  const eventos = Object.keys(EVENTOS_DEL_EQUIPO) as EventoDelEquipo[];

  it('todo aviso lleva a una pantalla del superadmin: es lo único que abre la app', () => {
    for (const e of eventos) expect(EVENTOS_DEL_EQUIPO[e].ruta).toMatch(/^\/superadmin(\?seccion=[a-z]+)?$/);
  });

  it('los canales de Android son tres y fijos (la app los crea con esos nombres)', () => {
    expect(new Set(eventos.map((e) => EVENTOS_DEL_EQUIPO[e].canal))).toEqual(new Set(['soporte', 'negocios', 'avisos']));
    expect(EVENTOS_DEL_EQUIPO.soporte_consulta.canal).toBe('soporte');
    expect(EVENTOS_DEL_EQUIPO.negocio_nuevo.canal).toBe('negocios');
    expect(EVENTOS_DEL_EQUIPO.cobro_para_revisar.canal).toBe('avisos');
  });

  it('cada aviso le llega a quien puede abrir su pantalla', () => {
    // Soporte no está en el menú de marketing (SuperAdminDashboard.tsx, SECCIONES_DE_MARKETING).
    expect(leCorrespondeAlRol('SUPERADMIN', 'soporte_consulta')).toBe(true);
    expect(leCorrespondeAlRol('OPERATOR', 'soporte_respuesta')).toBe(true);
    expect(leCorrespondeAlRol('MARKETING', 'soporte_consulta')).toBe(false);
    // Marketing sí ve Marketing y Negocios.
    expect(leCorrespondeAlRol('MARKETING', 'consulta_humana')).toBe(true);
    expect(leCorrespondeAlRol('MARKETING', 'negocio_nuevo')).toBe(true);
    // Lo que toca plata, solo los fundadores.
    expect(leCorrespondeAlRol('SUPERADMIN', 'cobro_para_revisar')).toBe(true);
    expect(leCorrespondeAlRol('OPERATOR', 'cobro_para_revisar')).toBe(false);
    expect(leCorrespondeAlRol('MARKETING', 'cobro_para_revisar')).toBe(false);
  });

  it('un rol que no existe, o ninguno, no recibe nada', () => {
    for (const e of eventos) {
      expect(leCorrespondeAlRol('OWNER', e)).toBe(false);
      expect(leCorrespondeAlRol(null, e)).toBe(false);
      expect(leCorrespondeAlRol(undefined, e)).toBe(false);
    }
  });

  it('el mensaje para Expo: recortado, con su canal y la pantalla del superadmin', () => {
    const m = armarMensajeAlEquipo(TOKEN, { evento: 'soporte_consulta', titulo: 'x'.repeat(150), cuerpo: '  No puedo\n\n cobrar   con MP ' });
    expect(m.to).toBe(TOKEN);
    expect(m.title).toHaveLength(100);
    expect(m.title.endsWith('…')).toBe(true);
    expect(m.body).toBe('No puedo cobrar con MP');
    expect(m).toMatchObject({ channelId: 'soporte', sound: 'default', priority: 'high', data: { ir: '/superadmin?seccion=soporte', evento: 'soporte_consulta' } });
    expect(m.ttl).toBe(3 * 24 * 60 * 60);
    // No lleva nada de un negocio: la app no abre el panel de ninguno.
    expect(Object.keys(m.data)).toEqual(['ir', 'evento']);
    // Entra en el tope de Expo (4096 bytes) con holgura.
    expect(Buffer.byteLength(JSON.stringify(m))).toBeLessThan(1200);
  });
});

// ─── Los teléfonos ───────────────────────────────────────────────────────────

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const REFRESH = 'r'.repeat(64);
const MINUTO = 60_000;

function armar(op: {
  sesion?: Record<string, unknown> | null;
  adminActivo?: boolean;
  dispositivos?: Record<string, unknown>[];
  tickets?: unknown[];
  recibos?: Record<string, unknown>;
} = {}) {
  const sesion = op.sesion === undefined
    ? { id: 'rt-1', tokenHash: hash(REFRESH), userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) }
    : op.sesion;
  const prisma = {
    refreshToken: { findUnique: jest.fn().mockResolvedValue(sesion) },
    platformAdmin: { findFirst: jest.fn().mockResolvedValue(op.adminActivo === false ? null : { id: 'a-1' }) },
    dispositivoEquipo: {
      upsert: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue(op.dispositivos?.[0] ?? null),
      findMany: jest.fn().mockResolvedValue(op.dispositivos ?? []),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    // Si algo de acá tocara la tabla de los negocios, el test lo delata.
    dispositivoApp: { upsert: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const expo = {
    enviar: jest.fn().mockResolvedValue(op.tickets ?? (op.dispositivos ?? []).map((_, i) => ({ status: 'ok', id: `tk-${i}` }))),
    recibos: jest.fn().mockResolvedValue(op.recibos ?? {}),
  };
  const svc = new NotificacionesEquipoService(prisma as never, expo as never);
  return { svc, prisma, expo };
}

const dispositivo = (over: Record<string, unknown> = {}) => ({ id: 'd-1', token: TOKEN, ticketId: null, ticketEn: null, ...over });
const aviso: AvisoAlEquipo = { evento: 'soporte_consulta', titulo: 'Consulta nueva #12 · Tienda Uno', cuerpo: 'No puedo cobrar' };

describe('NotificacionesEquipoService: registrar', () => {
  it('ata el teléfono a la sesión del superadmin (la persona y su refresh token)', async () => {
    const { svc, prisma } = armar();
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android', version: '1.0.0' });
    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith({ where: { tokenHash: hash(REFRESH) } });
    expect(prisma.platformAdmin.findFirst).toHaveBeenCalledWith({ where: { id: 'a-1', isActive: true }, select: { id: true } });
    const fila = { plataforma: 'android', versionApp: '1.0.0', platformAdminId: 'a-1', refreshTokenId: 'rt-1' };
    expect(prisma.dispositivoEquipo.upsert).toHaveBeenCalledWith({ where: { token: TOKEN }, create: { token: TOKEN, ...fila }, update: fila });
  });

  it('la sesión de un negocio no registra nada: la app no es de los negocios', async () => {
    const { svc, prisma } = armar({ sesion: { id: 'rt-9', userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) } });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
    expect(prisma.dispositivoApp.upsert).not.toHaveBeenCalled();
  });

  it('tampoco la de un cliente de una tienda', async () => {
    const { svc, prisma } = armar({ sesion: { id: 'rt-9', userId: 'c-1', userType: 'CUSTOMER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) } });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'ios' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
  });

  it('un token que no es de Expo se rechaza sin tocar la base', async () => {
    const { svc, prisma } = armar();
    await expect(svc.registrar(REFRESH, { token: 'cualquier-cosa', plataforma: 'android' })).rejects.toThrow('no es válido');
    expect(prisma.refreshToken.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ['que no existe', null],
    ['revocada', { id: 'rt-1', userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, revokedAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) }],
    ['vencida', { id: 'rt-1', userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, revokedAt: null, expiresAt: new Date(Date.now() - 1000) }],
  ])('con una sesión %s no registra', async (_nombre, sesion) => {
    const { svc, prisma } = armar({ sesion });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
  });

  it('a quien se desactivó en Admins no se le registra el teléfono, aunque su sesión siga viva', async () => {
    const { svc, prisma } = armar({ adminActivo: false });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
  });

  it('la versión de la app se recorta a lo que entra en la columna', async () => {
    const { svc, prisma } = armar();
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'ios', version: '9'.repeat(80) });
    expect(prisma.dispositivoEquipo.upsert.mock.calls[0][0].create.versionApp).toHaveLength(32);
  });
});

describe('NotificacionesEquipoService: probar', () => {
  it('manda un aviso de prueba solo a ese teléfono, de esa persona', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: true });
    expect(prisma.dispositivoEquipo.findFirst).toHaveBeenCalledWith({ where: { token: TOKEN, platformAdminId: 'a-1' }, select: { id: true, token: true } });
    const [mensajes] = expo.enviar.mock.calls[0];
    expect(mensajes).toHaveLength(1);
    expect(mensajes[0]).toMatchObject({ to: TOKEN, channelId: 'avisos', data: { ir: '/superadmin', evento: 'prueba' } });
  });

  it('si el teléfono no está registrado con esa persona, lo dice y no manda nada', async () => {
    const { svc, expo } = armar({ dispositivos: [] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: false, motivo: 'sin-registrar' });
    expect(expo.enviar).not.toHaveBeenCalled();
  });

  it('si Expo no lo recibe, lo dice', async () => {
    const { svc } = armar({ dispositivos: [dispositivo()], tickets: [null] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: false, motivo: 'no-llego' });
  });

  it('con la sesión de un negocio no prueba nada', async () => {
    const { svc, expo } = armar({ sesion: { id: 'rt-9', userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) } });
    await expect(svc.probar(REFRESH, TOKEN)).rejects.toThrow('La sesión venció');
    expect(expo.enviar).not.toHaveBeenCalled();
  });
});

describe('NotificacionesEquipoService: el teléfono sigue a la sesión', () => {
  it('cuando el refresh token rota, pasa a la sesión nueva', async () => {
    const { svc, prisma } = armar();
    await svc.seguirSesion('rt-1', 'rt-2');
    expect(prisma.dispositivoEquipo.updateMany).toHaveBeenCalledWith({ where: { refreshTokenId: 'rt-1' }, data: { refreshTokenId: 'rt-2' } });
  });

  it('al cerrar sesión se dan de baja los de esa sesión y el teléfono que mandó la web', async () => {
    const { svc, prisma } = armar();
    await svc.olvidarSesion({ id: 'rt-1', adminId: 'a-1' }, TOKEN);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { OR: [{ refreshTokenId: 'rt-1' }, { token: TOKEN, platformAdminId: 'a-1' }] } });
  });

  it('sin el token del teléfono, solo los de la sesión', async () => {
    const { svc, prisma } = armar();
    await svc.olvidarSesion({ id: 'rt-1', adminId: 'a-1' });
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { OR: [{ refreshTokenId: 'rt-1' }] } });
  });

  it('si la base falla, cerrar sesión o renovarla no se cae por esto', async () => {
    const { svc, prisma } = armar();
    prisma.dispositivoEquipo.updateMany.mockRejectedValue(new Error('sin base'));
    prisma.dispositivoEquipo.deleteMany.mockRejectedValue(new Error('sin base'));
    await expect(svc.seguirSesion('rt-1', 'rt-2')).resolves.toBeUndefined();
    await expect(svc.olvidarSesion({ id: 'rt-1', adminId: 'a-1' }, TOKEN)).resolves.toBeUndefined();
  });
});

describe('NotificacionesEquipoService: avisar', () => {
  it('le llega a los teléfonos de quien está activo, tiene el rol y la sesión viva', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo(), dispositivo({ id: 'd-2', token: TOKEN_2 })] });
    await svc.avisar(aviso);
    const { where } = prisma.dispositivoEquipo.findMany.mock.calls[0][0];
    expect(where.admin).toEqual({ is: { isActive: true, role: { in: ['SUPERADMIN', 'OPERATOR'] } } });
    expect(where.refreshToken.is.expiresAt.gt).toBeInstanceOf(Date);
    expect(where.refreshToken.is.OR[0]).toEqual({ revokedAt: null });
    const [mensajes] = expo.enviar.mock.calls[0];
    expect(mensajes.map((m: { to: string }) => m.to)).toEqual([TOKEN, TOKEN_2]);
    expect(mensajes[0]).toMatchObject({ title: 'Consulta nueva #12 · Tienda Uno', body: 'No puedo cobrar', channelId: 'soporte', data: { ir: '/superadmin?seccion=soporte' } });
  });

  it('lo de cobros va solo a los fundadores', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar({ evento: 'cobro_para_revisar', titulo: 'Alta pagada sin cuenta', cuerpo: 'x' });
    expect(prisma.dispositivoEquipo.findMany.mock.calls[0][0].where.admin.is.role).toEqual({ in: ['SUPERADMIN'] });
  });

  it('un negocio nuevo, a todo el equipo', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar({ evento: 'negocio_nuevo', titulo: 'Negocio nuevo: Tienda Uno', cuerpo: 'x' });
    expect(prisma.dispositivoEquipo.findMany.mock.calls[0][0].where.admin.is.role).toEqual({ in: ['SUPERADMIN', 'OPERATOR', 'MARKETING'] });
  });

  it('sin teléfonos registrados no llama a Expo', async () => {
    const { svc, expo } = armar({ dispositivos: [] });
    await svc.avisar(aviso);
    expect(expo.enviar).not.toHaveBeenCalled();
  });

  it('guarda el ticket de cada envío para mirar su recibo después', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar(aviso);
    expect(prisma.dispositivoEquipo.update).toHaveBeenCalledWith({ where: { id: 'd-1' }, data: { ticketId: 'tk-0', ticketEn: expect.any(Date) } });
  });

  it('si Expo dice que la app ya no está en ese teléfono, lo borra', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()], tickets: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] });
    await svc.avisar(aviso);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['d-1'] } } });
  });

  it('mira el recibo del envío anterior cuando ya pasaron 15 minutos, y borra el teléfono que ya no está', async () => {
    const viejo = dispositivo({ ticketId: 'tk-viejo', ticketEn: new Date(Date.now() - 20 * MINUTO) });
    const { svc, prisma, expo } = armar({ dispositivos: [viejo], recibos: { 'tk-viejo': { status: 'error', details: { error: 'DeviceNotRegistered' } } } });
    await svc.avisar(aviso);
    expect(expo.recibos).toHaveBeenCalledWith(['tk-viejo']);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['d-1'] } } });
  });

  it('un recibo de hace menos de 15 minutos todavía no se mira', async () => {
    const reciente = dispositivo({ ticketId: 'tk-1', ticketEn: new Date(Date.now() - 2 * MINUTO) });
    const { svc, expo } = armar({ dispositivos: [reciente] });
    await svc.avisar(aviso);
    expect(expo.recibos).not.toHaveBeenCalled();
  });

  it('limpia los teléfonos de sesiones que ya no existen y los de quien se desactivó', async () => {
    const { svc, prisma } = armar({ dispositivos: [] });
    await svc.avisar(aviso);
    const limpieza = prisma.dispositivoEquipo.deleteMany.mock.calls.at(-1)?.[0].where.OR;
    expect(limpieza).toEqual(expect.arrayContaining([{ refreshTokenId: null }, { admin: { is: { isActive: false } } }]));
  });

  it('nunca tira: ni con la base caída ni con Expo caído (el aviso no puede voltear lo que lo disparó)', async () => {
    const sinBase = armar();
    sinBase.prisma.dispositivoEquipo.findMany.mockRejectedValue(new Error('sin base'));
    await expect(sinBase.svc.avisar(aviso)).resolves.toBeUndefined();

    const sinExpo = armar({ dispositivos: [dispositivo()] });
    sinExpo.expo.enviar.mockRejectedValue(new Error('ECONNRESET'));
    await expect(sinExpo.svc.avisar(aviso)).resolves.toBeUndefined();
  });

  it('no toca la tabla de teléfonos de los negocios', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar(aviso);
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' });
    expect(prisma.dispositivoApp.findMany).not.toHaveBeenCalled();
    expect(prisma.dispositivoApp.upsert).not.toHaveBeenCalled();
    expect(prisma.dispositivoApp.deleteMany).not.toHaveBeenCalled();
  });
});

describe('los endpoints de la app (app/dispositivos)', () => {
  it('registran y prueban con el servicio del equipo, no con el de los negocios', async () => {
    const servicio = { registrar: jest.fn().mockResolvedValue({ ok: true }), probar: jest.fn().mockResolvedValue({ enviado: true }) };
    const controlador = new NotificacionesAppController(servicio as never);
    await controlador.registrar({ refreshToken: REFRESH, token: TOKEN, plataforma: 'android', version: '1.0.0' });
    expect(servicio.registrar).toHaveBeenCalledWith(REFRESH, { token: TOKEN, plataforma: 'android', version: '1.0.0' });
    await controlador.probar({ refreshToken: REFRESH, token: TOKEN });
    expect(servicio.probar).toHaveBeenCalledWith(REFRESH, TOKEN);
  });
});
