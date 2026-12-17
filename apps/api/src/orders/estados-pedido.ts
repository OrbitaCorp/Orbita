import type { OrderChannel, OrderStatus } from '@prisma/client';

// Las reglas del juego: desde cada estado, a cuáles se puede pasar.
// Un pedido online avanza pendiente → confirmado → en preparación → enviado →
// entregado. Se puede SALTEAR pasos hacia adelante (para cuando el negocio
// no fue marcando cada paso y el pedido ya está más avanzado en la realidad),
// pero nunca hacia atrás. Cancelar se puede solo mientras no salió del
// negocio, y entregado es final: un problema después de la entrega se
// resuelve por devoluciones, no volviendo el estado para atrás.
// Una venta de caja (POS) nace completada y no se toca más: si hay un
// problema, el día de mañana se resuelve por devoluciones (Fase 4).
export const TRANSICIONES: Record<OrderChannel, Partial<Record<OrderStatus, OrderStatus[]>>> = {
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
export const TRANSICIONES_RETIRO: Partial<Record<OrderStatus, OrderStatus[]>> = {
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
export const NOMBRE_ESTADO: Record<OrderStatus, string> = {
  PENDING: 'Pendiente',
  CONFIRMED: 'Confirmado',
  PREPARING: 'En preparación',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregado',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
};
export const nombreEstado = (s: OrderStatus, retiro: boolean) =>
  retiro && s === 'DELIVERED' ? 'Retirado' : (NOMBRE_ESTADO[s] ?? s);

/** Si es un pedido online con retiro en el local (sus estados son otros, ver TRANSICIONES_RETIRO). */
export const esRetiro = (o: { channel: OrderChannel; shippingMethod?: string | null }) =>
  o.channel === 'ONLINE' && o.shippingMethod === 'PICKUP';

/**
 * A qué estados puede pasar un pedido con el panel (o con Orbi). La regla de
 * updateStatus en un solo lugar: la usan también la tarjeta de confirmación
 * de Orbi y el detalle que le llega al modelo, así nunca se ofrece un cambio
 * que después se rechaza al tocar "Confirmar".
 */
export function estadosPermitidos(o: { channel: OrderChannel; status: OrderStatus; shippingMethod?: string | null }): OrderStatus[] {
  const reglas = esRetiro(o) ? TRANSICIONES_RETIRO : TRANSICIONES[o.channel];
  return [...(reglas[o.status] ?? [])];
}
