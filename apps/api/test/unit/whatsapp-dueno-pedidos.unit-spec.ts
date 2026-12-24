import { UnprocessableEntityException } from '@nestjs/common';
import { WhatsappDuenoPedidosService } from '../../src/whatsapp/whatsapp-dueno-pedidos.service';
import { PEDIDO_NO_ESTA, SIN_PERMISO_DE_PEDIDOS, botonesDelPedido, idDelPedido, leerBotonDelPedido, type AccionDelPedido } from '../../src/whatsapp/whatsapp-dueno-pedidos';

// El dueño confirma, cancela y pasa de estado un pedido con los botones de WhatsApp.

function armar(o: { status?: string; envio?: string; correo?: string | null; mp?: boolean; permisos?: string[]; rol?: string; hay?: boolean } = {}) {
  const prisma = {
    member: { findFirst: jest.fn().mockResolvedValue({ id: 'm-1', readOnly: false, role: { name: o.rol ?? 'owner', rolePermissions: (o.permisos ?? []).map((code) => ({ permission: { code } })) } }) },
    order: {
      findFirst: jest.fn().mockResolvedValue(o.hay === false ? null : {
        orderNumber: 37, status: o.status ?? 'PENDING', channel: 'ONLINE', total: 38500, business: { name: 'Rama' }, customer: null,
        onlineOrderDetails: { buyerName: 'Ana', buyerEmail: o.correo === undefined ? 'ana@mail.com' : o.correo, shippingMethod: o.envio ?? 'DELIVERY' },
        payments: o.mp ? [{ id: 'p' }] : [],
      }),
    },
  };
  const orders = { updateStatus: jest.fn().mockResolvedValue({}) };
  const svc = new WhatsappDuenoPedidosService(prisma as never, orders as never);
  return { prisma, orders, tocar: (a: AccionDelPedido) => svc.boton('biz-1', 'm-1', idDelPedido(a, 'o-1')) };
}

describe('botones de un pedido por WhatsApp', () => {
  it('confirmar descuenta el stock por el mismo camino que el panel y ofrece lo que sigue', async () => {
    const t = armar();
    const r = await t.tocar('ok');
    expect(t.orders.updateStatus).toHaveBeenCalledWith('biz-1', 'm-1', 'o-1', 'CONFIRMED', { sinAvisar: false });
    expect(r.texto).toContain('Se descontó el stock y le avisamos por correo');
    expect(r.botones).toEqual([['preparar', 'En preparación'], ['enviado', 'Ya lo envié'], ['no', 'Cancelar pedido']]);
  });

  it('cancelar primero pregunta, y elige si avisarle', async () => {
    const t = armar({ mp: true, status: 'CONFIRMED' });
    const r = await t.tocar('no');
    expect(t.orders.updateStatus).not.toHaveBeenCalled();
    expect(r.texto).toContain('El stock vuelve solo');
    expect(r.texto).toContain('cancelarlo no devuelve la plata');
    expect(r.botones!.map((b) => b[0])).toEqual(['avisar', 'callado', 'nada']);

    expect((await t.tocar('callado')).texto).toContain('No le mandamos ningún correo');
    expect(t.orders.updateStatus).toHaveBeenLastCalledWith('biz-1', 'm-1', 'o-1', 'CANCELLED', { sinAvisar: true });
    expect((await t.tocar('avisar')).texto).toContain('Le avisamos por correo');
    expect(t.orders.updateStatus).toHaveBeenLastCalledWith('biz-1', 'm-1', 'o-1', 'CANCELLED', { sinAvisar: false });
  });

  it('sin correo del comprador no ofrece avisarle; "No cancelar" lo deja como está', async () => {
    const t = armar({ correo: null });
    expect((await t.tocar('no')).botones!.map((b) => b[1])).toEqual(['Sí, cancelar', 'No cancelar']);
    expect((await t.tocar('nada')).botones!.map((b) => b[0])).toEqual(['ok', 'no']);
    expect(t.orders.updateStatus).not.toHaveBeenCalled();
  });

  it('un botón viejo cuenta en qué estado está, sin tocar nada', async () => {
    const t = armar({ status: 'SHIPPED' });
    expect((await t.tocar('ok')).texto).toContain('está en *Enviado*');
    expect((await t.tocar('no')).texto).toContain('ya no se puede cancelar');
    expect(t.orders.updateStatus).not.toHaveBeenCalled();
  });

  it('si falta stock le cuenta el motivo y puede cancelarlo', async () => {
    const t = armar();
    t.orders.updateStatus.mockRejectedValue(new UnprocessableEntityException('No se puede avanzar el pedido: falta stock. Gorra: hay 0, el pedido lleva 1.'));
    const r = await t.tocar('ok');
    expect(r.texto).toContain('falta stock');
    expect(r.botones!.map((b) => b[0])).toEqual(['ok', 'no']);
  });

  it('sin permiso, o si el pedido no es de su tienda, no hace nada', async () => {
    const sin = armar({ rol: 'vendedor', permisos: ['products.manage'] });
    expect((await sin.tocar('ok')).texto).toBe(SIN_PERMISO_DE_PEDIDOS);
    const ajeno = armar({ hay: false });
    expect((await ajeno.tocar('ok')).texto).toBe(PEDIDO_NO_ESTA);
    expect(ajeno.prisma.order.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'o-1', businessId: 'biz-1' });
    expect(sin.orders.updateStatus).not.toHaveBeenCalled();
  });

  it('con retiro no hay preparación ni envío; siempre entran en tres botones de 20 letras', () => {
    const de = (status: string, shippingMethod: string) => botonesDelPedido({ status, shippingMethod, channel: 'ONLINE' } as never);
    expect(de('CONFIRMED', 'PICKUP')).toEqual([['entregado', 'Ya lo retiró'], ['no', 'Cancelar pedido']]);
    expect(de('PREPARING', 'DELIVERY')).toEqual([['enviado', 'Ya lo envié'], ['entregado', 'Ya lo entregué']]);
    expect(de('DELIVERED', 'DELIVERY')).toEqual([]);
    for (const s of ['PENDING', 'CONFIRMED', 'PREPARING', 'SHIPPED']) for (const e of ['PICKUP', 'DELIVERY']) {
      expect(de(s, e).length).toBeLessThanOrEqual(3);
      for (const [, titulo] of de(s, e)) expect(titulo.length).toBeLessThanOrEqual(20);
    }
  });

  it('lee solo sus botones', () => {
    expect(leerBotonDelPedido('dueno-pedido:ok:o-1')).toEqual({ accion: 'ok', orderId: 'o-1' });
    expect(leerBotonDelPedido('dueno-pedido:otra:o-1')).toBeNull();
    expect(leerBotonDelPedido('t:a:o-1')).toBeNull();
  });
});
