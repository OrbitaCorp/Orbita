// Qué dice y adónde lleva cada notificación que llega al celular. Lógica pura:
// se prueba sin base ni red (test/unit/notificaciones-app.avisos.unit-spec.ts).
//
// El celular es un canal más del motor de avisos (NotificationsService.dispatch,
// junto a la campana del panel y el email). Cada evento tiene su valor por
// defecto para el celular: lo que vale mientras el dueño no lo cambió en
// Configuración → Notificaciones. La misma tabla está en la web
// (modules/ventas/panel/configuracion/Notificaciones.tsx, GRUPOS): si cambia acá,
// cambia allá.

import { ROLES_PROPIETARIO } from '../notifications/notification-events';

/**
 * Prendidos por defecto: lo que pide atención en el momento (un pedido, un
 * cobro, un cliente que pide algo, una reserva). Apagados: los resúmenes, que
 * ya llegan por el panel, y lo de la cuenta de Órbita (dominio y suscripción),
 * que en la app no se compra (ver apps/mobile/README.md).
 */
export const CELULAR_POR_DEFECTO: Readonly<Record<string, boolean>> = {
  nuevo_pedido: true,
  pago_confirmado: true,
  pedido_cancelado: true,
  cancelacion_pedida: true,
  devolucion: true,
  primera_venta: true,
  orbi_necesita_atencion: true,
  orbi_pedido_pendiente: true,
  stock_critico: true,
  resena_nueva: true,
  cliente_nuevo: false,
  resumen_diario: false,
  reporte_semanal: false,
  dominio_comprado: false,
  cobro_suscripcion: false,
  invitacion_cuenta_invitado: false,
  reserva_nueva: true,
  reserva_cancelada: true,
  reserva_reprogramada: true,
  testimonio_nuevo: true,
  anuncio_pausado: true,
};

/** Si el evento va al celular: lo guardado por el dueño y, si nunca lo tocó, el valor por defecto. */
export function vaAlCelular(evento: string, guardado: boolean | undefined): boolean {
  // La invitación a crear cuenta le llega al cliente, no al equipo: nunca va al celular del negocio.
  if (evento === 'invitacion_cuenta_invitado') return false;
  return typeof guardado === 'boolean' ? guardado : CELULAR_POR_DEFECTO[evento] ?? false;
}

/**
 * Los canales de Android (los crea la app, apps/mobile/src/notificaciones/canales.ts).
 * Cada persona puede silenciar uno desde los ajustes del teléfono sin perder los
 * otros. Si un aviso llega con un canal que la app no creó, Android no lo muestra:
 * estos tres nombres no cambian.
 */
export type CanalAndroid = 'pedidos' | 'reservas' | 'avisos';

const CANAL: Readonly<Record<string, CanalAndroid>> = {
  nuevo_pedido: 'pedidos',
  pago_confirmado: 'pedidos',
  pedido_cancelado: 'pedidos',
  cancelacion_pedida: 'pedidos',
  devolucion: 'pedidos',
  primera_venta: 'pedidos',
  orbi_pedido_pendiente: 'pedidos',
  reserva_nueva: 'reservas',
  reserva_cancelada: 'reservas',
  reserva_reprogramada: 'reservas',
};

export const canalDelAviso = (evento: string): CanalAndroid => CANAL[evento] ?? 'avisos';

/**
 * Adónde lleva el aviso en el panel de Tienda (rutas del subdominio del negocio,
 * las mismas que el menú, layouts/components/Sidebar.tsx de la web). Los avisos
 * de Turnos, Alquileres y Gimnasio traen la suya (ver reservas).
 */
export function rutaDelAviso(evento: string, resourceType?: string | null, resourceId?: string | null): string {
  switch (evento) {
    case 'cancelacion_pedida':
    case 'devolucion':
      return '/admin/ventas/pedidos?vista=devoluciones';
    case 'orbi_necesita_atencion':
      return '/admin/ventas/mensajes';
    case 'stock_critico':
    case 'resena_nueva':
      return '/admin/ventas/catalogo';
    case 'testimonio_nuevo':
      return '/admin/ventas/testimonios';
    case 'anuncio_pausado':
      return '/admin/ventas/google-ads';
    case 'dominio_comprado':
      return '/admin/ventas/configuracion?vista=dominios';
    case 'cobro_suscripcion':
      return '/admin/ventas/configuracion?vista=suscripcion';
  }
  if (resourceType === 'order' && resourceId) return `/admin/ventas/pedidos?vista=detalle&id=${encodeURIComponent(resourceId)}`;
  if (resourceType === 'customer' && resourceId) return `/admin/ventas/clientes?vista=detalle&id=${encodeURIComponent(resourceId)}`;
  return '/admin/ventas/dashboard';
}

/**
 * Quién del equipo lo recibe: la misma regla que el email (NotificationsService,
 * sendEmailToMembers). El propietario recibe todo; un rol sin lista guardada
 * también; con lista, solo los eventos de su lista (Equipo → Roles).
 */
export function leCorresponde(rol: { name: string; notificationEvents: unknown } | null | undefined, evento: string): boolean {
  if (!rol || ROLES_PROPIETARIO.includes(rol.name)) return true;
  return !Array.isArray(rol.notificationEvents) || rol.notificationEvents.includes(evento);
}

/** Lo que va en la notificación y lo que la app usa al tocarla. */
export interface AvisoAlCelular {
  evento: string;
  titulo: string;
  cuerpo: string;
  /** La pantalla del panel que abre al tocarla, dentro del subdominio del negocio. */
  ruta: string;
}

/** Un mensaje para el servicio de Expo (https://docs.expo.dev/push-notifications/sending-notifications/). */
export interface MensajeExpo {
  to: string;
  title: string;
  body: string;
  data: { ir: string; negocio: string; evento: string };
  sound: 'default';
  channelId: CanalAndroid;
  priority: 'high';
  ttl: number;
}

/** Un pedido de hace tres días ya no es una novedad: si el teléfono estuvo apagado más que eso, no llega. */
const VIDA_DEL_AVISO_S = 3 * 24 * 60 * 60;

const recortar = (texto: string, largo: number) => {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
};

export function armarMensaje(token: string, aviso: AvisoAlCelular, subdominio: string): MensajeExpo {
  return {
    to: token,
    title: recortar(aviso.titulo, 100),
    body: recortar(aviso.cuerpo, 240),
    // La app no abre esto tal cual: lo pasa por la entrada de la web (/app?ir=…&negocio=…),
    // que confirma que la sesión del teléfono es de ese negocio antes de llevarlo.
    data: { ir: aviso.ruta, negocio: subdominio, evento: aviso.evento },
    sound: 'default',
    channelId: canalDelAviso(aviso.evento),
    priority: 'high',
    ttl: VIDA_DEL_AVISO_S,
  };
}

/** Así entrega Expo los tokens; su formato no está documentado, se acepta lo que se ve en sus ejemplos. */
export const TOKEN_DE_EXPO = /^Expo(nent)?PushToken\[[^\]\s]{6,200}\]$/;
