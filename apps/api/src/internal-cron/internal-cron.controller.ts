import { Controller, Inject, Logger, Optional, Post, UseGuards } from '@nestjs/common';
import { DemoFechasService } from '../demo/demo-fechas.service';
import { Public } from '../common/decorators/public.decorator';
import { InternalCronSecretGuard } from './internal-cron-secret.guard';
import { CronRunsService } from './cron-runs.service';
import { RetencionLogsService } from './retencion-logs.service';
import { describeError } from '../common/utils/describe-error.util';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WizardAnalyticsService } from '../wizard-analytics/wizard-analytics.service';
import { DomainExpiryService } from '../domains/domain-expiry.service';
import { DomainsService } from '../domains/domains.service';
import { EmailVerificationService } from '../member-profile/email-verification.service';
import { CostsService } from '../platform/costs/costs.service';
import { AlertasDeCostoService } from '../platform/costs/alertas-de-costo.service';
import { SearchConsoleService } from '../search-console/search-console.service';
import { TiktokService } from '../marketing/tiktok/tiktok.service';
import { InstagramService } from '../instagram/instagram.service';
import { InstagramPublicacionesService } from '../instagram/instagram-publicaciones.service';
import { InstagramComentariosService } from '../instagram/instagram-comentarios.service';
import { ReservasMantenimientoService } from '../reservas/reservas-mantenimiento.service';
import { ReservasRecordatoriosService } from '../reservas/reservas-recordatorios.service';
import { AlquileresSeriesService } from '../alquileres/alquileres-series.service';
import { WhatsappRecordatoriosService } from '../whatsapp/whatsapp-recordatorios.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { TurnosAvisosService } from '../reservas/turnos-avisos.service';
import { TurnosPendientesService } from '../reservas/turnos-pendientes.service';
import { PosAvisosService } from '../pos/pos-avisos.service';
import { ReservasPuntosService } from '../reservas/reservas-puntos.service';
import { ReservasMembresiasService } from '../reservas/reservas-membresias.service';
import { ReservasAvisosService } from '../reservas/reservas-avisos.service';
import { ReservasCalendariosService } from '../reservas/calendarios/reservas-calendarios.service';
import { WhatsappVentasService } from '../marketing/whatsapp-ventas/whatsapp-ventas.service';
import { SeguimientoService } from '../platform/seguimiento/seguimiento.service';
import { AvisoPagoWhatsappService } from '../marketing/whatsapp-ventas/aviso-pago.service';
import { AvisoPedidoWhatsappService } from '../marketing/whatsapp-ventas/aviso-pedido.service';
import { WeeklyReportsService } from '../weekly-reports/weekly-reports.service';
import { CaptacionService } from '../marketing/captacion/captacion.service';
import { AnunciosGoogleAdsService } from '../google-ads/anuncios.service';
import { ConexionesService } from '../notificaciones-app/sistema/conexiones.service';
import { VigilanciaService } from '../notificaciones-app/vigilancia/vigilancia.service';
import type { Falla, Paso } from '../notificaciones-app/vigilancia/tareas';
import { ArcaService } from '../arca/arca.service';
import { PaywayLotes } from '../pos-cobros/payway.lotes';

/**
 * Reemplazo de los @Cron() que tenía el backend antes de migrar a Cloud Run.
 *
 * En Railway (una VM siempre prendida) un @Cron in-process funcionaba bien.
 * En Cloud Run, con el servicio escalando a 0 entre requests para no pagar
 * una instancia siempre activa (ver DEPLOYMENT.md § Cron jobs y costos), un
 * cron in-process deja de ser confiable — si no hay tráfico a las 3am, no
 * hay instancia viva para dispararlo.
 *
 * La solución: estos endpoints hacen lo mismo que hacían los @Cron de
 * antes, pero deben ser DISPARADOS por algo externo — Cloud Scheduler le
 * pega a cada uno vía HTTP a los horarios correspondientes. Cloud Run
 * "despierta" el servicio para atender esa request como cualquier otra,
 * corre el trabajo, y puede volver a apagarse.
 *
 * Van juntos en SOLO 3 endpoints (no 4) a propósito: Cloud Scheduler tiene
 * 3 jobs gratis por cuenta/mes, el 4to en adelante cuesta US$0.10/mes cada
 * uno. Para quedar en US$0 extra, "reconcileOverdueSubscriptions" (antes
 * 3am) y "cleanupExpiredPendingSignups" (antes 4am) se agruparon en un
 * único disparo de madrugada — no hay ninguna razón de negocio para que
 * corran en horarios distintos, solo coincidencia de cuándo se escribieron.
 *
 * No requieren el JWT normal (@Public()) porque Cloud Scheduler no tiene una
 * sesión de member/customer — en cambio se protegen con un secret
 * compartido (ver InternalCronSecretGuard).
 *
 * Los tres pasan por CronRunsService: Cloud Scheduler REINTENTA cuando una
 * corrida falla o tarda de más, y sin una marca persistente el reintento
 * repetía el trabajo entero — el resumen diario le mandaba el mail dos veces
 * a cada negocio. Ahora cada ventana (el día, la semana) se procesa una sola
 * vez, y dos disparos simultáneos no se pisan (auditoría interna 09/09).
 */
@Controller('internal-cron')
@Public()
@UseGuards(InternalCronSecretGuard)
export class InternalCronController {
  private readonly logger = new Logger(InternalCronController.name);

  // Si se cortó nuestro WhatsApp, Instagram o Mercado Pago. No va en el constructor: los specs lo arman contando sus argumentos.
  @Optional()
  @Inject(ConexionesService)
  private readonly conexiones?: ConexionesService;

  // Los avisos al teléfono del equipo que salen de controlar algo: quién espera respuesta, qué falló acá y los resúmenes.
  @Optional()
  @Inject(VigilanciaService)
  private readonly vigilancia?: VigilanciaService;

  // Facturación ARCA: habilita a los negocios que esperaban que se aceptara su delegación. Fuera del constructor, igual que los de arriba.
  @Optional()
  @Inject(ArcaService)
  private readonly arca?: ArcaService;

  // El WhatsApp con "Pagar ahora" a quien se le vence el plan y paga a mano. Fuera del constructor, igual que los de arriba.
  @Optional()
  @Inject(AvisoPagoWhatsappService)
  private readonly avisoPago?: AvisoPagoWhatsappService;

  // Punto de venta: cierra el lote de los posnet de Payway que quedaron sin cerrar. Fuera del constructor, igual que los de arriba.
  @Optional()
  @Inject(PaywayLotes)
  private readonly lotesPayway?: PaywayLotes;

  // Los correos del punto de venta. Fuera del constructor, igual que los de arriba.
  @Optional()
  @Inject(PosAvisosService)
  private readonly posAvisos?: PosAvisosService;

  // Las plantillas de superadmin → Seguimiento, pedidas a Meta antes de que alguien las use. Fuera del constructor, igual que los de arriba.
  @Optional()
  @Inject(SeguimientoService)
  private readonly seguimiento?: SeguimientoService;

  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly notifications: NotificationsService,
    private readonly wizardAnalytics: WizardAnalyticsService,
    private readonly corridas: CronRunsService,
    // Último y opcional, como AuditService en los demás servicios: los specs
    // anteriores a la retención construyen el controller con cuatro argumentos.
    // En la app real Nest lo inyecta siempre (está en providers del módulo).
    private readonly retencionLogs?: RetencionLogsService,
    // Vencimiento de dominios comprados (hallazgo `dominios-comprados-sin-
    // renovacion`): aviso a cada owner a los 30 y a los 7 días. Opcional por
    // el mismo motivo que retencionLogs (specs viejos con menos argumentos).
    private readonly domainExpiry?: DomainExpiryService,
    // Recordatorios de verificación de correo (a los 7, 3 y 1 días restantes).
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly emailVerification?: EmailVerificationService,
    // Fechas de la demo pública al día (ver demo/demo-fechas.service.ts).
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly demoFechas?: DemoFechasService,
    // Sincronización diaria de costos de proveedores (pantalla Costos del super admin).
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly costs?: CostsService,
    // Alertas de los límites de gasto, justo después del sync de costos.
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly alertasDeCosto?: AlertasDeCostoService,
    // Search Console: reintenta verificar dominios propios y envía los sitemaps de las tiendas.
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly searchConsole?: SearchConsoleService,
    // Renovación del token de Instagram (dura 60 días). Opcional por la misma razón de
    // compatibilidad con specs unitarios.
    private readonly instagram?: InstagramService,
    // TikTok de marketing: renueva el token de acceso (dura 24 h) para que la conexión no se corte.
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly tiktok?: TiktokService,
    // Difusión: publicaciones programadas y moderación de comentarios de Instagram (cada pocos minutos).
    // Opcionales por la misma razón de compatibilidad con specs unitarios.
    private readonly instagramPublicaciones?: InstagramPublicacionesService,
    private readonly instagramComentarios?: InstagramComentariosService,
    // Reservas: vence las retenidas que pasaron su tiempo (cada 5 minutos, colgado del mismo disparo).
    // Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly reservasMantenimiento?: ReservasMantenimientoService,
    // Reservas: calendarios externos (Airbnb). Cada 5 minutos se bajan los que toca (uno cada 30 minutos, de a
    // pocos por corrida). Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly reservasCalendarios?: ReservasCalendariosService,
    // Dominios propios pendientes: se verifican solos (cada 5 minutos, colgado del mismo disparo) en vez de
    // esperar a que el dueño toque "Verificar". Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly domains?: DomainsService,
    // Turnos fijos de Alquileres: las semanas que faltan. Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly alquileresSeries?: AlquileresSeriesService,
    // Recordatorios de reservas por email (cada 5 minutos, colgado del mismo disparo). Último y opcional, como los anteriores.
    private readonly reservasRecordatorios?: ReservasRecordatoriosService,
    // Recordatorios por WhatsApp (con email de respaldo) y la revisión de las plantillas en Meta. Últimos y opcionales.
    private readonly whatsappRecordatorios?: WhatsappRecordatoriosService,
    private readonly whatsapp?: WhatsappService,
    // Alta de tiendas por WhatsApp: el "¿seguimos?" a quien la dejó por la mitad. Opcional, como los anteriores
    // (test/unit/reservas-recordatorios.unit-spec.ts arma el controller contando desde el final).
    private readonly whatsappVentas?: WhatsappVentasService,
    // Reporte semanal del dueño con link (los lunes, por WhatsApp desde el número de la empresa). Último y opcional.
    private readonly weeklyReports?: WeeklyReportsService,
    // Captación de tiendas por WhatsApp: a lo sumo un mensaje por corrida. Último y opcional.
    private readonly captacion?: CaptacionService,
    // Las plantillas del aviso de pedido nuevo al dueño. Opcional por la misma razón de compatibilidad con specs unitarios.
    private readonly avisoPedido?: AvisoPedidoWhatsappService,
    // Los correos de Turnos que salen a la mañana (los turnos de hoy, la semana) y al día siguiente (gracias por venir).
    private readonly turnosAvisos?: TurnosAvisosService,
    private readonly reservasAvisos?: ReservasAvisosService,
    // El aviso de puntos por vencer de Turnos.
    private readonly puntos?: ReservasPuntosService,
    // El aviso de membresías por vencer de Turnos.
    private readonly membresias?: ReservasMembresiasService,
    // Los turnos sin confirmar y las señas sin pagar de Turnos.
    private readonly turnosPendientes?: TurnosPendientesService,
    // Traslados: pausa los anuncios de Google de las páginas que se cayeron.
    private readonly googleAds?: AnunciosGoogleAdsService,
  ) {}

  // Antes: @Cron(EVERY_DAY_AT_3AM) + @Cron(EVERY_DAY_AT_4AM), por separado.
  // Cloud Scheduler: 1 solo job, todos los días a las 3am.
  @Post('nightly-subscriptions-maintenance')
  async nightlySubscriptionsMaintenance() {
    this.logger.log('Disparado por Cloud Scheduler: mantenimiento nocturno de suscripciones');
    return this.corridas.correrUnaVez(
      'nightly-subscriptions-maintenance',
      CronRunsService.claveDelDia(),
      async () => {
        const fallas: Falla[] = [];
        // Antes que la mora: un link de activación pagado cuya confirmación se
        // perdió tiene que activarse acá, no terminar en una suspensión.
        try {
          await this.subscriptions.rescatarActivacionesPendientes();
        } catch (e) {
          this.noSalio(fallas, 'Links de activación pendientes', e);
        }
        await this.subscriptions.reconcileOverdueSubscriptions();
        await this.subscriptions.processLifecycleNotices();
        // Después de las suspensiones de arriba y antes del borrado definitivo, que se lleva la conexión con Google.
        try {
          await this.googleAds?.pausarSinPagina();
        } catch (e) {
          this.logger.error(`Anuncios de Google: no se pudo correr — ${describeError(e)}`);
        }
        await this.subscriptions.processCancellationWindow();
        await this.subscriptions.cleanupExpiredPendingSignups();
        // Descuentos de activación a medias: devolver el precio de lista tras el
        // primer cobro, o cerrar los que ya no tienen sentido. Con su propio
        // try/catch: un fallo acá no puede voltear el resto del mantenimiento.
        try {
          await this.subscriptions.reconciliarDescuentosDeActivacion();
        } catch (e) {
          this.noSalio(fallas, 'Descuentos de activación', e);
        }
        // Colgado de este mismo disparo, no de un job nuevo: Cloud Scheduler da 3
        // jobs gratis y ya están los 3 usados (ver comentario de arriba). Etiquetar
        // de qué habla la gente con Orbi no tiene urgencia horaria — nadie lo mira
        // hasta que abre el tablero del super panel.
        await this.wizardAnalytics.classifyPendingTurns();
        // Retención de la analítica del wizard (auditoría interna 10/09, ítem
        // api.wizard-analytics). Mismo disparo por el mismo motivo.
        await this.wizardAnalytics.purgarAntiguos();
        // Retención de platform_admin_logs, audit_logs y email_logs (auditoría
        // interna, hallazgo logs-sin-retencion). Va última y con su propio
        // try/catch: es limpieza, no negocio. Si falla, se anota y mañana lo
        // vuelve a intentar — no tiene que marcar la corrida entera como
        // fallida ni hacer que Cloud Scheduler reintente lo que ya se hizo.
        try {
          await this.retencionLogs?.purgar();
        } catch (e) {
          this.noSalio(fallas, 'Retención de logs', e);
        }
        // Dominios comprados por vencer (hallazgo `dominios-comprados-sin-
        // renovacion`): mismo disparo y mismo criterio que la retención. Si el
        // barrido entero tira, se anota sin marcar la corrida como fallida; un
        // aviso que no salió se reintenta la noche siguiente porque solo cuenta
        // como avisado un envío SENT (ver DomainExpiryService).
        try {
          await this.domainExpiry?.avisarVencimientos();
        } catch (e) {
          this.noSalio(fallas, 'Vencimiento de dominios', e);
        }
        // Recordatorios de verificación de email pendientes (a los 7, 3 y 1 días restantes):
        // mismo disparo y mismo criterio que los dominios y la retención. Idempotente por email_logs.
        try {
          await this.emailVerification?.avisarRecordatorios();
        } catch (e) {
          this.noSalio(fallas, 'Recordatorios de verificación de email', e);
        }
        // Demo pública: las fechas de sus datos avanzan con el calendario, así
        // sus reportes nunca se vacían. Mismo criterio: si falla, se anota.
        try {
          await this.demoFechas?.ponerAlDia();
        } catch (e) {
          this.noSalio(fallas, 'Fechas de la demo', e);
        }
        // Costos de proveedores (Cloudflare, Gemini, Groq, Resend…): deja el snapshot del
        // mes al día sin depender de que alguien apriete "Sincronizar". Mismo criterio:
        // si falla, se anota sin marcar la corrida como fallida.
        try {
          await this.costs?.syncAll();
          // Con el snapshot del mes recién actualizado: crea la alerta de cada
          // umbral de los límites que se cruzó (una vez por mes).
          await this.alertasDeCosto?.revisar();
        } catch (e) {
          this.noSalio(fallas, 'Sincronización de costos', e);
        }
        // Search Console: reintenta los dominios propios que no pudieron verificarse y le
        // envía a Google el sitemap de las tiendas que todavía no lo tienen. Mismo criterio:
        // si falla, se anota sin marcar la corrida como fallida.
        try {
          await this.searchConsole?.mantenimientoNocturno();
        } catch (e) {
          this.noSalio(fallas, 'Search Console', e);
        }
        // Tokens de Instagram por vencer: se renuevan antes de los 60 días; si no, todas
        // las conexiones se cortarían a la vez. Mismo criterio: si falla, se anota.
        try {
          const r = await this.instagram?.renovarTokens();
          if (r && (r.renovadas || r.desconectadas || r.fallidas)) this.logger.log(`Tokens de Instagram: ${JSON.stringify(r)}`);
        } catch (e) {
          this.noSalio(fallas, 'Tokens de Instagram', e);
        }
        // Token de TikTok de marketing: el servicio ya no tira (si falla, queda en su propio log).
        await this.tiktok?.renovarTokens();
        await this.vigilancia?.deLaNoche(fallas);
      },
    );
  }

  // Difusión → Publicaciones: cada 5 minutos lanza las publicaciones de Instagram programadas que ya llegaron a su
  // hora, sigue avanzando las que se están procesando y modera los comentarios de los negocios que lo pidieron.
  // No pasa por correrUnaVez a propósito: es un disparo frecuente e idempotente (cada publicación se toma con un
  // candado propio en la base), no una tarea de una vez por ventana.
  @Post('instagram-cada-5-minutos')
  async instagramCada5Minutos() {
    const fallas: Falla[] = [];
    try {
      return await this.loDeCada5Minutos(fallas);
    } catch (e) {
      // Es lo único sin su propio catch, y frena todo lo que sigue.
      fallas.push({ paso: 'Publicaciones de Instagram', error: describeError(e) });
      throw e;
    } finally {
      // Al final, con todo lo de los negocios ya hecho. Nunca tira.
      await this.vigilancia?.revisar(fallas);
    }
  }

  private async loDeCada5Minutos(fallas: Falla[]) {
    const publicaciones = await this.instagramPublicaciones?.procesarPendientes();
    let moderacion: { negocios: number; ocultados: number } | undefined;
    try {
      moderacion = await this.instagramComentarios?.moderarTodos();
    } catch (e) {
      this.noSalio(fallas, 'Moderación de comentarios de Instagram', e);
    }
    if (publicaciones && (publicaciones.lanzadas || publicaciones.falladas || publicaciones.avanzadas)) {
      this.logger.log(`Instagram programadas: ${JSON.stringify(publicaciones)}`);
    }
    // Facturación ARCA: quien ya tiene la delegación aceptada y su punto de venta queda habilitado solo.
    try {
      const arca = await this.arca?.habilitarPendientes();
      if (arca?.habilitados) this.logger.log(`ARCA: ${arca.habilitados} negocio(s) habilitado(s)`);
    } catch (e) {
      this.noSalio(fallas, 'Habilitación de ARCA', e);
    }
    // Punto de venta: sin cerrar el lote, Payway no les acredita a los comercios lo que cobraron.
    try {
      await this.lotesPayway?.cerrarPendientes();
    } catch (e) {
      this.noSalio(fallas, 'Cierre de lote de Payway', e);
    }
    // Reservas retenidas vencidas → VENCIDA. Nada de la integridad depende de esto (el motor las vence
    // antes de contar): es prolijidad del estado y del historial. Si falla, se anota y sigue.
    let reservas: { vencidas: number } | undefined;
    try {
      reservas = await this.reservasMantenimiento?.vencerRetenidas();
    } catch (e) {
      this.noSalio(fallas, 'Reservas retenidas vencidas', e);
    }
    // Alquileres: avisa a quien le queda un día para la seña y libera las que no la pagaron en 48 horas.
    try {
      await this.reservasMantenimiento?.liberarSinSena();
    } catch (e) {
      this.noSalio(fallas, 'Reservas sin seña', e);
    }
    // Quien esperaba un horario que ya empezó sale de la lista de espera: prolijidad, igual que lo de arriba.
    try {
      await this.reservasMantenimiento?.cerrarEsperasPasadas();
    } catch (e) {
      this.noSalio(fallas, 'Esperas de horarios pasados', e);
    }
    // Turnos fijos de Alquileres: cada serie se revisa una vez por día y se le crean las semanas que faltan, de a pocas
    // por corrida. Una que falla queda anotada en el log y no frena a las demás.
    try {
      await this.alquileresSeries?.extenderPendientes();
    } catch (e) {
      this.logger.error(`Turnos fijos de Alquileres: no se pudo correr — ${describeError(e)}`);
    }
    // Dominios propios que esperan DNS o certificado → ACTIVE apenas estén listos (ver
    // DomainsService.verificarPendientes). Mismo criterio: si falla, se anota y sigue.
    let dominios: { revisados: number; activados: string[] } | undefined;
    try {
      dominios = await this.domains?.verificarPendientes();
      if (dominios?.activados.length) this.logger.log(`Dominios activados solos: ${dominios.activados.join(', ')}`);
    } catch (e) {
      this.noSalio(fallas, 'Verificación automática de dominios', e);
    }
    // Calendarios externos de reservas (Airbnb): los que no se bajan hace 30 minutos, de a 5 por corrida.
    // Una descarga que falla queda anotada en su calendario; si se rompe la corrida entera, se anota acá y sigue.
    let calendarios: { revisados: number; conError: number } | undefined;
    try {
      calendarios = await this.reservasCalendarios?.sincronizarVencidos();
      if (calendarios?.conError) this.logger.warn(`Calendarios externos: ${calendarios.conError} de ${calendarios.revisados} no se pudieron bajar`);
    } catch (e) {
      this.noSalio(fallas, 'Calendarios externos de reservas', e);
    }
    // Recordatorios de reservas por email, las horas antes que eligió cada negocio. Si falla, se anota y sigue.
    let recordatorios: { enviados: number; salteados: number } | undefined;
    try {
      recordatorios = await this.reservasRecordatorios?.enviarPendientes();
    } catch (e) {
      this.noSalio(fallas, 'Recordatorios de reservas', e);
    }
    // Turnos: los que siguen sin confirmar y las señas que no entraron. Va después de los recordatorios: ese correo ya dice
    // que falta la seña.
    try {
      await this.turnosPendientes?.revisar();
    } catch (e) {
      this.noSalio(fallas, 'Turnos pendientes', e);
    }
    // Primero se pregunta a Meta por las plantillas en revisión, así una que se aprobó ya se usa en esta corrida.
    let plantillas: { revisadas: number; cambiaron: number } | undefined;
    let porWhatsapp: Awaited<ReturnType<WhatsappRecordatoriosService['enviarPendientes']>> | undefined;
    try {
      plantillas = await this.whatsapp?.revisarPlantillasPendientes();
      porWhatsapp = await this.whatsappRecordatorios?.enviarPendientes();
    } catch (e) {
      this.noSalio(fallas, 'Recordatorios por WhatsApp', e);
    }
    // "Te toca volver" (Avanzado de Turnos): a quienes ya pasó el tiempo que el negocio dijo para su servicio.
    try {
      await this.whatsappRecordatorios?.avisarParaVolver();
    } catch (e) {
      this.noSalio(fallas, '"Te toca volver"', e);
    }
    // Los mensajes de después del turno que el dueño dejó saliendo solos (Gracias por venir, No vino, Cancelado).
    try {
      await this.whatsappRecordatorios?.avisarCambiosDeTurno();
    } catch (e) {
      this.noSalio(fallas, 'Mensajes de turnos por WhatsApp', e);
    }
    await this.correosDeLaManana(new Date(), fallas);
    // WhatsApp de la empresa: un solo mensaje a quien dejó de contestar (o dejó el alta por la mitad), dentro de las 24 h
    // (texto común, sin plantilla ni costo). Mismo criterio: si falla, se anota y sigue.
    let charlasRetomadas: { enviados: number } | undefined;
    try {
      charlasRetomadas = await this.whatsappVentas?.retomarCharlas();
    } catch (e) {
      this.noSalio(fallas, 'Retomar charlas de WhatsApp', e);
    }
    // Quien creó su tienda por WhatsApp y dejó de contestar: al día siguiente sigue con el paso que le falta.
    let primerosPasos: { enviados: number } | undefined;
    try {
      primerosPasos = await this.whatsappVentas?.seguirPrimerosPasos();
    } catch (e) {
      this.noSalio(fallas, 'Primeros pasos por WhatsApp', e);
    }
    // La muestra con las fotos del comercio: sus tres seguimientos, y apagar las que vencieron.
    let muestras: { enviados: number; vencidas: number } | undefined;
    try {
      muestras = await this.whatsappVentas?.seguirMuestras();
    } catch (e) {
      this.noSalio(fallas, 'Muestras por WhatsApp', e);
    }
    // La plantilla del reporte semanal se pide a Meta apenas existe la API nueva, no recién el lunes: así llega
    // aprobada al primer envío. Una vez creada es una lectura de la base (el lunes ya no la vuelve a pedir).
    let plantillaReporte: string | null | undefined;
    try {
      plantillaReporte = await this.weeklyReports?.prepararPlantilla();
    } catch (e) {
      this.noSalio(fallas, 'Plantilla del reporte semanal', e);
    }
    // Lo mismo con las dos plantillas del aviso de pedido nuevo al dueño (envío a domicilio y retiro en el local).
    let plantillasPedido: Record<string, string> | undefined;
    try {
      plantillasPedido = await this.avisoPedido?.prepararPlantillas();
    } catch (e) {
      this.noSalio(fallas, 'Plantillas de pedido nuevo', e);
    }
    try {
      await this.seguimiento?.prepararPlantillas();
    } catch (e) {
      this.noSalio(fallas, 'Plantillas de seguimiento', e);
    }
    // A quien se le vence el plan y lo paga a mano: un WhatsApp con "Pagar ahora", que abre su link de pago.
    let avisosDePago: { enviados: number; plantilla: string | null } | undefined;
    try {
      avisosDePago = await this.avisoPago?.avisar();
      if (avisosDePago?.enviados) this.logger.log(`Avisos de pago por WhatsApp: ${avisosDePago.enviados}`);
    } catch (e) {
      this.noSalio(fallas, 'Aviso de pago por WhatsApp', e);
    }
    // El de antes, solo para quien creó su tienda por WhatsApp: sale mientras Meta no apruebe el de arriba.
    let pruebasVencidas: { enviados: number; plantilla: string | null } | undefined;
    try {
      pruebasVencidas = await this.whatsappVentas?.avisarPruebasVencidas();
      if (pruebasVencidas?.enviados) this.logger.log(`Pruebas vencidas avisadas por WhatsApp: ${pruebasVencidas.enviados}`);
    } catch (e) {
      this.noSalio(fallas, 'Aviso de pruebas vencidas por WhatsApp', e);
    }
    // Captación de tiendas: un mensaje por corrida y, después de las 20, el resumen del día una sola vez.
    let captacion: { enviados: number; motivo?: string } | undefined;
    try {
      captacion = await this.captacion?.enviarTanda();
      if (this.captacion?.tocaResumen()) {
        await this.corridas.correrUnaVez('captacion-resumen', CronRunsService.claveDelDia(), () => this.captacion!.resumenDelDia());
      }
    } catch (e) {
      this.noSalio(fallas, 'Captación por WhatsApp', e);
    }
    // Aviso a los dueños ("tu tienda se maneja por WhatsApp"): una sola vez, cuando Meta lo aprueba.
    try {
      if (await this.whatsappVentas?.avisoListoParaSalir()) {
        await this.corridas.correrUnaVez('aviso-duenos', 'unico', async () => {
          await this.whatsappVentas!.enviarAviso();
        });
      }
    } catch (e) {
      this.noSalio(fallas, 'Aviso a los dueños por WhatsApp', e);
    }
    // Después de la captación, que mira primero la calidad del número y dice si se frenó por eso. Nunca tira.
    await this.conexiones?.revisar();
    return { publicaciones, moderacion, reservas, dominios, calendarios, recordatorios, plantillas, porWhatsapp, charlasRetomadas, plantillaReporte, plantillasPedido, avisosDePago, pruebasVencidas, captacion, muestras, primerosPasos };
  }

  /**
   * Los correos con hora. El del punto de venta, a las 7. Los de Turnos: a las 7 los turnos de hoy, los lunes a las 8 la semana y a las 10 los de después del
   * turno de ayer y los puntos y las membresías por vencer. Cada uno una vez por día (o por semana); si a esa hora no se pudo, sale en la próxima corrida, pero
   * no después del mediodía: los turnos de hoy a la tarde ya no sirven.
   */
  private async correosDeLaManana(ahora = new Date(), fallas: Falla[] = []): Promise<void> {
    const hora = (ahora.getUTCHours() + 21) % 24;
    if (hora < 7 || hora >= 13) return;
    const dia = CronRunsService.claveDelDia(ahora);
    const esLunes = new Date(`${dia}T12:00:00Z`).getUTCDay() === 1;
    const tareas: [Paso, string, boolean, (() => Promise<unknown>) | undefined][] = [
      ['turnos-del-dia', dia, true, this.turnosAvisos && (() => this.turnosAvisos!.delDia(ahora))],
      ['turnos-semana', CronRunsService.claveDeLaSemana(ahora), esLunes && hora >= 8, this.turnosAvisos && (() => this.turnosAvisos!.deLaSemana(ahora))],
      ['turnos-despues', dia, hora >= 10, this.reservasAvisos && (() => this.reservasAvisos!.despuesDelTurno(ahora))],
      ['turnos-puntos', dia, hora >= 10, this.puntos && (() => this.puntos!.avisarVencimientos(ahora))],
      ['turnos-membresias', dia, hora >= 10, this.membresias && (() => this.membresias!.avisarVencimientos(ahora))],
      ['pos-manana', dia, true, this.posAvisos && (() => this.posAvisos!.aLaManana(ahora))],
      ['turnos-mostrador', dia, true, this.reservasMantenimiento && (() => this.reservasMantenimiento!.borrarPedidosViejos(ahora))],
    ];
    for (const [job, clave, toca, correr] of tareas) {
      if (!toca || !correr) continue;
      try {
        await this.corridas.correrUnaVez(job, clave, async () => { await correr(); });
      } catch (e) {
        this.noSalio(fallas, job, e);
      }
    }
  }

  // Antes: @Cron('0 22 * * *')
  @Post('resumen-diario')
  async resumenDiario() {
    this.logger.log('Disparado por Cloud Scheduler: resumenDiario');
    return this.corridas.correrUnaVez('resumen-diario', CronRunsService.claveDelDia(), () =>
      this.notifications.resumenDiario(),
    );
  }

  // Antes: @Cron('0 9 * * 1')
  @Post('reporte-semanal')
  async reporteSemanal() {
    this.logger.log('Disparado por Cloud Scheduler: reporteSemanal');
    return this.corridas.correrUnaVez('reporte-semanal', CronRunsService.claveDeLaSemana(), async () => {
      // Primero el reporte con link (y su WhatsApp); si falla, el aviso de siempre sale igual, sin link.
      let enlaces: Record<string, string> = {};
      try {
        const envio = await this.weeklyReports?.enviarSemana();
        enlaces = envio?.enlaces ?? {};
        if (envio) await this.vigilancia?.delReporteSemanal(envio);
      } catch (e) {
        this.logger.error(`Reporte semanal con link: no se pudo correr — ${describeError(e)}`);
        await this.vigilancia?.delReporteSemanal(null, describeError(e));
      }
      return this.notifications.reporteSemanal(enlaces);
    });
  }

  /** Un paso que falla no frena los demás: queda en el log y, si es de verdad, se le avisa al equipo (vigilancia/tareas.ts). */
  private noSalio(fallas: Falla[], paso: Paso, e: unknown): void {
    this.logger.error(`${paso}: no se pudo correr — ${describeError(e)}`);
    fallas.push({ paso, error: describeError(e) });
  }
}
