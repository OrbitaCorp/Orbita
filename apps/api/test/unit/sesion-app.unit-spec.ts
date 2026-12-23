// La app de celular (apps/mobile, 07/12): la sesión del panel dura 60 días
// adentro de la app (decisión de Ale), y los teléfonos que reciben
// notificaciones siguen a esa sesión cuando rota y se dan de baja al cerrarla.
import { AuthService } from '../../src/auth/auth.service';
import { NotificationsService, resumenDeItems } from '../../src/notifications/notifications.service';
import { BusinessesService } from '../../src/businesses/businesses.service';
import { EVENTOS_AL_EQUIPO, EVENTOS_DE_RESERVAS } from '../../src/notifications/notification-events';

const DIA = 24 * 60 * 60 * 1000;

function auth(stored: Record<string, unknown> | null = null) {
  const prisma = {
    refreshToken: {
      findUnique: jest.fn().mockResolvedValue(stored),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({ id: 'rt-nuevo' }),
    },
    member: { update: jest.fn().mockResolvedValue({}) },
    business: { findUnique: jest.fn() },
  };
  const telefonos = { seguirSesion: jest.fn().mockResolvedValue(undefined), olvidarSesion: jest.fn().mockResolvedValue(undefined) };
  const delEquipo = { seguirSesion: jest.fn().mockResolvedValue(undefined), olvidarSesion: jest.fn().mockResolvedValue(undefined) };
  const config = { getOrThrow: () => 'test-secret-de-al-menos-32-caracteres', get: () => undefined };
  const svc = new AuthService(prisma as never, {} as never, config as never, undefined, undefined, telefonos as never, delEquipo as never);
  const diasDelNuevo = () => {
    const { expiresAt } = prisma.refreshToken.create.mock.calls.at(-1)![0].data as { expiresAt: Date };
    return Math.round((expiresAt.getTime() - Date.now()) / DIA);
  };
  return { svc, prisma, telefonos, delEquipo, diasDelNuevo };
}

const sesion = (over: Record<string, unknown> = {}) => ({
  id: 'rt-viejo', userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, replacedAt: null,
  expiresAt: new Date(Date.now() + DIA), ...over,
});

describe('la sesión del panel en la app dura 60 días', () => {
  it('dueño o equipo, desde la app: 60 días, y queda marcado en las sesiones activas', async () => {
    const { svc, prisma, diasDelNuevo } = auth(sesion());
    await svc.refresh('x'.repeat(64), { userAgent: 'BFF', ip: '1.1.1.1', app: true });
    expect(diasDelNuevo()).toBe(60);
    expect(prisma.refreshToken.create.mock.calls[0][0].data.deviceInfo).toEqual({ userAgent: 'BFF', ip: '1.1.1.1', app: true });
  });

  it('el mismo panel desde el navegador sigue en 7 días', async () => {
    const { svc, diasDelNuevo } = auth(sesion());
    await svc.refresh('x'.repeat(64), { userAgent: 'Chrome', ip: '1.1.1.1' });
    expect(diasDelNuevo()).toBe(7);
  });

  it('el cliente de una tienda sigue en 30, aunque venga de la app', async () => {
    const cliente = auth(sesion({ userType: 'CUSTOMER' }));
    await cliente.svc.refresh('x'.repeat(64), { app: true });
    expect(cliente.diasDelNuevo()).toBe(30);
  });

  // 21/12: en el teléfono la sesión del equipo de Órbita queda detrás del bloqueo de la app (huella, cara o patrón).
  it('el equipo de Órbita (superadmin): 60 días adentro de la app y 7 en el navegador', async () => {
    const enLaApp = auth(sesion({ userType: 'PLATFORM_ADMIN', businessId: null }));
    await enLaApp.svc.refresh('x'.repeat(64), { app: true });
    expect(enLaApp.diasDelNuevo()).toBe(60);
    const enElNavegador = auth(sesion({ userType: 'PLATFORM_ADMIN', businessId: null }));
    await enElNavegador.svc.refresh('x'.repeat(64), { userAgent: 'Chrome', ip: '1.1.1.1' });
    expect(enElNavegador.diasDelNuevo()).toBe(7);
  });
});

describe('los teléfonos siguen a la sesión', () => {
  it('al rotar el refresh token, los teléfonos pasan de la fila vieja a la nueva', async () => {
    const { svc, telefonos } = auth(sesion());
    await svc.refresh('x'.repeat(64), { app: true });
    expect(telefonos.seguirSesion).toHaveBeenCalledWith('b-1', 'rt-viejo', 'rt-nuevo');
  });

  it('una sesión de cliente no tiene teléfonos que pasar', async () => {
    const { svc, telefonos } = auth(sesion({ userType: 'CUSTOMER' }));
    await svc.refresh('x'.repeat(64));
    expect(telefonos.seguirSesion).not.toHaveBeenCalled();
  });

  it('al cerrar sesión se dan de baja los de esa sesión y el teléfono que la cerró', async () => {
    const { svc, prisma, telefonos } = auth(sesion());
    await svc.logout('x'.repeat(64), 'ExponentPushToken[abcdefghij]');
    expect(prisma.refreshToken.update).toHaveBeenCalledWith({ where: { id: 'rt-viejo' }, data: { revokedAt: expect.any(Date) } });
    expect(telefonos.olvidarSesion).toHaveBeenCalledWith({ id: 'rt-viejo', memberId: 'm-1', businessId: 'b-1' }, 'ExponentPushToken[abcdefghij]');
  });

  it('cerrar con un token ya rotado igual da de baja el teléfono (quedó en la sesión nueva)', async () => {
    const { svc, prisma, telefonos } = auth(sesion({ revokedAt: new Date(), replacedAt: new Date() }));
    await svc.logout('x'.repeat(64), 'ExponentPushToken[abcdefghij]');
    expect(prisma.refreshToken.update).not.toHaveBeenCalled();
    expect(telefonos.olvidarSesion).toHaveBeenCalledWith({ id: 'rt-viejo', memberId: 'm-1', businessId: 'b-1' }, 'ExponentPushToken[abcdefghij]');
  });
});

// 22/12: la app es del equipo de Órbita. El teléfono de alguien del equipo sigue a su sesión del superadmin.
describe('los teléfonos del equipo siguen a la sesión del superadmin', () => {
  const delSuperadmin = (over: Record<string, unknown> = {}) => sesion({ userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, ...over });

  it('al rotar el refresh token del superadmin, sus teléfonos pasan a la sesión nueva', async () => {
    const { svc, telefonos, delEquipo } = auth(delSuperadmin());
    await svc.refresh('x'.repeat(64), { app: true });
    expect(delEquipo.seguirSesion).toHaveBeenCalledWith('rt-viejo', 'rt-nuevo');
    expect(telefonos.seguirSesion).not.toHaveBeenCalled();
  });

  it('al cerrar la sesión del superadmin se da de baja su teléfono', async () => {
    const { svc, telefonos, delEquipo } = auth(delSuperadmin());
    await svc.logout('x'.repeat(64), 'ExponentPushToken[abcdefghij]');
    expect(delEquipo.olvidarSesion).toHaveBeenCalledWith({ id: 'rt-viejo', adminId: 'a-1' }, 'ExponentPushToken[abcdefghij]');
    expect(telefonos.olvidarSesion).not.toHaveBeenCalled();
  });

  it('la sesión de un negocio o de un cliente no toca los teléfonos del equipo', async () => {
    for (const s of [sesion(), sesion({ userType: 'CUSTOMER' })]) {
      const { svc, delEquipo } = auth(s);
      await svc.refresh('x'.repeat(64));
      await svc.logout('x'.repeat(64), 'ExponentPushToken[abcdefghij]');
      expect(delEquipo.seguirSesion).not.toHaveBeenCalled();
      expect(delEquipo.olvidarSesion).not.toHaveBeenCalled();
    }
  });
});

// ─── El celular como canal del motor de avisos ───────────────────────────────

function motor(matrix: Record<string, unknown>) {
  const prisma = {
    notificationConfig: { findUnique: jest.fn().mockResolvedValue({ matrix }) },
    notification: { create: jest.fn() },
    member: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const mail = { sendCustomEmail: jest.fn(), sendNewOrderToTeam: jest.fn() };
  const celular = { enviar: jest.fn().mockResolvedValue(undefined) };
  return { svc: new NotificationsService(prisma as never, mail as never, celular as never), prisma, celular };
}

describe('NotificationsService: el celular', () => {
  it('un pedido nuevo va al celular aunque el dueño nunca haya tocado la configuración', async () => {
    const { svc, celular } = motor({});
    await svc.dispatch('nuevo_pedido', 'b-1', { title: 'Nuevo pedido #3', body: 'Ana', resourceType: 'order', resourceId: 'o-3' });
    expect(celular.enviar).toHaveBeenCalledWith('b-1', { evento: 'nuevo_pedido', titulo: 'Nuevo pedido #3', cuerpo: 'Ana', ruta: '/admin/ventas/pedidos?vista=detalle&id=o-3' });
  });

  it('una matriz guardada antes de que existiera el celular no lo apaga', async () => {
    const { svc, celular } = motor({ nuevo_pedido: { panel: true, email: false } });
    await svc.dispatch('nuevo_pedido', 'b-1', { title: 't', body: 'b' });
    expect(celular.enviar).toHaveBeenCalled();
  });

  it('"En el celular" apagado lo apaga; prendido en un resumen, lo prende', async () => {
    const apagado = motor({ nuevo_pedido: { panel: true, email: false, app: false } });
    await apagado.svc.dispatch('nuevo_pedido', 'b-1', { title: 't', body: 'b' });
    expect(apagado.celular.enviar).not.toHaveBeenCalled();
    const prendido = motor({ resumen_diario: { panel: false, email: false, app: true } });
    await prendido.svc.dispatch('resumen_diario', 'b-1', { title: 't', body: 'b' });
    expect(prendido.celular.enviar).toHaveBeenCalled();
  });

  it('el texto y la pantalla propios del celular ganan sobre los de la campana', async () => {
    const { svc, celular } = motor({});
    await svc.dispatch('reserva_nueva', 'b-1', { title: 'campana', body: 'campana', celular: { titulo: 'Nuevo turno: Ana', cuerpo: 'Corte', ruta: '/panel/turnos?vista=agenda' } });
    expect(celular.enviar).toHaveBeenCalledWith('b-1', { evento: 'reserva_nueva', titulo: 'Nuevo turno: Ana', cuerpo: 'Corte', ruta: '/panel/turnos?vista=agenda' });
  });

  it('las reservas van solo al celular: ni campana ni email (esos paneles no tienen campana)', async () => {
    const { svc, prisma, celular } = motor({});
    await svc.dispatch('reserva_cancelada', 'b-1', { title: 't', body: 'b' });
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(celular.enviar).toHaveBeenCalled();
  });

  it('el pedido nuevo en el celular: total en pesos y qué se compró', async () => {
    const prisma = {
      notificationConfig: { findUnique: jest.fn().mockResolvedValue({ matrix: {} }) },
      notification: { create: jest.fn() },
      member: { findMany: jest.fn().mockResolvedValue([]) },
      business: { findUnique: jest.fn().mockResolvedValue({ name: 'Tienda' }) },
      order: { findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null) },
      orderItem: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const celular = { enviar: jest.fn().mockResolvedValue(undefined) };
    const svc = new NotificationsService(prisma as never, { sendCustomEmail: jest.fn(), sendNewOrderToTeam: jest.fn() } as never, celular as never);
    await svc.onNuevoPedido({
      businessId: 'b-1', orderNumber: 12, customerName: 'Ana Paz', total: 45000, orderId: 'o-12',
      items: [{ name: 'Remera · M', quantity: 2, price: 15000 }, { name: 'Gorra', quantity: 1, price: 15000 }],
    }).catch(() => undefined);
    expect(celular.enviar).toHaveBeenCalledWith('b-1', expect.objectContaining({
      titulo: 'Nuevo pedido #12 · $45.000',
      cuerpo: 'Ana Paz: Remera · M ×2 y 1 producto más',
      ruta: '/admin/ventas/pedidos?vista=detalle&id=o-12',
    }));
  });

  it('resumen de lo que se compró', () => {
    expect(resumenDeItems([])).toBe('sin productos');
    expect(resumenDeItems([{ name: 'Taza', quantity: 1 }])).toBe('Taza');
    expect(resumenDeItems([{ name: 'Taza', quantity: 3 }, { name: 'A', quantity: 1 }, { name: 'B', quantity: 1 }])).toBe('Taza ×3 y 2 productos más');
  });
});

describe('la configuración de avisos acepta el celular', () => {
  const validar = (matrix: unknown) =>
    (BusinessesService.prototype as unknown as { validateNotificationMatrix: (m: unknown) => void }).validateNotificationMatrix.call({}, matrix);

  it('con o sin la clave "app"', () => {
    expect(() => validar({ nuevo_pedido: { panel: true, email: false } })).not.toThrow();
    expect(() => validar({ nuevo_pedido: { panel: true, email: false, app: false } })).not.toThrow();
    expect(() => validar({ reserva_nueva: { panel: false, email: false, app: true } })).not.toThrow();
  });

  it('"app" tiene que ser un booleano, y un canal inventado sigue sin pasar', () => {
    expect(() => validar({ nuevo_pedido: { panel: true, email: false, app: 'si' } })).toThrow('booleano');
    expect(() => validar({ nuevo_pedido: { panel: true, email: false, sms: true } })).toThrow('desconocido');
  });

  it('los avisos de reservas no entran en los roles de Tienda (esa pantalla no los muestra)', () => {
    for (const e of EVENTOS_DE_RESERVAS) expect(EVENTOS_AL_EQUIPO).not.toContain(e);
  });
});
