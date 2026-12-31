import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import sharp from 'sharp';
import { ENTRADA_IMAGEN } from '../common/utils/subida-imagen';
import { MIME_VIDEO_PERMITIDOS, EXTENSION_POR_MIME_VIDEO } from '../common/utils/subida-video';
import { Prisma } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { PAGINA_CAIDA, avisarYEsperar } from '../google-ads/eventos';
import { soloClientesReales } from '../customers/clientes-visibles';
import { cuitValido, limpiarCuit } from '../common/utils/cuit';
import { suspendidoPorPlataforma } from './suspension';
import { AuditService } from '../audit/audit.service';
import { SupabaseService } from '../supabase/supabase.service';
import { R2Service } from '../r2/r2.service';
import { BackgroundRemovalService } from '../background-removal/background-removal.service';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { UpdateBusinessConfigDto, CARRIERS, MAX_MONTO } from './dto/update-business-config.dto';
import { UpdateStorefrontConfigDto } from './dto/update-storefront-config.dto';
import { HOME_TEMPLATES_DISPONIBLES, SetHomeTemplateDto, SetTurismoTemplateDto, TURISMO_HOME_TEMPLATES, esPlantillaLibre } from './dto/set-home-template.dto';
import { UpdateNotificationConfigDto } from './dto/update-notification-config.dto';
import { NOTIFICATION_EVENTS } from '../notifications/notification-events';
import { TutorialStateDto, UpdateTutorialDto } from './dto/update-tutorial.dto';

const BUSINESS_LOGOS_BUCKET = 'business-logos';

// Fila de config creada con defaults en el onboarding: se considera "tocada"
// por el dueño si se guardó después de crearse. El segundo de margen cubre
// un create seguido de un update en la misma transacción.
const tocada = (fila: { createdAt: Date; updatedAt: Date }) =>
  fila.updatedAt.getTime() - fila.createdAt.getTime() > 1000;

// Postventa (tarea `postventa` de la segunda etapa del tutorial): son seis
// toggles que ya nacen con un valor, así que no sirve el truco de updatedAt
// — business_config la escriben también Negocio, Contacto, Pagos y Envíos.
// "Tocada" = alguno quedó distinto del default del schema, o sea que alguien
// entró a esa pantalla y decidió. Los defaults se repiten acá a propósito:
// si cambian en schema.prisma, cambian acá (no hay forma de leerlos en
// runtime desde el cliente de Prisma).
const POSTVENTA_DEFAULTS = {
  returnsEnabled: true,
  returnsCreditNoteEnabled: true,
  returnsMpRefundEnabled: false,
  cancellationsEnabled: true,
  cancellationsCreditNoteEnabled: false,
  cancellationsMpRefundEnabled: true,
} as const;

const postventaTocada = (config: Record<string, unknown>): boolean =>
  Object.entries(POSTVENTA_DEFAULTS).some(([campo, valor]) => config[campo] !== valor);

// Set cerrado de eventos y canales válidos para notification_config.matrix.
// No están enumerados como tabla en MODELO_DATOS_DEFINITIVO.md (es un JSON libre),
// así que este catálogo es una decisión tomada acá — ver resumen final.
// (La lista de eventos vive en notifications/notification-events.ts.)

// Canales vivos. WhatsApp se sacó (19/08): los avisos nunca llegaban de
// verdad — el despacho era un stub que solo logueaba — y tener el toggle
// prometía algo que el producto no hace. Sigue aceptándose en la ENTRADA por
// compatibilidad (matrices viejas guardadas con la clave), pero se ignora.
// Excepción (08/12): `reporte_semanal.whatsapp` es el interruptor "Reporte
// semanal por WhatsApp" (WeeklyReportsService): sin guardar, va prendido.
const NOTIFICATION_CHANNELS = ['panel', 'email'] as const;
const NOTIFICATION_CHANNELS_LEGACY = ['whatsapp'] as const;
// `nuevo_pedido.whatsapp_orbi` (19/12): "Pedidos nuevos por WhatsApp" (AvisoPedidoWhatsappService). Sin guardar, va prendido.
// Con clave propia porque hay matrices viejas con `nuevo_pedido.whatsapp: false`, de cuando ese canal no hacía nada.
const CANAL_PEDIDO_POR_WHATSAPP = 'whatsapp_orbi';
// El celular (app de Órbita, 07/12): opcional porque las matrices guardadas
// antes no lo traen; si viene, tiene que ser booleano. Ausente = el default de
// cada evento (CELULAR_POR_DEFECTO en notificaciones-app/avisos.ts).
const NOTIFICATION_CHANNELS_OPCIONALES = ['app'] as const;

@Injectable()
export class BusinessesService {
  private readonly logger = new Logger(BusinessesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly supabase: SupabaseService,
    private readonly backgroundRemoval: BackgroundRemovalService,
    private readonly r2: R2Service,
    // Registro de auditoría de la zona peligrosa (ítem `api.audit`). Opcional
    // solo para los tests que construyen el service a mano.
    private readonly audit?: AuditService,
    // Traslados: con la página en pausa se pausan sus anuncios de Google (src/google-ads/eventos.ts).
    private readonly eventos?: EventEmitter2,
  ) {}

  // ── Negocio ──────────────────────────────────────────────────────────────

  async getMe(businessId: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    return this.toBusinessResponse(business);
  }

  // ── Tutorial de primeros pasos ─────────────────────────────────────────

  async getTutorial(businessId: string): Promise<{ tutorial: TutorialStateDto | null; cumplidas: string[] }> {
    const [
      business, config, mp, nCategorias, nProductos, sucursalConDireccion,
      nPedidos, nClientes, nPlantillas, nDescuentos, nMiembros, storefront, notificaciones,
      nPedidosMovidos, nDominios,
    ] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: { tutorial: true, name: true, industry: true, isActive: true, isPaused: true, mode: true },
      }),
      this.prisma.businessConfig.findUnique({
        where: { businessId },
        select: {
          enabledCarriers: true, carrierShippingCosts: true, freeShippingFrom: true, shippingPolicy: true,
          // Segunda etapa: contacto, redes y postventa.
          whatsapp: true, email: true, scheduleText: true,
          instagram: true, tiktok: true, facebook: true,
          returnsEnabled: true, returnsCreditNoteEnabled: true, returnsMpRefundEnabled: true,
          cancellationsEnabled: true, cancellationsCreditNoteEnabled: true, cancellationsMpRefundEnabled: true,
        },
      }),
      this.prisma.mpCredentials.findUnique({ where: { businessId }, select: { id: true } }),
      this.prisma.category.count({ where: { businessId } }),
      // deletedAt: null — si borró todos sus productos, la tarea deja de
      // estar cumplida (auditoría interna 09/09, ítem `api.prisma`).
      this.prisma.product.count({ where: { businessId, deletedAt: null } }),
      this.prisma.branch.findFirst({ where: { businessId, address: { not: null } }, select: { address: true } }),
      // ── Segunda etapa (ids = TAREAS_CHECKLIST_ETAPA2 en copy.ts) ──
      // Los tres con soft-delete se cuentan vivos: si borró todo, la tarea
      // vuelve a estar pendiente (mismo criterio que productos).
      this.prisma.order.count({ where: { businessId, deletedAt: null } }),
      this.prisma.customer.count({ where: { businessId, deletedAt: null, AND: [soloClientesReales] } }),
      this.prisma.messageTemplate.count({ where: { businessId } }),
      // Descuento automático o cupón (code null o no): cualquiera cumple.
      this.prisma.discount.count({ where: { businessId, deletedAt: null } }),
      // El dueño ya es member: más de uno = invitó a alguien (PENDING cuenta,
      // la tarea es "invitá", no "que acepte").
      this.prisma.member.count({ where: { businessId, bajaEn: null } }),
      // Apariencia y notificaciones se crean en el onboarding con defaults:
      // "tocada" = updatedAt distinto de createdAt (solo las escribe la
      // pantalla de Apariencia / Plantillas de Home, y la de Notificaciones).
      this.prisma.storefrontConfig.findUnique({
        where: { businessId },
        select: { homeTemplate: true, createdAt: true, updatedAt: true },
      }),
      this.prisma.notificationConfig.findUnique({ where: { businessId }, select: { createdAt: true, updatedAt: true } }),
      // "Movió un pedido": estados a los que SOLO se llega cambiándolo a mano
      // en el panel. CONFIRMED queda afuera (lo pone el pago aprobado) y
      // COMPLETED también (un pedido de mostrador NACE así, y cargarlo es la
      // tarea anterior): si no, la tarea se tildaría sola sin haberla hecho.
      this.prisma.order.count({
        where: { businessId, deletedAt: null, status: { in: ['PREPARING', 'SHIPPED', 'DELIVERED'] } },
      }),
      // Dominio propio: comprado desde el panel o conectado (DomainSource).
      // Cualquier estado cuenta — la tarea es "ponete tu dirección", no
      // "esperá a que termine de propagar el DNS".
      this.prisma.customDomain.count({ where: { businessId } }),
    ]);
    if (!business) throw new NotFoundException('Negocio no encontrado');

    // Tareas de la Checklist cumplidas DE VERDAD, deducidas del estado del
    // negocio (ids = TAREAS_CHECKLIST en apps/web .../tutoriales/copy.ts).
    // El panel las tilda solo; el tilde manual sigue existiendo para el resto.
    const costos = (config?.carrierShippingCosts ?? {}) as Record<string, unknown>;
    const algunCosto = Object.values(costos).some((v) => typeof v === 'number' && v > 0);
    const cumplidas: string[] = [];
    if (business.name.trim() && business.industry.trim() && sucursalConDireccion?.address?.trim()) cumplidas.push('negocio');
    if (mp) cumplidas.push('mp');
    if (nCategorias > 0) cumplidas.push('categorias');
    if (nProductos > 0) cumplidas.push('producto');
    if ((config?.enabledCarriers.length ?? 0) > 0 || algunCosto || config?.freeShippingFrom != null || config?.shippingPolicy?.trim()) {
      cumplidas.push('envios');
    }
    if (business.isActive && !business.isPaused) cumplidas.push('publicar');

    // ── Segunda etapa ──
    // En el mismo orden que TAREAS_CHECKLIST_ETAPA2 en copy.ts, para que las
    // dos listas se puedan leer una al lado de la otra.
    if (nPedidos > 0) cumplidas.push('pedidos');
    if (nPedidosMovidos > 0) cumplidas.push('estados');
    if (nClientes > 0) cumplidas.push('clientes');
    // Desde 2026-11 la vidriera también tiene Mensajes (vende por WhatsApp e
    // Instagram): las plantillas le sirven igual que a una tienda con checkout.
    if (nPlantillas > 0) cumplidas.push('plantillas');
    if (storefront && (storefront.homeTemplate !== null || tocada(storefront))) cumplidas.push('apariencia');
    if (config?.whatsapp?.trim() || config?.email?.trim() || config?.scheduleText?.trim()) cumplidas.push('contacto');
    if (config?.instagram?.trim() || config?.tiktok?.trim() || config?.facebook?.trim()) cumplidas.push('redes');
    if (nDescuentos > 0) cumplidas.push('descuentos');
    if (nDominios > 0) cumplidas.push('dominio');
    if (nMiembros > 1) cumplidas.push('equipo');
    if (notificaciones && tocada(notificaciones)) cumplidas.push('notificaciones');
    // Postventa no tiene un "cargá algo": son seis toggles que ya nacen con
    // un valor. Cumplida = alguno quedó distinto del default del schema, o
    // sea que alguien entró y decidió. En SHOWCASE se da por cumplida: una
    // vidriera no vende, así que no tiene devoluciones que configurar (mismo
    // criterio que `plantillas`).
    if (business.mode === 'SHOWCASE' || (config && postventaTocada(config))) cumplidas.push('postventa');
    // `herramientas`, `reportes` y `plan` no se detectan: mirar una pantalla
    // no deja rastro en la base. Se tildan a mano desde la tarjeta.

    // NULL = nunca se tocó: el panel lo interpreta como "arrancar desde cero".
    return { tutorial: (business.tutorial as TutorialStateDto | null) ?? null, cumplidas };
  }

  async updateTutorial(businessId: string, dto: UpdateTutorialDto): Promise<{ tutorial: TutorialStateDto }> {
    const { variante, fase, paso, hechas, minimizado, seccionesVistas, etapa } = dto.tutorial;
    // Se copia campo por campo: que a la base solo llegue el shape validado.
    // `etapa` solo si vino: guardar `etapa: undefined` en el JSONB sería
    // ruido, y "ausente" tiene significado propio para el panel.
    const tutorial: TutorialStateDto = { variante, fase, paso, hechas, minimizado, seccionesVistas, ...(etapa !== undefined ? { etapa } : {}) };
    await this.prisma.business.update({ where: { id: businessId }, data: { tutorial: { ...tutorial } } });
    return { tutorial };
  }

  async updateMe(businessId: string, dto: UpdateBusinessDto) {
    const business = await this.prisma.business.update({
      where: { id: businessId },
      data: {
        name: dto.name,
        industry: dto.industry,
        description: dto.description,
      },
    });
    return this.toBusinessResponse(business);
  }

  // Incluye los campos del wizard (RBT-293) para que el frontend pueda
  // rehidratar el estado si el usuario abandona y retoma el onboarding.
  private toBusinessResponse(business: {
    id: string;
    name: string;
    industry: string;
    description: string | null;
    subdomain: string;
    mode: string;
    isActive: boolean;
    isPaused: boolean;
    subrubros: string[];
    teamSize: string | null;
    operatesPhysical: boolean;
    operatesOnline: boolean;
    cancelledAt: Date | null;
    scheduledDeletionAt: Date | null;
  }) {
    return {
      id: business.id,
      name: business.name,
      industry: business.industry,
      description: business.description,
      subdomain: business.subdomain,
      mode: business.mode,
      isActive: business.isActive,
      isPaused: business.isPaused,
      subrubros: business.subrubros,
      teamSize: business.teamSize,
      operatesPhysical: business.operatesPhysical,
      operatesOnline: business.operatesOnline,
      // Cancelación voluntaria (RBT — ciclo de vida de suscripciones,
      // 2026-09): cancelledAt no nulo = dentro de la ventana de 60 días
      // reactivable; scheduledDeletionAt es la fecha del borrado definitivo.
      cancelledAt: business.cancelledAt,
      scheduledDeletionAt: business.scheduledDeletionAt,
    };
  }

  // Auditoría de seguridad (2026-09-08): antes esto solo hacía `isActive:
  // true` sin mirar nada más. Como `register-business` (RBT-291) es un
  // endpoint público que crea la cuenta SIN pasar por pago (el pago real pasa
  // por SubscriptionsService.confirmAndCreate/confirmPlanActivation), quien
  // fuera podía llamar register-business + publish directo y quedarse con una
  // tienda operativa gratis para siempre, sin ninguna fila en `Subscription`
  // (así que el cron de mora tampoco la alcanzaba nunca). El gate real de
  // "¿pagó o tiene una licencia de cortesía?" es la EXISTENCIA de la fila de
  // Subscription — la crea únicamente confirmAndCreate/confirmPlanActivation,
  // después de verificar el pago contra MercadoPago (o un código de descuento
  // del 100% ya validado). No se exige un `status` particular acá: un negocio
  // en PAST_DUE (mora, período de gracia) sigue pudiendo estar publicado —
  // eso lo maneja aparte el cron de mora vía `isPaused`, no `isActive`.
  async publish(businessId: string, actorId?: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { businessId },
      select: { id: true },
    });
    if (!subscription) {
      throw new ForbiddenException(
        'No se puede publicar la tienda: todavía no hay una suscripción activa para este negocio. Completá el pago (o la alta de cortesía) antes de publicar.',
      );
    }

    const business = await this.prisma.business.update({
      where: { id: businessId },
      data: { isActive: true },
    });
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'business', entityId: businessId, action: 'ACTIVATE',
      changes: [{ field: 'isActive', before: null, after: true }],
    });
    return { url: `https://${business.subdomain}.orbita.site`, published: business.isActive };
  }

  // Pausar la tienda es del dueño; levantar una SUSPENSIÓN no. Las dos cosas
  // usan el mismo `isPaused`, y antes este endpoint lo ponía en false sin
  // mirar nada más: una tienda suspendida por mora (cron) o por el super admin
  // volvía a estar en línea con un POST /business/pause { paused: false }, sin
  // pagar y sin que nadie la reactivara (auditoría interna 10/09, ítem
  // `api.businesses`). Pausar (paused: true) sigue permitido siempre.
  async pause(businessId: string, paused: boolean, actorId?: string) {
    if (!paused) {
      const suspension = await this.suspensionVigente(businessId);
      if (suspension === 'PLATAFORMA') {
        throw new ForbiddenException('Tu tienda está suspendida por Órbita. Escribinos desde Soporte para reactivarla.');
      }
      if (suspension === 'MORA') {
        throw new ForbiddenException(
          'Tu tienda está suspendida por falta de pago. Cuando se regularice la suscripción vuelve a estar en línea sola.',
        );
      }
    }

    const business = await this.prisma.business.update({
      where: { id: businessId },
      data: { isPaused: paused },
    });
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'business', entityId: businessId,
      action: paused ? 'DEACTIVATE' : 'ACTIVATE',
      changes: [{ field: 'isPaused', before: !paused, after: paused }],
    });
    if (paused) await avisarYEsperar(this.eventos, PAGINA_CAIDA, { businessId });
    return { isPaused: business.isPaused };
  }

  // PLATAFORMA = el super admin la suspendió y no la reactivó (ver
  // suspension.ts). MORA = la suscripción está SUSPENDED (gracia vencida o
  // cortesía vencida, lo pone el cron) o dada de baja. La primera gana: una
  // suspensión de la plataforma no se levanta pagando.
  async suspensionVigente(businessId: string): Promise<'PLATAFORMA' | 'MORA' | null> {
    if (await suspendidoPorPlataforma(this.prisma, businessId)) return 'PLATAFORMA';
    const sub = await this.prisma.subscription.findUnique({ where: { businessId }, select: { status: true } });
    if (sub && (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED')) return 'MORA';
    return null;
  }

  // (Fase 1 — Alex) Acá se cambia el modo de verdad. Reglas: si ya está en ese
  // modo no hace nada, y no te deja pasar a solo catálogo si hay pedidos online
  // sin terminar (para no dejar clientes colgados con la compra hecha). Hoy la
  // base no tiene pedidos así que pasa siempre, pero la regla ya queda lista
  // para cuando exista el módulo de pedidos.
  async changeMode(businessId: string, mode: 'FULL' | 'SHOWCASE', actorId?: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if (business.mode === mode) return this.toBusinessResponse(business); // idempotente

    if (mode === 'SHOWCASE') {
      const enCurso = await this.prisma.order.count({
        where: {
          businessId,
          channel: 'ONLINE',
          status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'SHIPPED'] },
          deletedAt: null,
        },
      });
      if (enCurso > 0) {
        throw new UnprocessableEntityException(
          `No se puede pasar a vidriera: hay ${enCurso} pedido(s) online sin resolver. Entregalos o cancelalos primero.`,
        );
      }
    }

    const updated = await this.prisma.business.update({
      where: { id: businessId },
      data: { mode },
    });
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'business', entityId: businessId, action: 'UPDATE',
      changes: [{ field: 'mode', before: business.mode, after: mode }],
    });
    return this.toBusinessResponse(updated);
  }

  // ── Config operativa (contacto, pagos, envíos, redes) ───────────────────

  async getConfig(businessId: string) {
    const config = await this.prisma.businessConfig.findUnique({ where: { businessId } });
    if (!config) throw new NotFoundException('Configuración no encontrada');
    return config;
  }

  async updateConfig(businessId: string, dto: UpdateBusinessConfigDto) {
    const current = await this.prisma.businessConfig.findUnique({ where: { businessId } });
    if (!current) throw new NotFoundException('Configuración no encontrada');

    // `acceptsTransfer` ("Coordinar por WhatsApp" en el checkout, antes
    // "Transferencia") ya NO exige transferAlias/transferCbu/transferHolder:
    // el negocio no muestra ningún dato bancario en el checkout, coordina el
    // pago directo por WhatsApp después de confirmado el pedido. Esos tres
    // campos siguen existiendo en el modelo (por si algún negocio los tenía
    // cargados de antes) pero ya no se piden ni se validan acá.

    // Mismo criterio: si devoluciones/cancelaciones están habilitadas, tiene
    // que haber al menos un método de reembolso posible — si no, el cliente
    // llega hasta pedirla y no hay nada que ofrecerle.
    const returnsEnabled = dto.returnsEnabled ?? current.returnsEnabled;
    const returnsCreditNoteEnabled = dto.returnsCreditNoteEnabled ?? current.returnsCreditNoteEnabled;
    const returnsMpRefundEnabled = dto.returnsMpRefundEnabled ?? current.returnsMpRefundEnabled;
    if (returnsEnabled && !returnsCreditNoteEnabled && !returnsMpRefundEnabled) {
      throw new BadRequestException(
        'Si las devoluciones están habilitadas, tiene que haber al menos un método de reembolso activo (nota de crédito o Mercado Pago)',
      );
    }
    const cancellationsEnabled = dto.cancellationsEnabled ?? current.cancellationsEnabled;
    const cancellationsCreditNoteEnabled = dto.cancellationsCreditNoteEnabled ?? current.cancellationsCreditNoteEnabled;
    const cancellationsMpRefundEnabled = dto.cancellationsMpRefundEnabled ?? current.cancellationsMpRefundEnabled;
    if (cancellationsEnabled && !cancellationsCreditNoteEnabled && !cancellationsMpRefundEnabled) {
      throw new BadRequestException(
        'Si las cancelaciones están habilitadas, tiene que haber al menos un método de reembolso activo (nota de crédito o Mercado Pago)',
      );
    }

    // `carrierShippingCosts` es un objeto de forma libre (Json) — class-validator
    // no puede validar claves/valores dinámicos con decoradores solos, así que
    // se valida acá a mano: claves dentro de la lista cerrada de transportistas,
    // valores numéricos y no negativos (mismo criterio que freeShippingFrom).
    if (dto.carrierShippingCosts) {
      for (const [carrier, costo] of Object.entries(dto.carrierShippingCosts)) {
        if (!(CARRIERS as readonly string[]).includes(carrier)) {
          throw new BadRequestException(`"${carrier}" no es un transportista válido`);
        }
        if (typeof costo !== 'number' || !Number.isFinite(costo) || costo < 0 || costo > MAX_MONTO) {
          throw new BadRequestException(`El costo de envío de "${carrier}" tiene que ser un número entre 0 y ${MAX_MONTO}`);
        }
      }
    }

    // CUIT y razón social (hallazgo `legales-sin-cuit`): el CUIT llega con o
    // sin guiones, se guarda solo con los 11 dígitos y se rechaza si el
    // verificador no cierra; vacío borra. Van a `data` aparte del DTO porque
    // el valor guardado no es el que vino.
    const data: Record<string, unknown> = { ...dto };
    // null llega igual que '' (@IsOptional deja pasar null): los dos borran.
    if (dto.cuit !== undefined) {
      const digitos = limpiarCuit(dto.cuit ?? '');
      if (digitos === '') data.cuit = null;
      else if (!cuitValido(digitos)) throw new BadRequestException('El CUIT/CUIL no es válido: son 11 dígitos y el último tiene que ser el verificador');
      else data.cuit = digitos;
    }
    if (dto.legalName !== undefined) data.legalName = (dto.legalName ?? '').trim() || null;
    // Datos para transferir (alias, titular, entidad): se guardan sin espacios
    // sobrantes y vacío borra (null), así el checkout no muestra una fila en blanco.
    for (const campo of ['transferAlias', 'transferHolder', 'transferBank'] as const) {
      if (dto[campo] !== undefined) data[campo] = (dto[campo] ?? '').trim() || null;
    }

    return this.prisma.businessConfig.update({
      where: { businessId },
      data: data as Prisma.BusinessConfigUpdateInput,
    });
  }

  // ── Apariencia del storefront ────────────────────────────────────────────

  async uploadLogo(businessId: string, file: { buffer: Buffer; mimetype: string; originalname: string }) {
    const url = await this.uploadToStorage(businessId, file, 'No se pudo subir el logo');
    const config = await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: { logoUrl: url, faviconUrl: url },
    });
    return { logoUrl: config.logoUrl };
  }

  // Genérico: sube a Storage y devuelve la URL sin escribir en ningún campo
  // — el frontend decide si es el logo, el favicon, o la imagen de un slide
  // del hero (Apariencia guarda esa URL como parte de `heroSlides` JSON, no
  // hay una columna dedicada por slide). Mismo bucket que uploadLogo().
  //
  // removeBackground: solo lo usa el editor de slides del hero — corre el
  // modelo local ANTES de la conversión a webp de uploadToStorage(), nunca
  // codifica el resultado dos veces.
  async uploadStorefrontImage(
    businessId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string },
    removeBackground?: boolean,
  ) {
    // Quitar el fondo es del paquete Avanzado (y corre un modelo que consume
    // CPU): se revalidaba en las fotos de producto pero no acá, así que un
    // negocio sin el paquete lo usaba desde Apariencia. Mismo mensaje que
    // AddonGuard para que el panel lo reconozca (auditoría interna 10/09,
    // ítem `api.products`).
    if (removeBackground && !(await this.hasActiveAddon(businessId, 'ADVANCED'))) {
      throw new ForbiddenException('ADDON_REQUIRED:ADVANCED');
    }
    const buffer = removeBackground
      ? await this.backgroundRemoval.removeBackground(file.buffer, businessId)
      : file.buffer;
    const url = await this.uploadToStorage(businessId, { ...file, buffer }, 'No se pudo subir la imagen');
    return { url };
  }

  // Alternativa a pegar un link en la sección de video de Apariencia — y
  // reusado tal cual por products.controller.ts#uploadVideo para el video de
  // producto, mismo criterio en los dos, no hay nada específico de
  // Apariencia acá adentro. Sube el ARCHIVO tal cual, sin reencodear: a
  // diferencia de una imagen, no hay forma liviana de transcodificar video
  // en este backend, y no hace falta (el navegador reproduce cualquiera de
  // los cuatro formatos permitidos directo, sin plugins). El resultado es
  // una URL que termina en .mp4/.webm/etc — el storefront la trata como
  // "archivo directo", exacto mismo camino que si el dueño hubiera pegado
  // esa URL a mano (ver parseVideoEmbed, apps/web/src/lib/storefront/utils.ts).
  //
  // Cloudflare R2, NO Supabase Storage (a diferencia de las imágenes, que
  // siguen en Supabase — ver uploadStorefrontImage/uploadToStorage más
  // abajo): pedido explícito de Ale el 16/09 para manejar mejor la
  // capacidad de almacenamiento de video, que pesa mucho más que las fotos
  // y en R2 no se cobra por egress. Cada negocio tiene su propio prefijo
  // (`${businessId}/...`), igual que ya hacía con Supabase — un negocio
  // nunca puede pisar ni listar los videos de otro.
  async uploadStorefrontVideo(businessId: string, file: { buffer: Buffer; mimetype: string; originalname: string }) {
    const path = this.pathDeVideo(businessId, file.mimetype);
    const url = await this.r2.upload(path, file.buffer, file.mimetype);
    return { url };
  }

  // Mismo `${businessId}/${uuid}.${ext}` que uploadStorefrontVideo(), pero sin
  // recibir el archivo: acá el que va a existir todavía no llegó al backend,
  // así que solo se valida el mimetype QUE EL NAVEGADOR DICE que va a subir.
  // No es una garantía — el navegador podría mentir sobre el Content-Type del
  // PUT directo a R2 — pero es la misma confianza que ya existía: el
  // multer/FileInterceptor de uploadStorefrontVideo tampoco mira los bytes,
  // valida `file.mimetype`, que también lo arma el navegador.
  private pathDeVideo(businessId: string, mimetype: string): string {
    if (!MIME_VIDEO_PERMITIDOS.includes(mimetype)) {
      throw new BadRequestException('El archivo tiene que ser un video (mp4, webm, ogg o mov)');
    }
    const ext = EXTENSION_POR_MIME_VIDEO[mimetype] ?? 'mp4';
    return `${businessId}/${randomUUID()}.${ext}`;
  }

  // La URL firmada para que el navegador suba el video DIRECTO a R2 (ver
  // R2Service.presignUpload — por qué existe, junto a uploadStorefrontVideo
  // de arriba: ese camino buferiza el archivo entero en la memoria del
  // backend, y un tope de 40 MB existía justamente para no tirar abajo la
  // instancia con eso). `publicUrl` ya viene resuelta: el frontend no
  // necesita un segundo viaje al backend para enterarse de dónde quedó.
  async presignStorefrontVideo(businessId: string, mimetype: string) {
    const path = this.pathDeVideo(businessId, mimetype);
    const uploadUrl = await this.r2.presignUpload(path, mimetype);
    return { uploadUrl, publicUrl: this.r2.publicUrlDe(path) };
  }

  // Todas las imágenes de Apariencia (logo, favicon, slides del hero) se
  // convierten a webp acá — nunca se persiste el formato original, mismo
  // criterio que ProductsService.addImage() para fotos de producto. webp
  // soporta canal alfa, así que no rompe transparencia si la imagen ya viene
  // sin fondo (ver BackgroundRemovalService).
  private async uploadToStorage(
    businessId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string },
    errorPrefix: string,
  ): Promise<string> {
    let webpBuffer: Buffer;
    try {
      // Con tope de píxeles: el archivo ya viene acotado a 10 MB, pero un PNG
      // chico puede declarar cientos de megapíxeles (auditoría interna 10/09,
      // ítem api.background-removal). .rotate() auto-orienta según EXIF.
      webpBuffer = await sharp(file.buffer, ENTRADA_IMAGEN).rotate().webp({ quality: 82 }).toBuffer();
    } catch {
      throw new BadRequestException(`${errorPrefix}: el archivo no es una imagen válida, está corrupto o supera los 60 megapíxeles`);
    }

    const path = `${businessId}/${randomUUID()}.webp`;

    const { error: uploadError } = await this.supabase.adminClient.storage
      .from(BUSINESS_LOGOS_BUCKET)
      .upload(path, webpBuffer, { contentType: 'image/webp', upsert: false });
    // El mensaje de Supabase (nombre del bucket, políticas, cuotas) va al log,
    // no a la respuesta: antes viajaba tal cual al panel (auditoría interna
    // 10/09, ítem `api.businesses`, verificación 7).
    if (uploadError) {
      this.logger.error(`Subida a ${BUSINESS_LOGOS_BUCKET} falló para ${businessId}: ${uploadError.message}`);
      throw new ServiceUnavailableException(`${errorPrefix}: el almacenamiento no respondió, probá de nuevo en un rato`);
    }

    const { data: publicUrl } = this.supabase.adminClient.storage
      .from(BUSINESS_LOGOS_BUCKET)
      .getPublicUrl(path);
    return publicUrl.publicUrl;
  }

  async getAppearance(businessId: string) {
    const config = await this.prisma.storefrontConfig.findUnique({ where: { businessId } });
    if (!config) throw new NotFoundException('Configuración de apariencia no encontrada');
    return this.toAppearanceResponse(config);
  }

  async updateAppearance(businessId: string, dto: UpdateStorefrontConfigDto) {
    const current = await this.prisma.storefrontConfig.findUnique({ where: { businessId } });
    if (!current) throw new NotFoundException('Configuración de apariencia no encontrada');

    const { showReviews, heroSlides, headerLinks, statsBar, brands, videos, homeTemplateData, ...rest } = dto;
    const faviconUrl = dto.logoUrl !== undefined ? (dto.faviconUrl ?? dto.logoUrl) : dto.faviconUrl;
    const config = await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: {
        ...rest,
        ...(faviconUrl !== undefined ? { faviconUrl } : {}),
        ...(showReviews !== undefined ? { showRating: showReviews } : {}),
        ...(heroSlides !== undefined ? { heroSlides: heroSlides as object[] } : {}),
        ...(headerLinks !== undefined ? { headerLinks: headerLinks as object[] } : {}),
        ...(statsBar !== undefined ? { statsBar: statsBar as object[] } : {}),
        ...(brands !== undefined ? { brands: brands as object[] } : {}),
        ...(videos !== undefined ? { videos: videos as object[] } : {}),
        // Mismo casteo que los de arriba: Prisma pide un JSON indexable y una
        // clase DTO no lo es (ya validada por class-validator a esta altura).
        ...(homeTemplateData !== undefined ? { homeTemplateData: homeTemplateData as object } : {}),
      },
    });
    return this.toAppearanceResponse(config);
  }

  // Enganche real de una plantilla de Home (paquete Avanzado) — separado del
  // PUT general a propósito: es un cambio de MODO (qué layout dibuja el
  // storefront), no una edición de contenido. Lo COMÚN a todas las plantillas
  // (heroSlides/statsBar/shippingText) se sigue leyendo de los mismos campos
  // de storefrontConfig, así que activar/desactivar acá no los toca: solo
  // mueve el puntero de cuál layout los dibuja. Lo que es propio de UNA
  // plantilla (el cupón de Vidriera) vive aparte, en homeTemplateData, y
  // tampoco se borra al cambiar de plantilla — si el dueño vuelve a la
  // anterior, se lo encuentra como lo había dejado.
  // Los gates de setHomeTemplate (ver el controller). Mismos mensajes que
  // PermissionsGuard y AddonGuard, que el panel ya reconoce.
  async puedeElegirPlantilla(member: { businessId: string; roleName: string; permissions: string[] }, template: string | null) {
    const libre = esPlantillaLibre(template);
    const tiene = (p: string) => member.roleName === 'owner' || member.permissions.includes(p);
    if (libre ? !(tiene('config.edit') || tiene('advanced.manage')) : !tiene('advanced.manage')) {
      throw new ForbiddenException(`Permiso requerido: ${libre ? 'config.edit' : 'advanced.manage'}`);
    }
    if (!libre && !(await this.hasActiveAddon(member.businessId, 'ADVANCED'))) {
      throw new ForbiddenException('ADDON_REQUIRED:ADVANCED');
    }
  }

  async setHomeTemplate(businessId: string, dto: SetHomeTemplateDto) {
    const current = await this.prisma.storefrontConfig.findUnique({ where: { businessId } });
    if (!current) throw new NotFoundException('Configuración de apariencia no encontrada');
    if (dto.template !== null && !HOME_TEMPLATES_DISPONIBLES.includes(dto.template as (typeof HOME_TEMPLATES_DISPONIBLES)[number])) {
      throw new BadRequestException(`Plantilla desconocida: ${dto.template}`);
    }

    // El hero de UNA plantilla avanzada se dibuja SIEMPRE a pantalla completa
    // (ninguna lee imageStyle/imagePosition/bgPattern/bgColor — ver
    // plantillas/homes.tsx y plantillaReal.ts en el front, que ignoran esos
    // campos por completo). Si el dueño había dejado un slide en "imagen
    // centrada" desde Apariencia clásica, esa configuración quedaba pegada al
    // activar la plantilla — mezclando ahí un diseño que ese editor ni
    // siquiera deja tocar (soloTexto, reportado con captura). Al activar
    // CUALQUIER plantilla se reinicia el estilo de los sliders existentes a
    // imagen completa sin diseño encima; título/subtítulo/CTA/imagen no se
    // tocan. Al desactivar (dto.template === null) no se toca nada: el dueño
    // vuelve a Apariencia clásica y arma el diseño desde ahí, de cero.
    const heroSlides = dto.template !== null && Array.isArray(current.heroSlides)
      ? (current.heroSlides as Prisma.JsonArray).map((s) => ({
          ...(s as Record<string, unknown>),
          imageStyle: 'full',
          imagePosition: 'right',
          bgPattern: 'none',
          bgPatternScope: 'image',
          bgColor: '',
        })) as object[]
      : undefined;

    const config = await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: { homeTemplate: dto.template, ...(heroSlides ? { heroSlides } : {}) },
    });
    return this.toAppearanceResponse(config);
  }

  async setTurismoTemplate(businessId: string, dto: SetTurismoTemplateDto) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { industry: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if ((business.industry ?? '').toLowerCase() !== 'turismo') {
      throw new ForbiddenException('Estas plantillas son solo para negocios del rubro Traslados');
    }
    if (!TURISMO_HOME_TEMPLATES.includes(dto.template)) {
      throw new BadRequestException(`Plantilla de turismo desconocida: ${dto.template}`);
    }
    const config = await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: { homeTemplate: dto.template },
    });
    return this.toAppearanceResponse(config);
  }

  async updateTurismoSobreNosotros(
    businessId: string,
    dto: { sobreTexto?: string; sobreImagen?: string },
  ) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { industry: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if ((business.industry ?? '').toLowerCase() !== 'turismo') {
      throw new ForbiddenException('Esta sección es solo para negocios del rubro Traslados');
    }
    const current = await this.prisma.storefrontConfig.findUnique({
      where: { businessId },
      select: { homeTemplateData: true },
    });
    if (!current) throw new NotFoundException('Configuración de apariencia no encontrada');

    const actualData =
      current.homeTemplateData && typeof current.homeTemplateData === 'object' && !Array.isArray(current.homeTemplateData)
        ? (current.homeTemplateData as Record<string, unknown>)
        : {};
    const actualSecciones =
      actualData.secciones && typeof actualData.secciones === 'object' && !Array.isArray(actualData.secciones)
        ? (actualData.secciones as Record<string, Record<string, string>>)
        : {};
    const actualSobre =
      actualSecciones.turismoSobreMi && typeof actualSecciones.turismoSobreMi === 'object'
        ? { ...actualSecciones.turismoSobreMi }
        : {};

    if (dto.sobreTexto !== undefined) actualSobre.texto = dto.sobreTexto.trim();
    if (dto.sobreImagen !== undefined) actualSobre.imagen = dto.sobreImagen.trim();

    const nextHomeTemplateData = {
      ...actualData,
      secciones: {
        ...actualSecciones,
        turismoSobreMi: actualSobre,
      },
    };

    await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: { homeTemplateData: nextHomeTemplateData as Prisma.InputJsonValue },
    });

    return {
      sobreTexto: actualSobre.texto ?? '',
      sobreImagen: actualSobre.imagen ?? '',
    };
  }

  async gestionarTurismoChoferes(
    businessId: string,
    dto: {
      accion: 'activar' | 'desactivar' | 'agregar' | 'actualizar' | 'eliminar';
      nombre?: string;
      vehiculo?: string;
      descripcion?: string;
      foto?: string;
      idiomas?: string;
      whatsapp?: string;
      titulo?: string;
      subtitulo?: string;
    },
  ) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { industry: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if ((business.industry ?? '').toLowerCase() !== 'turismo') {
      throw new ForbiddenException('La sección Choferes es solo para negocios del rubro Traslados');
    }
    const current = await this.prisma.storefrontConfig.findUnique({
      where: { businessId },
      select: { homeTemplateData: true },
    });
    if (!current) throw new NotFoundException('Configuración de apariencia no encontrada');

    const MAX_CHOFERES = 12;
    const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const actualData =
      current.homeTemplateData && typeof current.homeTemplateData === 'object' && !Array.isArray(current.homeTemplateData)
        ? (current.homeTemplateData as Record<string, unknown>)
        : {};
    const actualSecciones =
      actualData.secciones && typeof actualData.secciones === 'object' && !Array.isArray(actualData.secciones)
        ? (actualData.secciones as Record<string, Record<string, string>>)
        : {};

    const choferesMeta = { ...(actualSecciones.turismoChoferes ?? {}) };
    let activo = choferesMeta.activo === 'true';
    const lista: {
      id: string;
      nombre: string;
      vehiculo: string;
      descripcion: string;
      foto: string;
      whatsapp: string;
      idiomas: string;
    }[] = [];
    for (let i = 0; i < MAX_CHOFERES; i++) {
      const ch = actualSecciones[`turismoChofer_${i}`];
      if (!ch || typeof ch !== 'object') continue;
      const n = (ch.nombre ?? '').trim();
      const f = (ch.foto ?? '').trim();
      if (!n && !f) continue;
      lista.push({
        id: (ch.id ?? '').trim() || `chofer-${i + 1}`,
        nombre: n,
        vehiculo: (ch.vehiculo ?? '').trim(),
        descripcion: (ch.descripcion ?? '').trim(),
        foto: f,
        whatsapp: (ch.whatsapp ?? '').trim(),
        idiomas: (ch.idiomas ?? '').trim(),
      });
    }

    const buscarIdx = (nombre?: string) => {
      const objetivo = norm(nombre ?? '');
      if (!objetivo) return -1;
      return lista.findIndex((c) => norm(c.nombre) === objetivo);
    };

    if (dto.accion === 'activar') {
      activo = true;
    } else if (dto.accion === 'desactivar') {
      activo = false;
    } else if (dto.accion === 'agregar') {
      activo = true;
      const nombreLimpio = (dto.nombre ?? '').trim();
      if (!nombreLimpio) throw new BadRequestException('Indicá el nombre del chofer.');
      const idx = buscarIdx(nombreLimpio);
      if (idx >= 0) {
        lista[idx] = {
          ...lista[idx],
          ...(dto.vehiculo !== undefined ? { vehiculo: dto.vehiculo.trim() } : {}),
          ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion.trim() } : {}),
          ...(dto.foto !== undefined ? { foto: dto.foto.trim() } : {}),
          ...(dto.idiomas !== undefined ? { idiomas: dto.idiomas.trim() } : {}),
          ...(dto.whatsapp !== undefined ? { whatsapp: dto.whatsapp.trim() } : {}),
        };
      } else {
        if (lista.length >= MAX_CHOFERES) {
          throw new BadRequestException(`Podés cargar hasta ${MAX_CHOFERES} choferes.`);
        }
        lista.push({
          id: `chofer-${Date.now()}`,
          nombre: nombreLimpio.slice(0, 80),
          vehiculo: (dto.vehiculo ?? '').trim().slice(0, 100),
          descripcion: (dto.descripcion ?? '').trim().slice(0, 280),
          foto: (dto.foto ?? '').trim().slice(0, 1000),
          whatsapp: (dto.whatsapp ?? '').trim().slice(0, 30),
          idiomas: (dto.idiomas ?? '').trim().slice(0, 50),
        });
      }
    } else if (dto.accion === 'actualizar') {
      const idx = buscarIdx(dto.nombre);
      if (idx < 0) throw new NotFoundException('No encontré ese chofer en la lista.');
      lista[idx] = {
        ...lista[idx],
        ...(dto.vehiculo !== undefined ? { vehiculo: dto.vehiculo.trim().slice(0, 100) } : {}),
        ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion.trim().slice(0, 280) } : {}),
        ...(dto.foto !== undefined ? { foto: dto.foto.trim().slice(0, 1000) } : {}),
        ...(dto.idiomas !== undefined ? { idiomas: dto.idiomas.trim().slice(0, 50) } : {}),
        ...(dto.whatsapp !== undefined ? { whatsapp: dto.whatsapp.trim().slice(0, 30) } : {}),
      };
    } else if (dto.accion === 'eliminar') {
      const idx = buscarIdx(dto.nombre);
      if (idx < 0) throw new NotFoundException('No encontré ese chofer en la lista.');
      lista.splice(idx, 1);
    }

    const secLimpias: Record<string, Record<string, string>> = {};
    for (const [k, v] of Object.entries(actualSecciones)) {
      if (!/^turismoChofer_\d+$/.test(k)) secLimpias[k] = v;
    }
    const choferesSec: Record<string, Record<string, string>> = {};
    lista.forEach((c, i) => {
      choferesSec[`turismoChofer_${i}`] = c;
    });

    const nextHomeTemplateData = {
      ...actualData,
      secciones: {
        ...secLimpias,
        turismoChoferes: {
          activo: activo ? 'true' : 'false',
          titulo: (dto.titulo ?? choferesMeta.titulo ?? 'Nuestro equipo de choferes').trim(),
          subtitulo: (
            dto.subtitulo ??
            choferesMeta.subtitulo ??
            'Conocé a quienes manejan.'
          ).trim(),
          cantidad: String(lista.length),
        },
        ...choferesSec,
      },
    };

    await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: { homeTemplateData: nextHomeTemplateData as Prisma.InputJsonValue },
    });

    return { activo, total: lista.length, choferes: lista };
  }

  /**
   * La flota de un negocio de Traslados, desde Orbi (el panel guarda directo la apariencia, TurismoVehiculos.tsx). Vive en
   * `homeTemplateData.secciones` como `turismoVehiculo_0..11`, con los mismos campos que lee la web (tipos.ts).
   */
  async gestionarTurismoVehiculos(
    businessId: string,
    dto: {
      accion: 'agregar' | 'actualizar' | 'eliminar';
      nombre: string;
      nombreNuevo?: string;
      pasajeros?: number;
      valijas?: number;
      aire?: boolean;
      detalle?: string;
      foto?: string;
      fotoInterior?: string;
    },
  ) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if ((business.industry ?? '').toLowerCase() !== 'turismo') {
      throw new ForbiddenException('Los vehículos son solo para negocios del rubro Traslados');
    }
    const current = await this.prisma.storefrontConfig.findUnique({ where: { businessId }, select: { homeTemplateData: true } });
    if (!current) throw new NotFoundException('Configuración de apariencia no encontrada');

    const MAX_VEHICULOS = 12;
    const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
    const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const datos = esObjeto(current.homeTemplateData) ? current.homeTemplateData : {};
    const secciones = (esObjeto(datos.secciones) ? datos.secciones : {}) as Record<string, Record<string, string>>;

    const resto: Record<string, Record<string, string>> = {};
    const flota: Record<string, string>[] = [];
    for (const [k, v] of Object.entries(secciones)) if (!/^turismoVehiculo_\d+$/.test(k)) resto[k] = v;
    for (let i = 0; i < MAX_VEHICULOS; i++) {
      const v = secciones[`turismoVehiculo_${i}`];
      if (esObjeto(v) && (v.nombre || v.foto)) flota.push({ ...v, id: v.id || `vehiculo-${i + 1}` });
    }

    const buscar = (nombre: string) => flota.findIndex((v) => norm(v.nombre ?? '') === norm(nombre));
    const cambios: Record<string, string> = {
      ...(dto.pasajeros !== undefined ? { pasajeros: dto.pasajeros > 0 ? String(dto.pasajeros) : '' } : {}),
      ...(dto.valijas !== undefined ? { valijas: dto.valijas > 0 ? String(dto.valijas) : '' } : {}),
      ...(dto.aire !== undefined ? { aire: String(dto.aire) } : {}),
      ...(dto.detalle !== undefined ? { detalle: dto.detalle.trim().slice(0, 200) } : {}),
      ...(dto.foto !== undefined ? { foto: dto.foto.trim() } : {}),
      ...(dto.fotoInterior !== undefined ? { foto2: dto.fotoInterior.trim() } : {}),
    };
    const nombre = dto.nombre.trim().slice(0, 80);
    if (!nombre) throw new BadRequestException('Decime la marca y el modelo del vehículo.');
    const idx = buscar(nombre);

    if (dto.accion === 'agregar') {
      // No se pisa el que ya está: pueden tener dos autos iguales.
      if (idx >= 0) throw new BadRequestException(`Ya tenés un vehículo llamado "${flota[idx].nombre}". Si es otro igual, ponele algo que lo distinga, como el color.`);
      if (flota.length >= MAX_VEHICULOS) throw new BadRequestException(`Podés mostrar hasta ${MAX_VEHICULOS} vehículos. Para sumar otro, sacá uno.`);
      flota.push({ id: `vehiculo-${Date.now()}`, foto: '', foto2: '', pasajeros: '', valijas: '', aire: 'false', detalle: '', ...cambios, nombre });
    } else {
      if (idx < 0) throw new NotFoundException(`No encontré "${nombre}" entre tus vehículos.`);
      if (dto.accion === 'eliminar') flota.splice(idx, 1);
      else flota[idx] = { ...flota[idx], ...cambios, ...(dto.nombreNuevo?.trim() ? { nombre: dto.nombreNuevo.trim().slice(0, 80) } : {}) };
    }

    flota.forEach((v, i) => { resto[`turismoVehiculo_${i}`] = v; });
    await this.prisma.storefrontConfig.update({
      where: { businessId },
      data: { homeTemplateData: { ...datos, secciones: resto } as Prisma.InputJsonValue },
    });
    return { total: flota.length, vehiculos: flota.map((v) => v.nombre) };
  }

  // El schema mapea el toggle como `showRating`; la API lo expone como `showReviews`
  // (ver nota en CONTRATO_API.md sobre el renombre showRating → showReviews).
  private toAppearanceResponse(config: {
    showRating: boolean;
    [key: string]: unknown;
  }) {
    const { showRating, ...rest } = config;
    return { ...rest, showReviews: showRating };
  }

  // ── Add-ons (paquete "Avanzado") ─────────────────────────────────────────
  // Lectura simple para que el panel sepa si mostrar el módulo desbloqueado
  // o con overlay de upgrade — el gate real de cada endpoint vive en
  // AddonGuard (ver requires-addon.decorator.ts), esto es solo para la UI.
  async getAddons(businessId: string) {
    const [advanced, business] = await Promise.all([
      this.prisma.businessAddon.findFirst({
        where: {
          businessId,
          type: 'ADVANCED',
          isActive: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { expiresAt: true },
      }),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { flashSaleEnabled: true } }),
    ]);
    return {
      advanced: !!advanced,
      advancedExpiresAt: advanced?.expiresAt ?? null,
      // Interruptor de "Oferta relámpago" (tarjeta de Avanzado): viaja acá
      // porque el formulario de Descuentos ya pide esto para saber si
      // ofrecer el tipo, y así lo resuelve en una sola consulta.
      flashSaleEnabled: business?.flashSaleEnabled ?? false,
    };
  }

  async hasActiveAddon(businessId: string, type: string): Promise<boolean> {
    const addon = await this.prisma.businessAddon.findFirst({
      where: {
        businessId,
        type,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    });
    return !!addon;
  }

  // ── Notificaciones ───────────────────────────────────────────────────────

  async getNotifications(businessId: string) {
    const config = await this.prisma.notificationConfig.findUnique({ where: { businessId } });
    if (!config) throw new NotFoundException('Configuración de notificaciones no encontrada');
    return { matrix: config.matrix };
  }

  async updateNotifications(businessId: string, dto: UpdateNotificationConfigDto) {
    this.validateNotificationMatrix(dto.matrix);

    const config = await this.prisma.notificationConfig.update({
      where: { businessId },
      data: { matrix: dto.matrix },
    });
    return { matrix: config.matrix };
  }

  private validateNotificationMatrix(
    matrix: Record<string, { panel: boolean; email: boolean; app?: boolean; whatsapp?: boolean; whatsapp_orbi?: boolean }>,
  ) {
    for (const [event, channels] of Object.entries(matrix)) {
      if (!NOTIFICATION_EVENTS.includes(event as (typeof NOTIFICATION_EVENTS)[number])) {
        throw new BadRequestException(
          `Evento de notificación desconocido: "${event}". Eventos válidos: ${NOTIFICATION_EVENTS.join(', ')}`,
        );
      }
      if (typeof channels !== 'object' || channels === null) {
        throw new BadRequestException(`El evento "${event}" debe mapear a un objeto de canales`);
      }
      for (const channel of NOTIFICATION_CHANNELS) {
        if (typeof channels[channel] !== 'boolean') {
          throw new BadRequestException(
            `El evento "${event}" requiere el canal "${channel}" como booleano`,
          );
        }
      }
      if (channels.whatsapp_orbi !== undefined && typeof channels.whatsapp_orbi !== 'boolean') {
        throw new BadRequestException(`El evento "${event}" requiere el canal "${CANAL_PEDIDO_POR_WHATSAPP}" como booleano`);
      }
      for (const channel of NOTIFICATION_CHANNELS_OPCIONALES) {
        if (channel in channels && typeof channels[channel] !== 'boolean') {
          throw new BadRequestException(`El canal "${channel}" de "${event}" tiene que ser un booleano`);
        }
      }
      const extraKeys = Object.keys(channels).filter(
        (k) =>
          !(event === 'nuevo_pedido' && k === CANAL_PEDIDO_POR_WHATSAPP) &&
          !NOTIFICATION_CHANNELS.includes(k as (typeof NOTIFICATION_CHANNELS)[number]) &&
          !NOTIFICATION_CHANNELS_OPCIONALES.includes(k as (typeof NOTIFICATION_CHANNELS_OPCIONALES)[number]) &&
          !NOTIFICATION_CHANNELS_LEGACY.includes(k as (typeof NOTIFICATION_CHANNELS_LEGACY)[number]),
      );
      if (extraKeys.length > 0) {
        throw new BadRequestException(
          `Canal(es) desconocido(s) en "${event}": ${extraKeys.join(', ')}. Canales válidos: ${[...NOTIFICATION_CHANNELS, ...NOTIFICATION_CHANNELS_OPCIONALES].join(', ')}`,
        );
      }
    }
  }
}
