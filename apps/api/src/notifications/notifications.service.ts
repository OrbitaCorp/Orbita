import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationLevel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { soloClientesReales } from '../customers/clientes-visibles';
import { MailService } from '../mail/mail.service';
import { escaparHtml } from '../common/utils/html';
import { fmtPesos } from '../common/utils/pesos';
import { desgloseDePedido } from '../orders/order-mail-breakdown';
import { RUBRO_TRASLADOS } from '../onboarding/modulos-alta';
import { ROLES_PROPIETARIO } from './notification-events';
import { fechaArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { NotificacionesAppService } from '../notificaciones-app/notificaciones-app.service';
import { rutaDelAviso, vaAlCelular } from '../notificaciones-app/avisos';

// WhatsApp se sacó como canal (19/08): el despacho era un stub que solo
// logueaba, así que el aviso nunca llegaba. La clave se sigue tolerando en
// matrices guardadas de antes, pero no se despacha nada por ahí. La única
// excepción es `reporte_semanal.whatsapp`, que no pasa por dispatch(): la lee
// WeeklyReportsService para mandar el link del reporte al celular del dueño.
// El pedido nuevo por WhatsApp (`nuevo_pedido.whatsapp_orbi`) tampoco pasa por acá:
// escucha el mismo evento en marketing/whatsapp-ventas/aviso-pedido.service.ts.
//
// `app`: el celular, en los teléfonos con la app de Órbita (07/12). Una matriz
// guardada antes no lo trae: vale el default de cada evento (CELULAR_POR_DEFECTO
// en notificaciones-app/avisos.ts), no "apagado".
export type NotificationChannels = { panel: boolean; email: boolean; app?: boolean; whatsapp?: boolean };

export type DispatchPayload = {
  title: string;
  body: string;
  level?: NotificationLevel;
  resourceType?: string;
  resourceId?: string;
  // Si el canal email está habilitado y no se pasa emailSubject/emailBody,
  // se reusa title/body como asunto y cuerpo del mail.
  emailSubject?: string;
  emailBody?: string;
  // Los canales de este aviso cuando el dueño nunca guardó una preferencia, si dependen del negocio (ver onCobroSuscripcion).
  porDefecto?: NotificationChannels;
  // "Nuevo pedido": en vez del texto plano de emailBody, el email al equipo sale
  // con la plantilla de marca (tabla de productos, precio por unidad, botón) —
  // mismo diseño que el "Recibimos tu pedido" del comprador.
  pedidoNuevo?: {
    storeName: string;
    customerName: string;
    orderNumber: number;
    total: string;
    items: { name: string; quantity: number; price: string }[];
    subtotal?: string;
    discounts?: { label: string; amount: string }[];
    shipping?: string;
    orderUrl: string;
  };
  // La notificación del celular. Sin esto usa title/body, y la pantalla que
  // abre al tocarla sale del evento y del recurso (rutaDelAviso).
  // `solo`: a esas cuentas y a nadie más, por ningún otro canal (el turno que le cargaron a un barbero).
  // `salvo`: a todos los que les toque por su rol menos esas (la gente que solo ve su agenda, y no es esta).
  celular?: { titulo?: string; cuerpo?: string; ruta?: string; solo?: string[]; salvo?: string[] };
};

// (RBT-645) El motor de notificaciones. `dispatch()` es el único punto de
// entrada para generar un aviso — lee las preferencias del negocio para el
// evento y despacha por cada canal habilitado (panel/email).
//
// Eventos SIN preferencia guardada: van al panel por defecto (email no). El
// onboarding solo siembra 2 de los 9 eventos, así que "sin preferencia" es lo
// normal, no una decisión del dueño — y la pantalla de Configuración ya
// muestra esos eventos como "Panel: activado" (Notificaciones.tsx los completa
// con {panel: true, email: false}): el motor tiene que cumplir lo que esa
// pantalla promete, no descartarlos en silencio (pedido de Ale 24/08). Un
// `panel: false` GUARDADO sí silencia el evento.
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    // Opcional para los tests que arman el service a mano; en runtime lo da NotificacionesAppModule (global).
    @Optional() private readonly celular?: NotificacionesAppService,
  ) {}

  // Lo que vale para un evento que el dueño nunca guardó — idéntico al
  // default que muestra la pantalla de Configuración (Notificaciones.tsx).
  private static readonly PREFS_POR_DEFECTO: NotificationChannels = { panel: true, email: false };

  // Los avisos de Orbi en WhatsApp piden atención de una persona: llegan por panel y por email aunque el dueño nunca haya
  // tocado la matriz (un `email: false` guardado a propósito sí los silencia). Idéntico al default de Notificaciones.tsx.
  private static readonly PREFS_POR_EVENTO: Record<string, NotificationChannels> = {
    orbi_necesita_atencion: { panel: true, email: true },
    orbi_pedido_pendiente: { panel: true, email: true },
    // Las reservas van solo al celular mientras los paneles de Turnos, Alquileres y Gimnasio no tengan campana.
    reserva_nueva: { panel: false, email: false },
    reserva_cancelada: { panel: false, email: false },
    reserva_reprogramada: { panel: false, email: false },
    // Hasta que el dueño no lo publica, el testimonio no se ve: tiene que enterarse sin entrar al panel.
    testimonio_nuevo: { panel: true, email: true },
    anuncio_pausado: { panel: true, email: true },
  };

  // ── Motor de despacho — único punto de entrada ────────────────────────────
  async dispatch(event: string, businessId: string, payload: DispatchPayload): Promise<void> {
    const config = await this.prisma.notificationConfig.findUnique({ where: { businessId } });
    const matrix = (config?.matrix ?? {}) as Record<string, NotificationChannels>;
    const prefs = matrix[event] ?? payload.porDefecto ?? NotificationsService.PREFS_POR_EVENTO[event] ?? NotificationsService.PREFS_POR_DEFECTO;

    const level = payload.level ?? NotificationLevel.INFO;

    // El celular sale primero y se espera al final: ver NotificacionesAppService
    // (con la CPU limitada después de responder, lo urgente va adelante). Nunca tira.
    const alCelular =
      this.celular && vaAlCelular(event, matrix[event]?.app)
        ? this.celular.enviar(businessId, {
            evento: event,
            titulo: payload.celular?.titulo ?? payload.title,
            cuerpo: payload.celular?.cuerpo ?? payload.body,
            ruta: payload.celular?.ruta ?? rutaDelAviso(event, payload.resourceType, payload.resourceId),
          }, ...(payload.celular?.solo || payload.celular?.salvo ? [{ solo: payload.celular.solo, salvo: payload.celular.salvo }] : []))
        : null;
    if (payload.celular?.solo) { await alCelular; return; }

    if (prefs.panel) {
      await this.prisma.notification.create({
        data: {
          businessId,
          event,
          title: payload.title,
          body: payload.body,
          level,
          resourceType: payload.resourceType ?? null,
          resourceId: payload.resourceId ?? null,
        },
      });
    }

    if (prefs.email) {
      await this.sendEmailToMembers(businessId, event, payload);
    }

    if (alCelular) await alCelular;
  }

  // El email de notificación va a los members activos del negocio cuyo ROL
  // tenga ese aviso activado (Role.notificationEvents, se edita en Equipo →
  // Roles). Un rol sin lista guardada (null) recibe todo — es lo que pasaba antes
  // de que existiera la opción — y el propietario recibe todo siempre. No hay
  // preferencia por miembro individual, solo por rol.
  private async sendEmailToMembers(businessId: string, event: string, payload: DispatchPayload): Promise<void> {
    const subject = payload.emailSubject ?? payload.title;
    const htmlBody = payload.emailBody ?? payload.body;
    const miembros = await this.prisma.member.findMany({
      where: { businessId, status: 'ACTIVE' },
      select: { email: true, role: { select: { name: true, notificationEvents: true } } },
    });
    const members = miembros.filter((m) => {
      const rol = m.role;
      if (!rol || ROLES_PROPIETARIO.includes(rol.name)) return true;
      const lista = rol.notificationEvents as string[] | null | undefined;
      return !Array.isArray(lista) || lista.includes(event);
    });
    // Los textos de los avisos llevan datos que escribe el cliente (su nombre
    // en "nuevo pedido" y "nuevo cliente") o el negocio (nombre de producto):
    // van escapados al HTML. Antes entraban crudos (auditoría interna 10/09,
    // ítem api.mail). El asunto lo escapa MailService.
    // El \n → <br> va DESPUÉS de escapar: los saltos de línea son de textos
    // que arma este mismo service (ver onNuevoPedido, con el detalle de
    // items y el link al pedido en varios renglones) — nunca de lo que
    // escribió el cliente, así que no reabre ningún hueco de inyección.
    const cuerpo = `<p>${escaparHtml(htmlBody).replace(/\n/g, '<br>')}</p>`;
    for (const m of members) {
      try {
        if (payload.pedidoNuevo) await this.mail.sendNewOrderToTeam(m.email, payload.pedidoNuevo, { businessId });
        else await this.mail.sendCustomEmail(m.email, subject, cuerpo, { businessId });
      } catch (e) {
        // Un email caído no puede voltear el despacho — mismo criterio que
        // el resto de MailService (best-effort, nunca rompe el flujo llamador).
        this.logger.warn(`No se pudo mandar la notificación por email a ${m.email}: ${e}`);
      }
    }
  }

  // ── Lectura (campana del panel) ───────────────────────────────────────────

  async findAll(businessId: string, query: ListNotificationsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { businessId, ...(query.unreadOnly === 'true' ? { isRead: false } : {}) };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  async unreadCount(businessId: string) {
    const count = await this.prisma.notification.count({ where: { businessId, isRead: false } });
    return { count };
  }

  async markRead(businessId: string, id: string) {
    const n = await this.prisma.notification.findFirst({ where: { id, businessId } });
    if (!n) throw new NotFoundException('Notificación no encontrada');
    await this.prisma.notification.update({ where: { id }, data: { isRead: true } });
    return { ok: true };
  }

  async markAllRead(businessId: string) {
    await this.prisma.notification.updateMany({ where: { businessId, isRead: false }, data: { isRead: true } });
    return { ok: true };
  }

  // ── Listeners de eventos de negocio ───────────────────────────────────────
  // Un @OnEvent por cada uno de los 8 eventos de NOTIFICATION_EVENTS
  // (businesses.service.ts). Los servicios de dominio emiten hacia estos
  // nombres exactos — ver hooks en orders/inventory/returns/mercadopago/customers.

  @OnEvent('notification.nuevo_pedido')
  async onNuevoPedido(p: {
    businessId: string; orderNumber: number; customerName: string; total: number; orderId: string
    items: { name: string; quantity: number; price: number }[]
  }) {
    // La campanita del panel se queda corta a propósito (un renglón, sin
    // link — ahí al lado ya está la lista completa a un click). El email es
    // el que sale del panel, así que necesita lo que la campanita puede dar
    // por sentado: QUÉ se vendió (reportado: solo decía nombre y monto, sin
    // producto/variante) y un link directo al pedido, no solo "andá al
    // panel a buscarlo". Mismo criterio de escape que ya usaba `body` —
    // items.name lo arma el propio backend (product.name + variantLabel),
    // pero de todos modos pasa por escaparHtml en sendEmailToMembers, así
    // que un nombre de producto con caracteres raros tampoco es un problema.
    const detalleItems = p.items.map((it) => `· ${it.name} × ${it.quantity}`).join('\n');
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    const link = `${frontend}/admin/${p.businessId}/ventas/pedidos?vista=detalle&id=${p.orderId}`;
    const negocio = await this.prisma.business.findUnique({ where: { id: p.businessId }, select: { name: true } });
    await this.dispatch('nuevo_pedido', p.businessId, {
      title: `Nuevo pedido #${p.orderNumber}`,
      body: `${p.customerName}: $${p.total.toFixed(2)}`,
      emailBody: `${p.customerName} hizo un pedido por $${p.total.toFixed(2)}:\n\n${detalleItems}\n\nVer el pedido: ${link}`,
      pedidoNuevo: {
        storeName: negocio?.name ?? 'tu tienda',
        customerName: p.customerName,
        orderNumber: p.orderNumber,
        total: fmtPesos(p.total),
        items: p.items.map((it) => ({ name: it.name, quantity: it.quantity, price: fmtPesos(it.price) })),
        ...(await desgloseDePedido(this.prisma, p.businessId, p.orderId)),
        orderUrl: link,
      },
      celular: {
        titulo: `Nuevo pedido #${p.orderNumber} · ${fmtPesos(p.total)}`,
        cuerpo: `${p.customerName}: ${resumenDeItems(p.items)}`,
      },
      resourceType: 'order',
      resourceId: p.orderId,
    });
  }

  @OnEvent('notification.pedido_cancelado')
  async onPedidoCancelado(p: { businessId: string; orderNumber: number; orderId: string }) {
    await this.dispatch('pedido_cancelado', p.businessId, {
      title: `Pedido #${p.orderNumber} cancelado`,
      body: `El pedido #${p.orderNumber} fue cancelado.`,
      level: NotificationLevel.WARNING,
      resourceType: 'order',
      resourceId: p.orderId,
    });
  }

  @OnEvent('notification.stock_critico')
  async onStockCritico(p: { businessId: string; productName: string; variantLabel: string | null; currentStock: number; variantId: string }) {
    const nombre = p.variantLabel ? `${p.productName} · ${p.variantLabel}` : p.productName;
    await this.dispatch('stock_critico', p.businessId, {
      title: `Stock crítico: ${nombre}`,
      body: `Quedan ${p.currentStock} unidades.`,
      level: NotificationLevel.DANGER,
      resourceType: 'variant',
      resourceId: p.variantId,
    });
  }

  @OnEvent('notification.devolucion')
  async onDevolucion(p: { businessId: string; orderNumber: number; returnId: string }) {
    await this.dispatch('devolucion', p.businessId, {
      title: `Nueva devolución: Pedido #${p.orderNumber}`,
      body: `Se inició una devolución sobre el pedido #${p.orderNumber}.`,
      level: NotificationLevel.WARNING,
      resourceType: 'return',
      resourceId: p.returnId,
    });
  }

  @OnEvent('notification.cancelacion_pedida')
  async onCancelacionPedida(p: { businessId: string; orderNumber: number; cancellationRequestId: string }) {
    await this.dispatch('cancelacion_pedida', p.businessId, {
      title: `Piden cancelar el pedido #${p.orderNumber}`,
      body: `El cliente pidió cancelar el pedido #${p.orderNumber}, hace falta aceptarla o rechazarla.`,
      level: NotificationLevel.WARNING,
      resourceType: 'order',
      resourceId: p.cancellationRequestId,
    });
  }

  @OnEvent('notification.pago_confirmado')
  async onPagoConfirmado(p: { businessId: string; orderNumber: number; orderId: string; total: number }) {
    await this.dispatch('pago_confirmado', p.businessId, {
      title: `Pago confirmado: Pedido #${p.orderNumber}`,
      body: `Se acreditó el pago de $${p.total.toFixed(2)}.`,
      celular: { titulo: `Pago acreditado · pedido #${p.orderNumber}`, cuerpo: `Mercado Pago acreditó ${fmtPesos(p.total)}.` },
      resourceType: 'order',
      resourceId: p.orderId,
    });
  }

  // Mercado Pago acreditó el pago pero el pedido no se pudo confirmar (se
  // agotó el stock entre el checkout y el pago, o ya estaba cancelado).
  // Sale con la misma preferencia que "pago confirmado" —quien quiere
  // enterarse de los cobros tiene que enterarse de este— y como advertencia:
  // hay que resolverlo a mano (auditoría interna 10/09, ítem api.mercadopago).
  @OnEvent('notification.pago_sin_confirmar')
  async onPagoSinConfirmar(p: { businessId: string; orderNumber: number; orderId: string; total: number }) {
    await this.dispatch('pago_confirmado', p.businessId, {
      title: `Pago acreditado sin confirmar: Pedido #${p.orderNumber}`,
      body: `Mercado Pago acreditó $${p.total.toFixed(2)} pero el pedido no se pudo confirmar (falta stock o ya estaba cancelado). Confirmalo cuando tengas el stock o devolvé el dinero.`,
      celular: {
        titulo: `Pago sin confirmar · pedido #${p.orderNumber}`,
        cuerpo: `Mercado Pago acreditó ${fmtPesos(p.total)} pero el pedido no se pudo confirmar. Revisalo.`,
      },
      level: NotificationLevel.WARNING,
      resourceType: 'order',
      resourceId: p.orderId,
    });
  }

  @OnEvent('notification.cliente_nuevo')
  async onClienteNuevo(p: { businessId: string; customerName: string; customerId: string }) {
    await this.dispatch('cliente_nuevo', p.businessId, {
      title: `Nuevo cliente: ${p.customerName}`,
      body: `${p.customerName} se registró en tu negocio.`,
      resourceType: 'customer',
      resourceId: p.customerId,
    });
  }

  // Tanda del 25/09 — hallazgo de la auditoría de mails, pedido de Ale de
  // hacerlos configurables desde el mismo panel de siempre en vez de mails
  // fijos sin forma de apagarlos.

  @OnEvent('notification.dominio_comprado')
  async onDominioComprado(p: { businessId: string; domain: string; domainId: string }) {
    const negocio = await this.prisma.business.findUnique({ where: { id: p.businessId }, select: { industry: true } }).catch(() => null);
    await this.dispatch('dominio_comprado', p.businessId, {
      title: `Dominio comprado: ${p.domain}`,
      body: `Ya es tuyo — lo estamos vinculando a tu ${negocio?.industry === RUBRO_TRASLADOS ? 'página' : 'tienda'}, en unos minutos queda activo.`,
      resourceType: 'domain',
      resourceId: p.domainId,
    });
  }

  @OnEvent('notification.cobro_suscripcion')
  async onCobroSuscripcion(p: { businessId: string; amount: number }) {
    // En Traslados el panel no tiene la pantalla de Notificaciones: el dueño no lo podría prender, así que el recibo sale
    // también por email. En el resto sigue como estaba, a elección del dueño.
    const negocio = await this.prisma.business.findUnique({ where: { id: p.businessId }, select: { industry: true } }).catch(() => null);
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    await this.dispatch('cobro_suscripcion', p.businessId, {
      title: `Cobramos tu suscripción`,
      body: `Se acreditó el pago de tu suscripción a Órbita por $${p.amount.toFixed(2)}.`,
      ...(negocio?.industry === RUBRO_TRASLADOS && {
        porDefecto: { panel: true, email: true },
        emailBody: `Se acreditó el pago de tu suscripción a Órbita por $${p.amount.toLocaleString('es-AR', { maximumFractionDigits: 2 })}. No tenés que hacer nada.\n\nPodés ver tu plan en el panel: ${frontend}/admin/${p.businessId}/ventas/configuracion?vista=suscripcion`,
      }),
    });
  }

  // Primer pedido que registra el negocio, sin importar el canal (mostrador
  // u online) — ver detección en orders.service.ts. Un solo aviso en la
  // vida del negocio, no hay resourceId particular al que apuntar.
  @OnEvent('notification.primera_venta')
  async onPrimeraVenta(p: { businessId: string; orderId: string }) {
    await this.dispatch('primera_venta', p.businessId, {
      title: `¡Hiciste tu primera venta en Órbita!`,
      body: `Arrancó — acabás de registrar tu primer pedido.`,
      resourceType: 'order',
      resourceId: p.orderId,
    });
  }

  @OnEvent('notification.resena_nueva')
  async onResenaNueva(p: { businessId: string; customerName: string; productName: string; reviewId: string }) {
    await this.dispatch('resena_nueva', p.businessId, {
      title: `Nueva reseña de ${p.customerName}`,
      body: `Dejó una opinión sobre ${p.productName}.`,
      resourceType: 'review',
      resourceId: p.reviewId,
    });
  }

  @OnEvent('notification.testimonio_nuevo')
  async onTestimonioNuevo(p: { businessId: string; testimonialId: string; autor: string; estrellas: number; texto: string }) {
    const estrellas = `${p.estrellas} ${p.estrellas === 1 ? 'estrella' : 'estrellas'}`;
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    await this.dispatch('testimonio_nuevo', p.businessId, {
      title: `${p.autor} dejó un testimonio`,
      body: `${estrellas}. Leelo y decidí si lo publicás en tu página.`,
      emailBody: `${p.autor} dejó un testimonio de ${estrellas}:\n\n“${p.texto}”\n\nTodavía no se ve en tu página. Para publicarlo: ${frontend}/admin/${p.businessId}/ventas/testimonios`,
      celular: { cuerpo: `${estrellas}: ${p.texto}` },
      resourceType: 'testimonial',
      resourceId: p.testimonialId,
    });
  }

  /** `pausado: false` = Google no dejó, y el dueño tiene que hacerlo a mano: es su plata. */
  @OnEvent('notification.anuncio_pausado')
  async onAnuncioPausado(p: { businessId: string; motivo: 'destino' | 'pagina'; destinos: string[]; pausado: boolean }) {
    const porQue = p.motivo === 'destino' ? 'Ese destino ya no está en tu página' : 'Tu página no se está viendo';
    const [title, body] = p.pausado
      ? [
          p.destinos.length === 1 ? `Pausamos tu anuncio de ${p.destinos[0]}` : 'Pausamos tus anuncios de Google',
          `${porQue} y Google te seguía cobrando las visitas. Cuando vuelva, prendelo desde Google Ads en tu panel.`,
        ]
      : ['No pudimos pausar tu anuncio en Google', `${porQue}, pero Google te puede seguir cobrando. Entrá a ads.google.com y pausalo ahora. Esta noche lo intentamos otra vez.`];
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    await this.dispatch('anuncio_pausado', p.businessId, {
      title, body, emailBody: `${body}\n\n${frontend}/admin/${p.businessId}/ventas/google-ads`, resourceType: 'google_ads',
    });
  }

  // ── Resumen diario / reporte semanal ──────────────────────────────────────
  // Itera los negocios activos que tengan el evento habilitado en al menos un
  // canal y les despacha un resumen agregado. No depende de ReportsModule
  // (evita import circular) — agrega directo sobre Prisma.

  // Ya NO es @Cron: en Cloud Run, con el servicio escalando a 0 entre
  // requests, un cron in-process no es confiable — lo dispara Cloud
  // Scheduler vía HTTP. Ver internal-cron/internal-cron.controller.ts.
  async resumenDiario() {
    const negocios = await this.negociosConEventoHabilitado('resumen_diario');
    // El día de Argentina, no el del servidor: Cloud Run corre en UTC y
    // `setHours(0)` arrancaba "hoy" a las 21:00 del día anterior (el job sale
    // a las 19:00 de Argentina; auditoría interna 10/09, ítem api.notifications).
    const ahora = new Date();
    const desde = inicioDeDiaArgentina(fechaArgentina(ahora));
    const ayer = new Date(desde.getTime() - 86_400_000);

    for (const businessId of negocios) {
      const [hoy, ayerAgg, clientesNuevos, stockCriticoCount] = await Promise.all([
        this.agregarVentas(businessId, desde, ahora),
        this.agregarVentas(businessId, ayer, desde),
        this.prisma.customer.count({ where: { businessId, createdAt: { gte: desde }, deletedAt: null, AND: [soloClientesReales] } }),
        this.contarStockCritico(businessId),
      ]);
      const cambio = ayerAgg.total > 0 ? Math.round(((hoy.total - ayerAgg.total) / ayerAgg.total) * 100) : null;
      const cambioTexto = cambio === null ? '' : ` (${cambio >= 0 ? '+' : ''}${cambio}% vs. ayer)`;

      await this.dispatch('resumen_diario', businessId, {
        title: `Resumen del día: ${ahora.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}`,
        body: `Ventas: $${hoy.total.toFixed(2)}${cambioTexto}. Pedidos: ${hoy.pedidos}. Clientes nuevos: ${clientesNuevos}. Stock crítico: ${stockCriticoCount} producto(s).`,
      });
    }
  }

  // Ya NO es @Cron — mismo motivo que resumenDiario() arriba.
  // `enlaces`: businessId → link al reporte completo (WeeklyReportsService), que
  // se suma al final del aviso. Sin link, el aviso sale como siempre.
  async reporteSemanal(enlaces: Record<string, string> = {}) {
    const negocios = await this.negociosConEventoHabilitado('reporte_semanal');
    const hoy = new Date();
    const inicioSemana = new Date(hoy);
    inicioSemana.setDate(hoy.getDate() - 7);
    const inicioSemanaAnterior = new Date(inicioSemana);
    inicioSemanaAnterior.setDate(inicioSemana.getDate() - 7);

    for (const businessId of negocios) {
      const [semana, semanaAnterior] = await Promise.all([
        this.agregarVentas(businessId, inicioSemana, hoy),
        this.agregarVentas(businessId, inicioSemanaAnterior, inicioSemana),
      ]);
      const cambio = semanaAnterior.total > 0
        ? Math.round(((semana.total - semanaAnterior.total) / semanaAnterior.total) * 100)
        : null;
      const cambioTexto = cambio === null ? '' : ` (${cambio >= 0 ? '+' : ''}${cambio}% vs. semana anterior)`;

      const link = enlaces[businessId];
      await this.dispatch('reporte_semanal', businessId, {
        title: `Reporte semanal`,
        body: `Ventas de la semana: $${semana.total.toFixed(2)}${cambioTexto}. Pedidos: ${semana.pedidos}.${link ? `\nReporte completo: ${link}` : ''}`,
      });
    }
  }

  private async negociosConEventoHabilitado(event: string): Promise<string[]> {
    const configs = await this.prisma.notificationConfig.findMany({
      // Son avisos de la tienda online. Traslados no vende, y el punto de venta tiene los suyos (src/pos/pos-avisos.service.ts)
      // y su reporte de la semana por WhatsApp.
      where: { business: { isActive: true, industry: { not: RUBRO_TRASLADOS }, posConfig: { is: null } } },
      select: { businessId: true, matrix: true },
    });
    return configs
      .filter((c) => {
        // Sin preferencia guardada rige el default (panel sí) — mismo criterio
        // que dispatch(); si acá se filtrara por config explícita, el cron
        // nunca despacharía lo que dispatch() sí despacharía.
        const prefs =
          (c.matrix as Record<string, NotificationChannels>)[event] ?? NotificationsService.PREFS_POR_DEFECTO;
        return prefs.panel || prefs.email || vaAlCelular(event, prefs.app);
      })
      .map((c) => c.businessId);
  }

  private async agregarVentas(businessId: string, desde: Date, hasta: Date) {
    const agg = await this.prisma.order.aggregate({
      where: { businessId, createdAt: { gte: desde, lt: hasta }, deletedAt: null, status: { not: 'CANCELLED' } },
      _sum: { total: true },
      _count: true,
    });
    return { total: Number(agg._sum.total ?? 0), pedidos: agg._count };
  }

  private async contarStockCritico(businessId: string): Promise<number> {
    const rows = await this.prisma.variantStock.findMany({
      // showStock: una vidriera con el stock en blanco no tiene un "stock crítico" que avisar.
      where: { variant: { deletedAt: null, showStock: true, product: { businessId, deletedAt: null } } },
      select: { quantity: true, stockMin: true },
    });
    return rows.filter((r) => r.quantity <= r.stockMin).length;
  }
}

// Lo que se vendió, en una línea para la notificación del celular: "Remera · M ×2 y 3 productos más".
export function resumenDeItems(items: { name: string; quantity: number }[]): string {
  if (!items.length) return 'sin productos';
  const [primero, ...resto] = items;
  const cantidad = primero.quantity > 1 ? ` ×${primero.quantity}` : '';
  const mas = resto.length === 1 ? ' y 1 producto más' : resto.length > 1 ? ` y ${resto.length} productos más` : '';
  return `${primero.name}${cantidad}${mas}`;
}
