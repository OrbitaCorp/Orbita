import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrderChannel, OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { DiscountsService } from '../discounts/discounts.service';
import { AuditService } from '../audit/audit.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
import { pickPrimaryImageUrl } from '../common/utils/product-image.util';
import { buscarSucursalPrincipal } from '../common/utils/sucursal-principal';
import { fmtPesos } from '../common/utils/pesos';
import { desgloseDePedido } from './order-mail-breakdown';

// (Fase 2 — Alex) El corazón de los pedidos: acá viven las reglas de cómo nace
// un pedido y cómo va cambiando de estado hasta entregarse o cancelarse.
//
// En esta primera tarjeta hago: el detalle de un pedido, el alta básica desde
// el panel (calcula totales y numera solo), y el motor de estados con su
// historial. Lo que falta a propósito (llega en las próximas tarjetas/fases):
// la lista con filtros, el descuento de stock al confirmar, las ventas de
// caja (POS), los cupones y el comprobante. Está anotado en PENDIENTES.md.

// A nombre de quién queda una venta cargada con "Solo registrar la venta"
// (CreateOrderDto.sinComprador): el término de siempre en un ticket argentino.
export const COMPRADOR_ANONIMO = 'Consumidor final';

// Las reglas del juego: desde cada estado, a cuáles se puede pasar.
// Un pedido online avanza pendiente → confirmado → en preparación → enviado →
// entregado. Se puede SALTEAR pasos hacia adelante (para cuando el negocio
// no fue marcando cada paso y el pedido ya está más avanzado en la realidad),
// pero nunca hacia atrás. Cancelar se puede solo mientras no salió del
// negocio, y entregado es final: un problema después de la entrega se
// resuelve por devoluciones, no volviendo el estado para atrás.
// Una venta de caja (POS) nace completada y no se toca más: si hay un
// problema, el día de mañana se resuelve por devoluciones (Fase 4).
const TRANSICIONES: Record<OrderChannel, Partial<Record<OrderStatus, OrderStatus[]>>> = {
  ONLINE: {
    PENDING: ['CONFIRMED', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
    CONFIRMED: ['PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
    // Cancelar deja de ofrecerse a partir de "En preparación" — a esa altura
    // el negocio ya empezó a armar el pedido (y, si venía de CONFIRMED,
    // ya descontó el stock); cualquier problema de ahí en más se resuelve
    // como devolución, no como cancelación.
    PREPARING: ['SHIPPED', 'DELIVERED'],
    SHIPPED: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
  },
  POS: {
    COMPLETED: [],
    CANCELLED: [],
  },
};

// Un pedido online con RETIRO EN EL LOCAL no se prepara para mandar ni se
// envía: el cliente lo pasa a buscar. Va pendiente → confirmado → retirado
// (DELIVERED, que en las pantallas de un retiro se llama "Retirado"), sin
// "En preparación" ni "Enviado" (pedido de Mateo 17/12). PREPARING y SHIPPED
// quedan solo para pedidos con retiro que ya estaban ahí antes de esta regla:
// desde ahí lo único que se puede hacer es darlos por retirados.
const TRANSICIONES_RETIRO: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['CONFIRMED', 'DELIVERED', 'CANCELLED'],
  CONFIRMED: ['DELIVERED', 'CANCELLED'],
  PREPARING: ['DELIVERED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

// Cómo se llama cada estado EN LAS PANTALLAS: los mensajes de error los lee
// una persona del negocio, no un programador — "DELIVERED" no le dice nada,
// "Entregado" sí. (Fase 4 — Alex, a pedido de Ale: le apareció "No se puede
// pasar de DELIVERED a DELIVERED" y con razón no entendió qué pasó.)
const NOMBRE_ESTADO: Record<OrderStatus, string> = {
  PENDING: 'Pendiente',
  CONFIRMED: 'Confirmado',
  PREPARING: 'En preparación',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregado',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
};
const nombreEstado = (s: OrderStatus, retiro: boolean) =>
  retiro && s === 'DELIVERED' ? 'Retirado' : (NOMBRE_ESTADO[s] ?? s);

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly discounts: DiscountsService,
    private readonly eventEmitter: EventEmitter2,
    // Registro de auditoría (exportación de pedidos). Opcional solo para los tests.
    private readonly audit?: AuditService,
  ) {}

  // ── Lista con filtros ─────────────────────────────────────────────────────
  // La tabla de pedidos del panel: pagina de a 20 y filtra por estado, canal,
  // fechas, sucursal y búsqueda (nombre/email del cliente, nombre del comprador,
  // o directamente el número de pedido si escribís un número). Además devuelve
  // cuántos pedidos hay en cada estado, para los contadores de las pestañas.
  async findAll(businessId: string, q: FindOrdersQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    // Filtros comunes (sin el estado): también los usan los contadores.
    const filtros: Prisma.OrderWhereInput = { businessId, deletedAt: null };
    if (q.channel) filtros.channel = q.channel;
    if (q.origin) filtros.origin = q.origin;
    if (q.branch_id) filtros.branchId = q.branch_id;
    if (q.from || q.to) {
      filtros.createdAt = {
        ...(q.from ? { gte: new Date(q.from) } : {}),
        ...(q.to ? { lte: new Date(q.to) } : {}),
      };
    }
    // Si escriben el número con numeral ("#4"), el # se ignora.
    const s = q.search?.trim().replace(/^#/, '');
    if (s) {
      const opciones: Prisma.OrderWhereInput[] = [
        {
          customer: {
            OR: [
              { firstName: { contains: s, mode: 'insensitive' } },
              { lastName: { contains: s, mode: 'insensitive' } },
              { email: { contains: s, mode: 'insensitive' } },
            ],
          },
        },
        { onlineOrderDetails: { buyerName: { contains: s, mode: 'insensitive' } } },
      ];
      // Hasta 9 dígitos: un número más largo (un DNI, un teléfono) no entra en
      // el Int de Postgres y la lista entera respondía 500 (auditoría interna
      // 10/09, ítem `api.orders`).
      if (/^\d{1,9}$/.test(s)) opciones.push({ orderNumber: Number(s) });
      filtros.OR = opciones;
    }

    // (Postventa) returnable=true: solo estados sobre los que tiene sentido
    // una devolución según la regla de producto — entregado o completado.
    if (q.returnable === 'true') filtros.status = { in: ['DELIVERED', 'COMPLETED'] };

    const where: Prisma.OrderWhereInput = q.status ? { ...filtros, status: q.status } : filtros;

    // (Postventa) Con returnable=true la elegibilidad se resuelve ANTES de
    // paginar, para que el total y las páginas cuenten SOLO pedidos con
    // unidades por devolver (filtrar después dejaba páginas vacías y totales
    // mentirosos). Se toman los últimos 500 candidatos —de sobra para el
    // wizard— y se descartan los que ya devolvieron todo (las devoluciones
    // rechazadas no cuentan; los ítems de concepto tampoco: no mueven stock).
    let returnableTotal: number | null = null;
    if (q.returnable === 'true') {
      const candidatos = await this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 500,
        select: { id: true, items: { select: { quantity: true, isConcept: true } } },
      });
      const ids = candidatos.map((o) => o.id);
      const grupos = ids.length
        ? await this.prisma.return.groupBy({
            by: ['orderId'],
            where: { businessId, orderId: { in: ids }, status: { not: 'REJECTED' } },
            _sum: { quantity: true },
          })
        : [];
      const devueltas = new Map(grupos.map((g) => [g.orderId, g._sum.quantity ?? 0]));
      const elegibles = candidatos.filter(
        (o) => o.items.reduce((acc, it) => acc + (it.isConcept ? 0 : it.quantity), 0) > (devueltas.get(o.id) ?? 0),
      );
      returnableTotal = elegibles.length;
      // La consulta de abajo pagina sobre estos ids ya filtrados.
      where.id = { in: elegibles.slice((page - 1) * limit, page * limit).map((o) => o.id) };
    }

    const [rows, total, porEstado] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        // Con returnable, los ids del where ya vienen paginados (arriba).
        skip: returnableTotal !== null ? 0 : (page - 1) * limit,
        take: limit,
        include: {
          customer: { select: { firstName: true, lastName: true, email: true } },
          onlineOrderDetails: { select: { buyerName: true, buyerEmail: true, shippingMethod: true } },
          items: { select: { productName: true, quantity: true, unitPrice: true, isConcept: true } },
          // Solo el status — para el badge de devolución en la lista (antes
          // un pedido con devolución aprobada se veía IDÉNTICO a uno sin
          // ninguna: "Entregado" y nada más, sin ninguna pista).
          returns: { select: { status: true } },
          // Mismo criterio para cancelaciones pedidas por el cliente: antes
          // la lista no traía nada de esto y un pedido con una cancelación
          // PENDING (ej. #26) se veía como cualquier otro — el admin no
          // tenía forma de enterarse sin entrar a Cancelaciones a buscarlo
          // a mano. refundMethod viaja para poder avisar en el chip qué
          // pidió el cliente (nota de crédito o reembolso MP) sin abrir el
          // detalle.
          cancellationRequests: { select: { status: true, refundMethod: true }, orderBy: { createdAt: 'desc' } },
        },
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({ by: ['status'], where: filtros, orderBy: { status: 'asc' }, _count: true }),
    ]);

    const counts: Record<string, number> = {};
    for (const g of porEstado) counts[g.status] = typeof g._count === 'number' ? g._count : 0;

    return {
      data: rows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        channel: o.channel,
        origin: o.origin,
        status: o.status,
        customerId: o.customerId,
        // El nombre que se muestra en la fila: el cliente registrado o, si no
        // hay, el comprador que se cargó a mano en el pedido.
        customerName: o.customer
          ? `${o.customer.firstName}${o.customer.lastName ? ' ' + o.customer.lastName : ''}`
          : (o.onlineOrderDetails?.buyerName ?? null),
        customerEmail: o.customer?.email ?? o.onlineOrderDetails?.buyerEmail ?? null,
        total: Number(o.total),
        itemCount: o.items.reduce((acc, it) => acc + it.quantity, 0),
        items: o.items.map((it) => ({
          productName: it.productName,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
        })),
        createdAt: o.createdAt,
        devolucionPendiente: o.returns.some((r) => r.status === 'PENDING' || r.status === 'IN_PROCESS'),
        devolucionAprobada: o.returns.some((r) => r.status === 'APPROVED'),
        cancelacionPendiente: o.cancellationRequests.some((c) => c.status === 'PENDING'),
        // La más nueva PENDING (createdAt desc, ver el orderBy de arriba) —
        // qué pidió el cliente, para mostrarlo en el aviso sin abrir el pedido.
        cancelacionMetodo: o.cancellationRequests.find((c) => c.status === 'PENDING')?.refundMethod ?? null,
        // Retiro en el local: la lista ofrece sus propios estados (sin
        // preparación ni envío) y dice "Retirado" en vez de "Entregado".
        retiro: o.channel === 'ONLINE' && o.onlineOrderDetails?.shippingMethod === 'PICKUP',
      })),
      total: returnableTotal ?? total,
      page,
      limit,
      counts,
    };
  }

  // ── Exportar la lista ─────────────────────────────────────────────────────
  // Antes el panel armaba el archivo bajando GET /orders página por página:
  // alcanzaba con orders.view (el botón se escondía sin orders.export, pero la
  // API no lo pedía) y no quedaba registro de quién bajó qué (auditoría
  // interna 10/09, ítem `web.panel.pedidos`). Ahora es un endpoint propio con
  // orders.export que deja constancia en audit_logs, igual que la exportación
  // de clientes (CREATE de una entidad `order_export`: el enum de audit_logs
  // no tiene EXPORT). Mismos filtros que la lista, así lo que se baja es lo
  // que se estaba viendo, y con tope por archivo.
  static readonly MAX_EXPORTACION = 5_000;

  async exportar(businessId: string, memberId: string, q: FindOrdersQueryDto) {
    const filtros: FindOrdersQueryDto = { ...q, page: undefined, limit: undefined, returnable: undefined };
    const lista = await this.findAll(businessId, { ...filtros, page: 1, limit: OrdersService.MAX_EXPORTACION });

    const usados = Object.entries(filtros).filter(([, v]) => v !== undefined && v !== '');
    await this.audit?.registrar({
      businessId,
      memberId,
      entityType: 'order_export',
      entityId: businessId,
      action: 'CREATE',
      changes: [
        { field: 'pedidos_exportados', before: null, after: lista.data.length },
        ...usados.map(([field, valor]) => ({ field, before: null, after: valor })),
      ],
    });
    this.logger.log(`Exportación de pedidos: negocio ${businessId}, member ${memberId}, ${lista.data.length} filas`);

    return { data: lista.data, total: lista.total, truncado: lista.total > lista.data.length };
  }

  // ── Detalle de un pedido ──────────────────────────────────────────────────
  // Devuelve el pedido completo: renglones, pagos, datos de envío, cliente y
  // el historial de estados (la línea de tiempo). Solo pedidos de TU negocio.
  async findOne(businessId: string, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      include: {
        items: true,
        payments: true,
        onlineOrderDetails: { include: { shippingAddress: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        customer: { select: { id: true, firstName: true, lastName: true, email: true, avatarUrl: true } },
        // Solo lo que hace falta para el aviso "Devolución pendiente" del
        // detalle del panel — sin esto, la única forma de enterarse de que
        // un pedido tiene una devolución en curso era ir a buscarla a mano
        // en Postventa. El detalle completo de cada una sigue viviendo en
        // GET /returns.
        returns: {
          select: { id: true, status: true, quantity: true, amount: true, orderItemId: true, createdAt: true, refundMethod: true },
          orderBy: { createdAt: 'desc' },
        },
        // Mismo criterio que returns arriba — el aviso de "cancelación
        // pendiente/aprobada/rechazada" en el detalle (panel y storefront).
        cancellationRequests: {
          select: { id: true, status: true, reason: true, refundMethod: true, refundStatus: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');

    const imagenPorVariante = await this.resolverImagenesDeItems(order.items);

    // Los montos salen de la base como texto — acá los devuelvo como número,
    // que es lo que el contrato de la API promete a las pantallas.
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      fiscalNumber: order.fiscalNumber,
      channel: order.channel,
      origin: order.origin,
      status: order.status,
      customerId: order.customerId,
      customer: order.customer,
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      total: Number(order.total),
      // RBT-691 — snapshot tomado al crear el pedido; null en pedidos
      // anteriores a esta feature (el comprobante no muestra la línea de IVA
      // en ese caso).
      ivaRatePercent: order.ivaRatePercent != null ? Number(order.ivaRatePercent) : null,
      notes: order.notes,
      createdAt: order.createdAt,
      items: order.items.map((it) => ({
        id: it.id,
        variantId: it.variantId,
        productName: it.productName,
        variantLabel: it.variantLabel,
        imgUrl: imagenPorVariante.get(it.variantId) ?? null,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        editedPrice: it.editedPrice != null ? Number(it.editedPrice) : null,
        discountAmount: Number(it.discountAmount),
        isConcept: it.isConcept,
        notes: it.notes,
      })),
      payments: order.payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        mpFeeAmount: p.mpFeeAmount != null ? Number(p.mpFeeAmount) : null,
      })),
      onlineOrderDetails: order.onlineOrderDetails
        ? {
            ...order.onlineOrderDetails,
            shippingCost:
              order.onlineOrderDetails.shippingCost != null
                ? Number(order.onlineOrderDetails.shippingCost)
                : null,
          }
        : undefined,
      statusHistory: order.statusHistory.map((h) => ({ status: h.status, createdAt: h.createdAt })),
      returns: order.returns.map((r) => ({
        id: r.id,
        status: r.status,
        quantity: r.quantity,
        amount: Number(r.amount),
        orderItemId: r.orderItemId,
        createdAt: r.createdAt,
        refundMethod: r.refundMethod,
      })),
      cancellationRequests: order.cancellationRequests.map((c) => ({
        id: c.id,
        status: c.status,
        reason: c.reason,
        refundMethod: c.refundMethod,
        refundStatus: c.refundStatus,
        createdAt: c.createdAt,
      })),
    };
  }

  // Resuelve la foto de cada renglón del pedido a partir de su variantId —
  // antes findOne() no traía nada de esto, así que las pantallas que muestran
  // el detalle del pedido (Confirmacion.tsx, Seguimiento.tsx, Comprobante.tsx,
  // el detalle del panel) caían siempre al placeholder de color, incluso con
  // el producto ya publicado y con fotos reales. Mismo criterio de fallback
  // que el resto del storefront (pickPrimaryImageUrl): si el valor de opción
  // de ESA variante (ej. "Negro") tiene foto propia, esa; si no, la principal
  // general del producto.
  //
  // Nunca rompe el detalle del pedido si una variante ya no existe (producto
  // borrado hace tiempo): esos renglones simplemente quedan sin imgUrl.
  private async resolverImagenesDeItems(items: { variantId: string }[]): Promise<Map<string, string | null>> {
    const mapa = new Map<string, string | null>();
    const variantIds = [...new Set(items.map((it) => it.variantId))];
    if (!variantIds.length) return mapa;

    const variantes = await this.prisma.productVariant.findMany({
      where: { id: { in: variantIds } },
      select: {
        id: true,
        optionValues: { select: { optionValueId: true } },
        product: {
          select: { images: { select: { url: true, isPrimary: true, optionValueId: true }, orderBy: { position: 'asc' } } },
        },
      },
    });

    for (const v of variantes) {
      const idsOpcion = new Set(v.optionValues.map((ov) => ov.optionValueId));
      const fotoDeVariante = v.product.images.find((img) => img.optionValueId && idsOpcion.has(img.optionValueId));
      mapa.set(v.id, fotoDeVariante?.url ?? pickPrimaryImageUrl(v.product.images));
    }
    return mapa;
  }

  // ── Mis pedidos (storefront, RBT-628) ─────────────────────────────────────
  // Lo que ve el CLIENTE de sus propios pedidos. Scopeado por businessId +
  // customerId del token (assertCustomerContext en el controller): nunca por id
  // a ciegas. El estado se devuelve crudo (enum); la etiqueta/color la arma el
  // frontend, como el resto de las pantallas de pedidos.
  async findAllForCustomer(businessId: string, customerId: string) {
    const rows = await this.prisma.order.findMany({
      where: { businessId, customerId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        items: { select: { quantity: true } },
        // Solo lo mínimo para el aviso "Devolución aprobada" en "Mis
        // pedidos" — el detalle completo (motivo, fecha) sigue viviendo en
        // findOne()/findOneForCustomer(). Sin esto, la lista no tenía forma
        // de mostrar que un pedido ya tiene saldo a favor generado.
        returns: { select: { status: true, amount: true, refundMethod: true } },
      },
    });

    const data = rows.map((o) => {
      const aprobadas = o.returns.filter((r) => r.status === 'APPROVED');
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        subtotal: Number(o.subtotal),
        discountTotal: Number(o.discountTotal),
        total: Number(o.total),
        itemCount: o.items.reduce((acc, it) => acc + it.quantity, 0),
        createdAt: o.createdAt,
        devolucionAprobada: aprobadas.length > 0,
        notaCreditoMonto: aprobadas
          .filter((r) => r.refundMethod === 'CREDIT_NOTE')
          .reduce((acc, r) => acc + Number(r.amount), 0),
      };
    });

    // "Total gastado": suma de los pedidos NO cancelados (un pedido cancelado no
    // es plata efectivamente gastada). Decisión documentada en PENDIENTES.md.
    const totalGastado = data
      .filter((d) => d.status !== 'CANCELLED')
      .reduce((acc, d) => acc + d.total, 0);

    return { data, resumen: { cantidadPedidos: data.length, totalGastado } };
  }

  // Detalle de UN pedido del cliente. Verifica pertenencia (businessId +
  // customerId) antes de reusar el shape rico de findOne().
  async findOneForCustomer(businessId: string, customerId: string, id: string) {
    const pedido = await this.prisma.order.findFirst({
      where: { id, businessId, customerId, deletedAt: null },
      select: { id: true },
    });
    if (!pedido) throw new NotFoundException('Pedido no encontrado');
    return this.findOne(businessId, id);
  }

  // Guest checkout (2026-08-14): seguimiento/confirmación público de UN
  // pedido, sin exigir sesión — lo usa el endpoint GET .../orders/:id/tracking
  // del storefront. Un cliente logueado se valida por customerId (como
  // findOneForCustomer); un invitado se valida cruzando el email que manda
  // por query contra el buyerEmail guardado en el pedido — nunca 403, siempre
  // 404 en el mismatch, para no filtrar que el id existe pero es de otro.
  async findOneForTracking(businessId: string, id: string, ctx: { customerId?: string; email?: string }) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      select: { id: true, customerId: true, onlineOrderDetails: { select: { buyerEmail: true } } },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');

    if (order.customerId) {
      if (order.customerId !== ctx.customerId) throw new NotFoundException('Pedido no encontrado');
    } else {
      const emailPedido = order.onlineOrderDetails?.buyerEmail?.trim().toLowerCase();
      const emailDado = ctx.email?.trim().toLowerCase();
      if (!emailPedido || !emailDado || emailPedido !== emailDado) {
        throw new NotFoundException('Pedido no encontrado');
      }
    }
    return this.findOne(businessId, id);
  }

  // Guest checkout (2026-08-14): resuelve el businessId de un pedido ANÓNIMO
  // (customerId: null) a partir de su id, sin requerir sesión — lo usa
  // MercadopagoController.createMpOrder() para armar la preferencia de pago
  // de un invitado. Order.id es UUID único globalmente, así que no hace
  // falta que el slug viaje. 404 (nunca 403) para cualquier pedido que SÍ
  // tenga customerId — un invitado no puede tocar el pedido de un cliente
  // real ni conociendo/adivinando su id.
  async resolveAnonymousOrderBusinessId(orderId: string): Promise<string> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId: null, deletedAt: null },
      select: { businessId: true },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');
    return order.businessId;
  }

  // Cancelación por el propio cliente (storefront). A propósito NO reusa
  // updateStatus(): ese método pide un memberId real porque lo usa como
  // createdBy de los movimientos de stock, y acá no hay ningún miembro del
  // negocio de por medio. Por eso se restringe a PENDING — el único estado
  // donde cancelar nunca tocó stock (yaDescontado en updateStatus solo es
  // true desde CONFIRMED/PREPARING) — así este método puede ser autosuficiente
  // y no necesita ningún StockMovement ni memberId.
  async cancelByCustomer(businessId: string, customerId: string, id: string, reason?: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, customerId, deletedAt: null },
      select: { id: true, branchId: true, status: true, notes: true, orderNumber: true },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');
    if (order.status !== 'PENDING') {
      throw new UnprocessableEntityException(
        order.status === 'CANCELLED'
          ? 'Este pedido ya está cancelado.'
          : `Este pedido ya está "${order.status}". Una vez que la tienda lo confirma, contactala directamente para cancelarlo.`,
      );
    }

    // El motivo no tiene columna propia (no la hay en el modelo) — se agrega
    // a `notes` para que la tienda lo vea en el detalle del pedido, igual que
    // ya se hace con el método de pago elegido en el checkout.
    const notasFinal = reason
      ? [order.notes, `Cancelado por el cliente, motivo: ${reason}.`].filter(Boolean).join('\n')
      : order.notes;

    await this.prisma.$transaction(async (tx) => {
      // Condicionado al estado leído: si dos pestañas cancelan a la vez, la
      // segunda no encuentra fila para actualizar y corta acá sin duplicar
      // el registro en el historial. Mismo patrón que updateStatus().
      const escrito = await tx.order.updateMany({
        where: { id: order.id, businessId, status: 'PENDING' },
        data: { status: 'CANCELLED', notes: notasFinal },
      });
      if (escrito.count === 0) {
        throw new UnprocessableEntityException('El pedido ya cambió de estado, recargá para ver cómo quedó.');
      }
      await tx.orderStatusHistory.create({ data: { orderId: order.id, status: 'CANCELLED' } });

      // Si el pedido PENDING había reservado stock al crearse (ej. retiro en
      // local sin Mercado Pago), se devuelven esas unidades al inventario.
      const salidas = typeof tx.stockMovement?.findMany === 'function'
        ? await tx.stockMovement.findMany({
            where: { orderId: order.id, businessId, type: 'SALIDA' },
            select: { variantId: true, quantity: true },
          })
        : [];
      if (salidas.length > 0) {
        const devolver = new Map<string, number>();
        for (const s of salidas) {
          const qty = Math.abs(s.quantity);
          if (qty > 0) devolver.set(s.variantId, (devolver.get(s.variantId) ?? 0) + qty);
        }
        for (const [variantId, cantidad] of devolver) {
          await tx.variantStock.upsert({
            where: { variantId_branchId: { variantId, branchId: order.branchId } },
            update: { quantity: { increment: cantidad } },
            create: { variantId, branchId: order.branchId, quantity: cantidad },
          });
          await tx.stockMovement.create({
            data: {
              businessId, branchId: order.branchId, variantId,
              type: 'ENTRADA', quantity: cantidad,
              reason: `Cancelación cliente #${order.orderNumber}`,
              orderId: order.id, createdBy: null,
            },
          });
        }
      }
    });

    this.logger.log(`Pedido ${order.id} cancelado por el cliente${reason ? ` — motivo: ${reason}` : ''}.`);
    this.eventEmitter.emit('notification.pedido_cancelado', { businessId, orderNumber: order.orderNumber, orderId: order.id });
    return this.findOneForCustomer(businessId, customerId, id);
  }

  // ── Alta de pedido (panel y checkout) ─────────────────────────────────────
  // Crea un pedido: elegís cliente y productos, y el sistema congela los
  // precios del momento, calcula los totales y le pone número solo. Dos
  // modalidades, según `dto.channel`:
  //
  //  - ONLINE: nace "pendiente" y arranca su ciclo de estados; el stock se
  //    descuenta al confirmarlo (ver updateStatus()). Es lo que crea el
  //    checkout de la tienda y la modalidad "Pedido online" del panel.
  //  - POS (venta presencial, solo desde el panel): se cobró y entregó en el
  //    mostrador, así que nace COMPLETED, descuenta el stock y deja el
  //    Payment APROBADO en la misma transacción. No tiene más estados.
  //
  // Los ítems libres y el precio editado no están implementados todavía — se
  // rechazan con un mensaje claro para que nadie crea que ya andan. Los
  // cupones (`discountCode`) SÍ están implementados (RBT-616): se validan
  // server-side y el canje se registra en la misma transacción que el pedido.
  // `publicCheckout`: true solo cuando llama StorefrontController.checkout()
  // — endurece la validación de variantes (ver más abajo) y bloquea POS.
  async create(
    businessId: string,
    dto: CreateOrderDto,
    // `paymentMethodChosen`: si el checkout eligió un método de pago de
    // verdad (no solo notas de crédito) — decide si hace falta exigir que
    // las notas alcancen para cubrir el pedido entero. No es parte del
    // pedido persistido (por eso va acá y no en el DTO), es una bandera de
    // quién llama: solo StorefrontController.checkout() la manda.
    // `memberId`: quién cargó el pedido desde el panel — queda como
    // `created_by` en los movimientos de stock de una venta presencial.
    // `pagoPendiente`: el pedido se paga afuera (Mercado Pago): nace PENDING y
    // todavía no es una venta. Los avisos de "pedido nuevo" — mail al comprador,
    // aviso al equipo del negocio, "primera venta" — NO salen acá: salen cuando el
    // pago se aprueba (ver avisarPedidoPagado, lo llama el webhook de MP). Si el
    // comprador abandona en Mercado Pago, no le llega nada a nadie.
    // `porChat`: lo tomó Orbi por el chat de WhatsApp o de Instagram. Ese cliente no tiene email cargado (llega solo con su
    // número o su cuenta de Instagram), así que acá no se exige: se lo contacta por el mismo chat.
    opts?: { publicCheckout?: boolean; paymentMethodChosen?: boolean; memberId?: string; pagoPendiente?: boolean; porChat?: boolean; omitirTelefonoCliente?: boolean },
  ) {
    const esPresencial = dto.channel === 'POS';
    // Retiro en local sin pago pendiente de pasarela (ej. efectivo, transferir
    // o coordinar): reserva el stock al crearse para no vender la misma unidad
    // a otra persona mientras el comprador pasa a retirar. Si paga con Mercado
    // Pago (`pagoPendiente: true`), recién descuenta cuando el webhook aprueba.
    const reservaStockAlCrear = !esPresencial && dto.shippingMethod === 'PICKUP' && !opts?.pagoPendiente;
    if (esPresencial && opts?.publicCheckout) {
      throw new UnprocessableEntityException('La tienda online solo puede crear pedidos online.');
    }
    // Cómo se cobró: o un solo medio (`paymentMethod`) o varios renglones
    // (`payments`, ej. mitad efectivo y mitad transferencia). Los montos de
    // `payments` se validan contra el total más abajo, cuando ya se calculó.
    const cobrosPresencial = esPresencial && dto.payments?.length ? dto.payments : null;
    if (esPresencial && !dto.paymentMethod && !cobrosPresencial) {
      throw new BadRequestException('Elegí cómo se cobró la venta: efectivo, transferencia o tarjeta.');
    }
    if (!dto.items?.length) throw new BadRequestException('El pedido necesita al menos un producto');
    if (dto.items.some((it) => it.isConcept)) {
      throw new BadRequestException('Los ítems libres (sin producto) no están implementados.');
    }
    if (dto.items.some((it) => it.editedPrice != null)) {
      throw new BadRequestException('Editar el precio a mano no está implementado.');
    }
    if (dto.payments?.length && !esPresencial) {
      throw new BadRequestException('Los pagos de un pedido online se registran al confirmar el pedido.');
    }

    // La sucursal: si no viene una, uso la principal del negocio — la marcada
    // con `isDefault`, misma definición que productos, inventario y la tienda
    // (hallazgo `sucursal-principal-doble`). Antes acá era "la más antigua por
    // createdAt": hoy da la misma fila, pero con la principal reasignada el
    // pedido del panel descontaba stock de una sucursal distinta de aquella
    // donde el panel lo carga y contra la que la tienda vende.
    const branch = dto.branch_id
      ? await this.prisma.branch.findFirst({ where: { id: dto.branch_id, businessId } })
      : await buscarSucursalPrincipal(this.prisma, businessId);
    if (!branch) throw new NotFoundException('Sucursal no encontrada');

    // El cliente es opcional, pero si viene tiene que ser de este negocio.
    let customer = dto.customerId
      ? await this.prisma.customer.findFirst({
          where: { id: dto.customerId, businessId, deletedAt: null },
        })
      : null;
    if (dto.customerId && !customer) throw new NotFoundException('Cliente no encontrado');
    // Comprador tipeado a mano en el panel, con email: queda como cliente del
    // negocio (Ale, 03/10). Antes el pedido guardaba nombre y email solo como
    // texto y esa persona nunca aparecía en Clientes. El checkout público no
    // pasa por acá: al invitado se lo invita a crear su cuenta.
    // Acá solo se BUSCA al que ya tiene ese email; el alta del nuevo espera a
    // que la venta pase todas las validaciones (más abajo, antes de guardar):
    // si falla por stock, producto o cobro, no queda un cliente sin venta.
    const clienteDelEmail = !customer && !opts?.publicCheckout && dto.buyer?.email;
    if (clienteDelEmail) {
      customer = await this.buscarClientePorEmail(businessId, dto.buyer!.email!);
    }

    // Si se pasa una dirección de envío, tiene que ser de ESTE negocio (y del
    // cliente del pedido si hay uno). Sin este chequeo, un id de otra tienda
    // cruzaba el FK y el pedido terminaba mostrando la dirección de un cliente
    // ajeno; un id inexistente reventaba la transacción con un 500.
    //
    // `direccionSnapshot`: lo que se termina guardando en OnlineOrderDetails
    // como texto plano — de la Address guardada (si vino shippingAddressId) o
    // directo del DTO (si vino shippingAddress, el caso de un invitado sin
    // Customer al que colgarle una fila de Address). Nunca las dos a la vez:
    // el controller ya elige una sola forma antes de llamar acá.
    let direccionSnapshot: {
      street: string; floor: string | null; depto: string | null; referencia: string | null;
      provincia: string | null; city: string; zip: string | null;
    } | null = null;
    if (dto.shippingAddressId) {
      const address = await this.prisma.address.findFirst({
        where: {
          id: dto.shippingAddressId,
          customer: { businessId, ...(customer ? { id: customer.id } : {}) },
        },
        select: { street: true, floor: true, depto: true, referencia: true, provincia: true, city: true, zip: true },
      });
      if (!address) throw new NotFoundException('Dirección de envío no encontrada');
      direccionSnapshot = address;
    } else if (dto.shippingAddress) {
      direccionSnapshot = {
        street: dto.shippingAddress.street,
        floor: dto.shippingAddress.floor ?? null,
        depto: dto.shippingAddress.depto ?? null,
        referencia: dto.shippingAddress.referencia ?? null,
        provincia: dto.shippingAddress.provincia ?? null,
        city: dto.shippingAddress.city,
        zip: dto.shippingAddress.zip ?? null,
      };
    }

    // Para un pedido necesito saber a quién va: o un cliente, o los datos
    // del comprador escritos a mano (al menos el nombre), o que el panel diga
    // explícitamente "solo la venta" (`sinComprador`). El checkout público
    // nunca puede vender sin comprador.
    const anonimo = !!dto.sinComprador && !opts?.publicCheckout && !dto.customerId && !dto.buyer;
    const buyerName =
      dto.buyer?.name ??
      (customer ? `${customer.firstName}${customer.lastName ? ' ' + customer.lastName : ''}` : null) ??
      (anonimo ? COMPRADOR_ANONIMO : null);
    const buyerEmail = dto.buyer?.email ?? customer?.email ?? null;
    if (!buyerName) {
      throw new BadRequestException(
        'Indicá un cliente o el nombre del comprador.',
      );
    }
    // Una venta anónima (comprador sin registrar) no necesita email: alcanza
    // con el nombre. Si el pedido es de un cliente YA registrado, en cambio,
    // necesitamos poder contactarlo más adelante -- ahí el email sigue siendo
    // obligatorio (y tiene que venir cargado en la ficha del cliente).
    if (dto.customerId && !buyerEmail && !opts?.porChat) {
      throw new BadRequestException(
        'Ese cliente no tiene email cargado, agregaselo o elegí otro.',
      );
    }

    // Busco los productos elegidos EN este negocio y congelo su precio actual.
    // Nunca confío en precios que vengan de afuera.
    //
    // isActive/product.status: SOLO para el checkout público (opts.publicCheckout) —
    // antes ese camino no impedía comprar una variante desactivada
    // ("combinación no ofrecida") ni un producto en DRAFT. El alta manual
    // desde el panel (mismo create(), dueño/staff con orders.manage) sigue
    // sin esta restricción a propósito: puede tener sentido cargar a mano un
    // pedido de un producto que todavía no se publicó. Mismo set de estados
    // que ya usa el storefront para decidir qué muestra (PUBLISHED +
    // OUT_OF_STOCK, ver StorefrontService) — no se restringe más de lo que ya
    // es visible/comprable de cara al público.
    const variantIds = [...new Set(dto.items.map((it) => it.variantId))];
    const variants = await this.prisma.productVariant.findMany({
      where: {
        id: { in: variantIds },
        deletedAt: null,
        ...(opts?.publicCheckout ? { isActive: true } : {}),
        product: {
          businessId,
          deletedAt: null,
          ...(opts?.publicCheckout ? { status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } } : {}),
        },
      },
      include: {
        product: { select: { name: true, byOrder: true } },
        optionValues: { include: { optionValue: true } },
      },
    });
    const porId = new Map(variants.map((v) => [v.id, v]));
    for (const it of dto.items) {
      if (!porId.has(it.variantId)) {
        throw new NotFoundException('Alguno de los productos elegidos no existe en tu negocio.');
      }
    }

    // Un producto "por pedido" no se vende por el checkout de la tienda: solo se consulta por WhatsApp. Un pedido que arma
    // el dueño a mano sí puede llevarlo (lo carga él, sabe lo que hace), pero sin controlar ni descontar stock.
    const porPedido = variants.filter((v) => v.product.byOrder);
    if (opts?.publicCheckout && porPedido.length > 0) {
      throw new UnprocessableEntityException(
        `"${porPedido[0].product.name}" se hace por pedido: no se compra desde la tienda, consultalo por WhatsApp.`,
      );
    }
    const idsPorPedido = new Set(porPedido.map((v) => v.id));

    // Validación de stock (tarjeta "Crear pedido manual"): si el producto tiene
    // stock cargado en la sucursal, no se puede pedir más de lo que hay. Si NO
    // tiene stock cargado, se interpreta como "no controla stock" y pasa.
    // (El flag explícito "vender sin stock" necesita un campo en la base que
    // hoy no existe — anotado en PENDIENTES.md para decidir en equipo.)
    const stockRows = await this.prisma.variantStock.findMany({
      where: { variantId: { in: variantIds }, branchId: branch.id },
    });
    const stockDe = new Map(stockRows.map((r) => [r.variantId, r.quantity]));
    // OJO: sumo las cantidades POR PRODUCTO antes de comparar — si el mismo
    // producto viene repetido en dos renglones, cuenta el total (si no, se
    // podía esquivar el control pidiendo de a pedacitos).
    const pedidoPorVariante = new Map<string, number>();
    for (const it of dto.items) {
      pedidoPorVariante.set(it.variantId, (pedidoPorVariante.get(it.variantId) ?? 0) + it.quantity);
    }
    const faltantes: string[] = [];
    for (const [variantId, cantidad] of pedidoPorVariante) {
      if (idsPorPedido.has(variantId)) continue; // no lleva stock
      const disponible = stockDe.get(variantId);
      if (disponible !== undefined && disponible < cantidad) {
        const v = porId.get(variantId)!;
        faltantes.push(`${v.product.name}: hay ${disponible}, pediste ${cantidad}`);
      }
    }
    if (faltantes.length) {
      throw new UnprocessableEntityException(`No hay stock suficiente. ${faltantes.join(' · ')}.`);
    }

    const renglones = dto.items.map((it) => {
      const v = porId.get(it.variantId)!;
      return {
        variantId: v.id,
        productName: v.product.name,
        variantLabel:
          v.optionValues.length > 0
            ? v.optionValues.map((ov) => ov.optionValue.value).join(' / ')
            : null,
        quantity: it.quantity,
        unitPrice: v.price,
        notes: it.notes ?? null,
      };
    });

    const subtotal = renglones.reduce((acc, r) => acc + Number(r.unitPrice) * r.quantity, 0);
    const shippingCost = dto.shippingCost ?? null;

    // Cupón + descuentos automáticos (RBT-616 + RBT-613): se resuelven
    // server-side contra la base (nunca se confía en un monto mandado por el
    // cliente, mismo criterio que con los precios de variante de arriba) y el
    // canje se registra automáticamente acá, al crear el pedido — no al
    // confirmarlo. A diferencia de antes, esto corre SIEMPRE (no solo si hay
    // `discountCode`): los descuentos automáticos aplican haya o no un cupón.
    const { discountTotal, redenciones } = await this.discounts.resolverDescuentosParaOrden(
      businessId,
      dto.items.map((it) => ({ variantId: it.variantId, quantity: it.quantity })),
      { code: dto.discountCode, customerId: customer?.id },
    );

    // Descuento por método de pago (ej: efectivo) — se calcula sobre el
    // subtotal, igual que un cupón porcentual, pero sin pasar por el modelo
    // de Discount (no consume cupo ni queda "canjeado").
    const manualDiscountTotal = dto.manualDiscountPercent
      ? Math.round(subtotal * dto.manualDiscountPercent) / 100
      : 0;

    const total = Math.max(0, subtotal + (shippingCost ?? 0) - discountTotal - manualDiscountTotal);

    // Notas de crédito (RBT-XXX): NO son un descuento — el valor real de la
    // venta (subtotal/discountTotal/total) no se toca, es una FORMA DE PAGO
    // más, igual que Mercado Pago o transferencia (se registra como Payment
    // con method CREDIT_NOTE). Se validan acá, ANTES de la transacción, para
    // poder calcular cuánto queda por pagar y exigir un método de pago si no
    // alcanza; el canje real (marcar APPLIED) pasa DENTRO de la transacción
    // más abajo, con el mismo patrón "updateMany condicionado + contar" que
    // ya usa applyCreditNote() — así dos pedidos no pueden gastar la misma
    // nota a la vez.
    let notasAplicables: { id: string; amount: Prisma.Decimal }[] = [];
    if (dto.creditNoteIds?.length) {
      if (!customer) {
        throw new UnprocessableEntityException('Las notas de crédito requieren una cuenta de cliente.');
      }
      notasAplicables = await this.prisma.creditNote.findMany({
        where: {
          id: { in: dto.creditNoteIds },
          businessId,
          customerId: customer.id,
          status: 'ISSUED',
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { id: true, amount: true },
      });
      if (notasAplicables.length !== dto.creditNoteIds.length) {
        throw new UnprocessableEntityException(
          'Alguna de tus notas de crédito ya no está disponible (vencida o ya usada), recargá la página.',
        );
      }
    }
    const montoNotas = notasAplicables.reduce((acc, n) => acc + Number(n.amount), 0);
    // "Se pierde el sobrante": se cubre hasta el total del pedido con lo
    // seleccionado, nunca más — el resto de esas notas queda gastado igual
    // (decisión de producto: son como una gift card sin vuelto).
    const montoCubiertoConNotas = Math.round(Math.min(montoNotas, total) * 100) / 100;
    const totalAPagar = Math.round((total - montoCubiertoConNotas) * 100) / 100;
    // Cobro combinado: los renglones tienen que sumar exactamente lo que había
    // que pagar — ni un peso de más ni de menos; si no, la caja no cierra.
    if (cobrosPresencial) {
      const suma = Math.round(cobrosPresencial.reduce((acc, p) => acc + p.amount, 0) * 100) / 100;
      if (suma !== totalAPagar) {
        throw new BadRequestException(
          `Los montos del cobro suman $${suma.toLocaleString('es-AR')} y la venta es de $${totalAPagar.toLocaleString('es-AR')}. Tienen que coincidir.`,
        );
      }
    }
    // Si después de aplicar las notas todavía queda algo por pagar, hace
    // falta un método de pago de verdad para eso — solo lo exige el
    // checkout público (el alta manual del panel no manda esta bandera).
    if (opts?.publicCheckout && totalAPagar > 0 && !opts?.paymentMethodChosen) {
      throw new UnprocessableEntityException(
        `Con las notas de crédito aplicadas todavía quedan $${totalAPagar} por pagar, elegí un método de pago para el resto.`,
      );
    }
    // Mismo criterio que cancelByCustomer(): sin columna dedicada para esto
    // (documentado en Jira, RBT-619), el detalle queda legible en notas.
    const notasConCredito = montoCubiertoConNotas > 0
      ? [
          dto.notes,
          `Notas de crédito aplicadas: $${montoCubiertoConNotas} de $${montoNotas} seleccionados.` +
            (totalAPagar > 0 ? ` Resta pagar: $${totalAPagar}.` : ' Pedido pagado por completo.'),
        ].filter(Boolean).join('\n')
      : (dto.notes ?? null);

    // RBT-691 — snapshot de la alícuota de IVA vigente en este negocio al
    // momento de crear el pedido, para que el comprobante no cambie
    // retroactivamente si el negocio ajusta su IVA después (mismo criterio
    // "congelado" que unitPrice/productName en OrderItem, más abajo).
    const businessConfigIva = await this.prisma.businessConfig.findUnique({
      where: { businessId },
      select: { ivaRate: true, ivaDisabled: true },
    });

    // Ya pasó todo lo que puede rechazar la venta: ahora sí, el comprador
    // tipeado con un email que el negocio no tenía pasa a ser cliente.
    if (clienteDelEmail && !customer) {
      customer = await this.altaClienteDelComprador(businessId, dto.buyer!);
    }

    // Todo junto o nada: el pedido, sus renglones, los datos de envío y la
    // primera marca del historial se guardan en una sola transacción.
    // El número correlativo se calcula adentro; si justo dos pedidos se crean
    // al mismo tiempo y chocan, se reintenta con el número siguiente.
    for (let intento = 0; intento < 3; intento++) {
      try {
        const creado = await this.prisma.$transaction(async (tx) => {
          const ultimo = await tx.order.findFirst({
            where: { businessId },
            orderBy: { orderNumber: 'desc' },
            select: { orderNumber: true },
          });
          const order = await tx.order.create({
            data: {
              businessId,
              branchId: branch.id,
              customerId: customer?.id ?? null,
              orderNumber: (ultimo?.orderNumber ?? 0) + 1,
              // El canal es el tipo de flujo: ONLINE tiene ciclo de estados
              // (nace pendiente); POS es la venta presencial del panel, que
              // ya se cobró y entregó (nace completada y no se toca más). El
              // origen dice quién lo cargó: el panel → MANUAL, el checkout
              // del storefront → STOREFRONT.
              channel: esPresencial ? 'POS' : 'ONLINE',
              origin: opts?.publicCheckout ? 'STOREFRONT' : 'MANUAL',
              status: esPresencial ? 'COMPLETED' : 'PENDING',
              subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
              // Guarda el descuento total (cupón + método de pago) — el
              // registro de canje del cupón de abajo usa el monto del cupón
              // solo, así que no se pierde esa distinción para reportes.
              discountTotal: new Prisma.Decimal((discountTotal + manualDiscountTotal).toFixed(2)),
              total: new Prisma.Decimal(total.toFixed(2)),
              // null si nunca se configuró IVA O si el dueño lo deshabilitó
              // a propósito (ver BusinessConfig.ivaDisabled) — en los dos
              // casos, el comprobante no debe mostrar la línea.
              ivaRatePercent: businessConfigIva && !businessConfigIva.ivaDisabled ? businessConfigIva.ivaRate : null,
              notes: notasConCredito,
            },
          });
          await tx.orderItem.createMany({
            data: renglones.map((r) => ({ ...r, orderId: order.id })),
          });
          await tx.onlineOrderDetails.create({
            data: {
              orderId: order.id,
              shippingMethod: dto.shippingMethod ?? null,
              shippingAddressId: dto.shippingAddressId ?? null,
              shippingStreet: direccionSnapshot?.street ?? null,
              shippingFloor: direccionSnapshot?.floor ?? null,
              shippingDepto: direccionSnapshot?.depto ?? null,
              shippingReferencia: direccionSnapshot?.referencia ?? null,
              shippingProvincia: direccionSnapshot?.provincia ?? null,
              shippingCity: direccionSnapshot?.city ?? null,
              shippingZip: direccionSnapshot?.zip ?? null,
              buyerName,
              buyerEmail,
              buyerPhone: opts?.omitirTelefonoCliente ? null : (dto.buyer?.phone?.trim() || customer?.phone || null),
              carrier: dto.carrier ?? null,
              carrierDeliveryMode: dto.carrierDeliveryMode ?? null,
              shippingCost: shippingCost != null ? new Prisma.Decimal(shippingCost.toFixed(2)) : null,
            },
          });
          await tx.orderStatusHistory.create({ data: { orderId: order.id, status: esPresencial ? 'COMPLETED' : 'PENDING' } });

          // Venta presencial (POS) o reserva para retiro en local sin pago
          // externo pendiente: el stock se descuenta acá mismo (con su
          // movimiento en inventario) para que no quede disponible en el catálogo.
          if (esPresencial || reservaStockAlCrear) {
            const renglonesConStock = renglones.filter((r) => !idsPorPedido.has(r.variantId));
            if (renglonesConStock.length > 0) {
              await this.descontarStockEnTx(
                tx,
                businessId,
                opts?.memberId ?? null,
                { id: order.id, orderNumber: order.orderNumber, branchId: order.branchId },
                renglonesConStock.map((r) => ({ variantId: r.variantId, productName: r.productName, quantity: r.quantity })),
                reservaStockAlCrear ? 'Reserva retiro' : 'Venta',
              );
            }
          }

          // Canje de las notas de crédito: se aplica ENTERA cada una elegida
          // (nunca un monto parcial — el modelo no guarda saldo remanente),
          // condicionado a que sigan ISSUED en este mismo instante — así dos
          // pedidos concurrentes no pueden gastar la misma nota dos veces
          // (mismo patrón que applyCreditNote()). Si alguna ya se gastó entre
          // la validación de arriba y acá, se corta TODA la transacción: el
          // pedido no se crea a medias con menos crédito del que el cliente
          // esperaba.
          if (notasAplicables.length) {
            const canjeadas = await tx.creditNote.updateMany({
              where: { id: { in: notasAplicables.map((n) => n.id) }, businessId, status: 'ISSUED' },
              data: { status: 'APPLIED', redeemedInOrderId: order.id },
            });
            if (canjeadas.count !== notasAplicables.length) {
              throw new UnprocessableEntityException(
                'Alguna de tus notas de crédito se usó en otro pedido justo ahora, recargá la página e intentá de nuevo.',
              );
            }
            // El monto ya estaba "pagado" de antes (por eso nace APROBADO,
            // no pendiente) — mismo criterio que un Payment de Mercado Pago,
            // pero sin ningún dato de pasarela.
            await tx.payment.create({
              data: {
                businessId,
                orderId: order.id,
                method: 'CREDIT_NOTE',
                status: 'APPROVED',
                amount: new Prisma.Decimal(montoCubiertoConNotas.toFixed(2)),
                currency: 'ARS',
                channel: 'ONLINE',
                paidAt: new Date(),
              },
            });
          }

          // Medio de pago OFFLINE elegido por el cliente (efectivo,
          // transferencia coordinada por WhatsApp, débito/crédito con posnet
          // al retirar) — nace PENDING: el dinero todavía no cambió de mano,
          // recién se confirma cuando el negocio marca el pedido como
          // CONFIRMED (ver updateStatus()). Nunca acá para MERCADOPAGO: ese
          // ya tiene su propio Payment PENDING creado por
          // MercadopagoService.createOrderPreference(), y su propia
          // confirmación por webhook — duplicarlo acá dejaría dos filas para
          // el mismo cobro. Antes de este cambio, CASH/TRANSFER/DEBIT_CARD/
          // CREDIT_CARD nunca dejaban ningún registro de Payment (ver
          // RBT-619) — el pedido quedaba "Sin pago registrado" para siempre,
          // aunque se hubiera cobrado de verdad.
          //
          // Venta presencial (POS): la plata ya está en la caja, así que el
          // Payment nace APROBADO con la fecha de ahora — no hay "confirmar"
          // después.
          if (cobrosPresencial && totalAPagar > 0) {
            // Combinado: un Payment aprobado por cada medio con su monto.
            for (const p of cobrosPresencial) {
              await tx.payment.create({
                data: {
                  businessId,
                  orderId: order.id,
                  method: p.method as 'CASH' | 'TRANSFER' | 'DEBIT_CARD' | 'CREDIT_CARD',
                  status: 'APPROVED',
                  amount: new Prisma.Decimal(p.amount.toFixed(2)),
                  currency: 'ARS',
                  reference: p.reference ?? null,
                  channel: 'POS',
                  paidAt: new Date(),
                  verifiedBy: opts?.memberId ?? null,
                  verifiedAt: new Date(),
                },
              });
            }
          } else if (dto.paymentMethod && totalAPagar > 0) {
            await tx.payment.create({
              data: {
                businessId,
                orderId: order.id,
                method: dto.paymentMethod as 'CASH' | 'TRANSFER' | 'DEBIT_CARD' | 'CREDIT_CARD',
                status: esPresencial ? 'APPROVED' : 'PENDING',
                amount: new Prisma.Decimal(totalAPagar.toFixed(2)),
                currency: 'ARS',
                channel: esPresencial ? 'POS' : 'ONLINE',
                ...(esPresencial ? { paidAt: new Date(), verifiedBy: opts?.memberId ?? null, verifiedAt: new Date() } : {}),
              },
            });
          }

          // Canje de descuentos (RBT-616 + RBT-613): un registro por CADA
          // descuento distinto que contribuyó (puede haber más de uno — ej. un
          // automático en un renglón y otro automático de ticket, o un cupón +
          // un automático en renglones distintos), no uno solo por orden como
          // antes.
          await this.canjearDescuentos(tx, {
            businessId,
            orderId: order.id,
            customerId: customer?.id ?? null,
            channel: esPresencial ? 'POS' : 'STOREFRONT',
          }, redenciones);

          return order;
        });
        // `items` acá: qué producto/variante compró, no solo el total — el
        // aviso de "nuevo pedido" (panel + email al dueño) mostraba nombre y
        // monto nomás, sin decir QUÉ se vendió ni linkear al pedido
        // (reportado con captura: había que entrar al panel a ciegas a
        // buscarlo). Mismo formato "Nombre · Variante" que ya arma el
        // detalle de abajo para los mails al comprador.
        if (!opts?.pagoPendiente) {
          this.emitirPedidoNuevo(businessId, {
            orderId: creado.id,
            orderNumber: creado.orderNumber,
            customerName: buyerName,
            total,
            items: renglones.map((r) => ({
              name: `${r.productName}${r.variantLabel ? ` · ${r.variantLabel}` : ''}`,
              quantity: r.quantity,
              price: Number(r.unitPrice),
            })),
          });
          await this.emitirPrimeraVentaSiCorresponde(businessId, creado.id);
        }
        if (esPresencial || reservaStockAlCrear) {
          const idsConStock = renglones.filter((r) => !idsPorPedido.has(r.variantId)).map((r) => r.variantId);
          if (idsConStock.length > 0) {
            await this.avisarStockCritico(businessId, creado.branchId, idsConStock);
          }
        }

        // Aviso al comprador: la venta presencial (alta desde el panel, con
        // `notifyCustomer`) le manda el comprobante de la compra (el mismo
        // mail de "pedido confirmado", con el detalle y los precios); un
        // pedido online — sea cargado desde el panel con `notifyCustomer`, o
        // un checkout real del storefront — le avisa que quedó recibido y
        // que le vamos a ir contando cómo avanza. Antes esto último SOLO
        // corría para el alta desde el panel (`!opts?.publicCheckout`): un
        // checkout real del storefront (el caso de casi todos los pedidos)
        // nunca mandaba nada al comprador al crearse — recién se enteraba
        // cuando el negocio lo confirmaba, si es que lo confirmaba pronto
        // (reportado: "falta un correo al comprador... diciendo que fue
        // recibido y el detalle de lo que reservó"). Nunca rompe el alta: si
        // el mail falla queda en el log y el pedido ya está creado.
        if ((opts?.publicCheckout || dto.notifyCustomer) && buyerEmail && !opts?.pagoPendiente) {
          try {
            const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true } });
            // "Ver mi pedido" SOLO si el comprador tiene cuenta (customer.id):
            // esa página (/pedido/[id]) exige sesión de cliente (RequireAuth) —
            // sin cuenta no hay con qué loguearse, así que el link sería un
            // callejón sin salida. Un invitado se queda con el detalle que ya
            // va adentro del mail (reportado: "cuidado con eso, para invitados
            // no se puede poner un botón de ver mi pedido").
            const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
            const orderUrl = customer?.id && negocio?.subdomain
              ? `${frontend}/tienda/${negocio.subdomain}/pedido/${creado.id}`
              : undefined;
            const datos = {
              storeName: negocio?.name ?? 'la tienda',
              orderNumber: creado.orderNumber,
              total: fmtPesos(total),
              items: renglones.map((r) => ({
                name: `${r.productName}${r.variantLabel ? ` · ${r.variantLabel}` : ''}`,
                quantity: r.quantity,
                price: fmtPesos(Number(r.unitPrice)),
              })),
              ...(await desgloseDePedido(this.prisma, businessId, creado.id)),
              orderUrl,
            };
            const meta = { businessId, customerId: customer?.id };
            if (esPresencial) await this.mail.sendOrderConfirmation(buyerEmail, datos, meta);
            else await this.mail.sendOrderReceived(buyerEmail, datos, meta);
          } catch (e) {
            this.logger.warn(`No se pudo mandar el aviso del pedido #${creado.orderNumber} al comprador: ${e}`);
          }
        }

        // Invitación a crear cuenta — SOLO para un checkout real del
        // storefront sin cuenta (invitado de verdad, no una venta cargada
        // desde el panel). Gate propio con la matriz de notificaciones
        // (invitacion_cuenta_invitado): a diferencia del resto de los
        // eventos de esa matriz, el destinatario acá es el CLIENTE, no el
        // equipo del negocio, así que esto NO pasa por dispatch()/
        // sendEmailToMembers — se lee la config directo con Prisma para no
        // sumar una dependencia de NotificationsModule en OrdersModule
        // (mismo criterio que notifications.service.ts evita depender de
        // ReportsModule: menos import circular, no más).
        if (opts?.publicCheckout && !customer?.id && buyerEmail && !opts?.pagoPendiente) {
          await this.invitarInvitadoACrearCuenta(businessId, creado.orderNumber, buyerEmail);
        }
        return this.findOne(businessId, creado.id);
      } catch (e) {
        // P2002 = se repitió el número de pedido (dos altas al mismo tiempo).
        const esChoque =
          e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!esChoque || intento === 2) throw e;
      }
    }
    throw new UnprocessableEntityException('No se pudo generar el número de pedido.');
  }

  // Aviso al equipo de que entró un pedido (campanita y/o mail según la config
  // de notificaciones y el rol de cada miembro, ver NotificationsService).
  // `items` lleva qué producto/variante se compró y a qué precio por unidad: el
  // aviso mostraba nombre y monto nomás, sin decir QUÉ se vendió. Mismo formato
  // "Nombre · Variante" que los mails al comprador.
  private emitirPedidoNuevo(
    businessId: string,
    p: { orderId: string; orderNumber: number; customerName: string; total: number; items: { name: string; quantity: number; price: number }[] },
  ) {
    this.eventEmitter.emit('notification.nuevo_pedido', { businessId, ...p });
  }

  // Milestone "primera venta" (configurable, ver notifications.service.ts): no
  // hay ningún OTRO pedido del negocio — mostrador u online, da igual el canal,
  // cuenta la primera venta real sea cual sea.
  private async emitirPrimeraVentaSiCorresponde(businessId: string, orderId: string) {
    const huboOtroPedido = await this.prisma.order.findFirst({
      where: { businessId, id: { not: orderId }, deletedAt: null },
      select: { id: true },
    });
    if (!huboOtroPedido) {
      this.eventEmitter.emit('notification.primera_venta', { businessId, orderId });
    }
  }

  // Invitación a crear cuenta — SOLO para un checkout real del storefront sin
  // cuenta (invitado de verdad, no una venta cargada desde el panel). Gate propio
  // con la matriz de notificaciones (invitacion_cuenta_invitado): a diferencia del
  // resto de los eventos de esa matriz, el destinatario acá es el CLIENTE, no el
  // equipo del negocio, así que esto NO pasa por dispatch()/sendEmailToMembers —
  // se lee la config directo con Prisma para no sumar una dependencia de
  // NotificationsModule en OrdersModule (mismo criterio que notifications.service.ts
  // evita depender de ReportsModule: menos import circular, no más). Nunca rompe
  // el alta ni la confirmación: si el mail falla queda en el log.
  // El cliente que ya tiene ese email en el negocio (misma regla anti-duplicados
  // que el alta de Clientes: sin distinguir mayúsculas, ignorando los borrados).
  private buscarClientePorEmail(businessId: string, email: string) {
    return this.prisma.customer.findFirst({
      where: { businessId, deletedAt: null, email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } },
    });
  }

  // Alta del cliente para un comprador cargado a mano con un email nuevo.
  // Nunca frena la venta: si el alta choca y no hay a quién vincular (un
  // cliente borrado conserva su email), el pedido sale sin cliente, como antes.
  private async altaClienteDelComprador(
    businessId: string,
    buyer: { name: string; email?: string; phone?: string },
  ) {
    const email = buyer.email?.trim().toLowerCase();
    if (!email || !buyer.name.trim()) return null;
    const buscar = () => this.buscarClientePorEmail(businessId, email);

    const [firstName, ...resto] = buyer.name.trim().split(/\s+/);
    const lastName = resto.join(' ') || null;
    try {
      const nuevo = await this.prisma.customer.create({
        data: {
          businessId,
          firstName,
          lastName,
          email,
          phone: buyer.phone?.trim() || null,
        },
      });
      this.eventEmitter.emit('notification.cliente_nuevo', {
        businessId,
        customerName: `${firstName}${lastName ? ' ' + lastName : ''}`,
        customerId: nuevo.id,
      });
      return nuevo;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return buscar();
      throw e;
    }
  }

  private async invitarInvitadoACrearCuenta(businessId: string, orderNumber: number, buyerEmail: string) {
    try {
      const config = await this.prisma.notificationConfig.findUnique({ where: { businessId }, select: { matrix: true } });
      const habilitado = (config?.matrix as Record<string, { email?: boolean }> | undefined)?.invitacion_cuenta_invitado?.email;
      if (!habilitado) return;
      const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true } });
      if (!negocio?.subdomain) return;
      const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
      const registerUrl = `${frontend}/tienda/${negocio.subdomain}/registro?email=${encodeURIComponent(buyerEmail)}`;
      await this.mail.sendGuestAccountInvite(
        buyerEmail,
        { storeName: negocio.name, orderNumber, registerUrl },
        { businessId },
      );
    } catch (e) {
      this.logger.warn(`No se pudo mandar la invitación a crear cuenta del pedido #${orderNumber}: ${e}`);
    }
  }

  // Los avisos de "pedido nuevo" de un pedido que se pagó afuera (Mercado Pago):
  // en create() se dejaron pendientes (opts.pagoPendiente) y salen recién cuando
  // el pago se aprueba y el pedido queda confirmado. Al comprador no hace falta
  // mandarle un "recibimos tu pedido" aparte: al confirmarse le llega el de
  // "Pedido confirmado", con el detalle y los precios (ver updateStatus).
  // Nunca rompe a quien lo llama (el webhook): cualquier error queda en el log.
  async avisarPedidoPagado(businessId: string, orderId: string): Promise<void> {
    try {
      const order = await this.prisma.order.findFirst({
        where: { id: orderId, businessId, deletedAt: null },
        select: {
          id: true, orderNumber: true, total: true, customerId: true,
          customer: { select: { firstName: true, lastName: true, email: true } },
          onlineOrderDetails: { select: { buyerName: true, buyerEmail: true } },
          items: { select: { productName: true, variantLabel: true, quantity: true, unitPrice: true, editedPrice: true } },
        },
      });
      if (!order) return;
      this.emitirPedidoNuevo(businessId, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.onlineOrderDetails?.buyerName ?? ([order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ') || 'Un cliente'),
        total: Number(order.total),
        items: order.items.map((it) => ({
          name: `${it.productName}${it.variantLabel ? ` · ${it.variantLabel}` : ''}`,
          quantity: it.quantity,
          price: Number(it.editedPrice ?? it.unitPrice),
        })),
      });
      await this.emitirPrimeraVentaSiCorresponde(businessId, order.id);
      const email = order.onlineOrderDetails?.buyerEmail ?? order.customer?.email ?? null;
      if (!order.customerId && email) await this.invitarInvitadoACrearCuenta(businessId, order.orderNumber, email);
    } catch (e) {
      this.logger.warn(`No se pudieron mandar los avisos del pedido ${orderId} tras el pago: ${e}`);
    }
  }

  // ── Cambio de estado ──────────────────────────────────────────────────────
  // Valida que el salto sea uno permitido para el canal del pedido, lo aplica
  // y deja la marca en el historial. Los estados que le importan al comprador
  // (confirmado, enviado, entregado y cancelado) le llegan por email; los
  // pasos internos del negocio (en preparación) no lo molestan. Con tu mail
  // sin configurar los ves como [MAIL STUB] en la consola del backend.
  //
  // `memberId` es `null` cuando la confirma un webhook (Mercado Pago) en vez
  // de una persona desde el panel — `created_by` en el stock_movement queda
  // sin dueño humano, que es exactamente lo que pasó (columna ya nullable).
  // Canje de los descuentos y cupones de un pedido, dentro de su transacción.
  //
  // El uso se consume condicionado al tope, en la misma sentencia: la
  // validación del cupón corre ANTES de la transacción del pedido, y dos
  // pedidos simultáneos con el último uso la pasaban los dos (un cupón de un
  // solo uso terminaba canjeado dos veces). El UPDATE además bloquea la fila
  // hasta el commit: el segundo pedido espera, ve el tope ya alcanzado y se
  // revierte entero. El tope por cliente se cuenta con la fila ya bloqueada,
  // así un pedido simultáneo del mismo cliente ve la redención del primero
  // (auditoría interna 10/09, ítem api.coupons).
  private async canjearDescuentos(
    tx: Prisma.TransactionClient,
    pedido: { businessId: string; orderId: string; customerId: string | null; channel: 'POS' | 'STOREFRONT' },
    redenciones: { discountId: string; amount: number }[],
  ): Promise<void> {
    for (const r of redenciones) {
      const consumido = await tx.$executeRaw`
        UPDATE discounts SET uses_consumed = uses_consumed + 1
         WHERE id = ${r.discountId} AND business_id = ${pedido.businessId}
           AND (max_uses_total IS NULL OR uses_consumed < max_uses_total)`;
      if (consumido === 0) {
        throw new UnprocessableEntityException(
          'Un cupón o descuento de tu compra se agotó justo ahora. Revisá el carrito: el total puede cambiar.',
        );
      }
      if (pedido.customerId) {
        const tope = await tx.discount.findUnique({ where: { id: r.discountId }, select: { maxUsesPerCustomer: true } });
        if (tope?.maxUsesPerCustomer != null) {
          const usados = await tx.discountRedemption.count({ where: { discountId: r.discountId, customerId: pedido.customerId } });
          if (usados >= tope.maxUsesPerCustomer) {
            throw new UnprocessableEntityException('Ya usaste este cupón el máximo de veces permitido.');
          }
        }
      }
      await tx.discountRedemption.create({
        data: {
          businessId: pedido.businessId,
          orderId: pedido.orderId,
          discountId: r.discountId,
          customerId: pedido.customerId,
          channel: pedido.channel,
          amount: new Prisma.Decimal(r.amount.toFixed(2)),
        },
      });
    }
  }

  /**
   * Oculta un pedido del listado (soft-delete: `deletedAt`). Es una acción "de pantalla": el pedido sigue en la base (y en el
   * registro de auditoría), pero deja de verse en la lista, el detalle y los reportes. No toca el stock, los cobros ni los
   * avisos ya enviados.
   */
  async eliminar(businessId: string, memberId: string | null, id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, businessId, deletedAt: null }, select: { id: true, orderNumber: true, status: true } });
    if (!order) throw new NotFoundException('Pedido no encontrado');
    await this.prisma.order.updateMany({ where: { id, businessId, deletedAt: null }, data: { deletedAt: new Date() } });
    await this.audit?.registrar({
      businessId,
      memberId: memberId ?? undefined,
      entityType: 'order',
      entityId: id,
      action: 'DELETE',
      changes: [
        { field: 'numero', before: order.orderNumber, after: null },
        { field: 'estado', before: order.status, after: null },
      ],
    });
    return { ok: true };
  }

  async updateStatus(
    businessId: string,
    memberId: string | null,
    id: string,
    nuevo: OrderStatus,
    opts?: { porSolicitudDeCancelacion?: boolean },
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      include: {
        business: { select: { name: true, subdomain: true } },
        customer: { select: { email: true } },
        onlineOrderDetails: { select: { buyerEmail: true, carrier: true, tracking: true, shippingMethod: true } },
        items: { select: { variantId: true, productName: true, variantLabel: true, quantity: true, unitPrice: true, editedPrice: true, isConcept: true, variant: { select: { productId: true } } } },
      },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');

    const retiro = order.channel === 'ONLINE' && order.onlineOrderDetails?.shippingMethod === 'PICKUP';
    const reglas = retiro ? TRANSICIONES_RETIRO : TRANSICIONES[order.channel];
    const permitidos: OrderStatus[] = [...(reglas[order.status] ?? [])];
    // El cliente puede PEDIR cancelar con el pedido en preparación (ver
    // CancellationsService): si el negocio acepta la solicitud, la
    // cancelación vale también desde ahí. El panel sigue sin ofrecerla como
    // acción directa (TRANSICIONES). Antes aceptar esa solicitud dejaba la
    // solicitud APROBADA y el pedido en preparación, sin reembolso
    // (auditoría interna 10/09, ítem `api.cancellations`).
    if (opts?.porSolicitudDeCancelacion && order.channel === 'ONLINE' && order.status === 'PREPARING') {
      permitidos.push('CANCELLED');
    }
    if (!permitidos.includes(nuevo)) {
      const de = nombreEstado(order.status, retiro);
      const a = nombreEstado(nuevo, retiro);
      // Caso típico de pantalla desactualizada: alguien ya lo cambió desde
      // otra pestaña (o otra persona) y este click llegó tarde. No es culpa
      // del usuario — se le explica qué pasó, sin enums en inglés.
      if (order.status === nuevo) {
        throw new UnprocessableEntityException(
          `Este pedido ya está en "${de}", parece que se actualizó desde otra pantalla. Actualizá la página para ver el estado al día.`,
        );
      }
      const ayuda =
        order.channel === 'POS'
          ? 'Una venta de caja no cambia de estado: si hubo un problema se resuelve por devoluciones.'
          : permitidos.length
            ? `Desde "${de}" solo se puede pasar a: ${permitidos.map((s) => nombreEstado(s, retiro)).join(', ')}.`
            : `"${de}" es un estado final: un pedido ${retiro ? 'retirado' : 'entregado'} o cancelado no se cambia, cualquier problema se resuelve por Postventa. Puede que alguien lo haya actualizado desde otra pantalla.`;
      throw new UnprocessableEntityException(`No se puede pasar de "${de}" a "${a}". ${ayuda}`);
    }

    // Confirmar = comprometerse a entregar: acá se descuenta el stock de verdad
    // (una salida por cada renglón que sea un producto, con su movimiento en el
    // historial de inventario). Si el pedido se cancela DESPUÉS de confirmado,
    // el stock vuelve solo (entrada por cancelación). Todo junto o nada.
    //
    // Con los salteos, el descuento pasa UNA sola vez: cuando el pedido cruza
    // de "pendiente" a cualquier estado comprometido. Pendiente → enviado (o
    // → entregado) descuenta acá igual que pendiente → confirmado; un salto
    // que arranca DESPUÉS de pendiente ya lo descontó en su momento.
    // Los productos "por pedido" no llevan stock: ni se descuenta al confirmar ni se repone al cancelar.
    const idsPorPedido = new Set(
      (await this.prisma.productVariant.findMany({
        where: { id: { in: order.items.map((it) => it.variantId) }, product: { byOrder: true } },
        select: { id: true },
      })).map((v) => v.id),
    );
    const renglonesConStock = order.items.filter((it) => !it.isConcept && !idsPorPedido.has(it.variantId));
    const cruzaAComprometido = order.status === 'PENDING' && nuevo !== 'CANCELLED';
    let descuentoAplicado = false;

    await this.prisma.$transaction(async (tx) => {
      // El cambio de estado se escribe CONDICIONADO al estado que se leyó:
      // si dos personas (o un doble click con timeout) disparan la misma
      // transición a la vez, la segunda no encuentra fila para actualizar y
      // corta acá — sin descontar (ni reingresar) el stock dos veces. Es el
      // mismo patrón que ya usan las devoluciones al aprobar/rechazar.
      const escrito = await tx.order.updateMany({
        where: { id: order.id, businessId, status: order.status },
        data: { status: nuevo },
      });
      if (escrito.count === 0) {
        throw new UnprocessableEntityException('El pedido ya cambió de estado, recargá para ver cómo quedó.');
      }
      await tx.orderStatusHistory.create({ data: { orderId: order.id, status: nuevo } });

      // Pedidos de retiro en local con pago offline ya reservan stock al
      // crearse (en PENDING): verificamos en la misma tx si ya hubo SALIDA
      // para evitar descontar dos veces al confirmar o devolver stock si se
      // cancela estando todavía PENDING.
      const yaTieneSalida = typeof tx.stockMovement?.count === 'function'
        ? (await tx.stockMovement.count({ where: { orderId: order.id, businessId, type: 'SALIDA' } })) > 0
        : false;
      const descuentaStock = cruzaAComprometido && !yaTieneSalida;

      // El pedido sale de PENDING hacia un estado comprometido (o directo a
      // CANCELLED): si tiene un Payment offline (CASH/TRANSFER/DEBIT_CARD/
      // CREDIT_CARD) todavía PENDING, se resuelve acá — aprobado si el
      // negocio siguió adelante (recién ahora hay plata de verdad en mano),
      // rechazado si canceló (evita dejar "pagos por confirmar" fantasma de
      // pedidos que nunca se cobraron). MERCADOPAGO nunca se toca en este
      // método: ese Payment solo lo confirma el webhook real — aprobarlo acá
      // sería marcar como pagado algo que Mercado Pago nunca confirmó.
      // Quien confirma el pedido es quien da por cobrado el pago offline:
      // queda como verifiedBy, igual que en una venta de caja (auditoría
      // interna 10/09, ítem `api.payments` — antes quedaba sin nadie).
      if (cruzaAComprometido || nuevo === 'CANCELLED') {
        await tx.payment.updateMany({
          where: { orderId: order.id, businessId, status: 'PENDING', method: { not: 'MERCADOPAGO' } },
          data: nuevo === 'CANCELLED'
            ? { status: 'REJECTED' }
            : { status: 'APPROVED', paidAt: new Date(), verifiedBy: memberId, verifiedAt: new Date() },
        });
      }

      if (descuentaStock) {
        await this.descontarStockEnTx(tx, businessId, memberId, order, renglonesConStock);
        descuentoAplicado = true;
      }

      // Cancelar un pedido que ya había descontado stock (confirmado, en
      // preparación o pendiente que ya había reservado) devuelve las unidades.
      const yaDescontado = order.status === 'CONFIRMED' || order.status === 'PREPARING' || yaTieneSalida;
      if (nuevo === 'CANCELLED' && yaDescontado) {
        const devolver = new Map<string, number>();
        for (const it of renglonesConStock) {
          devolver.set(it.variantId, (devolver.get(it.variantId) ?? 0) + it.quantity);
        }
        for (const [variantId, cantidad] of devolver) {
          await tx.variantStock.upsert({
            where: { variantId_branchId: { variantId, branchId: order.branchId } },
            update: { quantity: { increment: cantidad } },
            create: { variantId, branchId: order.branchId, quantity: cantidad },
          });
          await tx.stockMovement.create({
            data: {
              businessId, branchId: order.branchId, variantId,
              type: 'ENTRADA', quantity: cantidad,
              reason: `Cancelación #${order.orderNumber}`,
              orderId: order.id, createdBy: memberId,
            },
          });
        }
      }
    });

    if (nuevo === 'CANCELLED') {
      this.eventEmitter.emit('notification.pedido_cancelado', {
        businessId,
        orderNumber: order.orderNumber,
        orderId: order.id,
      });
    }

    if (descuentoAplicado) {
      await this.avisarStockCritico(businessId, order.branchId, renglonesConStock.map((it) => it.variantId));
    }

    // ── Avisos al comprador por email ─────────────────────────────────────
    // Un solo lugar para todos: se manda al email de la compra online o, si
    // no hay, al de la ficha del cliente. El aviso nunca puede romper el
    // cambio de estado: si el mail falla, queda anotado en el log y listo.
    const destino = order.onlineOrderDetails?.buyerEmail ?? order.customer?.email ?? null;
    if (destino) {
      const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
      const meta = { businessId, customerId: order.customerId ?? undefined };
      // "Ver mi pedido" solo para compradores CON cuenta — misma razón que en
      // create(): esa página exige sesión de cliente (RequireAuth, que
      // redirige a login y vuelve — RBT-351), un invitado no tiene con qué
      // loguearse ahí. Se calcula una sola vez, se reusa en los 4 mails de
      // abajo (antes ninguno llevaba ningún link interno de Órbita —
      // reportado con captura sobre el aviso de nuevo pedido, que era el
      // síntoma más visible de lo mismo).
      const orderUrl = order.customerId
        ? `${frontend}/tienda/${order.business.subdomain}/pedido/${order.id}`
        : undefined;
      try {
        if (cruzaAComprometido) {
          // Con el detalle completo: es la "factura" informal de la compra.
          // Sale cuando el pedido cruza de pendiente a comprometido, aunque
          // haya sido con un salto (pendiente → enviado también la manda:
          // es el único mail que lleva los precios).
          await this.mail.sendOrderConfirmation(destino, {
            storeName: order.business.name,
            orderNumber: order.orderNumber,
            total: fmtPesos(Number(order.total)),
            items: order.items.map((it) => ({
              name: `${it.productName}${it.variantLabel ? ` · ${it.variantLabel}` : ''}`,
              quantity: it.quantity,
              price: fmtPesos(Number(it.editedPrice ?? it.unitPrice)),
            })),
            ...(await desgloseDePedido(this.prisma, businessId, order.id)),
            orderUrl,
          }, meta);
        }
        if (nuevo === 'SHIPPED') {
          // Sin integración con los correos (no hay API conectada) — el
          // tracking es el que el dueño haya cargado a mano en la tarjeta
          // "Entrega" del panel ANTES de marcar el pedido como enviado (ver
          // updateShippingInfo() más abajo). Si todavía no lo cargó, se
          // manda igual sin el dato — un número de guía inventado sería
          // peor que ninguno.
          await this.mail.sendOrderShipped(destino, {
            storeName: order.business.name,
            orderNumber: order.orderNumber,
            // Crudos, separados: el MailService arma la etiqueta del
            // transportista y el link a su buscador oficial para el template.
            tracking: order.onlineOrderDetails?.tracking ?? undefined,
            carrier: order.onlineOrderDetails?.carrier ?? undefined,
            orderUrl,
          }, meta);
        }
        if (nuevo === 'CANCELLED') {
          await this.mail.sendOrderCancelled(destino, {
            storeName: order.business.name,
            orderNumber: order.orderNumber,
            orderUrl,
          }, meta);
        }
        if (nuevo === 'DELIVERED') {
          await this.mail.sendOrderDelivered(destino, {
            storeName: order.business.name,
            orderNumber: order.orderNumber,
            orderUrl,
            retiro,
          }, meta);
          // El botón "Dejar mi opinión" lleva a la PÁGINA DEL PRODUCTO (donde
          // están las reseñas), no al pedido — pedido de Ale 19/08. Si el
          // renglón no tiene producto (concepto suelto), cae al pedido.
          const itemConProducto = order.items.find((it) => it.variant?.productId);
          await this.mail.sendReviewRequest(destino, {
            storeName: order.business.name,
            productName: itemConProducto?.productName ?? order.items[0]?.productName ?? 'tu compra',
            reviewUrl: itemConProducto
              ? `${frontend}/tienda/${order.business.subdomain}/producto/${itemConProducto.variant!.productId}`
              : `${frontend}/tienda/${order.business.subdomain}/pedido/${order.id}`,
          }, meta);
        }
      } catch (e) {
        this.logger.warn(`No se pudo mandar el aviso de "${nuevo}" del pedido #${order.orderNumber}: ${e}`);
      }
    }

    return this.findOne(businessId, id);
  }

  // Descuenta el stock de los renglones de un pedido DENTRO de una transacción,
  // con su movimiento en el historial de inventario. Lo usan el confirmar de
  // un pedido online (updateStatus) y el alta de una venta presencial
  // (create con channel POS): en los dos casos es el momento en que la
  // mercadería se compromete de verdad.
  //
  // Re-chequea el stock adentro de la transacción (pudo cambiar desde que se
  // armó el pedido) y suma por variante (si está repetida en dos renglones,
  // cuenta el total). El decremento va CONDICIONADO a que siga habiendo stock
  // suficiente (quantity >= cantidad): si otro pedido confirmó en paralelo y
  // dejó la fila corta entre el chequeo y la escritura, el updateMany no
  // afecta ninguna fila y se corta (rollback de toda la transacción). Sin
  // esto, dos confirmaciones simultáneas del mismo producto podían sobrevender.
  private async descontarStockEnTx(
    tx: Prisma.TransactionClient,
    businessId: string,
    memberId: string | null,
    order: { id: string; orderNumber: number; branchId: string },
    renglones: { variantId: string; productName: string; quantity: number }[],
    motivoPrefijo = 'Venta',
  ) {
    const stockRows = await tx.variantStock.findMany({
      where: { variantId: { in: renglones.map((it) => it.variantId) }, branchId: order.branchId },
    });
    const stockDe = new Map(stockRows.map((r) => [r.variantId, r]));
    const porVariante = new Map<string, { nombre: string; cantidad: number }>();
    for (const it of renglones) {
      const prev = porVariante.get(it.variantId);
      porVariante.set(it.variantId, { nombre: it.productName, cantidad: (prev?.cantidad ?? 0) + it.quantity });
    }
    const faltantes: string[] = [];
    for (const [variantId, pedido] of porVariante) {
      const row = stockDe.get(variantId);
      if (row && row.quantity < pedido.cantidad) faltantes.push(`${pedido.nombre}: hay ${row.quantity}, el pedido lleva ${pedido.cantidad}`);
    }
    if (faltantes.length) {
      throw new UnprocessableEntityException(`No se puede avanzar el pedido: falta stock. ${faltantes.join(' · ')}.`);
    }

    for (const [variantId, pedido] of porVariante) {
      const row = stockDe.get(variantId);
      if (row) {
        const dec = await tx.variantStock.updateMany({
          where: { id: row.id, quantity: { gte: pedido.cantidad } },
          data: { quantity: { decrement: pedido.cantidad } },
        });
        if (dec.count === 0) {
          throw new UnprocessableEntityException(
            `No se puede avanzar el pedido: se quedó sin stock de "${pedido.nombre}" mientras lo cambiabas. Recargá.`,
          );
        }
      } else {
        // No controlaba stock en esta sucursal: queda registrada la deuda.
        await tx.variantStock.create({ data: { variantId, branchId: order.branchId, quantity: -pedido.cantidad } });
      }
      await tx.stockMovement.create({
        data: {
          businessId, branchId: order.branchId, variantId,
          type: 'SALIDA', quantity: -pedido.cantidad,
          reason: `${motivoPrefijo} #${order.orderNumber}`,
          orderId: order.id, createdBy: memberId,
        },
      });
    }
  }

  // Después de descontar stock: si alguna variante quedó en o por debajo de
  // su mínimo, avisa (notificación de stock crítico del panel).
  private async avisarStockCritico(businessId: string, branchId: string, variantIds: string[]) {
    const stockRows = await this.prisma.variantStock.findMany({
      where: { variantId: { in: variantIds }, branchId },
      include: { variant: { include: { product: { select: { name: true } }, optionValues: { include: { optionValue: true } } } } },
    });
    for (const row of stockRows) {
      if (row.quantity <= row.stockMin) {
        const variantLabel = row.variant.optionValues.length > 0
          ? row.variant.optionValues.map((ov) => ov.optionValue.value).join(' / ')
          : null;
        this.eventEmitter.emit('notification.stock_critico', {
          businessId,
          productName: row.variant.product.name,
          variantLabel,
          currentStock: row.quantity,
          variantId: row.variantId,
        });
      }
    }
  }

  // Etiqueta legible del transportista — solo se usa para armar el texto del
  // mail de "tu pedido está en camino" (ver updateStatus() arriba). El
  // storefront arma sus propios links de tracking con su propia copia de
  // este mapeo (ver TRACKING_LINKS en Seguimiento.tsx) — no vale la pena
  // compartirlo entre frontend y backend por 4 strings.
  private readonly CARRIER_LABELS: Record<string, string> = {
    CORREO_ARGENTINO: 'Correo Argentino',
    OCA: 'OCA',
    ANDREANI: 'Andreani',
    VIA_CARGO: 'Vía Cargo',
    DELIVERY_APP: 'Delivery local',
    OTRO: 'Transportista',
  };

  private formatTracking(carrier?: string | null, tracking?: string | null): string | null {
    if (!tracking) return null;
    const label = carrier ? this.CARRIER_LABELS[carrier] : null;
    return label ? `${label}: ${tracking}` : tracking;
  }

  // ── Envío: transportista + tracking ─────────────────────────────────────
  // Independiente del cambio de estado a propósito: el dueño puede cargarlo
  // antes de marcar "Enviado" (lo más común — llega la etiqueta, después
  // cambia el estado) o corregirlo después si se equivocó. Solo pedidos
  // ONLINE tienen fila de OnlineOrderDetails — un pedido de mostrador (POS)
  // no tiene a quién mandarle un link de seguimiento.
  async updateShippingInfo(businessId: string, id: string, dto: { carrier?: string; tracking?: string }) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      select: {
        id: true, channel: true, status: true, orderNumber: true, customerId: true,
        business: { select: { name: true, subdomain: true } },
        customer: { select: { email: true } },
        onlineOrderDetails: { select: { orderId: true, buyerEmail: true, carrier: true, tracking: true } },
      },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');
    if (!order.onlineOrderDetails) {
      throw new UnprocessableEntityException('Este pedido no tiene envío asociado (no es un pedido online)');
    }

    await this.prisma.onlineOrderDetails.update({
      where: { orderId: id },
      data: {
        ...(dto.carrier !== undefined ? { carrier: dto.carrier || null } : {}),
        ...(dto.tracking !== undefined ? { tracking: dto.tracking.trim() || null } : {}),
      },
    });

    // Si el pedido YA está enviado y recién ahora se carga (o se corrige) el
    // transportista, el mail de "en camino" que salió con el cambio de estado
    // fue sin código: se reenvía con el dato bueno, así el cliente recibe el
    // link de seguimiento. Pedido de Ale 24/08. Solo si el dato cambió de
    // verdad — guardar dos veces lo mismo no vuelve a molestar al cliente.
    const carrierNuevo = dto.carrier !== undefined ? (dto.carrier || null) : order.onlineOrderDetails.carrier;
    const trackingNuevo = dto.tracking !== undefined ? (dto.tracking.trim() || null) : order.onlineOrderDetails.tracking;
    const cambio =
      carrierNuevo !== order.onlineOrderDetails.carrier || trackingNuevo !== order.onlineOrderDetails.tracking;

    if (order.status === 'SHIPPED' && cambio && trackingNuevo) {
      const destino = order.onlineOrderDetails.buyerEmail ?? order.customer?.email ?? null;
      if (destino) {
        try {
          const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
          await this.mail.sendOrderShipped(destino, {
            storeName: order.business.name,
            orderNumber: order.orderNumber,
            tracking: trackingNuevo,
            carrier: carrierNuevo ?? undefined,
            orderUrl: order.customerId ? `${frontend}/tienda/${order.business.subdomain}/pedido/${order.id}` : undefined,
          }, { businessId });
        } catch (e) {
          // Un mail caído no puede voltear el guardado del envío.
          this.logger.warn(`No se pudo reenviar el aviso de envío del pedido #${order.orderNumber}: ${e}`);
        }
      }
    }

    return this.findOne(businessId, id);
  }

  // ── Comprobante ───────────────────────────────────────────────────────────
  // Devuelve la dirección del comprobante del pedido (la misma página que ve
  // el cliente en la tienda) y, si me pasan un email, se lo manda con el
  // detalle de la compra. En local sin mail configurado sale como [MAIL STUB].
  async receipt(businessId: string, id: string, email?: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      include: {
        business: { select: { name: true, subdomain: true } },
        items: { select: { productName: true, variantLabel: true, quantity: true, unitPrice: true, editedPrice: true } },
      },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');

    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    const url = `${frontend}/tienda/${order.business.subdomain}/pedido/${order.id}/comprobante`;

    if (!email) return { url, sent: false };

    // sent refleja lo que pasó de verdad: en fase de prueba de Resend (o si el
    // proveedor rechaza el destinatario) sendOrderConfirmation devuelve false y
    // el panel no debe decir "enviado". Un fallo de transporte relanza y sale
    // como 4xx, igual que en sendEmail().
    let sent = false;
    try {
      sent = await this.mail.sendOrderConfirmation(email, {
        storeName: order.business.name,
        orderNumber: order.orderNumber,
        total: fmtPesos(Number(order.total)),
        items: order.items.map((it) => ({
          name: `${it.productName}${it.variantLabel ? ` · ${it.variantLabel}` : ''}`,
          quantity: it.quantity,
          price: fmtPesos(Number(it.editedPrice ?? it.unitPrice)),
        })),
        ...(await desgloseDePedido(this.prisma, businessId, order.id)),
        orderUrl: order.customerId ? url.replace(/\/comprobante$/, '') : undefined,
      }, { businessId, customerId: order.customerId ?? undefined });
    } catch (e) {
      this.logger.warn(`Falló el envío del comprobante del pedido ${id}: ${e}`);
      sent = false;
    }
    return { url, sent };
  }

  // ── Email al cliente ──────────────────────────────────────────────────────
  // (Fase 3 — Ale) Le escribe al cliente directo desde el pedido: asunto y
  // cuerpo libres, con el layout de marca de la tienda. El destinatario sale
  // del propio pedido (el cliente registrado o, si no hay, el comprador que
  // se cargó a mano). El envío queda en email_logs con el customerId, que es
  // lo que después alimenta la actividad del cliente.
  async sendEmail(businessId: string, id: string, subject: string, body: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, businessId, deletedAt: null },
      include: {
        customer: { select: { email: true } },
        onlineOrderDetails: { select: { buyerEmail: true } },
      },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');

    const to = order.customer?.email ?? order.onlineOrderDetails?.buyerEmail ?? null;
    if (!to) throw new UnprocessableEntityException('Este pedido no tiene un email de contacto.');

    // sendCustomEmail devuelve false si el proveedor lo rechazó, pero RELANZA
    // ante un fallo de transporte (timeout, red). Los dos casos son lo mismo
    // para quien está mirando la pantalla: el mail no salió.
    let salio = false;
    try {
      salio = await this.mail.sendCustomEmail(to, subject, body.replace(/\n/g, '<br/>'), {
        businessId,
        customerId: order.customerId ?? undefined,
      });
    } catch (e) {
      this.logger.warn(`Falló el envío del email del pedido ${id}: ${e}`);
      salio = false;
    }
    if (!salio) {
      throw new UnprocessableEntityException('No se pudo enviar el email. Probá de nuevo en un rato.');
    }
    return { sent: true, to };
  }
}

