import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import type { Devuelto } from './dominio/operaciones';
import { aCentavos, aPesos, sumar } from './dominio/plata';
import { PosService } from './pos.service';

const DIA = 86_400_000;
const MAX_DIAS = 366;
const PRODUCTOS = 100;

interface FilaProducto { id: string | null; nombre: string; detalle: string | null; categoria: string | null; unidad: string | null; cantidad: number; total: number; costo: number | null }

/** Cuánto se vendió, qué y con qué ganancia. Se calcula siempre de las ventas: no hay totales guardados. */
@Injectable()
export class PosReportesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
  ) {}

  async reporte(businessId: string, desde: string, hasta: string) {
    const { branchId } = await this.pos.contexto(businessId);
    const inicio = inicioDeDiaArgentina(desde);
    const fin = new Date(inicioDeDiaArgentina(hasta).getTime() + DIA);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || fin <= inicio) throw new BadRequestException('Elegí primero el día en que empieza.');
    if ((fin.getTime() - inicio.getTime()) / DIA > MAX_DIAS) throw new BadRequestException('Se puede ver hasta un año junto.');
    // Las fechas se guardan en UTC: se corre a la hora de acá antes de cortar por día (sin horario de verano desde 2009).
    const vigente = { businessId, anuladaEn: null, fecha: { gte: inicio, lt: fin } };
    const [dias, productos, medios, vendedores, conCambio, merma] = await Promise.all([
      this.prisma.$queryRaw<{ dia: string; ventas: number; total: number; descuento: number; promos: number }[]>`
        SELECT to_char(v."fecha" - interval '3 hours', 'YYYY-MM-DD') AS dia, count(*)::int AS ventas, sum(o."total")::float8 AS total, sum(o."discount_total")::float8 AS descuento,
          coalesce(sum((SELECT sum((p->>'monto')::numeric) FROM jsonb_array_elements(v."promos") p)), 0)::float8 AS promos
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<FilaProducto[]>`
        SELECT CASE WHEN i."is_concept" THEN NULL ELSE i."variant_id" END AS id, min(i."product_name") AS nombre, min(i."variant_label") AS detalle, min(c."name") AS categoria, i."medida_unidad" AS unidad,
          sum(CASE WHEN i."medida_unidad" IS NULL THEN i."quantity" ELSE i."medida_milesimas" / 1000.0 END)::float8 AS cantidad,
          sum(i."unit_price" * i."quantity" - i."discount_amount")::float8 AS total,
          sum(CASE WHEN i."is_concept" THEN NULL ELSE coalesce(pv."cost", p."cost") * (CASE WHEN i."medida_unidad" IS NULL THEN i."quantity" ELSE i."medida_milesimas" / 1000.0 END) END)::float8 AS costo
        FROM "pos_ventas" v JOIN "order_items" i ON i."order_id" = v."order_id" JOIN "product_variants" pv ON pv."id" = i."variant_id" JOIN "products" p ON p."id" = pv."product_id"
          LEFT JOIN "categories" c ON c."id" = p."category_id" AND NOT i."is_concept"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin}
        GROUP BY 1, i."medida_unidad", CASE WHEN i."is_concept" THEN i."product_name" END ORDER BY total DESC`,
      this.prisma.payment.groupBy({ by: ['method'], where: { businessId, order: { posVenta: vigente } }, _sum: { amount: true } }),
      this.prisma.$queryRaw<{ nombre: string | null; ventas: number; total: number }[]>`
        SELECT m."name" AS nombre, count(*)::int AS ventas, sum(o."total")::float8 AS total
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id" LEFT JOIN "members" m ON m."id" = v."member_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin}
        GROUP BY v."member_id", m."name" ORDER BY total DESC`,
      this.prisma.posVenta.findMany({ where: { ...vigente, NOT: { devueltos: { equals: [] } } }, select: { devueltos: true } }),
      this.prisma.$queryRaw<{ costo: number | null }[]>`
        SELECT sum(-s."quantity" / (CASE WHEN p."unidad_medida" IS NULL THEN 1 ELSE 1000.0 END) * coalesce(pv."cost", p."cost", 0))::float8 AS costo
        FROM "stock_movements" s JOIN "product_variants" pv ON pv."id" = s."variant_id" JOIN "products" p ON p."id" = pv."product_id"
        WHERE s."business_id" = ${businessId} AND s."branch_id" = ${branchId} AND s."reason" LIKE 'Merma: %' AND s."created_at" >= ${inicio} AND s."created_at" < ${fin}`,
    ]);
    const devueltos = conCambio.flatMap((v) => v.devueltos as unknown as Devuelto[]);
    const costoDevuelto = await this.costoDe(businessId, devueltos);
    const redondo = (x: number) => aPesos(aCentavos(x));
    const total = sumar(...dias.map((d) => d.total));
    const ventas = dias.reduce((t, d) => t + d.ventas, 0);
    const devuelto = sumar(...devueltos.map((d) => aPesos(aCentavos(d.precio) * d.cantidad)));
    const conCosto = productos.filter((p) => p.costo !== null);
    // La ganancia es solo de lo que tiene costo cargado: del resto no se sabe. El descuento hecho a mano no es de ningún
    // producto, así que se resta en la parte que le toca a lo que tiene costo.
    const aMano = sumar(...dias.map((d) => d.descuento), ...dias.map((d) => -d.promos));
    const enProductos = productos.reduce((t, p) => t + p.total, 0);
    const deConCosto = conCosto.reduce((t, p) => t + p.total, 0);
    const porCategoria = new Map<string, number>();
    for (const p of productos) porCategoria.set(p.categoria ?? 'Sin categoría', (porCategoria.get(p.categoria ?? 'Sin categoría') ?? 0) + p.total);
    return {
      desde, hasta, ventas, total, devuelto, promedio: ventas ? redondo(total / ventas) : 0,
      ganancia: conCosto.length ? redondo(deConCosto - conCosto.reduce((t, p) => t + p.costo!, 0) - (enProductos ? (aMano * deConCosto) / enProductos : 0) - (devuelto - costoDevuelto)) : null,
      /** Lo vendido de lo que no se sabe la ganancia. */
      sinCosto: redondo(enProductos - deConCosto),
      merma: redondo(merma[0]?.costo ?? 0),
      dias: dias.map((d) => ({ dia: d.dia, ventas: d.ventas, total: redondo(d.total) })),
      medios: medios.map((x) => ({ metodo: x.method, monto: Number(x._sum.amount ?? 0) })).sort((a, b) => b.monto - a.monto),
      vendedores: vendedores.map((v) => ({ nombre: v.nombre ?? 'Sin nombre', ventas: v.ventas, total: redondo(v.total) })),
      categorias: [...porCategoria].map(([nombre, t]) => ({ nombre, total: redondo(t) })).sort((a, b) => b.total - a.total),
      productos: productos.slice(0, PRODUCTOS).map((p) => ({ ...p, cantidad: Math.round(p.cantidad * 1000) / 1000, total: redondo(p.total), ganancia: p.costo === null ? null : redondo(p.total - p.costo), costo: undefined })),
    };
  }

  /** Lo que se devolvió vuelve al estante: su costo no se perdió. Sin costo cargado, se toma lo que valía (no gana ni pierde). */
  private async costoDe(businessId: string, devueltos: Devuelto[]): Promise<number> {
    const ids = [...new Set(devueltos.flatMap((d) => (d.varianteId ? [d.varianteId] : [])))];
    if (!ids.length) return sumar(...devueltos.map((d) => aPesos(aCentavos(d.precio) * d.cantidad)));
    const costos = new Map((await this.prisma.productVariant.findMany({ where: { id: { in: ids }, product: { businessId } }, select: { id: true, cost: true, product: { select: { cost: true } } } })).map((v) => [v.id, v.cost ?? v.product.cost]));
    return sumar(...devueltos.map((d) => aPesos(aCentavos(Number((d.varianteId && costos.get(d.varianteId)) ?? d.precio)) * d.cantidad)));
  }
}
