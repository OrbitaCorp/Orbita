import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { soloClientesReales } from '../customers/clientes-visibles';
import { pickPrimaryImageUrl } from '../common/utils/product-image.util';
import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import type { ProductoDelReporte, ReporteSemanalData } from './reporte-semanal.types';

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
@Injectable()
export class WeeklyReportsService {
  constructor(private readonly prisma: PrismaService) {}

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
    data.consejos = consejosPara(data);
    return data;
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

function redondear(n: number) {
  return Math.round(n * 100) / 100;
}

// Hasta tres consejos concretos, del más urgente al más general. Reglas fijas
// y no IA: son gratis, no inventan y el dueño entiende de dónde salen.
export function consejosPara(d: ReporteSemanalData): string[] {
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
