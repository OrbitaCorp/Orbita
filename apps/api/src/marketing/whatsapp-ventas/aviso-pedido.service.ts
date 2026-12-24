import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { describeError } from '../../common/utils/describe-error.util';
import { fmtPesos } from '../../common/utils/pesos';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { WhatsappBotService } from '../../whatsapp/whatsapp-bot.service';
import { NOMBRE_PEDIDO_CON_BOTONES, NOMBRE_PEDIDO_NUEVO, componentesPedidoConBotones, componentesPedidoNuevo, numeroWhatsApp, plantillaPedidoConBotones, plantillaPedidoNuevo, type EntregaDelPedido } from '../../whatsapp/plantillas';
import { avisoDePedidoInusual } from './pedido-inusual';
import { WhatsappVentasService, mismoNumero } from './whatsapp-ventas.service';

export interface EventoPedidoNuevo {
  businessId: string;
  orderId: string;
  orderNumber: number;
  customerName: string;
  total: number;
  items: { name: string; quantity: number }[];
  /** Lo compró un cliente en la tienda (no lo cargó el dueño desde el panel). */
  desdeLaTienda?: boolean;
}

const ENTREGAS: readonly EntregaDelPedido[] = ['DELIVERY', 'PICKUP'];

/** "2 × Remera básica, 1 × Gorra y 3 productos más": lo que entra en el mensaje sin cortar un nombre por la mitad. */
export function productosEnTexto(items: { name: string; quantity: number }[], max = 180): string {
  const partes = items.map((it) => `${it.quantity} × ${it.name.replace(/\s+/g, ' ').trim().slice(0, 80)}`);
  const entran: string[] = [];
  for (const p of partes) {
    if (entran.length > 0 && [...entran, p].join(', ').length > max) break;
    entran.push(p);
  }
  const faltan = partes.length - entran.length;
  return faltan === 0 ? entran.join(', ') : `${entran.join(', ')} y ${faltan} ${faltan === 1 ? 'producto' : 'productos'} más`;
}

/**
 * Orbi le avisa al dueño por WhatsApp, desde el número de Órbita, que entró un pedido en su tienda (pedido de Mateo, 19/12):
 * una plantilla si es con envío a domicilio y otra si es para retirar en el local.
 *
 * Solo con el plan Avanzado (o en los días gratis), igual que Orbi por WhatsApp: cada mensaje lo cobra Meta a la cuenta de
 * la empresa, salvo dentro de las 24 h del último mensaje del dueño. No se avisa lo que el dueño carga a mano ni las ventas
 * de mostrador. Los pedidos que toma Orbi por chat no tienen entrega elegida: esos ya avisan con `orbi_pedido_pendiente`.
 * Si el pedido quedó pendiente, va con botones para confirmarlo o cancelarlo ahí mismo (whatsapp-dueno-pedidos.ts) y, si es
 * muy distinto de los de siempre, se lo cuenta (pedido-inusual.ts).
 * Con Mercado Pago, el evento sale recién cuando el pago se aprueba (orders.service, avisarPedidoPagado).
 */
@Injectable()
export class AvisoPedidoWhatsappService {
  private readonly logger = new Logger(AvisoPedidoWhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly bot: WhatsappBotService,
    private readonly ventas: WhatsappVentasService,
  ) {}

  private static web(): string {
    return (process.env.FRONTEND_URL ?? 'https://orbita.site').replace(/\/+$/, '');
  }

  /**
   * El negocio de la empresa, si los dueños pueden escribirle a Orbi en ese número: el aviso llega de ahí y el dueño va a
   * contestarlo ("confirmá el 1042").
   */
  private async empresa(): Promise<string | null> {
    const id = await this.ventas.negocioId();
    return id && (await this.ventas.duenosPorEsteNumero(id)) ? id : null;
  }

  /**
   * Las pide a Meta si todavía no se pidieron en la cuenta conectada (lo llama el disparo de cada 5 minutos). Una que ya
   * existe, en el estado que sea, no se vuelve a pedir: la sigue revisarPlantillasPendientes.
   */
  async prepararPlantillas(): Promise<Record<string, string>> {
    const estados: Record<string, string> = {};
    const empresa = await this.empresa();
    if (!empresa) return estados;
    const web = AvisoPedidoWhatsappService.web();
    for (const plantilla of ENTREGAS.flatMap((e) => [plantillaPedidoNuevo(e, web), plantillaPedidoConBotones(e, web)])) {
      const nombre = plantilla.name;
      try {
        const p = (await this.whatsapp.estadoPlantilla(empresa, nombre)) ?? (await this.whatsapp.asegurarPlantilla(empresa, plantilla));
        estados[nombre] = p.estado;
      } catch (e) {
        this.logger.warn(`Plantilla ${nombre}: no se pudo preparar — ${describeError(e)}`);
      }
    }
    return estados;
  }

  /** Nunca tira: el pedido ya entró, y la campana y el email salen por su lado. */
  @OnEvent('notification.nuevo_pedido')
  async alEntrarUnPedido(p: EventoPedidoNuevo): Promise<void> {
    if (!p.desdeLaTienda) return;
    try {
      await this.avisar(p);
    } catch (e) {
      this.logger.warn(`Pedido #${p.orderNumber} de ${p.businessId}: no salió el aviso por WhatsApp — ${describeError(e)}`);
    }
  }

  private async avisar(p: EventoPedidoNuevo): Promise<void> {
    const pedido = await this.prisma.order.findFirst({
      where: { id: p.orderId, businessId: p.businessId },
      select: {
        status: true, createdAt: true,
        onlineOrderDetails: { select: { shippingMethod: true, buyerEmail: true, buyerPhone: true } },
        business: {
          select: {
            name: true, isDemo: true,
            businessConfig: { select: { whatsapp: true } },
            notificationConfig: { select: { matrix: true } },
          },
        },
      },
    });
    const entrega = pedido?.onlineOrderDetails?.shippingMethod;
    if (!pedido || !entrega || pedido.business.isDemo) return;
    // Prendido salvo que lo apaguen en Configuración → Notificaciones.
    const matriz = (pedido.business.notificationConfig?.matrix ?? {}) as Record<string, { whatsapp_orbi?: boolean }>;
    if (matriz.nuevo_pedido?.whatsapp_orbi === false) return;
    if (!(await this.bot.tienePack(p.businessId))) return;

    const empresa = await this.empresa();
    if (!empresa || empresa === p.businessId) return;
    const pendiente = pedido.status === 'PENDING';
    const aprobada = async (nombre: string) => (await this.whatsapp.estadoPlantilla(empresa, nombre))?.estado === 'APPROVED';
    const conBotones = pendiente && (await aprobada(NOMBRE_PEDIDO_CON_BOTONES[entrega]));
    if (!conBotones && !(await aprobada(NOMBRE_PEDIDO_NUEVO[entrega]))) return;
    const numero = await this.numeroDelDueno(p.businessId, pedido.business.businessConfig?.whatsapp);
    if (!numero) return;

    const ojo = pendiente ? await this.inusual(p, pedido.createdAt, pedido.onlineOrderDetails) : '';
    const datos = {
      tienda: pedido.business.name,
      numero: p.orderNumber,
      cliente: p.customerName,
      total: fmtPesos(p.total),
      // Cada dato de una plantilla entra hasta 300 letras: con el "Ojo" se listan menos productos, para que no se corte.
      productos: ojo ? `${productosEnTexto(p.items, 60)}. ${ojo}` : productosEnTexto(p.items),
      businessId: p.businessId,
      orderId: p.orderId,
    };
    await (conBotones
      ? this.whatsapp.enviarPlantilla(empresa, numero, NOMBRE_PEDIDO_CON_BOTONES[entrega], componentesPedidoConBotones(datos))
      : this.whatsapp.enviarPlantilla(empresa, numero, NOMBRE_PEDIDO_NUEVO[entrega], componentesPedidoNuevo(datos)));
  }

  /** Lo que tiene de raro este pedido frente a los últimos de la tienda. Si no se puede saber, el aviso sale igual. */
  private async inusual(p: EventoPedidoNuevo, createdAt: Date, comprador: { buyerEmail: string | null; buyerPhone: string | null } | null): Promise<string> {
    try {
      const filas = await this.prisma.order.findMany({
        where: { businessId: p.businessId, channel: 'ONLINE', deletedAt: null, id: { not: p.orderId } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { status: true, total: true, createdAt: true, onlineOrderDetails: { select: { buyerEmail: true, buyerPhone: true } } },
      });
      return avisoDePedidoInusual(
        { total: p.total, createdAt, email: comprador?.buyerEmail ?? null, telefono: comprador?.buyerPhone ?? null },
        filas.map((f) => ({ status: f.status, total: Number(f.total), createdAt: f.createdAt, email: f.onlineOrderDetails?.buyerEmail ?? null, telefono: f.onlineOrderDetails?.buyerPhone ?? null })),
      );
    } catch (e) {
      this.logger.warn(`Pedido #${p.orderNumber}: no se pudo comparar con los anteriores — ${describeError(e)}`);
      return '';
    }
  }

  /**
   * A qué celular: el WhatsApp de atención de la tienda (el mismo del reporte semanal) y, si no hay o no sirve, el último
   * desde el que el dueño le habló a Orbi. Nunca uno conectado a Órbita: entraría a la bandeja de esa tienda y le
   * contestaría su propio Orbi.
   */
  private async numeroDelDueno(businessId: string, deAtencion?: string | null): Promise<string | null> {
    const [vinculados, conexiones] = await Promise.all([
      this.prisma.whatsappOwnerNumber.findMany({ where: { businessId }, orderBy: [{ lastInboundAt: { sort: 'desc', nulls: 'last' } }], select: { waId: true } }),
      this.prisma.whatsappConnection.findMany({ where: { status: 'ACTIVE' }, select: { displayPhone: true } }),
    ]);
    const candidatos = [numeroWhatsApp(deAtencion), ...vinculados.map((v) => v.waId)];
    return candidatos.find((n): n is string => !!n && !conexiones.some((c) => mismoNumero(c.displayPhone ?? '', n))) ?? null;
  }
}
