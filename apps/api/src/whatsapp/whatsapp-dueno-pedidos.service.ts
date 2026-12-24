import { Injectable, Logger } from '@nestjs/common';
import type { OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { esRetiro, estadosPermitidos, nombreEstado } from '../orders/estados-pedido';
import { permisosDeOrbi } from '../orbi/permisos-orbi';
import { fmtPesos } from '../common/utils/pesos';
import { describeError } from '../common/utils/describe-error.util';
import {
  CANCELAR_PEDIDO, PEDIDO_NO_ESTA, SIN_PERMISO_DE_PEDIDOS, botonesDelPedido, leerBotonDelPedido, nombreDe, pedidoCambiado, pedidoCancelado, preguntarSiCancela,
  type AccionDelPedido, type BotonDelPedido, type PedidoParaElDueno, type RespuestaDelPedido,
} from './whatsapp-dueno-pedidos';

const ESTADO_DE: Partial<Record<AccionDelPedido, OrderStatus>> = { ok: 'CONFIRMED', preparar: 'PREPARING', enviado: 'SHIPPED', entregado: 'DELIVERED' };

@Injectable()
export class WhatsappDuenoPedidosService {
  private readonly logger = new Logger(WhatsappDuenoPedidosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
  ) {}

  /** Lo que tocó el dueño en un pedido. Nunca tira: si algo no se puede, devuelve el motivo para contárselo. */
  async boton(businessId: string, createdBy: string | null, opcionId: string): Promise<RespuestaDelPedido> {
    const toque = leerBotonDelPedido(opcionId);
    if (!toque) return { texto: PEDIDO_NO_ESTA };
    try {
      const miembro = await this.miembro(businessId, createdBy);
      if (!miembro?.puede) return { texto: SIN_PERMISO_DE_PEDIDOS };
      const p = await this.pedido(businessId, toque.orderId);
      if (!p) return { texto: PEDIDO_NO_ESTA };
      const { accion, orderId } = toque;
      if (accion === 'nada') return { texto: `Dale, ${nombreDe(p)} queda como está.`, botones: botonesDelPedido(p) };

      const nuevo: OrderStatus = ESTADO_DE[accion] ?? 'CANCELLED';
      if (!estadosPermitidos(p).includes(nuevo)) {
        // Lo cambió desde el panel, o tocó un botón de un mensaje viejo.
        const botones = botonesDelPedido(p);
        return { texto: `${nombreDe(p).replace(/^e/, 'E')} está en *${nombreEstado(p.status, esRetiro(p))}*${nuevo === 'CANCELLED' ? ', así que ya no se puede cancelar' : ''}.`, ...(botones.length ? { botones } : {}) };
      }
      if (accion === 'no') return preguntarSiCancela(p);

      const avisar = accion !== 'callado';
      await this.orders.updateStatus(businessId, miembro.id, orderId, nuevo, { sinAvisar: !avisar });
      return nuevo === 'CANCELLED' ? pedidoCancelado(p, avisar && p.tieneCorreo) : pedidoCambiado({ ...p, status: nuevo });
    } catch (e) {
      const motivo = (e as { response?: { message?: unknown }; status?: number })?.response?.message;
      this.logger.warn(`Pedido ${toque.orderId} (${businessId}): no se pudo "${toque.accion}" por WhatsApp — ${describeError(e)}`);
      return typeof motivo === 'string'
        ? { texto: motivo, ...(toque.accion === 'ok' ? { botones: [['ok', 'Probar de nuevo'], ['no', CANCELAR_PEDIDO]] as BotonDelPedido[] } : {}) }
        : { texto: 'No pude cambiar el pedido. Probá de nuevo en un rato o hacelo desde el panel.' };
    }
  }

  private async pedido(businessId: string, id: string): Promise<PedidoParaElDueno | null> {
    const o = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      select: {
        orderNumber: true, status: true, channel: true, total: true,
        business: { select: { name: true } },
        customer: { select: { firstName: true, lastName: true, email: true } },
        onlineOrderDetails: { select: { buyerName: true, buyerEmail: true, shippingMethod: true } },
        payments: { where: { method: 'MERCADOPAGO', status: 'APPROVED' }, select: { id: true } },
      },
    });
    if (!o) return null;
    return {
      numero: o.orderNumber, tienda: o.business.name, total: fmtPesos(Number(o.total)), status: o.status, channel: o.channel,
      cliente: o.onlineOrderDetails?.buyerName || [o.customer?.firstName, o.customer?.lastName].filter(Boolean).join(' ') || 'un cliente',
      shippingMethod: o.onlineOrderDetails?.shippingMethod ?? null,
      tieneCorreo: !!(o.onlineOrderDetails?.buyerEmail ?? o.customer?.email),
      pagadoConMercadoPago: o.payments.length > 0,
      link: `${(process.env.FRONTEND_URL ?? 'https://orbita.site').replace(/\/+$/, '')}/ver-pedido/${businessId}_${id}`,
    };
  }

  /** Con quién se hace el cambio: quien vinculó el número o, si no hay o ya no está activo, el dueño (igual que Orbi). */
  private async miembro(businessId: string, createdBy: string | null): Promise<{ id: string; puede: boolean } | null> {
    const select = { id: true, readOnly: true, role: { select: { name: true, rolePermissions: { select: { permission: { select: { code: true } } } } } } } as const;
    const m =
      (createdBy ? await this.prisma.member.findFirst({ where: { id: createdBy, businessId, status: 'ACTIVE' }, select }) : null) ??
      (await this.prisma.member.findFirst({ where: { businessId, status: 'ACTIVE', role: { name: 'owner' } }, select, orderBy: { createdAt: 'asc' } }));
    if (!m) return null;
    const permisos = permisosDeOrbi({ roleName: m.role.name, permissions: m.role.rolePermissions.map((r) => r.permission.code) });
    return { id: m.id, puede: !m.readOnly && permisos.includes('orders.manage') };
  }
}
