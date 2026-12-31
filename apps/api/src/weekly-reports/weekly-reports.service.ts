import { GoneException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { soloClientesReales } from '../customers/clientes-visibles';
import { pickPrimaryImageUrl } from '../common/utils/product-image.util';
import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import { escaparHtml } from '../common/utils/html';
import { fmtPesos } from '../common/utils/pesos';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { MailService } from '../mail/mail.service';
import {
  NOMBRE_REPORTE_SEMANAL,
  NOMBRE_REPORTE_SEMANAL_POS,
  NOMBRE_REPORTE_SEMANAL_TRASLADOS,
  componentesReporteSemanal,
  numeroWhatsApp,
  plantillaReporteSemanal,
  type ReporteDe,
} from '../whatsapp/plantillas';
import { PosReportesService } from '../pos/pos-reportes.service';
import { AVISO_SEMANA } from '../pos/dominio/avisos';
import { resumenDelPos, semanaDelPos } from './reporte-pos';
import { RUBRO_TRASLADOS } from '../onboarding/modulos-alta';
import { ROLES_PROPIETARIO } from '../notifications/notification-events';
import type { ProductoDelReporte, ReporteSemanalData } from './reporte-semanal.types';
import { mejorasPara, revisarTienda } from './mejoras-de-la-tienda';

const DIA_MS = 24 * 60 * 60 * 1000;
// Cuánto anda el link del reporte. Lo bastante para volver a mirarlo o
// mandárselo al socio, sin que quede abierto para siempre.
const DIAS_VIGENCIA = 90;
// Para "lo miran y no lo compran" hacen falta unas cuantas aperturas: con una
// o dos no hay nada que leer.
const MIN_VISTAS_SIN_VENTA = 3;
// Debajo de esto la semana tuvo "pocas visitas" y el consejo es difundir.
const POCAS_VISITAS = 20;
const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
// El negocio de la EMPRESA (el que tiene conectado el WhatsApp de Órbita): mismo
// criterio que marketing/whatsapp-ventas (MARKETING_NEGOCIO, por defecto "negocio").
const NEGOCIO_EMPRESA_POR_DEFECTO = 'negocio';
// Mismo criterio que el panel (ReportsService): todo lo no cancelado es venta.
const VENDIDO: Prisma.EnumOrderStatusFilter = { not: 'CANCELLED' };

/** Lunes (día de Argentina, "YYYY-MM-DD") de la semana en que cae `instante`. */
export function lunesDe(instante: Date): string {
  const hoy = fechaArgentina(instante);
  const dia = diaYHoraArgentina(instante).dia; // 0 = domingo
  const atras = (dia + 6) % 7;
  return sumarDias(hoy, -atras);
}

function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

// Una fecha "YYYY-MM-DD" como valor de una columna @db.Date.
function comoFecha(fecha: string): Date {
  return new Date(`${fecha}T00:00:00Z`);
}

// Reporte semanal del dueño: lo que pasó en su tienda de lunes a domingo, con
// un link que se abre sin iniciar sesión (ver WeeklyReport en el schema).
export type ResultadoEnvio = {
  reportes: number;
  porWhatsapp: number;
  porEmail: number;
  sinCanal: number;
  /** Los puntos de venta van aparte: `reportes` y `sinCanal` se comparan con cuántas TIENDAS hay (vigilancia). */
  pos: { porWhatsapp: number; sinMandar: number };
  plantilla: string | null;
  // businessId → link del reporte, para sumarlo al aviso del panel.
  enlaces: Record<string, string>;
};

@Injectable()
export class WeeklyReportsService {
  private readonly logger = new Logger(WeeklyReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Opcionales: el script de prueba (prisma/reporte-semanal.ts) arma el
    // servicio solo con Prisma, para generar un reporte sin mandar nada.
    @Optional() private readonly whatsapp?: WhatsappService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly posReportes?: PosReportesService,
  ) {}

  /** La base de los links que se mandan (la web de Órbita), sin barra final. */
  static web(): string {
    return (process.env.FRONTEND_URL ?? 'https://orbita.site').replace(/\/+$/, '');
  }

  // El envío de los lunes (lo dispara internal-cron/reporte-semanal, una vez
  // por semana). A cada tienda activa le arma el reporte de la semana que
  // terminó y se lo manda al dueño:
  //   - por WhatsApp, desde el número de la EMPRESA, con la plantilla
  //     orbita_reporte_semanal y el botón al link — si la plantilla ya está
  //     aprobada, el celular del alta (BusinessConfig.whatsapp) se entiende y el
  //     dueño no apagó "Reporte semanal por WhatsApp" en Notificaciones;
  //   - si no sale por ahí, por email a los dueños (owner/admin) — salvo que ya
  //     les llegue el email del aviso "Reporte semanal", que ahora lleva el link.
  // La primera vez crea la plantilla en Meta: queda en revisión y esa semana
  // sale por email; el disparo de cada 5 minutos pregunta hasta que se aprueba.
  // Al punto de venta le sale su propia plantilla y nada más que por WhatsApp (31/12/2026): sus correos son otros
  // (src/pos/pos-avisos.service.ts). Se apaga en su Configuración.
  // Cada mensaje lo cobra Meta a la cuenta de la empresa (~US$0,03).
  async enviarSemana(ahora = new Date()): Promise<ResultadoEnvio> {
    const resultado: ResultadoEnvio = { reportes: 0, porWhatsapp: 0, porEmail: 0, sinCanal: 0, pos: { porWhatsapp: 0, sinMandar: 0 }, plantilla: null, enlaces: {} };
    const empresa = await this.negocioDeLaEmpresa();
    const plantilla = empresa ? await this.asegurarPlantilla(empresa) : null;
    resultado.plantilla = plantilla;
    const semana = sumarDias(lunesDe(ahora), -7);
    const web = WeeklyReportsService.web();

    const negocios = await this.prisma.business.findMany({
      where: {
        isActive: true,
        isPaused: false,
        isDemo: false,
        deletedAt: null,
        cancelledAt: null,
        // Las muestras de la captación (marketing/whatsapp-ventas/muestra) tienen el WhatsApp de un comercio que no es cliente.
        isTest: false,
        // Tiendas y puntos de venta. Un negocio de Turnos, Alquileres o Gimnasio (tiene su ReservaConfig)
        // lo recibiría vacío. Cuando esos módulos tengan su propio reporte, va aparte.
        reservasConfig: { none: {} },
        ...(empresa ? { id: { not: empresa } } : {}),
      },
      select: {
        id: true,
        name: true,
        industry: true,
        businessConfig: { select: { whatsapp: true } },
        notificationConfig: { select: { matrix: true } },
        posConfig: { select: { avisosApagados: true } },
      },
    });

    // Los números que alguna tienda tiene conectados a Órbita (WhatsApp con Orbi).
    // A esos no se les manda: el mensaje entraría a la bandeja de esa tienda y su
    // Orbi le contestaría al de la empresa, que le contestaría de vuelta.
    const conectados = new Set(
      (await this.prisma.whatsappConnection.findMany({ where: { status: 'ACTIVE' }, select: { displayPhone: true } }))
        .map((c) => soloDigitos(c.displayPhone))
        .filter((d) => d.length >= 10),
    );
    // Traslados tiene su plantilla; mientras Meta no la apruebe, le sale la de siempre.
    const conLaSuya = !!empresa && negocios.some((n) => n.industry === RUBRO_TRASLADOS) && (await this.estadoDe(empresa, 'traslados')) === 'APPROVED';
    const conLaDelPos = !!empresa && negocios.some((n) => n.posConfig) && (await this.estadoDe(empresa, 'pos')) === 'APPROVED';
    const esConectado = (numero: string) => [...conectados].some((d) => d.slice(-10) === numero.slice(-10));

    for (const n of negocios) {
      // Apagado, o sin la plantilla aprobada, no hay por dónde mandarlo.
      if (n.posConfig && (!conLaDelPos || n.posConfig.avisosApagados.includes(AVISO_SEMANA))) continue;
      let token: string;
      let data: ReporteSemanalData;
      try {
        ({ token, data } = await this.generar(n.id, semana));
      } catch (e) {
        this.logger.error(`Reporte semanal de ${n.id}: no se pudo armar — ${describeError(e)}`);
        continue;
      }
      // Un mostrador que no vendió ni esta semana ni la otra no lo está usando.
      if (n.posConfig && !data.ventas.pedidos && !data.ventas.anterior.pedidos) continue;
      if (!n.posConfig) resultado.reportes++;
      const link = `${web}/reporte/${token}`;
      resultado.enlaces[n.id] = link;

      const prefs = ((n.notificationConfig?.matrix ?? {}) as Record<string, { email?: boolean; whatsapp?: boolean }>).reporte_semanal;
      // Prendido salvo que el dueño lo haya apagado a propósito.
      if (prefs?.whatsapp === false) continue;

      const numero = numeroWhatsApp(n.businessConfig?.whatsapp);
      const deTraslados = conLaSuya && n.industry === RUBRO_TRASLADOS;
      if (empresa && (deTraslados || n.posConfig || plantilla === 'APPROVED') && numero && !esConectado(numero) && this.whatsapp) {
        try {
          await this.whatsapp.enviarPlantilla(
            empresa,
            numero,
            n.posConfig ? NOMBRE_REPORTE_SEMANAL_POS : deTraslados ? NOMBRE_REPORTE_SEMANAL_TRASLADOS : NOMBRE_REPORTE_SEMANAL,
            componentesReporteSemanal({ negocio: n.name, resumen: resumenCorto(data), token }),
          );
          if (n.posConfig) resultado.pos.porWhatsapp++;
          else resultado.porWhatsapp++;
          continue;
        } catch (e) {
          this.logger.warn(`Reporte semanal de ${n.id} por WhatsApp: no salió${n.posConfig ? '' : ', va por email'} — ${describeError(e)}`);
        }
      }
      if (n.posConfig) {
        resultado.pos.sinMandar++;
        continue;
      }
      // El aviso "Reporte semanal" por email ya lleva el link: no se manda dos veces.
      // (A Traslados ese aviso no le va: habla de ventas y pedidos.)
      if (prefs?.email && n.industry !== RUBRO_TRASLADOS) continue;
      if (await this.porEmail(n.id, n.name, data, link)) resultado.porEmail++;
      else resultado.sinCanal++;
    }

    this.logger.log(
      `Reporte semanal: ${resultado.reportes} armados, ${resultado.porWhatsapp} por WhatsApp, ${resultado.porEmail} por email (plantilla ${plantilla ?? 'sin WhatsApp de la empresa'}); puntos de venta: ${resultado.pos.porWhatsapp} por WhatsApp, ${resultado.pos.sinMandar} sin mandar`,
    );
    return resultado;
  }

  /**
   * Pide a Meta la plantilla del reporte si todavía no se pidió nunca (lo llama el disparo de cada 5 minutos).
   * Si ya existe, en el estado que sea, no hace nada: la revisión la sigue revisarPlantillasPendientes y una
   * rechazada se vuelve a pedir recién el lunes, en enviarSemana. Devuelve el estado, o null sin WhatsApp de la empresa.
   */
  async prepararPlantilla(): Promise<string | null> {
    if (!this.whatsapp) return null;
    const empresa = await this.negocioDeLaEmpresa();
    if (!empresa) return null;
    await this.estadoDe(empresa, 'traslados');
    await this.estadoDe(empresa, 'pos');
    const ya = await this.whatsapp.estadoPlantilla(empresa, NOMBRE_REPORTE_SEMANAL);
    if (ya) return ya.estado;
    return this.asegurarPlantilla(empresa);
  }

  /** El estado de la plantilla propia de un módulo. Si no se pidió nunca, la pide. */
  private async estadoDe(empresa: string, de: Exclude<ReporteDe, 'tienda'>): Promise<string | null> {
    if (!this.whatsapp) return null;
    try {
      const plantilla = plantillaReporteSemanal(WeeklyReportsService.web(), de);
      const ya = await this.whatsapp.estadoPlantilla(empresa, plantilla.name);
      if (ya) return ya.estado;
      return (await this.whatsapp.asegurarPlantilla(empresa, plantilla)).estado;
    } catch (e) {
      this.logger.warn(`Reporte semanal: no se pudo ver la plantilla de ${de} — ${describeError(e)}`);
      return null;
    }
  }

  private async negocioDeLaEmpresa(): Promise<string | null> {
    const subdominio = process.env.MARKETING_NEGOCIO?.trim().toLowerCase() || NEGOCIO_EMPRESA_POR_DEFECTO;
    const n = await this.prisma.business.findFirst({ where: { subdomain: subdominio, deletedAt: null }, select: { id: true } });
    return n?.id ?? null;
  }

  // El estado de la plantilla en la cuenta de la empresa; si no está (o Meta la
  // rechazó), la crea. null sin WhatsApp de la empresa conectado o si falla.
  private async asegurarPlantilla(empresa: string): Promise<string | null> {
    if (!this.whatsapp) return null;
    try {
      const ya = await this.whatsapp.estadoPlantilla(empresa, NOMBRE_REPORTE_SEMANAL);
      if (ya && ya.estado !== 'REJECTED') return ya.estado;
      const creada = await this.whatsapp.asegurarPlantilla(empresa, plantillaReporteSemanal(WeeklyReportsService.web()));
      return creada.estado;
    } catch (e) {
      this.logger.warn(`Reporte semanal: no se pudo preparar la plantilla de WhatsApp — ${describeError(e)}`);
      return null;
    }
  }

  // Mail de respaldo a los dueños (owner/admin activos). true si salió al menos uno.
  private async porEmail(businessId: string, negocio: string, data: ReporteSemanalData, link: string): Promise<boolean> {
    if (!this.mail) return false;
    const duenos = await this.prisma.member.findMany({
      where: { businessId, status: 'ACTIVE', role: { name: { in: ROLES_PROPIETARIO } } },
      select: { email: true },
    });
    const cuerpo =
      `<p>Ya está el resumen de la semana de <strong>${escaparHtml(negocio)}</strong>: ${escaparHtml(resumenCorto(data))}.</p>` +
      `<p>${data.traslados ? 'Mirá qué destinos vieron más' : 'Mirá lo que más miraron, lo que más se vendió'} y qué conviene hacer esta semana:</p>` +
      `<p><a href="${escaparHtml(link)}" style="color:#2563eb; font-weight:600;">Ver mi reporte de la semana</a></p>`;
    let alguno = false;
    for (const d of duenos) {
      try {
        if (await this.mail.sendCustomEmail(d.email, `Tu semana en ${negocio}`, cuerpo, { businessId })) alguno = true;
      } catch (e) {
        this.logger.warn(`Reporte semanal de ${businessId} por email: no salió — ${describeError(e)}`);
      }
    }
    return alguno;
  }

  // Arma (o vuelve a armar) el reporte de la semana en la que cae `semana`
  // ("YYYY-MM-DD"). Sin `semana`, la última semana completa. Devuelve
  // el token del link: si la semana ya tenía reporte, el mismo de antes.
  async generar(businessId: string, semana?: string): Promise<{ token: string; data: ReporteSemanalData }> {
    // Cualquier día de la semana pedida vale: se lleva a su lunes.
    const desde = semana ? lunesDe(new Date(`${semana}T12:00:00-03:00`)) : sumarDias(lunesDe(new Date()), -7);
    const data = await this.calcular(businessId, desde);
    const expiresAt = new Date(Date.now() + DIAS_VIGENCIA * DIA_MS);
    const json = data as unknown as Prisma.InputJsonValue;
    const reporte = await this.prisma.weeklyReport.upsert({
      where: { businessId_weekStart: { businessId, weekStart: comoFecha(desde) } },
      create: { businessId, weekStart: comoFecha(desde), token: randomBytes(32).toString('base64url'), data: json, expiresAt },
      update: { data: json, expiresAt },
      select: { token: true },
    });
    return { token: reporte.token, data };
  }

  // Lo que pide la página pública. 404 si el token no existe, 410 si venció.
  async porToken(token: string) {
    const reporte = await this.prisma.weeklyReport.findUnique({
      where: { token },
      select: { data: true, expiresAt: true, updatedAt: true, business: { select: { deletedAt: true } } },
    });
    if (!reporte || reporte.business.deletedAt) throw new NotFoundException('Este reporte no existe.');
    if (reporte.expiresAt < new Date()) throw new GoneException('Este reporte ya venció. Pedí uno nuevo desde tu panel.');
    return { data: reporte.data as unknown as ReporteSemanalData, generadoEl: reporte.updatedAt.toISOString() };
  }

  async calcular(businessId: string, lunes: string): Promise<ReporteSemanalData> {
    const domingo = sumarDias(lunes, 6);
    const lunesAnterior = sumarDias(lunes, -7);
    const desde = inicioDeDiaArgentina(lunes);
    const hasta = inicioDeDiaArgentina(sumarDias(lunes, 7));
    const desdeAnterior = inicioDeDiaArgentina(lunesAnterior);
    const pos = await this.delPos(businessId, { lunes, domingo, lunesAnterior, domingoAnterior: sumarDias(lunes, -1) });
    if (pos) return pos;

    const pedidosDe = (gte: Date, lt: Date): Prisma.OrderWhereInput => ({
      businessId,
      deletedAt: null,
      status: VENDIDO,
      createdAt: { gte, lt },
    });

    const [negocio, pedidos, anterior, visitas, visitasAnterior, vistas, vistasAnterior, clientesNuevos] =
      await Promise.all([
        this.prisma.business.findUniqueOrThrow({
          where: { id: businessId },
          select: {
            name: true,
            industry: true,
            subdomain: true,
            storefrontConfig: { select: { logoUrl: true, colorPrimary: true } },
            customDomains: { where: { status: 'ACTIVE' }, select: { domain: true }, take: 1 },
          },
        }),
        this.prisma.order.findMany({
          where: pedidosDe(desde, hasta),
          select: {
            total: true,
            origin: true,
            createdAt: true,
            items: {
              where: { isConcept: false },
              select: { quantity: true, unitPrice: true, discountAmount: true, variant: { select: { productId: true } } },
            },
          },
        }),
        this.prisma.order.aggregate({ where: pedidosDe(desdeAnterior, desde), _sum: { total: true }, _count: true }),
        this.prisma.storeVisit.count({ where: { businessId, createdAt: { gte: desde, lt: hasta } } }),
        this.prisma.storeVisit.count({ where: { businessId, createdAt: { gte: desdeAnterior, lt: desde } } }),
        this.prisma.productViewDaily.groupBy({
          by: ['productId'],
          where: { businessId, day: { gte: comoFecha(lunes), lte: comoFecha(domingo) } },
          _sum: { views: true },
        }),
        this.prisma.productViewDaily.aggregate({
          where: { businessId, day: { gte: comoFecha(lunesAnterior), lt: comoFecha(lunes) } },
          _sum: { views: true },
        }),
        this.prisma.customer.count({
          where: { businessId, deletedAt: null, createdAt: { gte: desde, lt: hasta }, AND: [soloClientesReales] },
        }),
      ]);

    // ── Ventas ──
    const total = redondear(pedidos.reduce((s, p) => s + Number(p.total), 0));
    // Para la conversión solo cuentan los pedidos que hizo el cliente en la
    // tienda web: los que carga el negocio o toma Orbi por WhatsApp no pasaron
    // por una visita.
    const porLaTienda = pedidos.filter((p) => p.origin === 'STOREFRONT').length;

    const pedidosPorDia = new Map<number, number>();
    for (const p of pedidos) {
      const dia = diaYHoraArgentina(p.createdAt).dia;
      pedidosPorDia.set(dia, (pedidosPorDia.get(dia) ?? 0) + 1);
    }
    const [diaPico] = [...pedidosPorDia.entries()].sort((a, b) => b[1] - a[1]);

    const vendidos = new Map<string, { unidades: number; importe: number }>();
    for (const p of pedidos) {
      for (const it of p.items) {
        const acum = vendidos.get(it.variant.productId) ?? { unidades: 0, importe: 0 };
        acum.unidades += it.quantity;
        acum.importe += it.quantity * Number(it.unitPrice) - Number(it.discountAmount);
        vendidos.set(it.variant.productId, acum);
      }
    }

    const vistasPorProducto = new Map(vistas.map((v) => [v.productId, v._sum.views ?? 0]));
    const totalVistas = [...vistasPorProducto.values()].reduce((s, n) => s + n, 0);

    // ── Datos de los productos que aparecen en alguna lista ──
    const ids = [...new Set([...vistasPorProducto.keys(), ...vendidos.keys()])];
    const productos = ids.length
      ? await this.prisma.product.findMany({
          where: { id: { in: ids }, businessId },
          select: {
            id: true,
            name: true,
            basePrice: true,
            status: true,
            byOrder: true,
            deletedAt: true,
            images: { select: { url: true, isPrimary: true, optionValueId: true }, orderBy: { position: 'asc' } },
            variants: { where: { deletedAt: null }, select: { showStock: true, stock: { select: { quantity: true } } } },
          },
        })
      : [];
    const porId = new Map(productos.map((p) => [p.id, p]));
    const base = (id: string): ProductoDelReporte | null => {
      const p = porId.get(id);
      if (!p) return null;
      return { id: p.id, nombre: p.name, foto: pickPrimaryImageUrl(p.images), precio: Number(p.basePrice) };
    };
    const sinStock = (id: string): boolean => {
      const p = porId.get(id);
      if (!p || p.deletedAt || p.byOrder) return false;
      if (p.status === 'OUT_OF_STOCK') return true;
      const conStock = p.variants.filter((v) => v.showStock);
      if (conStock.length === 0) return false;
      return conStock.every((v) => v.stock.reduce((s, st) => s + st.quantity, 0) <= 0);
    };
    const vivo = (id: string) => {
      const p = porId.get(id);
      return !!p && !p.deletedAt && p.status !== 'DRAFT';
    };

    const porVistas = [...vistasPorProducto.entries()].sort((a, b) => b[1] - a[1]);

    const masVistos = porVistas
      .filter(([id]) => vivo(id))
      .slice(0, 5)
      .flatMap(([id, n]) => {
        const p = base(id);
        return p ? [{ ...p, vistas: n, vendidos: vendidos.get(id)?.unidades ?? 0 }] : [];
      });

    const masVendidos = [...vendidos.entries()]
      .sort((a, b) => b[1].unidades - a[1].unidades)
      .slice(0, 5)
      .flatMap(([id, v]) => {
        const p = base(id);
        return p ? [{ ...p, unidades: v.unidades, importe: redondear(v.importe) }] : [];
      });

    const sinStockConVistas = porVistas
      .filter(([id]) => vivo(id) && sinStock(id))
      .slice(0, 3)
      .flatMap(([id, n]) => {
        const p = base(id);
        return p ? [{ ...p, vistas: n }] : [];
      });

    // Sin stock no vendió porque no había: eso ya sale en la lista de arriba.
    const miranNoCompran = porVistas
      .filter(([id, n]) => n >= MIN_VISTAS_SIN_VENTA && !vendidos.has(id) && vivo(id) && !sinStock(id))
      .slice(0, 3)
      .flatMap(([id, n]) => {
        const p = base(id);
        return p ? [{ ...p, vistas: n }] : [];
      });

    const dominio = negocio.customDomains[0]?.domain;
    const data: ReporteSemanalData = {
      version: 1,
      negocio: {
        nombre: negocio.name,
        logoUrl: negocio.storefrontConfig?.logoUrl ?? null,
        colorPrimario: negocio.storefrontConfig?.colorPrimary ?? null,
        urlTienda: dominio ? `https://${dominio}` : `https://${negocio.subdomain}.orbita.site`,
      },
      semana: { desde: lunes, hasta: domingo },
      ventas: {
        total,
        pedidos: pedidos.length,
        ticketPromedio: pedidos.length ? redondear(total / pedidos.length) : null,
        anterior: { total: redondear(Number(anterior._sum.total ?? 0)), pedidos: anterior._count },
      },
      visitas: { total: visitas, anterior: visitasAnterior },
      vistasProductos: { total: totalVistas, anterior: vistasAnterior._sum.views ?? 0 },
      clientesNuevos,
      conversion: conversion(porLaTienda, visitas),
      mejorDia: diaPico ? { nombre: NOMBRES_DIA[diaPico[0]], pedidos: diaPico[1] } : null,
      masVistos,
      masVendidos,
      miranNoCompran,
      sinStockConVistas,
      consejos: [],
    };
    if (negocio.industry === RUBRO_TRASLADOS) {
      data.traslados = await this.contactosDe(businessId, lunes);
      // No vende online ni lleva stock: «lo miran y no lo compran» diría lo mismo de todos sus destinos.
      data.miranNoCompran = [];
      data.sinStockConVistas = [];
    }
    data.consejos = consejosPara(data);
    // Si la revisión de la tienda falla, el reporte sale igual, sin esa sección.
    try {
      data.mejoras = mejorasPara(await revisarTienda(this.prisma, businessId));
    } catch (e) {
      this.logger.warn(`Reporte semanal: no se pudo revisar la tienda ${businessId} — ${describeError(e)}`);
    }
    return data;
  }

  /** La semana de un punto de venta. null: no es de POS. */
  private async delPos(id: string, semana: Parameters<typeof semanaDelPos>[3]): Promise<ReporteSemanalData | null> {
    if (!this.posReportes) return null;
    const n = await this.prisma.business.findFirst({
      where: { id, posConfig: { isNot: null } },
      select: { id: true, name: true, subdomain: true, storefrontConfig: { select: { logoUrl: true, colorPrimary: true } } },
    });
    if (!n) return null;
    return semanaDelPos(this.prisma, this.posReportes, { ...n, logoUrl: n.storefrontConfig?.logoUrl ?? null, colorPrimary: n.storefrontConfig?.colorPrimary ?? null }, semana);
  }

  // Los toques en Llamar y WhatsApp de la semana y de la anterior (los cuenta contactos/, solo en Traslados). Si la
  // consulta falla, el reporte sale igual, sin contactos.
  private async contactosDe(businessId: string, lunes: string): Promise<{ contactos: number; anterior: number }> {
    const entre = async (desde: string, hasta: string) =>
      (await this.prisma.contactTapDaily.aggregate({ where: { businessId, day: { gte: comoFecha(desde), lt: comoFecha(hasta) } }, _sum: { taps: true } }))._sum.taps ?? 0;
    try {
      const [contactos, anterior] = await Promise.all([entre(lunes, sumarDias(lunes, 7)), entre(sumarDias(lunes, -7), lunes)]);
      return { contactos, anterior };
    } catch (e) {
      this.logger.warn(`Reporte semanal: no se pudieron leer los contactos de ${businessId} — ${describeError(e)}`);
      return { contactos: 0, anterior: 0 };
    }
  }
}

// Pedidos de la tienda cada 100 visitas. La visita se cuenta una vez por
// sesión y un mismo cliente puede comprar dos veces, así que con poco tráfico
// puede pasar de 100: ahí el número no dice nada y no se muestra.
function conversion(pedidos: number, visitas: number): number | null {
  if (visitas === 0) return null;
  const valor = Math.round((pedidos / visitas) * 1000) / 10;
  return valor > 100 ? null : valor;
}

function soloDigitos(s: string | null | undefined): string {
  return (s ?? '').replace(/\D/g, '');
}

function redondear(n: number) {
  return Math.round(n * 100) / 100;
}

// La frase del medio del mensaje: "vendiste $120.000 en 6 pedidos y entraron
// 340 personas a tu tienda". Corta, sin saltos de línea (regla de Meta).
export function resumenCorto(d: ReporteSemanalData): string {
  if (d.pos) return resumenDelPos(d);
  if (d.traslados) {
    const { contactos } = d.traslados;
    if (d.visitas.total === 0) return 'esta semana no entró nadie a tu página';
    const entraron = d.visitas.total === 1 ? 'entró 1 persona a tu página' : `entraron ${d.visitas.total} personas a tu página`;
    if (contactos === 0) return `${entraron} y nadie tocó Llamar ni WhatsApp`;
    return `${entraron} y tocaron Llamar o WhatsApp ${contactos === 1 ? '1 vez' : `${contactos} veces`}`;
  }
  const ventas =
    d.ventas.pedidos > 0
      ? `vendiste ${fmtPesos(Math.round(d.ventas.total))} en ${d.ventas.pedidos} ${d.ventas.pedidos === 1 ? 'pedido' : 'pedidos'}`
      : 'esta semana no hubo ventas';
  const visitas =
    d.visitas.total > 0
      ? d.visitas.total === 1
        ? 'entró 1 persona a tu tienda'
        : `entraron ${d.visitas.total} personas a tu tienda`
      : 'no entró nadie a tu tienda';
  return `${ventas} y ${visitas}`;
}

// Hasta tres consejos concretos, del más urgente al más general. Reglas fijas
// y no IA: son gratis, no inventan y el dueño entiende de dónde salen.
export function consejosPara(d: ReporteSemanalData): string[] {
  if (d.traslados) return consejosDeTraslados(d, d.traslados.contactos);
  const consejos: string[] = [];
  const sinStock = d.sinStockConVistas[0];
  if (sinStock) {
    consejos.push(
      `«${sinStock.nombre}» está sin stock y lo abrieron ${sinStock.vistas} veces. Si podés reponerlo, son ventas que hoy se están yendo.`,
    );
  }
  const sinVenta = d.miranNoCompran[0];
  if (sinVenta) {
    consejos.push(
      `«${sinVenta.nombre}» tuvo ${sinVenta.vistas} visitas y ninguna venta. Probá con otra foto, revisá el precio o ponele un descuento por unos días.`,
    );
  }
  if (d.visitas.total < POCAS_VISITAS) {
    consejos.push(
      'Entró poca gente a tu tienda esta semana. Compartí el link en tus estados de WhatsApp y en la bio de Instagram: es la forma más rápida de sumar visitas.',
    );
  }
  const estrella = d.masVendidos[0];
  if (estrella && consejos.length < 3) {
    consejos.push(`«${estrella.nombre}» fue lo más vendido. Ponelo como destacado y mostralo en tus historias para que se venda todavía más.`);
  }
  if (consejos.length === 0) {
    consejos.push('Subí fotos nuevas o productos nuevos esta semana: una tienda que se mueve hace que la gente vuelva a entrar.');
  }
  return consejos.slice(0, 3);
}

function consejosDeTraslados(d: ReporteSemanalData, contactos: number): string[] {
  const consejos: string[] = [];
  if (d.visitas.total < POCAS_VISITAS) {
    consejos.push('Entró poca gente a tu página esta semana. Compartí el link en tus estados de WhatsApp y en la bio de Instagram: es la forma más rápida de sumar visitas.');
  } else if (contactos === 0) {
    consejos.push('Entró gente y nadie te escribió ni te llamó. Revisá que tus destinos tengan foto y tarifa, y que tu WhatsApp esté bien cargado.');
  }
  const masVisto = d.masVistos[0];
  if (masVisto) consejos.push(`«${masVisto.nombre}» fue el destino que más miraron. Mostralo en tus historias con el link de tu página.`);
  if (consejos.length === 0) consejos.push('Pedile un testimonio a un pasajero de esta semana: leer a otro pasajero es lo que más ayuda a decidirse.');
  return consejos;
}
