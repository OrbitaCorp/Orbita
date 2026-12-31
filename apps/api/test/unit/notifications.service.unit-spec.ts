import { rutaDelAviso } from '../../src/notificaciones-app/avisos';
import { NotificationsService } from '../../src/notifications/notifications.service';

// Unit test del motor de despacho (RBT-645): dispatch() es el único entry
// point del módulo — mockea Prisma/Mail, no toca la base. Los endpoints HTTP
// se prueban aparte en notifications.e2e-spec.ts.
function svcCon(matrix: any, members: { email: string; role?: { name: string; notificationEvents: string[] | null } }[] = []) {
  const prisma = {
    notificationConfig: { findUnique: jest.fn().mockResolvedValue({ matrix }) },
    notification: { create: jest.fn() },
    member: { findMany: jest.fn().mockResolvedValue(members) },
    business: { findUnique: jest.fn().mockResolvedValue({ industry: 'tienda' }) },
  };
  const mail = { sendCustomEmail: jest.fn().mockResolvedValue(true), sendNewOrderToTeam: jest.fn().mockResolvedValue(true) };
  return { svc: new NotificationsService(prisma as any, mail as any), prisma, mail };
}

describe('NotificationsService.dispatch', () => {
  // El test decia "no hace nada", pero el service cambio a proposito en 98b8a
  // ("eventos sin configurar avisan al panel por defecto") y el test quedo
  // afirmando el comportamiento viejo. El default hoy es panel si, email no.
  it('evento sin configurar → avisa al panel por defecto, pero no manda email', async () => {
    const { svc, prisma, mail } = svcCon({});
    await svc.dispatch('nuevo_pedido', 'biz-1', { title: 't', body: 'b' });
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ businessId: 'biz-1', event: 'nuevo_pedido', title: 't' }) }),
    );
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });

  it('canal panel habilitado → persiste la notificación', async () => {
    const { svc, prisma } = svcCon({ nuevo_pedido: { panel: true, email: false, whatsapp: false } });
    await svc.dispatch('nuevo_pedido', 'biz-1', { title: 't', body: 'b' });
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ businessId: 'biz-1', event: 'nuevo_pedido', title: 't' }) }),
    );
  });

  it('canal email habilitado → manda a los members activos', async () => {
    const { svc, mail } = svcCon(
      { nuevo_pedido: { panel: false, email: true, whatsapp: false } },
      [{ email: 'a@test.com' }, { email: 'b@test.com' }],
    );
    await svc.dispatch('nuevo_pedido', 'biz-1', { title: 't', body: 'b' });
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(2);
  });

  it('canal whatsapp habilitado → no llama a mail ni prisma.notification (stub)', async () => {
    const { svc, prisma, mail } = svcCon({ nuevo_pedido: { panel: false, email: false, whatsapp: true } });
    await svc.dispatch('nuevo_pedido', 'biz-1', { title: 't', body: 'b' });
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });
});

// Tanda del 25/09 (hallazgo de la auditoría de mails, pedido explícito de
// Ale): 4 eventos nuevos, todos pasando por el mismo dispatch() de siempre.
describe('NotificationsService — eventos nuevos (25/09)', () => {
  it('dominio_comprado dispara dispatch() con el evento correcto', async () => {
    const { svc, prisma } = svcCon({ dominio_comprado: { panel: true, email: true } }, [{ email: 'a@test.com' }]);
    const spy = jest.spyOn(svc, 'dispatch');
    await svc.onDominioComprado({ businessId: 'biz-1', domain: 'lenteslindos.store', domainId: 'cd-1' });
    expect(spy).toHaveBeenCalledWith('dominio_comprado', 'biz-1', expect.objectContaining({ resourceType: 'domain', resourceId: 'cd-1' }));
    expect(prisma.notification.create).toHaveBeenCalled();
  });

  it('cobro_suscripcion dispara dispatch() con el monto en el cuerpo', async () => {
    const { svc } = svcCon({ cobro_suscripcion: { panel: true, email: false } });
    const spy = jest.spyOn(svc, 'dispatch');
    await svc.onCobroSuscripcion({ businessId: 'biz-1', amount: 14900 });
    expect(spy).toHaveBeenCalledWith('cobro_suscripcion', 'biz-1', expect.objectContaining({ body: expect.stringContaining('14900.00') }));
  });

  it.each([
    ['Traslados, sin preferencia guardada', 'turismo', {}, 1],
    ['Traslados, con el email apagado a propósito', 'turismo', { cobro_suscripcion: { panel: true, email: false } }, 0],
    ['una tienda, sin preferencia guardada', 'tienda', {}, 0],
  ])('cobro_suscripcion por email: %s', async (_caso, industry, matrix, correos) => {
    const { svc, prisma, mail } = svcCon(matrix, [{ email: 'a@test.com' }]);
    prisma.business.findUnique.mockResolvedValue({ industry });
    await svc.onCobroSuscripcion({ businessId: 'biz-1', amount: 14900 });
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(correos);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    if (correos) expect(mail.sendCustomEmail.mock.calls[0][2]).toContain('$14.900.');
  });

  it('primera_venta dispara dispatch() apuntando al pedido', async () => {
    const { svc } = svcCon({ primera_venta: { panel: true, email: false } });
    const spy = jest.spyOn(svc, 'dispatch');
    await svc.onPrimeraVenta({ businessId: 'biz-1', orderId: 'o-1' });
    expect(spy).toHaveBeenCalledWith('primera_venta', 'biz-1', expect.objectContaining({ resourceType: 'order', resourceId: 'o-1' }));
  });

  it('resena_nueva dispara dispatch() con cliente y producto en el cuerpo', async () => {
    const { svc } = svcCon({ resena_nueva: { panel: true, email: false } });
    const spy = jest.spyOn(svc, 'dispatch');
    await svc.onResenaNueva({ businessId: 'biz-1', customerName: 'María G.', productName: 'Remera azul', reviewId: 'r-1' });
    expect(spy).toHaveBeenCalledWith('resena_nueva', 'biz-1', expect.objectContaining({
      title: expect.stringContaining('María G.'),
      body: expect.stringContaining('Remera azul'),
      resourceType: 'review',
      resourceId: 'r-1',
    }));
  });

  it('testimonio_nuevo lleva a Testimonios, con el texto en el email y sin preferencia guardada va por panel y email', async () => {
    const { svc, prisma } = svcCon({});
    const spy = jest.spyOn(svc, 'dispatch');
    const email = jest.spyOn(svc as never as { sendEmailToMembers: () => Promise<void> }, 'sendEmailToMembers').mockResolvedValue();
    await svc.onTestimonioNuevo({ businessId: 'biz-1', testimonialId: 't-1', autor: 'Lucía', estrellas: 1, texto: 'Muy puntual.' });
    expect(spy).toHaveBeenCalledWith('testimonio_nuevo', 'biz-1', expect.objectContaining({
      title: 'Lucía dejó un testimonio', body: expect.stringContaining('1 estrella.'), emailBody: expect.stringMatching(/“Muy puntual\.”[\s\S]*\/admin\/biz-1\/ventas\/testimonios$/),
    }));
    expect(prisma.notification.create).toHaveBeenCalled();
    expect(email).toHaveBeenCalled();
    expect(rutaDelAviso('testimonio_nuevo')).toBe('/admin/ventas/testimonios');
  });

  it('anuncio_pausado dice qué pasó, y si no se pudo pausar pide hacerlo a mano', async () => {
    const { svc } = svcCon({});
    const spy = jest.spyOn(svc, 'dispatch').mockResolvedValue();
    await svc.onAnuncioPausado({ businessId: 'biz-1', motivo: 'destino', destinos: ['Cataratas'], pausado: true });
    await svc.onAnuncioPausado({ businessId: 'biz-1', motivo: 'pagina', destinos: [], pausado: false });
    expect(spy.mock.calls[0]).toEqual(['anuncio_pausado', 'biz-1', expect.objectContaining({ title: 'Pausamos tu anuncio de Cataratas', emailBody: expect.stringMatching(/\/admin\/biz-1\/ventas\/google-ads$/) })]);
    expect(spy.mock.calls[1][2]).toMatchObject({ title: expect.stringMatching(/^No pudimos/), body: expect.stringContaining('ads.google.com') });
    expect(rutaDelAviso('anuncio_pausado')).toBe('/admin/ventas/google-ads');
  });
});
