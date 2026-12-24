import type { OrderChannel, OrderStatus } from '@prisma/client';
import { esRetiro, estadosPermitidos, nombreEstado } from '../orders/estados-pedido';

// Los botones del aviso de pedido nuevo (pedido de Mateo, 24/12/2026): el dueño confirma o cancela el pedido desde WhatsApp y
// después lo va pasando de estado, sin entrar al panel. Todo pasa por OrdersService.updateStatus, igual que en el panel
// (whatsapp-dueno-pedidos.service.ts).

export const ID_PEDIDO = 'dueno-pedido:';
/** ok: confirmar · no: preguntar si lo cancela · avisar / callado: cancelar con o sin correo · nada: dejarlo como está. */
export type AccionDelPedido = 'ok' | 'no' | 'avisar' | 'callado' | 'nada' | 'preparar' | 'enviado' | 'entregado';
const ACCIONES: readonly AccionDelPedido[] = ['ok', 'no', 'avisar', 'callado', 'nada', 'preparar', 'enviado', 'entregado'];
export const idDelPedido = (accion: AccionDelPedido, orderId: string): string => `${ID_PEDIDO}${accion}:${orderId}`;

export function leerBotonDelPedido(opcionId: string | null | undefined): { accion: AccionDelPedido; orderId: string } | null {
  if (!opcionId?.startsWith(ID_PEDIDO)) return null;
  const [accion, orderId] = opcionId.slice(ID_PEDIDO.length).split(':');
  return orderId && ACCIONES.includes(accion as AccionDelPedido) ? { accion: accion as AccionDelPedido, orderId } : null;
}

export const CONFIRMAR_PEDIDO = 'Confirmar pedido';
export const CANCELAR_PEDIDO = 'Cancelar pedido';
export const CANCELAR_Y_AVISAR = 'Cancelar y avisarle';
export const CANCELAR_SIN_AVISAR = 'Cancelar sin avisar';
export const CANCELAR_SIN_CORREO = 'Sí, cancelar';
export const NO_CANCELAR = 'No cancelar';

export type BotonDelPedido = [AccionDelPedido, string];
export interface RespuestaDelPedido {
  texto: string;
  botones?: BotonDelPedido[];
}
export interface PedidoParaElDueno {
  numero: number;
  tienda: string;
  cliente: string;
  total: string;
  status: OrderStatus;
  channel: OrderChannel;
  shippingMethod: string | null;
  tieneCorreo: boolean;
  pagadoConMercadoPago: boolean;
  link: string;
}

/** Lo que puede hacer desde el estado en el que está: el próximo paso y, si todavía se puede, cancelarlo. */
export function botonesDelPedido(p: Pick<PedidoParaElDueno, 'status' | 'channel' | 'shippingMethod'>): BotonDelPedido[] {
  const puede = estadosPermitidos(p);
  if (p.status === 'PENDING') return puede.includes('CONFIRMED') ? [['ok', CONFIRMAR_PEDIDO], ['no', CANCELAR_PEDIDO]] : [];
  const b: BotonDelPedido[] = [];
  if (puede.includes('PREPARING')) b.push(['preparar', 'En preparación']);
  if (puede.includes('SHIPPED')) b.push(['enviado', 'Ya lo envié']);
  // WhatsApp deja tres botones: recién confirmado, "Ya lo entregué" cede su lugar a "Cancelar pedido".
  if (puede.includes('DELIVERED') && b.length < 2) b.push(['entregado', esRetiro(p) ? 'Ya lo retiró' : 'Ya lo entregué']);
  if (puede.includes('CANCELLED')) b.push(['no', CANCELAR_PEDIDO]);
  return b;
}

export const nombreDe = (p: PedidoParaElDueno) => `el pedido *#${p.numero}* de ${p.cliente}`;

/** Lo que se contesta después de un cambio. `p` ya trae el estado nuevo. */
export function pedidoCambiado(p: PedidoParaElDueno): RespuestaDelPedido {
  const correo = p.tieneCorreo ? ' y le avisamos por correo' : '';
  const botones = botonesDelPedido(p);
  if (p.status === 'CONFIRMED') {
    const despues = esRetiro(p)
      ? 'Cuando lo pase a buscar, marcalo acá abajo.'
      : `Cuando lo despaches, marcalo acá abajo. Si tenés un número de seguimiento, cargalo antes en el pedido, así le llega en el correo: ${p.link}`;
    return { texto: `Listo ✅ Confirmé ${nombreDe(p)}, en *${p.tienda}*. Se descontó el stock${correo}.\n\n${despues}`, botones };
  }
  const como = `*${nombreEstado(p.status, esRetiro(p))}*`;
  const avisa = p.status === 'PREPARING' ? '' : correo;
  return { texto: `Listo ✅ Pasé ${nombreDe(p)} a ${como}${avisa}.`, ...(botones.length ? { botones } : {}) };
}

/** Cancelar no se puede deshacer: antes se pregunta, y elige si al cliente le llega el correo. */
export function preguntarSiCancela(p: PedidoParaElDueno): RespuestaDelPedido {
  return {
    texto: [
      `¿Cancelo ${nombreDe(p)}, por ${p.total}? No se puede deshacer.`,
      p.status === 'PENDING' ? 'Como está pendiente, no se había descontado stock.' : 'El stock vuelve solo a tus productos.',
      ...(p.pagadoConMercadoPago ? ['Ojo: ya se pagó con Mercado Pago, y cancelarlo no devuelve la plata. La devolución la hacés vos.'] : []),
      ...(p.tieneCorreo ? ['', '¿Querés que le avisemos por correo?'] : []),
    ].join('\n'),
    botones: p.tieneCorreo
      ? [['avisar', CANCELAR_Y_AVISAR], ['callado', CANCELAR_SIN_AVISAR], ['nada', NO_CANCELAR]]
      : [['callado', CANCELAR_SIN_CORREO], ['nada', NO_CANCELAR]],
  };
}

export function pedidoCancelado(p: PedidoParaElDueno, avisado: boolean): RespuestaDelPedido {
  return { texto: `Listo, cancelé ${nombreDe(p)}. ${avisado ? 'Le avisamos por correo.' : 'No le mandamos ningún correo.'}` };
}

export const PEDIDO_NO_ESTA = 'No encuentro ese pedido. Puede que lo hayan eliminado de la lista.';
export const SIN_PERMISO_DE_PEDIDOS = 'Tu usuario no tiene permiso para cambiar pedidos. Pedíselo a quien administra la tienda.';
