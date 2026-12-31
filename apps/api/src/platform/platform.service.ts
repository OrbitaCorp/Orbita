import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import * as argon2 from 'argon2';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { PAGINA_CAIDA, avisarYEsperar } from '../google-ads/eventos';
import { MailService } from '../mail/mail.service';
import { ListBusinessesQueryDto } from './dto/list-businesses-query.dto';
import { FILTRO_CARTERA, SELECT_CARTERA, aFilaDeCartera } from './cartera';
import { SuspendBusinessDto } from './dto/suspend-business.dto';
import { GrantCompDto, UpdateCompDto } from './dto/grant-comp.dto';
import { UpsertPlatformAdminDto } from './dto/upsert-platform-admin.dto';
import { ResetAdminPasswordDto } from './dto/reset-admin-password.dto';
import { ChangeOwnPasswordDto } from './dto/change-own-password.dto';
import { tempPasswordHoras, vencimientoContrasenaTemporal } from '../common/utils/contrasena-temporal';
import { ListLogsQueryDto } from './dto/list-logs-query.dto';
import { SeriesQueryDto } from './dto/series-query.dto';
import { CreateDiscountCodeDto, UpdateDiscountCodeDto, SendDiscountOfferDto } from './dto/discount-code.dto';
import { CreatePriceCampaignDto, UpdatePriceCampaignDto, UpdatePlanPricesDto, UpdateTurnosPlanPricesDto } from './dto/price-campaign.dto';
import { ABIERTO_DE_FABRICA, LISTO, MODULOS_ALTA, esModuloAlta, leerModulosAlta } from '../onboarding/modulos-alta';
import { CLAVE_AVANZADO_INDEPENDIENTE, CLAVE_AVANZADO_TURNOS, claveTurnos, errorDePreciosTurnos, GRUPOS_TURNOS, PLANES_TURNOS, PRECIOS_TURNOS_POR_DEFECTO, type PreciosTurnos } from '../subscriptions/planes-turnos';
import { SubscriptionsService, type PlanKey } from '../subscriptions/subscriptions.service';
import { PlatformAdminLogService } from './platform-admin-log.service';
import { filtroDeModulo, moduloDe, type ModuloNegocio } from './modulos-negocio';

// Negocios que cuentan como clientes en las métricas del superadmin. Los de
// prueba del equipo (Business.isTest) y la demo pública (isDemo) siguen
// funcionando, pero no entran al resumen, a las series, a las suscripciones ni
// a los listados que se leen como "los negocios de la plataforma".
export const SOLO_REALES = { isTest: false, isDemo: false } satisfies Prisma.BusinessWhereInput;
const SOLO_DE_PRUEBA: Prisma.BusinessWhereInput = { OR: [{ isTest: true }, { isDemo: true }] };

const DAYS_30_MS = 30 * 24 * 60 * 60 * 1000;

// Mismo alfabeto que las temporales de Equipo: sin 0/O, 1/l/I, que se confunden al copiarlas de un mail.
const TEMP_PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

// Servicio del super panel (plataforma). Todo cross-tenant: NO filtra por
// businessId — es la vista de Órbita sobre TODOS los negocios. Protegido por
// PlatformAdminGuard a nivel controller.
@Injectable()
export class PlatformService {
  private readonly logger = new Logger(PlatformService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly subscriptions: SubscriptionsService,
    private readonly config: ConfigService,
    // Registro de los mails de prueba en platform_admin_logs (hallazgo
    // `auditoria-acciones-sin-registro`, parte 3). Las demás acciones de este
    // service escriben platformAdminLog en línea, dentro de su transacción;
    // esta no tiene transacción y no debe romper el envío si falla el insert.
    // Último y opcional solo para los tests que construyen con 4 argumentos.
    private readonly adminLog?: PlatformAdminLogService,
    private readonly eventos?: EventEmitter2,
  ) {}

  // ── Testeo de plantillas de email (RBT-607) — MailModule es @Global, no
  // hace falta importarlo en PlatformModule para inyectar MailService. ──────

  listMailTemplates() {
    return this.mail.listPreviewables();
  }

  previewMailTemplate(id: string) {
    return this.mail.previewTemplate(id);
  }

  // Antes solo quedaba en email_logs, sin QUIÉN lo mandó. Ahora cada prueba
  // registra plantilla, destinatario y si salió, también cuando Resend tira
  // (se registra y se vuelve a tirar: el 500 al panel sigue igual).
  async sendMailTest(id: string, to: string, adminId: string) {
    let sent: boolean;
    try {
      sent = await this.mail.sendPreview(id, to);
    } catch (e) {
      await this.adminLog?.mailPrueba({ adminId, template: id, to, sent: false, error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
    await this.adminLog?.mailPrueba({ adminId, template: id, to, sent });
    return { sent };
  }

  // ── Overview (KPIs globales) ────────────────────────────────────────────────
  async overview() {
    const now = new Date();
    const since30 = new Date(now.getTime() - DAYS_30_MS);
    const soon30 = new Date(now.getTime() + DAYS_30_MS);

    const [
      totalBusinesses,
      activeBusinesses,
      pausedBusinesses,
      draftBusinesses,
      byMode,
      byIndustry,
      subsByStatus,
      subsByOrigin,
      mrr,
      customDomainsBySource,
      domainsExpiringSoon,
      newLast30,
      testBusinesses,
    ] = await this.prisma.$transaction([
      this.prisma.business.count({ where: SOLO_REALES }),
      this.prisma.business.count({ where: { ...SOLO_REALES, isActive: true, isPaused: false } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, isActive: true, isPaused: true } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, isActive: false } }),
      this.prisma.business.groupBy({ by: ['mode'], where: SOLO_REALES, _count: { _all: true }, orderBy: { mode: 'asc' } }),
      this.prisma.business.groupBy({ by: ['industry'], where: SOLO_REALES, _count: { _all: true }, orderBy: { industry: 'asc' } }),
      this.prisma.subscription.groupBy({ by: ['status'], where: { business: SOLO_REALES }, _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.subscription.groupBy({ by: ['origin'], where: { business: SOLO_REALES }, _count: { _all: true }, orderBy: { origin: 'asc' } }),
      this.prisma.subscription.aggregate({ _sum: { amount: true }, where: { status: 'ACTIVE', origin: 'PAID', business: SOLO_REALES } }),
      this.prisma.customDomain.groupBy({ by: ['source'], where: { business: SOLO_REALES }, _count: { _all: true }, orderBy: { source: 'asc' } }),
      this.prisma.customDomain.count({ where: { source: 'PURCHASED', expiresAt: { lte: soon30, gte: now }, business: SOLO_REALES } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, createdAt: { gte: since30 } } }),
      this.prisma.business.count({ where: SOLO_DE_PRUEBA }),
    ]);

    // El tipado de `_count` en groupBy dentro de $transaction se ensancha
    // (quirk de Prisma), así que se lee de forma defensiva sobre unknown[].
    const countOf = (row: unknown): number => {
      const c = (row as { _count?: { _all?: number } | number })._count;
      return typeof c === 'number' ? c : (c?._all ?? 0);
    };
    const toMap = (rows: readonly unknown[], key: string): Record<string, number> =>
      Object.fromEntries(rows.map((row) => [String((row as Record<string, unknown>)[key]), countOf(row)]));

    return {
      businesses: {
        total: totalBusinesses,
        active: activeBusinesses,
        paused: pausedBusinesses,
        draft: draftBusinesses,
        newLast30Days: newLast30,
        // Aparte de los de arriba: no están sumados en ninguna cifra.
        test: testBusinesses,
        byMode: toMap(byMode, 'mode'),
        byIndustry: (byIndustry as readonly unknown[])
          .map((row) => ({ industry: String((row as Record<string, unknown>).industry), count: countOf(row) }))
          .sort((a, b) => b.count - a.count),
      },
      subscriptions: {
        byStatus: toMap(subsByStatus, 'status'),
        byOrigin: toMap(subsByOrigin, 'origin'),
        mrr: Number(mrr._sum.amount ?? 0),
        currency: 'ARS',
      },
      domains: {
        // Cada negocio ocupa un subdominio en orbita.site (tier gratis).
        subdomainsInUse: totalBusinesses,
        customBySource: toMap(customDomainsBySource, 'source'), // PURCHASED = vendidos por Órbita
        expiringSoon: domainsExpiringSoon,
      },
      generatedAt: now.toISOString(),
    };
  }

  // ── Lista de negocios ───────────────────────────────────────────────────────
  async listBusinesses(q: ListBusinessesQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    const where: Prisma.BusinessWhereInput = {};
    // Por defecto solo los reales; los de prueba se piden aparte (o todos juntos).
    const tipo = q.tipo ?? 'reales';
    if (tipo === 'reales') Object.assign(where, SOLO_REALES);
    if (q.search) {
      where.OR = [
        { name: { contains: q.search, mode: 'insensitive' } },
        { subdomain: { contains: q.search, mode: 'insensitive' } },
        { industry: { contains: q.search, mode: 'insensitive' } },
      ];
    }
    if (q.status === 'draft') where.isActive = false;
    if (q.status === 'active') Object.assign(where, { isActive: true, isPaused: false });
    if (q.status === 'paused') Object.assign(where, { isActive: true, isPaused: true });
    if (q.mode) where.mode = q.mode;
    if (q.subscription === 'NONE') where.subscription = { is: null };
    else if (q.subscription) where.subscription = { status: q.subscription };
    if (q.modulo) Object.assign(where, filtroDeModulo(q.modulo));

    // El OR del buscador y el OR de "de prueba" no pueden convivir en el mismo nivel.
    const filtro: Prisma.BusinessWhereInput = tipo === 'pruebas' ? { AND: [where, SOLO_DE_PRUEBA] } : where;
    // Cuántos hay de cada módulo dentro del tipo elegido (reales o de prueba), sin el buscador ni el filtro de módulo.
    const delTipo: Prisma.BusinessWhereInput = tipo === 'reales' ? SOLO_REALES : tipo === 'pruebas' ? SOLO_DE_PRUEBA : {};
    const deModulo = (m: ModuloNegocio) => this.prisma.business.count({ where: { AND: [delTipo, filtroDeModulo(m)] } });

    const [rows, total, reales, pruebas, tiendas, turnos, alquileres, gimnasios, pos] = await this.prisma.$transaction([
      this.prisma.business.findMany({
        where: filtro,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          subscription: { select: { status: true, plan: true, origin: true, amount: true, currentPeriodEnd: true } },
          members: {
            where: { role: { name: 'owner' } },
            select: { name: true, email: true, lastAccessAt: true },
            take: 1,
          },
          customDomains: { select: { domain: true, status: true, source: true } },
          reservasConfig: { select: { modulo: true } },
          posConfig: { select: { businessId: true } },
          _count: { select: { products: true, orders: true, customers: true } },
        },
      }),
      this.prisma.business.count({ where: filtro }),
      this.prisma.business.count({ where: SOLO_REALES }),
      this.prisma.business.count({ where: SOLO_DE_PRUEBA }),
      deModulo('TIENDA'),
      deModulo('TURNOS'),
      deModulo('ALQUILERES'),
      deModulo('GIMNASIO'),
      deModulo('POS'),
    ]);

    return {
      data: rows.map((b) => ({
        id: b.id,
        name: b.name,
        esPrueba: b.isTest || b.isDemo,
        modulo: moduloDe(b.reservasConfig, b.posConfig),
        subdomain: b.subdomain,
        industry: b.industry,
        mode: b.mode,
        status: !b.isActive ? 'draft' : b.isPaused ? 'paused' : 'active',
        createdAt: b.createdAt,
        owner: b.members[0] ?? null,
        subscription: b.subscription
          ? {
              status: b.subscription.status,
              plan: b.subscription.plan,
              origin: b.subscription.origin,
              amount: Number(b.subscription.amount),
              currentPeriodEnd: b.subscription.currentPeriodEnd,
            }
          : null,
        customDomain: b.customDomains[0]?.domain ?? null,
        counts: { products: b._count.products, orders: b._count.orders, customers: b._count.customers },
      })),
      total,
      page,
      limit,
      tipos: { reales, pruebas },
      modulos: { TIENDA: tiendas, TURNOS: turnos, ALQUILERES: alquileres, GIMNASIO: gimnasios, POS: pos },
    };
  }

  // ── La cartera (lo que ve de los negocios el rol MARKETING, y también el resto del equipo) ──
  // Los negocios reales con su plan, si pagan y renovaron, cómo vienen armando, cómo venden, su tamaño y su contacto,
  // sin plata: ver cartera.ts. Van todos juntos, sin paginar, como Seguimiento: la pantalla filtra y cuenta sobre el total.
  async cartera() {
    const ahora = new Date();
    const [rows, correos] = await Promise.all([
      this.prisma.business.findMany({
        where: FILTRO_CARTERA,
        orderBy: { createdAt: 'desc' },
        select: SELECT_CARTERA,
      }),
      // La última vez que el equipo le escribió a cada negocio. Los correos no tienen relación con el negocio (el
      // historial no se rompe si se borra), así que se agrupan aparte.
      this.prisma.platformOutboundMail.groupBy({
        by: ['businessId'],
        where: { businessId: { not: null }, status: { not: 'FAILED' } },
        _max: { createdAt: true },
      }),
    ]);
    const ultimoCorreo = new Map(correos.map((c) => [c.businessId, c._max.createdAt]));
    return { data: rows.map((b) => aFilaDeCartera(b, ahora, ultimoCorreo.get(b.id) ?? null)), total: rows.length };
  }

  // ── Detalle de un negocio ───────────────────────────────────────────────────
  async getBusiness(businessId: string) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: {
        subscription: {
          include: {
            payments: { orderBy: { createdAt: 'desc' }, take: 12 },
            grantedByAdmin: { select: { name: true, email: true } },
          },
        },
        members: {
          where: { bajaEn: null },
          include: { role: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        },
        customDomains: true,
        branches: { select: { id: true, name: true, isDefault: true } },
        _count: { select: { products: true, orders: true, customers: true } },
      },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    const now = new Date();
    const since30 = new Date(now.getTime() - DAYS_30_MS);
    const [salesAllTime, salesLast30, logs] = await this.prisma.$transaction([
      this.prisma.order.aggregate({
        _sum: { total: true },
        _count: true,
        where: { businessId, status: { not: 'CANCELLED' }, deletedAt: null },
      }),
      this.prisma.order.aggregate({
        _sum: { total: true },
        _count: true,
        where: { businessId, status: { not: 'CANCELLED' }, deletedAt: null, createdAt: { gte: since30 } },
      }),
      this.prisma.platformAdminLog.findMany({
        where: { targetType: 'business', targetId: businessId },
        include: { admin: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const sub = business.subscription;
    return {
      id: business.id,
      name: business.name,
      industry: business.industry,
      subrubros: business.subrubros,
      description: business.description,
      subdomain: business.subdomain,
      mode: business.mode,
      status: !business.isActive ? 'draft' : business.isPaused ? 'paused' : 'active',
      // Moderación: la tienda sigue en línea pero Órbita no la ofrece a Google ni al directorio.
      hiddenFromSearch: business.hiddenFromSearch,
      hiddenFromSearchReason: business.hiddenFromSearchReason,
      // De prueba: sigue funcionando pero no cuenta en las métricas (ver SOLO_REALES).
      isTest: business.isTest,
      isDemo: business.isDemo,
      operatesPhysical: business.operatesPhysical,
      operatesOnline: business.operatesOnline,
      teamSize: business.teamSize,
      createdAt: business.createdAt,
      team: business.members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        role: m.role.name,
        status: m.status,
        lastAccessAt: m.lastAccessAt,
        emailVerified: m.emailVerified,
      })),
      branches: business.branches,
      subscription: sub
        ? {
            status: sub.status,
            plan: sub.plan,
            // Solo Turnos: el plan que eligió en el alta (independiente | equipo | centro).
            turnosPlan: sub.turnosPlan,
            turnosAvanzado: sub.turnosAvanzado,
            origin: sub.origin,
            amount: Number(sub.amount),
            currency: sub.currency,
            currentPeriodStart: sub.currentPeriodStart,
            currentPeriodEnd: sub.currentPeriodEnd,
            grantReason: sub.grantReason,
            grantedBy: sub.grantedByAdmin,
            payments: sub.payments.map((p) => ({
              id: p.id,
              amount: Number(p.amount),
              status: p.status,
              periodStart: p.periodStart,
              periodEnd: p.periodEnd,
              paidAt: p.paidAt,
              failedReason: p.failedReason,
            })),
          }
        : null,
      customDomains: business.customDomains.map((d) => ({
        domain: d.domain,
        source: d.source,
        status: d.status,
        sslStatus: d.sslStatus,
        dnsVerified: d.dnsVerified,
        expiresAt: d.expiresAt,
        autoRenew: d.autoRenew,
      })),
      metrics: {
        products: business._count.products,
        customers: business._count.customers,
        orders: business._count.orders,
        salesAllTime: Number(salesAllTime._sum.total ?? 0),
        ordersLast30Days: salesLast30._count,
        salesLast30Days: Number(salesLast30._sum.total ?? 0),
      },
      activity: logs.map((l) => ({
        action: l.action,
        details: l.details,
        admin: l.admin,
        createdAt: l.createdAt,
      })),
    };
  }

  // ── Dominios (subdominios + dominios custom) ────────────────────────────────
  async listDomains() {
    const [businesses, customDomains] = await this.prisma.$transaction([
      this.prisma.business.findMany({
        where: SOLO_REALES,
        select: { id: true, name: true, subdomain: true, mode: true, isActive: true, isPaused: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.customDomain.findMany({
        where: { business: SOLO_REALES },
        include: { business: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      // Subdominio gratis (todos los negocios ocupan uno en orbita.site).
      subdomains: businesses.map((b) => ({
        subdomain: b.subdomain,
        fullHost: `${b.subdomain}.orbita.site`,
        businessId: b.id,
        businessName: b.name,
        mode: b.mode,
        status: !b.isActive ? 'draft' : b.isPaused ? 'paused' : 'active',
      })),
      // Dominios propios: PURCHASED = vendidos/gestionados por Órbita; LINKED = traídos por el cliente.
      customDomains: customDomains.map((d) => ({
        domain: d.domain,
        businessId: d.business.id,
        businessName: d.business.name,
        source: d.source,
        status: d.status,
        sslStatus: d.sslStatus,
        dnsVerified: d.dnsVerified,
        purchasedAt: d.purchasedAt,
        expiresAt: d.expiresAt,
        autoRenew: d.autoRenew,
      })),
    };
  }

  // ── Dueños (cross-negocio) ──────────────────────────────────────────────────
  async listOwners() {
    const owners = await this.prisma.member.findMany({
      where: { role: { name: 'owner' }, business: SOLO_REALES },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            subdomain: true,
            isActive: true,
            isPaused: true,
            // El "Teléfono" que el dueño carga en el alta (obligatorio) se
            // guarda acá; el superadmin lo usa para escribirle (Dueños).
            businessConfig: { select: { whatsapp: true } },
            products: {
              select: { updatedAt: true, createdAt: true },
              orderBy: { updatedAt: 'desc' },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Para los dueños cuyo lastAccessAt esté en null (ej. altas anteriores al fix
    // o sesiones mantenidas por cookie), resolvemos su última actividad real:
    // último refresh token, creación/edición de producto, o creación del negocio en onboarding.
    const sinAcceso = owners.filter((m) => !m.lastAccessAt);
    const memberIdsSinAcceso = sinAcceso.map((m) => m.id);
    const ultimosTokens = memberIdsSinAcceso.length
      ? await this.prisma.refreshToken.findMany({
          where: { userId: { in: memberIdsSinAcceso }, userType: 'MEMBER' },
          orderBy: { createdAt: 'desc' },
          distinct: ['userId'],
          select: { userId: true, createdAt: true, replacedAt: true },
        })
      : [];
    const tokenPorUserId = new Map(
      ultimosTokens.map((t) => [t.userId, t.replacedAt ?? t.createdAt]),
    );

    return owners.map((m) => {
      let ultimoAcceso = m.lastAccessAt;
      if (!ultimoAcceso) {
        const tokenDate = tokenPorUserId.get(m.id);
        const productoDate = m.business?.products?.[0]?.updatedAt ?? m.business?.products?.[0]?.createdAt;
        if (tokenDate) {
          ultimoAcceso = tokenDate;
        } else if (productoDate) {
          ultimoAcceso = productoDate;
        } else if (m.business) {
          ultimoAcceso = m.createdAt;
        }
      }

      return {
        id: m.id,
        name: m.name,
        email: m.email,
        emailVerified: m.emailVerified,
        phone: m.business?.businessConfig?.whatsapp?.trim() || null,
        lastAccessAt: ultimoAcceso,
        business: m.business
          ? {
              id: m.business.id,
              name: m.business.name,
              subdomain: m.business.subdomain,
              status: !m.business.isActive ? 'draft' : m.business.isPaused ? 'paused' : 'active',
            }
          : null,
      };
    });
  }

  // ── Suscripciones (cross-negocio) ───────────────────────────────────────────
  async listSubscriptions() {
    const subs = await this.prisma.subscription.findMany({
      where: { business: SOLO_REALES },
      include: { business: { select: { id: true, name: true, subdomain: true } } },
      orderBy: { updatedAt: 'desc' },
    });

    return subs.map((s) => ({
      businessId: s.businessId,
      business: s.business,
      status: s.status,
      origin: s.origin,
      plan: s.plan,
      amount: Number(s.amount),
      currency: s.currency,
      currentPeriodEnd: s.currentPeriodEnd,
      grantReason: s.grantReason,
    }));
  }

  // ── Logs de auditoría (RBT-655) ─────────────────────────────────────────────
  async listLogs(q: ListLogsQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    const where: Prisma.PlatformAdminLogWhereInput = {};
    if (q.adminId) where.adminId = q.adminId;
    if (q.action) where.action = q.action;
    // targetId coincide con el businessId tanto para acciones sobre el negocio
    // (targetType 'business') como sobre su suscripción ('subscription', ver
    // grantComp) — no hace falta filtrar además por targetType.
    if (q.businessId) where.targetId = q.businessId;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.platformAdminLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { admin: { select: { name: true, email: true } } },
      }),
      this.prisma.platformAdminLog.count({ where }),
    ]);

    // Resuelve nombre de negocio para los logs cuyo target es un negocio o su
    // suscripción — un solo findMany en vez de N+1 por fila.
    const businessIds = [...new Set(
      rows.filter((r) => r.targetType === 'business' || r.targetType === 'subscription').map((r) => r.targetId),
    )];
    const businesses = businessIds.length
      ? await this.prisma.business.findMany({ where: { id: { in: businessIds } }, select: { id: true, name: true } })
      : [];
    const businessNameById = new Map(businesses.map((b) => [b.id, b.name]));

    return {
      data: rows.map((r) => ({
        id: r.id,
        admin: { id: r.adminId, name: r.admin.name, email: r.admin.email },
        action: r.action,
        targetType: r.targetType,
        targetId: r.targetId,
        businessName: businessNameById.get(r.targetId) ?? null,
        details: r.details,
        createdAt: r.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  // ── Acciones (con auditoría en PlatformAdminLog) ────────────────────────────

  async suspendBusiness(adminId: string, businessId: string, dto: SuspendBusinessDto) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, include: { subscription: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: businessId }, data: { isPaused: true } });
      if (business.subscription) {
        await tx.subscription.update({ where: { businessId }, data: { status: 'SUSPENDED' } });
      }
      await tx.platformAdminLog.create({
        data: {
          adminId,
          action: 'suspend_business',
          targetType: 'business',
          targetId: businessId,
          details: dto.reason ? { reason: dto.reason } : undefined,
        },
      });
    });
    await avisarYEsperar(this.eventos, PAGINA_CAIDA, { businessId });

    // CONTRATO_API.md pide { ok: true } — no el negocio completo. El frontend
    // vuelve a pedir el detalle si necesita datos actualizados (mismo patrón
    // que removeAdmin más abajo).
    return { ok: true };
  }

  /**
   * Saca la tienda de Google y del directorio público SIN suspenderla: sigue en
   * línea y vendiendo. Es la medida para un caso dudoso o una denuncia que se
   * está investigando (suspender corta las ventas; esto solo corta la
   * visibilidad). Se revierte con showInSearch. Queda registrado quién y por qué.
   */
  async hideFromSearch(adminId: string, businessId: string, dto: SuspendBusinessDto) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: businessId }, data: { hiddenFromSearch: true, hiddenFromSearchReason: dto.reason?.trim() || null } });
      await tx.platformAdminLog.create({
        data: {
          adminId,
          action: 'hide_business_from_search',
          targetType: 'business',
          targetId: businessId,
          details: dto.reason ? { reason: dto.reason } : undefined,
        },
      });
    });
    return { ok: true };
  }

  // Negocio de prueba del equipo: no cuenta en las métricas del superadmin y
  // aparece en su pestaña aparte. Reversible; queda en el registro.
  async setTest(adminId: string, businessId: string, esPrueba: boolean) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, isDemo: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if (business.isDemo) throw new BadRequestException('La demo pública ya está aparte de los reales: no hace falta marcarla.');
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: businessId }, data: { isTest: esPrueba } });
      await tx.platformAdminLog.create({
        data: { adminId, action: esPrueba ? 'mark_business_test' : 'unmark_business_test', targetType: 'business', targetId: businessId },
      });
    });
    return { ok: true };
  }

  async showInSearch(adminId: string, businessId: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: businessId }, data: { hiddenFromSearch: false, hiddenFromSearchReason: null } });
      await tx.platformAdminLog.create({
        data: { adminId, action: 'show_business_in_search', targetType: 'business', targetId: businessId },
      });
    });
    return { ok: true };
  }

  async reactivateBusiness(adminId: string, businessId: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, include: { subscription: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({ where: { id: businessId }, data: { isPaused: false } });
      if (business.subscription && business.subscription.status === 'SUSPENDED') {
        await tx.subscription.update({ where: { businessId }, data: { status: 'ACTIVE' } });
      }
      await tx.platformAdminLog.create({
        data: { adminId, action: 'reactivate_business', targetType: 'business', targetId: businessId },
      });
    });

    return { ok: true };
  }

  // Cancelación voluntaria disparada por un superadmin (no por el dueño) —
  // mismo efecto en la base que SubscriptionsController#cancel (reusa
  // SubscriptionsService.cancelBusiness, no hay dos implementaciones), con
  // el agregado de la traza en PlatformAdminLog que sí necesita un superadmin.
  async cancelBusiness(adminId: string, businessId: string) {
    const { scheduledDeletionAt } = await this.subscriptions.cancelBusiness(businessId);
    await this.prisma.platformAdminLog.create({
      data: {
        adminId,
        action: 'cancel_business',
        targetType: 'business',
        targetId: businessId,
        details: { scheduledDeletionAt: scheduledDeletionAt.toISOString() },
      },
    });
    return { ok: true, scheduledDeletionAt };
  }

  /** El link sin sesión para pagar el plan de un negocio (ver SubscriptionsService.linkDeActivacion). */
  async linkDePago(businessId: string): Promise<{ link: string }> {
    const sub = await this.prisma.subscription.findUnique({ where: { businessId }, select: { id: true } });
    if (!sub) throw new NotFoundException('Ese negocio no tiene suscripción');
    return { link: this.subscriptions.linkDeActivacion(businessId) };
  }

  async grantComp(adminId: string, businessId: string, dto: GrantCompDto) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    const periodEnd = new Date(dto.currentPeriodEnd);
    if (Number.isNaN(periodEnd.getTime())) throw new BadRequestException('currentPeriodEnd inválido (usar ISO 8601)');

    const now = new Date();
    const sub = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.upsert({
        where: { businessId },
        create: {
          businessId,
          origin: 'COMP',
          status: 'ACTIVE',
          plan: 'standard',
          amount: new Prisma.Decimal(0),
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          grantedBy: adminId,
          grantReason: dto.grantReason,
        },
        update: {
          origin: 'COMP',
          status: 'ACTIVE',
          amount: new Prisma.Decimal(0),
          currentPeriodEnd: periodEnd,
          grantedBy: adminId,
          grantReason: dto.grantReason,
        },
      });
      await tx.platformAdminLog.create({
        data: {
          adminId,
          action: 'grant_comp',
          targetType: 'subscription',
          targetId: businessId,
          details: { grantReason: dto.grantReason, currentPeriodEnd: periodEnd.toISOString() },
        },
      });
      return updated;
    });

    // CONTRATO_API.md:1737 pide "la Subscription" — mismo shape que
    // listSubscriptions(), no el negocio completo (eso devolvía antes).
    return {
      businessId: sub.businessId,
      status: sub.status,
      origin: sub.origin,
      plan: sub.plan,
      amount: Number(sub.amount),
      currency: sub.currency,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      grantReason: sub.grantReason,
    };
  }

  // Modificar una cortesía ya cedida: extenderla o acortarla. La fecha nueva
  // puede ser hasta hoy, no antes: terminarla "hoy" deja que el barrido
  // nocturno (reconcileOverdueSubscriptions) la lleve por el mismo camino que
  // una cortesía que vence sola, con sus 7 días de gracia y sus avisos. Una
  // fecha en el pasado se saltearía la gracia sin que nadie lo decida.
  // Extenderla saca a la suscripción de la gracia o de la suspensión: si el
  // barrido había pausado la tienda por la suspensión, se reactiva (mismo
  // criterio que reactivateBusiness).
  async updateComp(adminId: string, businessId: string, dto: UpdateCompDto) {
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene suscripción');
    if (sub.origin !== 'COMP') {
      throw new BadRequestException('Este negocio no tiene una cortesía: paga su suscripción. Para cederle una, usá «Ceder licencia de cortesía»');
    }

    const pedida = new Date(dto.currentPeriodEnd);
    if (Number.isNaN(pedida.getTime())) throw new BadRequestException('currentPeriodEnd inválido (usar ISO 8601)');
    const now = new Date();
    const inicioDeHoy = new Date(now);
    inicioDeHoy.setUTCHours(0, 0, 0, 0);
    if (pedida < inicioDeHoy) throw new BadRequestException('La cortesía no puede terminar antes de hoy');
    // "Hoy" (o una hora de hoy que ya pasó) es ahora mismo.
    const periodEnd = pedida < now ? now : pedida;
    const extendida = periodEnd > now;
    const grantReason = dto.grantReason?.trim() || sub.grantReason;

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.subscription.update({
        where: { businessId },
        data: {
          currentPeriodEnd: periodEnd,
          grantReason,
          ...(extendida && sub.status !== 'ACTIVE' ? { status: 'ACTIVE' as const } : {}),
        },
      });
      if (extendida && sub.status === 'SUSPENDED') {
        await tx.business.update({ where: { id: businessId }, data: { isPaused: false } });
      }
      await tx.platformAdminLog.create({
        data: {
          adminId,
          action: 'update_comp',
          targetType: 'subscription',
          targetId: businessId,
          details: {
            antes: sub.currentPeriodEnd.toISOString(),
            currentPeriodEnd: periodEnd.toISOString(),
            ...(grantReason !== sub.grantReason ? { grantReason } : {}),
            ...(extendida && sub.status !== 'ACTIVE' ? { status: 'ACTIVE' } : {}),
          },
        },
      });
      return u;
    });

    return {
      businessId: updated.businessId,
      status: updated.status,
      origin: updated.origin,
      currentPeriodStart: updated.currentPeriodStart,
      currentPeriodEnd: updated.currentPeriodEnd,
      grantReason: updated.grantReason,
    };
  }

  // ── Series diarias para los gráficos del dashboard ──────────────────────────
  // Mismo criterio que reports.service.ts: se trae una sola consulta con las
  // filas del rango y se bucketiza en JS por día (clave YYYY-MM-DD en UTC) —
  // nada de $queryRaw/date_trunc, para no depender de sintaxis específica de
  // Postgres en un modelo que ya se lee bien con Prisma normal.

  private dayKey(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  private emptyDayBuckets(days: number): { from: Date; keys: string[] } {
    const now = new Date();
    const keys: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      keys.push(this.dayKey(new Date(now.getTime() - i * 24 * 60 * 60 * 1000)));
    }
    // El "from" se ancla al inicio del día más viejo del rango (UTC) para que
    // el where >= no se coma parte del primer día por la hora actual.
    const from = new Date(`${keys[0]}T00:00:00.000Z`);
    return { from, keys };
  }

  async growthSeries(dto: SeriesQueryDto) {
    const days = dto.days ?? 30;
    const { from, keys } = this.emptyDayBuckets(days);

    const [businesses, subscriptions] = await this.prisma.$transaction([
      this.prisma.business.findMany({ where: { ...SOLO_REALES, createdAt: { gte: from } }, select: { createdAt: true } }),
      this.prisma.subscription.findMany({ where: { createdAt: { gte: from }, origin: 'PAID', business: SOLO_REALES }, select: { createdAt: true } }),
    ]);

    const buckets = new Map(keys.map((k) => [k, { businesses: 0, subscriptions: 0 }]));
    for (const b of businesses) buckets.get(this.dayKey(b.createdAt))!.businesses++;
    for (const s of subscriptions) buckets.get(this.dayKey(s.createdAt))!.subscriptions++;

    return { series: keys.map((date) => ({ date, ...buckets.get(date)! })) };
  }

  async revenueSeries(dto: SeriesQueryDto) {
    const days = dto.days ?? 30;
    const { from, keys } = this.emptyDayBuckets(days);

    const payments = await this.prisma.subscriptionPayment.findMany({
      where: { status: 'APPROVED', paidAt: { gte: from }, subscription: { business: SOLO_REALES } },
      select: { amount: true, paidAt: true },
    });

    const buckets = new Map(keys.map((k) => [k, 0]));
    for (const p of payments) {
      if (!p.paidAt) continue;
      const key = this.dayKey(p.paidAt);
      buckets.set(key, (buckets.get(key) ?? 0) + Number(p.amount));
    }

    return { series: keys.map((date) => ({ date, amount: buckets.get(date)! })) };
  }

  async businessSeries(businessId: string, dto: SeriesQueryDto) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    const days = dto.days ?? 30;
    const { from, keys } = this.emptyDayBuckets(days);

    const [orders, customers] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where: { businessId, status: { not: 'CANCELLED' }, deletedAt: null, createdAt: { gte: from } },
        select: { createdAt: true, total: true },
      }),
      this.prisma.customer.findMany({ where: { businessId, createdAt: { gte: from } }, select: { createdAt: true } }),
    ]);

    const buckets = new Map(keys.map((k) => [k, { orders: 0, sales: 0, newCustomers: 0 }]));
    for (const o of orders) {
      const bucket = buckets.get(this.dayKey(o.createdAt))!;
      bucket.orders++;
      bucket.sales += Number(o.total);
    }
    for (const c of customers) buckets.get(this.dayKey(c.createdAt))!.newCustomers++;

    return { series: keys.map((date) => ({ date, ...buckets.get(date)! })) };
  }

  // ── Catálogo y reseñas de un negocio (solo lectura, sin datos privados) ─────

  async businessProducts(businessId: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    const products = await this.prisma.product.findMany({
      where: { businessId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        category: { select: { name: true } },
        variants: { where: { deletedAt: null }, select: { stock: { select: { quantity: true } } } },
      },
    });

    return {
      data: products.map((p) => ({
        id: p.id,
        name: p.name,
        categoryName: p.category?.name ?? null,
        status: p.status,
        basePrice: Number(p.basePrice),
        totalStock: p.variants.reduce((sum, v) => sum + v.stock.reduce((s, st) => s + st.quantity, 0), 0),
      })),
    };
  }

  async businessReviews(businessId: string) {
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true } });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    const reviews = await this.prisma.review.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        product: { select: { name: true } },
        // Mismo criterio de privacidad que ya usa el storefront público: nombre
        // + inicial del apellido, nunca el apellido completo ni el email.
        customer: { select: { firstName: true, lastName: true } },
      },
    });

    return {
      data: reviews.map((r) => ({
        id: r.id,
        productName: r.product.name,
        customerName: r.customer.lastName ? `${r.customer.firstName} ${r.customer.lastName[0]}.` : r.customer.firstName,
        text: r.text,
        status: r.status,
        isVerified: r.isVerified,
        createdAt: r.createdAt,
      })),
    };
  }

  // ── Admins de plataforma ────────────────────────────────────────────────────

  async listAdmins() {
    const admins = await this.prisma.platformAdmin.findMany({ orderBy: { createdAt: 'asc' } });
    return admins.map((a) => ({
      id: a.id,
      name: a.name,
      email: a.email,
      role: a.role,
      jobTitle: a.jobTitle,
      personalEmail: a.personalEmail,
      isActive: a.isActive,
      hasTempPassword: a.hasTempPassword,
      hasPassword: !!a.passwordHash,
      hasGoogle: !!a.googleId,
      lastAccessAt: a.lastAccessAt,
      createdAt: a.createdAt,
      permisos: a.permisos ?? [],
    }));
  }

  async createAdmin(actingAdminId: string, dto: UpsertPlatformAdminDto) {
    const existing = await this.prisma.platformAdmin.findUnique({ where: { email: dto.email } });
    if (existing) throw new BadRequestException('Ya existe un admin con ese email');

    // Sin password: el nuevo admin entra con Google (se vincula en el 1er login)
    // o vía reset de contraseña cuando ese flujo exista (ver PENDIENTES).
    const admin = await this.prisma.platformAdmin.create({
      data: { name: dto.name, email: dto.email, role: dto.role, jobTitle: cargoDe(dto), personalEmail: correoPersonalDe(dto), isActive: true, permisos: permisosDe(dto) ?? [] },
    });
    await this.prisma.platformAdminLog.create({
      data: { adminId: actingAdminId, action: 'create_admin', targetType: 'platform_admin', targetId: admin.id, details: { email: dto.email, role: dto.role, permisos: admin.permisos } },
    });
    return { id: admin.id, name: admin.name, email: admin.email, role: admin.role, jobTitle: admin.jobTitle, isActive: admin.isActive };
  }

  // Restablecer la contraseña de otro admin de plataforma: se genera una temporal, se guarda cifrada (argon2id)
  // con vencimiento, se cierran sus sesiones y se manda por mail a su correo personal junto con el correo de la
  // cuenta. NO vuelve en la respuesta: la ve solo quien recibe el mail. Al entrar con ella el panel le obliga a
  // elegir una propia (hasTempPassword). Solo SUPERADMIN (lo exige el controller); la propia se cambia desde
  // "Cambiar mi contraseña" y no por acá, porque cerraría la sesión desde la que se está operando.
  async resetAdminPassword(actingAdminId: string, id: string, dto: ResetAdminPasswordDto) {
    if (actingAdminId === id) {
      throw new ForbiddenException('Tu propia contraseña la cambiás desde tu sesión, no desde acá.');
    }
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException('Admin no encontrado');
    if (!admin.isActive) throw new BadRequestException('Esa cuenta está desactivada: no se le puede restablecer la contraseña.');

    const destino = correoPersonalDe(dto) ?? admin.personalEmail;
    if (!destino) throw new BadRequestException('Cargá el correo personal de esta persona para poder mandarle la contraseña.');

    const tempPassword = this.genTempPassword();
    const passwordHash = await argon2.hash(tempPassword, { type: argon2.argon2id });
    await this.prisma.platformAdmin.update({
      where: { id },
      data: {
        passwordHash,
        hasTempPassword: true,
        tempPasswordExpiresAt: vencimientoContrasenaTemporal(),
        failedLoginAttempts: 0,
        lockedUntil: null,
        personalEmail: destino,
      },
    });
    // La contraseña vieja ya no vale: las sesiones abiertas con ella tampoco.
    await this.prisma.refreshToken.updateMany({
      where: { userId: id, userType: 'PLATFORM_ADMIN', revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const frontend = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';
    const enviado = await this.mail.sendPlatformAdminTempPassword(destino, {
      name: admin.name,
      email: admin.email,
      tempPassword,
      tempPasswordHoras: tempPasswordHoras(),
      loginUrl: `${frontend}/login`,
    });
    if (!enviado) {
      // La contraseña ya cambió pero nadie la recibió: se avisa para repetir el restablecimiento (la nueva reemplaza a esta).
      throw new ServiceUnavailableException('No se pudo enviar el mail con la contraseña. Probá restablecerla de nuevo en un rato.');
    }

    await this.prisma.platformAdminLog.create({
      data: { adminId: actingAdminId, action: 'reset_admin_password', targetType: 'platform_admin', targetId: id, details: { enviadoA: enmascararCorreo(destino) } },
    });
    return { ok: true, enviadoA: enmascararCorreo(destino) };
  }

  // Un admin cambia su propia contraseña (típicamente la temporal con la que entró). Pide la actual como
  // verificación. No cierra otras sesiones: el restablecimiento ya las cerró y el panel no puede decir cuál es la actual.
  async changeOwnPassword(adminId: string, dto: ChangeOwnPasswordDto) {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId } });
    if (!admin) throw new NotFoundException('Admin no encontrado');
    if (!admin.passwordHash) {
      throw new BadRequestException('Tu cuenta entra con Google y todavía no tiene una contraseña propia.');
    }
    // La cuenta de demostración la comparten quienes revisan la app en las tiendas: elige su contraseña una vez
    // (al salir de la temporal, y eso lo hace alguien del equipo) y después solo la cambia un superadmin desde
    // Admins. Si no, quien revisa en una tienda podría dejar afuera a quien revisa en la otra.
    if (admin.role === 'REVISOR' && !admin.hasTempPassword) {
      throw new ForbiddenException('La contraseña de la cuenta de demostración la cambia un superadmin desde Admins.');
    }
    if (!(await argon2.verify(admin.passwordHash, dto.currentPassword))) {
      throw new BadRequestException('La contraseña actual no es correcta.');
    }
    const passwordHash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });
    await this.prisma.platformAdmin.update({
      where: { id: adminId },
      data: { passwordHash, hasTempPassword: false, tempPasswordExpiresAt: null, failedLoginAttempts: 0, lockedUntil: null },
    });
    await this.prisma.platformAdminLog.create({
      data: { adminId, action: 'change_own_password', targetType: 'platform_admin', targetId: adminId },
    });
    // Aviso de seguridad, best-effort: la contraseña ya se cambió y el flujo no se rompe si el mail falla.
    for (const to of new Set([admin.email, admin.personalEmail].filter((c): c is string => !!c))) {
      try {
        await this.mail.sendPasswordChanged(to, { storeName: 'Órbita' });
      } catch (e) {
        this.logger.warn(`No se pudo avisar el cambio de contraseña del admin ${adminId}: ${e}`);
      }
    }
    return { message: 'Contraseña actualizada' };
  }

  private genTempPassword(): string {
    const bytes = randomBytes(12);
    let out = '';
    for (let i = 0; i < 12; i++) out += TEMP_PASSWORD_CHARS[bytes[i] % TEMP_PASSWORD_CHARS.length];
    return out;
  }

  async updateAdmin(actingAdminId: string, id: string, dto: UpsertPlatformAdminDto) {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException('Admin no encontrado');

    const permisos = permisosDe(dto);
    const updated = await this.prisma.platformAdmin.update({
      where: { id },
      // personalEmail ausente = no se toca; vacío = se borra. Lo mismo los permisos (y a un SUPERADMIN se le vacían).
      data: {
        name: dto.name, role: dto.role, jobTitle: cargoDe(dto),
        ...(dto.personalEmail !== undefined ? { personalEmail: correoPersonalDe(dto) } : {}),
        ...(permisos !== undefined ? { permisos } : {}),
      },
    });
    // Qué permisos se dieron y cuáles se sacaron: es lo que importa poder rastrear después.
    const antes = admin.permisos ?? [];
    const ahora = updated.permisos ?? [];
    const dados = ahora.filter((p) => !antes.includes(p));
    const sacados = antes.filter((p) => !ahora.includes(p));
    await this.prisma.platformAdminLog.create({
      data: {
        adminId: actingAdminId, action: 'update_admin', targetType: 'platform_admin', targetId: id,
        details: { role: dto.role, ...(dados.length ? { permisosDados: dados } : {}), ...(sacados.length ? { permisosSacados: sacados } : {}) },
      },
    });
    return { id: updated.id, name: updated.name, email: updated.email, role: updated.role, jobTitle: updated.jobTitle, isActive: updated.isActive };
  }

  async removeAdmin(actingAdminId: string, id: string) {
    if (actingAdminId === id) throw new ForbiddenException('No podés desactivar tu propia cuenta de admin');
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException('Admin no encontrado');

    // Soft-delete: se desactiva, no se borra (mantiene la trazabilidad de sus logs).
    await this.prisma.platformAdmin.update({ where: { id }, data: { isActive: false } });
    await this.prisma.platformAdminLog.create({
      data: { adminId: actingAdminId, action: 'deactivate_admin', targetType: 'platform_admin', targetId: id },
    });
    return { ok: true };
  }

  // Vuelve a habilitar a un admin desactivado con removeAdmin. Conserva su cuenta, rol y contraseña; se limpian el
  // bloqueo por intentos fallidos y las sesiones viejas, para que entre de cero. Si no recuerda la contraseña, se
  // usa "Restablecer contraseña", que ahora queda disponible porque la cuenta vuelve a estar activa.
  async reactivateAdmin(actingAdminId: string, id: string) {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException('Admin no encontrado');
    if (admin.isActive) throw new BadRequestException('Ese admin ya está activo.');

    await this.prisma.platformAdmin.update({
      where: { id },
      data: { isActive: true, failedLoginAttempts: 0, lockedUntil: null },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId: id, userType: 'PLATFORM_ADMIN', revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.prisma.platformAdminLog.create({
      data: { adminId: actingAdminId, action: 'reactivate_admin', targetType: 'platform_admin', targetId: id },
    });
    return { ok: true };
  }

  // ── Códigos de descuento de plataforma ────────────────────────────────────

  // El código se guarda y se busca SIEMPRE en mayúsculas: el que lo tipea no
  // tiene por qué respetar el case, y un unique sensible al case dejaría crear
  // "verano" y "VERANO" como códigos distintos.
  private static normalizarCodigo(code: string): string {
    return code.trim().toUpperCase();
  }

  async listDiscountCodes() {
    const codes = await this.prisma.platformDiscountCode.findMany({
      orderBy: { createdAt: 'desc' },
      include: { createdByAdmin: { select: { name: true } } },
    });
    return codes.map((c) => ({
      id: c.id,
      code: c.code,
      percentOff: c.percentOff,
      maxUses: c.maxUses,
      usedCount: c.usedCount,
      isActive: c.isActive,
      expiresAt: c.expiresAt?.toISOString() ?? null,
      includesAdvancedAddon: c.includesAdvancedAddon,
      note: c.note,
      createdBy: c.createdByAdmin?.name ?? null,
      createdAt: c.createdAt.toISOString(),
      // Estado derivado, para que el panel no tenga que recalcular la misma
      // regla que usa el checkout.
      estado: this.estadoCodigo(c),
    }));
  }

  private estadoCodigo(c: { isActive: boolean; expiresAt: Date | null; maxUses: number | null; usedCount: number }) {
    if (!c.isActive) return 'DESACTIVADO';
    if (c.expiresAt && c.expiresAt <= new Date()) return 'VENCIDO';
    if (c.maxUses !== null && c.usedCount >= c.maxUses) return 'AGOTADO';
    return 'ACTIVO';
  }

  async getDiscountCode(id: string) {
    const c = await this.prisma.platformDiscountCode.findUnique({
      where: { id },
      include: {
        createdByAdmin: { select: { name: true } },
        redemptions: { orderBy: { createdAt: 'desc' }, take: 100 },
      },
    });
    if (!c) throw new NotFoundException('Código no encontrado');

    // Los canjes guardan businessId pero no el nombre: se resuelve acá para no
    // mostrar un uuid pelado en el panel.
    const ids = c.redemptions.map((r) => r.businessId).filter((x): x is string => !!x);
    const negocios = ids.length
      ? await this.prisma.business.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : [];
    const nombrePorId = new Map(negocios.map((n) => [n.id, n.name]));

    return {
      id: c.id,
      code: c.code,
      percentOff: c.percentOff,
      maxUses: c.maxUses,
      usedCount: c.usedCount,
      isActive: c.isActive,
      expiresAt: c.expiresAt?.toISOString() ?? null,
      includesAdvancedAddon: c.includesAdvancedAddon,
      note: c.note,
      createdBy: c.createdByAdmin?.name ?? null,
      createdAt: c.createdAt.toISOString(),
      estado: this.estadoCodigo(c),
      redemptions: c.redemptions.map((r) => ({
        id: r.id,
        email: r.email,
        businessId: r.businessId,
        businessName: r.businessId ? (nombrePorId.get(r.businessId) ?? null) : null,
        amountBase: Number(r.amountBase),
        amountFinal: Number(r.amountFinal),
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  // Mercado Pago no cobra por debajo de un minimo, asi que un porcentaje muy
  // alto genera un codigo que se ve bien en el panel y despues falla recien
  // cuando el dueño aprieta Pagar, con un error de MP que no explica nada. Se
  // corta acá, al crearlo.
  //
  // El 100% es la excepcion deliberada y siempre se permite: ese alta no pasa
  // por MP (crea el negocio con una cortesia), asi que ningun minimo aplica.
  // Manda el codigo por mail a una lista de destinatarios.
  //
  // Los envios son INDEPENDIENTES: si una casilla rebota, las demas se mandan
  // igual y se devuelve el detalle por destinatario. Fallar entero por un email
  // mal tipeado obligaria a rehacer todo el envio y, peor, no diria cual fue.
  //
  // No se valida que el codigo este vigente: ofrecerlo antes de activarlo, o
  // reenviarlo a alguien que ya lo tiene, son casos legitimos. Lo que si se
  // avisa es el estado, para que el panel pueda advertirlo.
  async sendDiscountOffer(adminId: string, id: string, dto: SendDiscountOfferDto) {
    const code = await this.prisma.platformDiscountCode.findUnique({ where: { id } });
    if (!code) throw new NotFoundException('Código no encontrado');

    await this.subscriptions.cargarPrecios();
    const { amountBase } = this.subscriptions.limitesDescuento();
    const final = Math.round(amountBase * (1 - code.percentOff / 100) * 100) / 100;
    const gratis = final === 0;
    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site';

    const destinatarios = [...new Set(dto.emails.map((e) => e.trim().toLowerCase()))];
    // El saludo personalizado solo cuando va a una sola persona.
    const saludo = destinatarios.length === 1 ? dto.saludo?.trim() || undefined : undefined;

    const resultados = await Promise.all(
      destinatarios.map(async (to) => {
        try {
          const ok = await this.mail.sendPlatformDiscountOffer(to, {
            saludo,
            code: code.code,
            percentOff: code.percentOff,
            gratis,
            priceBefore: this.pesos(amountBase),
            priceAfter: gratis ? 'Gratis' : this.pesos(final),
            vence: code.expiresAt ? code.expiresAt.toLocaleDateString('es-AR') : undefined,
            signupUrl: `${frontendUrl}/onboarding/rubro`,
          });
          return { email: to, enviado: ok };
        } catch (err) {
          // El id y no el código: un código del 100% en el log es una cuenta
          // gratis para quien lea los logs (auditoría interna 10/09, trans.logging).
          this.logger.error(`No se pudo mandar el código ${code.id} a ${to}: ${(err as Error)?.message}`);
          return { email: to, enviado: false };
        }
      }),
    );

    const enviados = resultados.filter((r) => r.enviado).length;
    await this.prisma.platformAdminLog.create({
      data: {
        adminId,
        action: 'send_discount_code',
        targetType: 'discount_code',
        targetId: code.id,
        details: { code: code.code, destinatarios: destinatarios.length, enviados },
      },
    });

    return { enviados, total: destinatarios.length, resultados, estado: this.estadoCodigo(code) };
  }

  private pesos(n: number): string {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
  }

  // Lo mismo que valida validarPorcentaje(), pero para que el panel lo pueda
  // avisar mientras el admin escribe el porcentaje, en vez de al guardar.
  async discountLimits() {
    await this.subscriptions.cargarPrecios();
    return this.subscriptions.limitesDescuento();
  }

  /**
   * Un código del 100% no descuenta: REGALA el alta (el checkout ni habla con
   * Mercado Pago, crea el negocio y le deja una suscripción de cortesía). Sin
   * tope de usos, cada persona que lo reciba —o a quien se lo reenvíen— se
   * crea una cuenta gratis, para siempre y sin que nadie se entere.
   *
   * Hasta la auditoría interna del 09/09 (ítem `api.platform`, verificación 4)
   * el tope era opcional: en producción estaban todos puestos a mano, pero
   * nada lo exigía. Ahora sí.
   */
  private validarTopeDeUsos(percentOff: number, maxUses: number | null | undefined) {
    if (percentOff === 100 && maxUses == null) {
      throw new BadRequestException(
        'Un código del 100% regala el alta: poné un tope de usos para que no se pueda canjear indefinidamente.',
      );
    }
  }

  // Mismo criterio que validarTopeDeUsos: un código del 100% deja una cuenta
  // de cortesía cuyo período de acceso ES esta fecha (ver confirmAndCreate()
  // en subscriptions.service.ts, que usa expiresAt como currentPeriodEnd en
  // vez del período de bienvenida por defecto) — sin vigencia, la cortesía
  // quedaría abierta para siempre.
  private validarVigenciaObligatoria(percentOff: number, expiresAt: Date | null) {
    if (percentOff === 100 && !expiresAt) {
      throw new BadRequestException(
        'Un código del 100% regala una cuenta gratis: poné una fecha de vencimiento, es el período que va a tener esa cortesía.',
      );
    }
  }

  private validarPorcentaje(percentOff: number) {
    if (percentOff === 100) return;
    const { amountBase, minAmount, maxPercentOff } = this.subscriptions.limitesDescuento();
    if (maxPercentOff < 1) {
      throw new BadRequestException(
        `El plan cuesta $${amountBase} y Mercado Pago no cobra menos de $${minAmount}, así que ningún descuento parcial es posible hoy. Podés crear uno del 100% (alta gratis) o subir el precio del plan.`,
      );
    }
    if (percentOff > maxPercentOff) {
      const queda = Math.round(amountBase * (1 - percentOff / 100) * 100) / 100;
      throw new BadRequestException(
        `Con ${percentOff}% el plan queda en $${queda} y Mercado Pago no cobra menos de $${minAmount}. El máximo es ${maxPercentOff}%, o 100% para regalarlo.`,
      );
    }
  }

  async createDiscountCode(adminId: string, dto: CreateDiscountCodeDto) {
    await this.subscriptions.cargarPrecios();
    this.validarPorcentaje(dto.percentOff);
    this.validarTopeDeUsos(dto.percentOff, dto.maxUses);
    const code = PlatformService.normalizarCodigo(dto.code);
    const yaExiste = await this.prisma.platformDiscountCode.findUnique({ where: { code } });
    if (yaExiste) throw new BadRequestException(`Ya existe un código ${code}`);
    // El alta busca primero entre las campañas privadas: con el mismo texto,
    // este código de descuento no se podría usar nunca.
    const esDeCampania = await this.prisma.priceCampaign.findUnique({ where: { code } });
    if (esDeCampania) throw new BadRequestException(`${code} ya es el código de la campaña "${esDeCampania.name}"`);

    const expiresAt = this.parseVencimiento(dto.expiresAt);
    this.validarVigenciaObligatoria(dto.percentOff, expiresAt);
    // Solo tiene sentido junto con el 100%: un descuento parcial no regala
    // ninguna cuenta, así que el campo se ignora en cualquier otro caso en
    // vez de guardar un estado que nadie va a leer (ver la nota del DTO).
    const includesAdvancedAddon = dto.percentOff === 100 ? (dto.includesAdvancedAddon ?? true) : false;

    const creado = await this.prisma.platformDiscountCode.create({
      data: {
        code,
        percentOff: dto.percentOff,
        maxUses: dto.maxUses ?? null,
        expiresAt,
        includesAdvancedAddon,
        note: dto.note?.trim() || null,
        createdBy: adminId,
      },
    });
    await this.prisma.platformAdminLog.create({
      data: {
        adminId,
        action: 'create_discount_code',
        targetType: 'discount_code',
        targetId: creado.id,
        details: { code, percentOff: dto.percentOff, maxUses: dto.maxUses ?? null, includesAdvancedAddon },
      },
    });
    return this.getDiscountCode(creado.id);
  }

  async updateDiscountCode(adminId: string, id: string, dto: UpdateDiscountCodeDto) {
    await this.subscriptions.cargarPrecios();
    const actual = await this.prisma.platformDiscountCode.findUnique({ where: { id } });
    if (!actual) throw new NotFoundException('Código no encontrado');
    if (dto.percentOff !== undefined) this.validarPorcentaje(dto.percentOff);
    // Con los valores que quedarían después de guardar: subir un código al
    // 100% y sacarle el tope son dos ediciones distintas y las dos tienen que
    // chocar contra la misma regla.
    const percentOffFinal = dto.percentOff ?? actual.percentOff;
    this.validarTopeDeUsos(percentOffFinal, dto.maxUses !== undefined ? dto.maxUses : actual.maxUses);

    // Bajar el tope por debajo de lo ya usado dejaría el código en un estado
    // incoherente (usos > máximo), así que se rechaza con un mensaje que dice
    // exactamente cuál es el piso.
    if (dto.maxUses != null && dto.maxUses < actual.usedCount) {
      throw new BadRequestException(`El código ya se usó ${actual.usedCount} vece(s): el máximo no puede ser menor`);
    }

    const expiresAtFinal = dto.expiresAt !== undefined ? this.parseVencimiento(dto.expiresAt) : actual.expiresAt;
    this.validarVigenciaObligatoria(percentOffFinal, expiresAtFinal);
    // Si la edición baja el código de 100% a un descuento parcial, el flag se
    // apaga solo — ya no tiene efecto (ver la nota del DTO) y dejarlo prendido
    // sería un estado guardado que nadie lee.
    const includesAdvancedAddonFinal = percentOffFinal === 100
      ? (dto.includesAdvancedAddon ?? actual.includesAdvancedAddon)
      : false;

    await this.prisma.platformDiscountCode.update({
      where: { id },
      data: {
        ...(dto.percentOff !== undefined ? { percentOff: dto.percentOff } : {}),
        ...(dto.maxUses !== undefined ? { maxUses: dto.maxUses } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.expiresAt !== undefined ? { expiresAt: expiresAtFinal } : {}),
        includesAdvancedAddon: includesAdvancedAddonFinal,
        ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
      },
    });
    await this.prisma.platformAdminLog.create({
      data: {
        adminId,
        action: 'update_discount_code',
        targetType: 'discount_code',
        targetId: id,
        details: { code: actual.code, ...dto },
      },
    });
    return this.getDiscountCode(id);
  }

  // ── Campañas de precio congelado ──────────────────────────────────────────
  // Ver el modelo PriceCampaign (schema.prisma) y "Campañas de precio
  // congelado" en subscriptions.service.ts, que es quien las aplica en el alta.

  private estadoCampania(c: { isActive: boolean; startsAt: Date | null; endsAt: Date | null; maxSlots: number | null; usedSlots: number }) {
    const now = new Date();
    if (!c.isActive) return 'APAGADA';
    if (c.endsAt && c.endsAt <= now) return 'VENCIDA';
    if (c.maxSlots !== null && c.usedSlots >= c.maxSlots) return 'AGOTADA';
    if (c.startsAt && c.startsAt > now) return 'PROGRAMADA';
    return 'ACTIVA';
  }

  async listPriceCampaigns() {
    const [campanias, plans, ultimoCambio, turnos, ultimoCambioTurnos] = await Promise.all([
      this.prisma.priceCampaign.findMany({ orderBy: { createdAt: 'desc' } }),
      this.subscriptions.preciosVigentes(),
      this.prisma.planPrice.findFirst({ where: { NOT: { plan: { startsWith: 'turnos.' } } }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
      this.subscriptions.preciosTurnos(),
      this.prisma.planPrice.findFirst({ where: { plan: { startsWith: 'turnos.' } }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
    ]);
    const lista = this.subscriptions.preciosDeLista();
    // Quiénes entraron por cada una: lo dice la suscripción del negocio, que es
    // donde quedó copiado el precio congelado.
    const ids = campanias.map((c) => c.id);
    const subs = ids.length
      ? await this.prisma.subscription.findMany({
          where: { campaignId: { in: ids } },
          orderBy: { createdAt: 'desc' },
          select: {
            campaignId: true,
            plan: true,
            frozenAmount: true,
            frozenChargesLeft: true,
            createdAt: true,
            business: { select: { id: true, name: true, subdomain: true } },
          },
        })
      : [];
    return {
      list: lista,
      // Los seis planes con su monto vigente, los valores con los que nació el
      // sistema y cuándo se tocaron por última vez (null = nunca).
      plans,
      planDefaults: this.subscriptions.preciosPorDefecto(),
      plansUpdatedAt: ultimoCambio?.createdAt.toISOString() ?? null,
      // Turnos: grupo de rubros × plan, por mes (planes-turnos.ts).
      turnos,
      turnosDefaults: PRECIOS_TURNOS_POR_DEFECTO,
      turnosUpdatedAt: ultimoCambioTurnos?.createdAt.toISOString() ?? null,
      campaigns: campanias.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        isPublic: c.code === null,
        isActive: c.isActive,
        priceBase: Number(c.priceBase),
        priceAdvanced: Number(c.priceAdvanced),
        months: c.months,
        maxSlots: c.maxSlots,
        usedSlots: c.usedSlots,
        showCounter: c.showCounter,
        startsAt: c.startsAt?.toISOString() ?? null,
        endsAt: c.endsAt?.toISOString() ?? null,
        note: c.note,
        createdAt: c.createdAt.toISOString(),
        estado: this.estadoCampania(c),
        businesses: subs
          .filter((s) => s.campaignId === c.id)
          .map((s) => ({
            businessId: s.business.id,
            name: s.business.name,
            subdomain: s.business.subdomain,
            plan: s.plan,
            frozenAmount: s.frozenAmount === null ? null : Number(s.frozenAmount),
            frozenChargesLeft: s.frozenChargesLeft,
            createdAt: s.createdAt.toISOString(),
          })),
      })),
    };
  }

  // Un precio congelado tiene que ser un descuento de verdad (menos que la
  // lista) y cobrable (Mercado Pago no cobra por debajo de su mínimo): si no,
  // el alta lo ignora o revienta recién al pagar.
  private validarPreciosDeCampania(priceBase: number, priceAdvanced: number) {
    const { base, avanzado, minAmount } = this.subscriptions.preciosDeLista();
    for (const [nombre, precio, lista] of [['Base', priceBase, base], ['Base + Avanzado', priceAdvanced, avanzado]] as const) {
      if (precio < minAmount) throw new BadRequestException(`El precio de ${nombre} no puede ser menor a $${minAmount}: Mercado Pago no cobra menos que eso.`);
      if (precio >= lista) throw new BadRequestException(`El precio congelado de ${nombre} tiene que ser menor al de lista ($${lista}).`);
    }
  }

  private validarFechasDeCampania(startsAt: Date | null, endsAt: Date | null) {
    if (startsAt && endsAt && endsAt <= startsAt) throw new BadRequestException('La fecha de fin tiene que ser posterior a la de inicio.');
  }

  // Una sola campaña PÚBLICA prendida a la vez: es la que se le aplica sola a
  // toda alta y la que muestra la landing, y con dos no habría forma de saber
  // cuál vio la persona. Las privadas (con código) no tienen este límite.
  private async validarUnicaPublicaActiva(idPropio: string | null) {
    const otra = await this.prisma.priceCampaign.findFirst({
      where: { code: null, isActive: true, ...(idPropio ? { id: { not: idPropio } } : {}) },
      select: { name: true },
    });
    if (otra) throw new BadRequestException(`Ya hay una campaña pública prendida ("${otra.name}"). Apagala antes de prender otra.`);
  }

  // ── Precios de lista ──────────────────────────────────────────────────────
  // Rigen para lo que se cobre DE ACÁ EN MÁS: el primer mes de un alta y el
  // débito que se autorice al activar o cambiar un plan. A quien ya tiene un
  // débito autorizado no se le toca: Mercado Pago le sigue cobrando el monto
  // que aceptó, y subírselo es otra decisión (avisarle y actualizar su
  // preapproval), que este cambio no toma por nadie.
  async updatePlanPrices(adminId: string, dto: UpdatePlanPricesDto) {
    const antes = await this.subscriptions.preciosVigentes();
    const { minAmount } = this.subscriptions.preciosDeLista();
    const claves = Object.keys(antes) as PlanKey[];

    for (const k of claves) {
      if (dto[k] < minAmount) throw new BadRequestException(`Ningún plan puede costar menos de $${minAmount}: Mercado Pago no cobra menos que eso.`);
    }
    // Avanzado más caro que Base en cada período: además de tener sentido, es
    // lo que garantiza que dos planes con la misma frecuencia nunca compartan
    // monto (planDePreapproval reconoce el plan por monto + frecuencia).
    for (const [base, avanzado, nombre] of [['mensual', 'mensualAvanzado', 'mensual'], ['semestral', 'semestralAvanzado', 'semestral'], ['anual', 'anualAvanzado', 'anual']] as const) {
      if (dto[avanzado] <= dto[base]) throw new BadRequestException(`En el plan ${nombre}, Base + Avanzado tiene que costar más que Base.`);
    }
    // Un período largo que sale más caro por mes que el mensual no lo elige nadie
    // y casi seguro es un error de tipeo (un cero de más o de menos).
    for (const [mensual, largo, nombre] of [['mensual', 'semestral', 'semestral'], ['mensual', 'anual', 'anual'], ['mensualAvanzado', 'semestralAvanzado', 'semestral con Avanzado'], ['mensualAvanzado', 'anualAvanzado', 'anual con Avanzado']] as const) {
      const porMes = dto[largo] / antes[largo].months;
      if (porMes > dto[mensual]) throw new BadRequestException(`El plan ${nombre} queda en $${Math.round(porMes)} por mes, más caro que el mensual ($${dto[mensual]}). Revisá el monto.`);
    }
    // Una campaña prendida que quedaría igual o más cara que la lista nueva
    // dejaría de aplicarse sin que nadie lo note.
    const prendidas = await this.prisma.priceCampaign.findMany({ where: { isActive: true }, select: { name: true, priceBase: true, priceAdvanced: true } });
    const pisada = prendidas.find((c) => Number(c.priceBase) >= dto.mensual || Number(c.priceAdvanced) >= dto.mensualAvanzado);
    if (pisada) {
      throw new BadRequestException(`La campaña "${pisada.name}" está prendida con un precio que ya no sería menor al de lista. Bajale el precio o apagala antes.`);
    }

    const cambios = claves.filter((k) => dto[k] !== antes[k].amount);
    if (cambios.length > 0) {
      await this.prisma.$transaction([
        this.prisma.planPrice.createMany({ data: cambios.map((k) => ({ plan: k, amount: new Prisma.Decimal(dto[k]), createdBy: adminId })) }),
        this.prisma.platformAdminLog.create({
          data: {
            adminId,
            action: 'update_plan_prices',
            targetType: 'plan_prices',
            targetId: 'plan_prices',
            details: Object.fromEntries(cambios.map((k) => [k, { antes: antes[k].amount, despues: dto[k] }])),
          },
        }),
      ]);
      await this.subscriptions.cargarPrecios(true);
    }
    return this.listPriceCampaigns();
  }

  // ── Qué se puede crear desde el alta ──────────────────────────────────────
  // Un interruptor por módulo (modulos-alta.ts). Uno sin alta real (LISTO en
  // false) no se deja prender: crearía un negocio a medias.
  async altaModulos() {
    const abiertos = await leerModulosAlta(this.prisma);
    const filas = await this.prisma.altaModulo.findMany();
    return MODULOS_ALTA.map((m) => {
      const fila = filas.find((f) => f.modulo === m);
      return { modulo: m, activo: abiertos[m], listo: LISTO[m], deFabrica: ABIERTO_DE_FABRICA[m], updatedAt: fila?.updatedAt.toISOString() ?? null };
    });
  }

  async setAltaModulo(adminId: string, modulo: string, activo: boolean) {
    if (!esModuloAlta(modulo)) throw new BadRequestException('Ese módulo no existe.');
    if (activo && !LISTO[modulo]) throw new BadRequestException('Ese módulo todavía no tiene un alta que cree su negocio: no se puede abrir.');
    const antes = (await leerModulosAlta(this.prisma))[modulo];
    await this.prisma.$transaction([
      this.prisma.altaModulo.upsert({ where: { modulo }, create: { modulo, activo, updatedBy: adminId }, update: { activo, updatedBy: adminId } }),
      this.prisma.platformAdminLog.create({
        data: { adminId, action: 'alta_modulo', targetType: 'alta_modulos', targetId: modulo, details: { antes, despues: activo } },
      }),
    ]);
    return this.altaModulos();
  }

  // ── Precios de Turnos ─────────────────────────────────────────────────────
  // Mismo criterio que los de Tienda: una fila nueva por precio que cambia, y
  // rige para quien active o cambie su plan de ahí en más (a quien ya tiene el
  // débito autorizado no se le toca). Los nueve de los planes y los dos del Avanzado.
  async updateTurnosPlanPrices(adminId: string, dto: UpdateTurnosPlanPricesDto) {
    const antes = await this.subscriptions.preciosTurnos();
    const { minAmount } = this.subscriptions.preciosDeLista();
    const nuevos: PreciosTurnos = {
      belleza: { ...dto.belleza },
      profesionales: { ...dto.profesionales },
      bienestar: { ...dto.bienestar },
      avanzado: dto.avanzado ?? antes.avanzado,
      avanzadoIndependiente: dto.avanzadoIndependiente ?? antes.avanzadoIndependiente,
    };
    const error = errorDePreciosTurnos(nuevos, minAmount);
    if (error) throw new BadRequestException(error);

    const cambios = GRUPOS_TURNOS.flatMap((g) =>
      PLANES_TURNOS.filter((p) => nuevos[g][p] !== antes[g][p]).map((p) => ({ clave: claveTurnos(g, p), antes: antes[g][p], despues: nuevos[g][p] })),
    );
    if (nuevos.avanzado !== antes.avanzado) cambios.push({ clave: CLAVE_AVANZADO_TURNOS, antes: antes.avanzado, despues: nuevos.avanzado });
    if (nuevos.avanzadoIndependiente !== antes.avanzadoIndependiente) {
      cambios.push({ clave: CLAVE_AVANZADO_INDEPENDIENTE, antes: antes.avanzadoIndependiente, despues: nuevos.avanzadoIndependiente });
    }
    if (cambios.length > 0) {
      await this.prisma.$transaction([
        this.prisma.planPrice.createMany({
          data: cambios.map((c) => ({ plan: c.clave, amount: new Prisma.Decimal(c.despues), createdBy: adminId })),
        }),
        this.prisma.platformAdminLog.create({
          data: {
            adminId,
            action: 'update_turnos_plan_prices',
            targetType: 'plan_prices',
            targetId: 'turnos',
            details: Object.fromEntries(cambios.map((c) => [c.clave, { antes: c.antes, despues: c.despues }])),
          },
        }),
      ]);
      await this.subscriptions.cargarPrecios(true);
    }
    return this.listPriceCampaigns();
  }

  async createPriceCampaign(adminId: string, dto: CreatePriceCampaignDto) {
    await this.subscriptions.cargarPrecios();
    const code = dto.code?.trim() ? PlatformService.normalizarCodigo(dto.code) : null;
    if (code !== null && code.length < 3) throw new BadRequestException('El código tiene que tener al menos 3 caracteres');
    this.validarPreciosDeCampania(dto.priceBase, dto.priceAdvanced);
    const startsAt = this.parseVencimiento(dto.startsAt);
    const endsAt = this.parseVencimiento(dto.endsAt);
    this.validarFechasDeCampania(startsAt, endsAt);
    const isActive = dto.isActive ?? false;

    if (code) {
      const [campania, descuento] = await Promise.all([
        this.prisma.priceCampaign.findUnique({ where: { code } }),
        this.prisma.platformDiscountCode.findUnique({ where: { code } }),
      ]);
      if (campania) throw new BadRequestException(`Ya existe una campaña con el código ${code}`);
      if (descuento) throw new BadRequestException(`${code} ya existe como código de descuento`);
    } else if (isActive) {
      await this.validarUnicaPublicaActiva(null);
    }

    const creada = await this.prisma.priceCampaign.create({
      data: {
        name: dto.name.trim(),
        code,
        isActive,
        priceBase: new Prisma.Decimal(dto.priceBase),
        priceAdvanced: new Prisma.Decimal(dto.priceAdvanced),
        months: dto.months,
        maxSlots: dto.maxSlots ?? null,
        showCounter: dto.showCounter ?? true,
        startsAt,
        endsAt,
        note: dto.note?.trim() || null,
        createdBy: adminId,
      },
    });
    await this.prisma.platformAdminLog.create({
      data: {
        adminId,
        action: 'create_price_campaign',
        targetType: 'price_campaign',
        targetId: creada.id,
        details: { name: creada.name, code, isActive, priceBase: dto.priceBase, priceAdvanced: dto.priceAdvanced, months: dto.months, maxSlots: dto.maxSlots ?? null },
      },
    });
    return this.listPriceCampaigns();
  }

  // Editar una campaña cambia lo que pagan los que entren DESPUÉS: a los que ya
  // entraron les quedó el precio copiado en su suscripción.
  async updatePriceCampaign(adminId: string, id: string, dto: UpdatePriceCampaignDto) {
    await this.subscriptions.cargarPrecios();
    const actual = await this.prisma.priceCampaign.findUnique({ where: { id } });
    if (!actual) throw new NotFoundException('Campaña no encontrada');

    this.validarPreciosDeCampania(dto.priceBase ?? Number(actual.priceBase), dto.priceAdvanced ?? Number(actual.priceAdvanced));
    const startsAt = dto.startsAt !== undefined ? this.parseVencimiento(dto.startsAt) : actual.startsAt;
    const endsAt = dto.endsAt !== undefined ? this.parseVencimiento(dto.endsAt) : actual.endsAt;
    this.validarFechasDeCampania(startsAt, endsAt);
    const isActive = dto.isActive ?? actual.isActive;
    if (actual.code === null && isActive) await this.validarUnicaPublicaActiva(id);

    await this.prisma.priceCampaign.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.priceBase !== undefined ? { priceBase: new Prisma.Decimal(dto.priceBase) } : {}),
        ...(dto.priceAdvanced !== undefined ? { priceAdvanced: new Prisma.Decimal(dto.priceAdvanced) } : {}),
        ...(dto.months !== undefined ? { months: dto.months } : {}),
        ...(dto.maxSlots !== undefined ? { maxSlots: dto.maxSlots } : {}),
        ...(dto.showCounter !== undefined ? { showCounter: dto.showCounter } : {}),
        ...(dto.startsAt !== undefined ? { startsAt } : {}),
        ...(dto.endsAt !== undefined ? { endsAt } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.note !== undefined ? { note: dto.note?.trim() || null } : {}),
      },
    });
    await this.prisma.platformAdminLog.create({
      data: {
        adminId,
        action: 'update_price_campaign',
        targetType: 'price_campaign',
        targetId: id,
        details: { name: actual.name, ...dto },
      },
    });
    return this.listPriceCampaigns();
  }

  private parseVencimiento(valor: string | null | undefined): Date | null {
    if (valor === undefined || valor === null || valor === '') return null;
    const d = new Date(valor);
    if (Number.isNaN(d.getTime())) throw new BadRequestException('expiresAt inválido (usar ISO 8601)');
    return d;
  }
}

// El cargo se guarda recortado y vacío = null, así el hilo de Soporte no
// muestra "  de Órbita" si alguien deja espacios en el formulario.
function cargoDe(dto: UpsertPlatformAdminDto): string | null {
  const c = dto.jobTitle?.trim();
  return c ? c : null;
}

// Permisos a guardar: undefined = no se tocan. A un SUPERADMIN se le vacían (ya puede todo, y si
// algún día deja de serlo no hereda permisos viejos que nadie le volvió a mirar).
function permisosDe(dto: UpsertPlatformAdminDto): string[] | undefined {
  // A la cuenta de demostración tampoco: no es del equipo y no se le habilita nada.
  if (dto.role === 'SUPERADMIN' || dto.role === 'REVISOR') return [];
  return dto.permisos === undefined ? undefined : [...new Set(dto.permisos)];
}

// El correo personal se guarda recortado y en minúsculas; vacío o ausente = null.
function correoPersonalDe(dto: { personalEmail?: string }): string | null {
  const c = dto.personalEmail?.trim().toLowerCase();
  return c ? c : null;
}

// "mililucchi2017@gmail.com" → "mi***@gmail.com": el log y la respuesta no repiten el correo entero.
function enmascararCorreo(correo: string): string {
  const [local, dominio] = correo.split('@');
  return `${local.slice(0, 2)}***@${dominio}`;
}
