// Eventos de notificación válidos para notification_config.matrix y para los
// avisos por rol (Role.notificationEvents). Vivía dentro de businesses.service.ts;
// se sacó acá para que roles y notificaciones usen la misma lista.
export const NOTIFICATION_EVENTS = [
  'nuevo_pedido',
  'pedido_cancelado',
  'stock_critico',
  'devolucion',
  'cancelacion_pedida', // el cliente PIDE cancelar (no la cancela sola) — ver CancellationsService
  'pago_confirmado',
  'resumen_diario',
  'cliente_nuevo',
  'reporte_semanal',
  // Tanda del 25/09 (pedido explícito de Ale, "que sea configurable desde
  // notificaciones"): dominio_comprado, cobro_suscripcion, primera_venta y
  // resena_nueva pasan por el mismo dispatch() de siempre (panel + email a
  // members, ver notifications.service.ts). invitacion_cuenta_invitado es
  // distinto — el destinatario es el CLIENTE invitado, no el equipo del
  // negocio — así que solo usa esta matriz como gate (channel "email" =
  // "mandar o no este mail"), nunca pasa por dispatch()/sendEmailToMembers
  // (ver orders.service.ts). Su "panel" queda sin efecto a propósito: no
  // tiene sentido una campanita por cada invitado, ver comentario ahí.
  'dominio_comprado',
  'cobro_suscripcion',
  'primera_venta',
  'resena_nueva',
  'invitacion_cuenta_invitado',
  // Orbi atendiendo WhatsApp (paquete Avanzado): un chat que necesita a una persona, y un pedido que Orbi dejó pendiente.
  // Los dos van por panel Y email desde el principio (ver PREFS_POR_EVENTO en notifications.service.ts).
  'orbi_necesita_atencion',
  'orbi_pedido_pendiente',
  // Turnos, Alquileres y Gimnasio (07/12): alguien reservó, canceló o cambió el horario desde el sitio del negocio
  // (apps/api/src/reservas/avisos-al-negocio.ts). Por ahora solo van al celular: esos paneles no tienen campana.
  'reserva_nueva',
  'reserva_cancelada',
  'reserva_reprogramada',
  // Traslados: un pasajero dejó su testimonio desde el sitio y espera que el dueño lo publique (TestimonialsService).
  'testimonio_nuevo',
  // Traslados: Órbita pausó un anuncio de Google porque el destino o la página ya no se ven (AnunciosGoogleAdsService).
  'anuncio_pausado',
] as const;

export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];

// Los de las reservas (Turnos, Alquileres, Gimnasio).
export const EVENTOS_DE_RESERVAS: readonly NotificationEvent[] = ['reserva_nueva', 'reserva_cancelada', 'reserva_reprogramada'];

// Los que le llegan al EQUIPO del negocio y se reparten por rol en Equipo → Roles
// de Tienda: todos menos el de la invitación al cliente invitado, los de las
// reservas y los de Traslados, que esa pantalla no muestra. Un rol con la lista guardada no recibe
// los de reservas; uno sin lista (todos) y el propietario, sí.
export const EVENTOS_AL_EQUIPO: readonly NotificationEvent[] = NOTIFICATION_EVENTS.filter(
  (e) => e !== 'invitacion_cuenta_invitado' && e !== 'testimonio_nuevo' && e !== 'anuncio_pausado' && !EVENTOS_DE_RESERVAS.includes(e),
);

// Nombres de rol que reciben todo, siempre (mismo criterio que RolesGuard y
// RolesService: owner/admin son "el propietario").
export const ROLES_PROPIETARIO = ['owner', 'admin'];
