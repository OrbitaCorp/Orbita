import { BusinessesService } from '../../src/businesses/businesses.service';

describe('Notificaciones: apagar los pedidos nuevos por WhatsApp', () => {
  const armar = () => {
    const prisma = { notificationConfig: { update: jest.fn().mockImplementation(({ data }) => Promise.resolve(data)) } };
    return new BusinessesService(prisma as never, {} as never, {} as never, {} as never);
  };
  it('acepta `whatsapp_orbi` en nuevo_pedido y en ningún otro aviso', async () => {
    const svc = armar();
    const apagado = { nuevo_pedido: { panel: true, email: true, whatsapp_orbi: false } };
    await expect(svc.updateNotifications('b', { matrix: apagado } as never)).resolves.toEqual({ matrix: apagado });
    await expect(svc.updateNotifications('b', { matrix: { stock_critico: { panel: true, email: true, whatsapp_orbi: false } } } as never)).rejects.toThrow('desconocido');
    await expect(svc.updateNotifications('b', { matrix: { nuevo_pedido: { panel: true, email: true, whatsapp_orbi: 'no' } } } as never)).rejects.toThrow('booleano');
  });
});
