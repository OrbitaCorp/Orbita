import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import type { RenglonDevuelto } from './dominio/devolucion';
import { aMostrar } from './dominio/medida';
import type { Devuelto } from './dominio/operaciones';
import { aCentavos, aPesos, sumar } from './dominio/plata';
import { PosService } from './pos.service';

const DIA = 86_400_000;
const MAX_DIAS = 366;
const PRODUCTOS = 100;
const CAJAS = 100;

interface FilaProducto { id: string | null; nombre: string; detalle: string | null; categoria: string | null; marca: string | null; unidad: string | null; cantidad: number; total: number; costo: number | null }

interface LoQueVolvio { varianteId: string | null; /** Unidades, kilos o metros. */ cuanto: number; valia: number }

/** Cuánto se vendió, qué y con qué ganancia. Se calcula siempre de las ventas: no hay totales guardados. */
@Injectable()
export class PosReportesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
  ) {}

  private rango(desde: string, hasta: string) {
    const inicio = inicioDeDiaArgentina(desde);
    const fin = new Date(inicioDeDiaArgentina(hasta).getTime() + DIA);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || fin <= inicio) throw new BadRequestException('Elegí primero el día en que empieza.');
    if ((fin.getTime() - inicio.getTime()) / DIA > MAX_DIAS) throw new BadRequestException('Se puede ver hasta un año junto.');
    return { inicio, fin };
  }

  /** Con `sucursal`, solo lo de ahí. Los gastos son del negocio entero: en una sola sucursal no se cuentan. */
  async reporte(businessId: string, desde: string, hasta: string, sucursal?: string) {
    await this.pos.contexto(businessId);
    const { inicio, fin } = this.rango(desde, hasta);
    const ahi = sucursal ? Prisma.sql`AND o."branch_id" = ${sucursal}` : Prisma.empty;
    const enOrden = sucursal ? { order: { branchId: sucursal } } : {};
    // Las fechas se guardan en UTC: se corre a la hora de acá antes de cortar por día (sin horario de verano desde 2009).
    const vigente = { businessId, anuladaEn: null, fecha: { gte: inicio, lt: fin }, ...enOrden };
    const [dias, productos, medios, vendedores, conCambio, merma, gastos, compras, fiado, enParte, clientes, sucursales, proveedores, horas] = await Promise.all([
      this.prisma.$queryRaw<{ dia: string; ventas: number; total: number; descuento: number; promos: number }[]>`
        SELECT to_char(v."fecha" - interval '3 hours', 'YYYY-MM-DD') AS dia, count(*)::int AS ventas, sum(o."total")::float8 AS total, sum(o."discount_total")::float8 AS descuento,
          coalesce(sum((SELECT sum((p->>'monto')::numeric) FROM jsonb_array_elements(v."promos") p)), 0)::float8 AS promos
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin} ${ahi}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<FilaProducto[]>`
        SELECT CASE WHEN i."is_concept" THEN NULL ELSE i."variant_id" END AS id, min(i."product_name") AS nombre, min(i."variant_label") AS detalle, min(c."name") AS categoria, CASE WHEN i."is_concept" THEN NULL ELSE min(p."marca") END AS marca, i."medida_unidad" AS unidad,
          sum(CASE WHEN i."medida_unidad" IS NULL THEN i."quantity" ELSE i."medida_milesimas" / 1000.0 END)::float8 AS cantidad,
          sum(i."unit_price" * i."quantity" - i."discount_amount")::float8 AS total,
          sum(CASE WHEN i."is_concept" THEN NULL ELSE coalesce(pv."cost", p."cost") * (CASE WHEN i."medida_unidad" IS NULL THEN i."quantity" ELSE i."medida_milesimas" / 1000.0 END) END)::float8 AS costo
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id" JOIN "order_items" i ON i."order_id" = v."order_id" JOIN "product_variants" pv ON pv."id" = i."variant_id" JOIN "products" p ON p."id" = pv."product_id"
          LEFT JOIN "categories" c ON c."id" = p."category_id" AND NOT i."is_concept"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin} ${ahi}
        GROUP BY 1, i."is_concept", i."medida_unidad", CASE WHEN i."is_concept" THEN i."product_name" END ORDER BY total DESC`,
      this.prisma.payment.groupBy({ by: ['method'], where: { businessId, order: { posVenta: vigente } }, _sum: { amount: true } }),
      this.prisma.$queryRaw<{ nombre: string | null; ventas: number; total: number }[]>`
        SELECT m."name" AS nombre, count(*)::int AS ventas, sum(o."total")::float8 AS total
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id" LEFT JOIN "members" m ON m."id" = v."member_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin} ${ahi}
        GROUP BY v."member_id", m."name" ORDER BY total DESC`,
      this.prisma.posVenta.findMany({ where: { ...vigente, NOT: { devueltos: { equals: [] } } }, select: { devueltos: true } }),
      this.prisma.$queryRaw<{ costo: number | null }[]>`
        SELECT sum(-s."quantity" / (CASE WHEN p."unidad_medida" IS NULL THEN 1 ELSE 1000.0 END) * coalesce(pv."cost", p."cost", 0))::float8 AS costo
        FROM "stock_movements" s JOIN "product_variants" pv ON pv."id" = s."variant_id" JOIN "products" p ON p."id" = pv."product_id"
        WHERE s."business_id" = ${businessId} ${sucursal ? Prisma.sql`AND s."branch_id" = ${sucursal}` : Prisma.empty} AND s."reason" LIKE 'Merma: %' AND s."created_at" >= ${inicio} AND s."created_at" < ${fin}`,
      sucursal ? [] : this.prisma.posGasto.groupBy({ by: ['categoria'], where: { businessId, fecha: { gte: new Date(desde), lte: new Date(hasta) } }, _sum: { monto: true } }),
      this.prisma.posEntrada.aggregate({ where: { businessId, branchId: sucursal, fecha: { gte: new Date(desde), lte: new Date(hasta) } }, _sum: { total: true, devuelto: true } }),
      this.prisma.posVenta.aggregate({ where: vigente, _sum: { fiado: true } }),
      // Lo que volvió en estos días, aunque la venta sea de antes: esa plata salió ahora.
      this.prisma.posDevolucion.findMany({ where: { businessId, fecha: { gte: inicio, lt: fin }, ...(sucursal ? { venta: { order: { branchId: sucursal } } } : {}) }, select: { renglones: true, monto: true } }),
      this.prisma.$queryRaw<{ id: string; nombre: string; ventas: number; total: number; fiado: number }[]>`
        SELECT c."id" AS id, trim(concat_ws(' ', c."first_name", c."last_name")) AS nombre, count(*)::int AS ventas, sum(o."total")::float8 AS total, sum(v."fiado")::float8 AS fiado
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id" JOIN "customers" c ON c."id" = o."customer_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin} ${ahi}
        GROUP BY c."id" ORDER BY total DESC LIMIT ${PRODUCTOS}`,
      this.prisma.$queryRaw<{ nombre: string; ventas: number; total: number }[]>`
        SELECT b."name" AS nombre, count(*)::int AS ventas, sum(o."total")::float8 AS total
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id" JOIN "branches" b ON b."id" = o."branch_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin} ${ahi}
        GROUP BY b."id" ORDER BY total DESC`,
      this.prisma.$queryRaw<{ nombre: string | null; compras: number; total: number; pagado: number }[]>`
        SELECT s."name" AS nombre, count(*)::int AS compras, sum(e."total" - e."devuelto")::float8 AS total, sum(e."pagado")::float8 AS pagado
        FROM "pos_entradas" e LEFT JOIN "suppliers" s ON s."id" = e."supplier_id"
        WHERE e."business_id" = ${businessId} AND e."tipo" = 'COMPRA' AND e."fecha" >= ${desde}::date AND e."fecha" <= ${hasta}::date ${sucursal ? Prisma.sql`AND e."branch_id" = ${sucursal}` : Prisma.empty}
        GROUP BY s."id" ORDER BY total DESC`,
      this.prisma.$queryRaw<{ hora: number; total: number }[]>`
        SELECT extract(hour FROM v."fecha" - interval '3 hours')::int AS hora, sum(o."total")::float8 AS total
        FROM "pos_ventas" v JOIN "orders" o ON o."id" = v."order_id"
        WHERE v."business_id" = ${businessId} AND v."anulada_en" IS NULL AND v."fecha" >= ${inicio} AND v."fecha" < ${fin} ${ahi}
        GROUP BY 1 ORDER BY 1`,
    ]);
    const devueltos: LoQueVolvio[] = [
      ...conCambio.flatMap((v) => v.devueltos as unknown as Devuelto[]).map((d) => ({ varianteId: d.varianteId, cuanto: d.cantidad, valia: aPesos(aCentavos(d.precio) * d.cantidad) })),
      ...enParte.flatMap((d) => d.renglones as unknown as RenglonDevuelto[]).map((d) => ({ varianteId: d.varianteId, cuanto: d.milesimas ? d.milesimas / 1000 : d.cantidad, valia: d.importe })),
    ];
    const costoDevuelto = await this.costoDe(businessId, devueltos);
    const redondo = (x: number) => aPesos(aCentavos(x));
    const total = sumar(...dias.map((d) => d.total));
    const ventas = dias.reduce((t, d) => t + d.ventas, 0);
    const devuelto = sumar(...devueltos.map((d) => d.valia));
    const conCosto = productos.filter((p) => p.costo !== null);
    // La ganancia es solo de lo que tiene costo cargado: del resto no se sabe. El descuento hecho a mano no es de ningún
    // producto, así que se resta en la parte que le toca a lo que tiene costo.
    const aMano = sumar(...dias.map((d) => d.descuento), ...dias.map((d) => -d.promos));
    const enProductos = productos.reduce((t, p) => t + p.total, 0);
    const deConCosto = conCosto.reduce((t, p) => t + p.total, 0);
    const agrupar = (de: (p: FilaProducto) => string) => {
      const suma = new Map<string, number>();
      for (const p of productos) suma.set(de(p), (suma.get(de(p)) ?? 0) + p.total);
      return [...suma].map(([nombre, t]) => ({ nombre, total: redondo(t) })).sort((x, y) => y.total - x.total);
    };
    const porGasto = gastos.map((g) => ({ nombre: g.categoria, total: Number(g._sum.monto ?? 0) })).sort((a, b) => b.total - a.total);
    return {
      desde, hasta, ventas, total, devuelto, promedio: ventas ? redondo(total / ventas) : 0,
      ganancia: conCosto.length ? redondo(deConCosto - conCosto.reduce((t, p) => t + p.costo!, 0) - (enProductos ? (aMano * deConCosto) / enProductos : 0) - (devuelto - costoDevuelto)) : null,
      /** Lo vendido de lo que no se sabe la ganancia. */
      sinCosto: redondo(enProductos - deConCosto),
      merma: redondo(merma[0]?.costo ?? 0),
      gastos: sumar(...porGasto.map((g) => g.total)),
      porGasto,
      /** Lo que entró de mercadería, pagado o no. No se resta de la ganancia: ahí ya está el costo de lo que se vendió. */
      compras: sumar(Number(compras._sum.total ?? 0), -Number(compras._sum.devuelto ?? 0)),
      dias: dias.map((d) => ({ dia: d.dia, ventas: d.ventas, total: redondo(d.total) })),
      /** En qué horas se vendió, de todos esos días juntos. */
      horas: horas.map((h) => ({ hora: h.hora, total: redondo(h.total) })),
      medios: medios.map((x) => ({ metodo: x.method, monto: Number(x._sum.amount ?? 0) })).sort((a, b) => b.monto - a.monto),
      /** Lo que se llevaron sin pagar, para que «Cómo pagaron» dé lo vendido. */
      fiado: Number(fiado._sum.fiado ?? 0),
      vendedores: vendedores.map((v) => ({ nombre: v.nombre ?? 'Sin nombre', ventas: v.ventas, total: redondo(v.total) })),
      categorias: agrupar((p) => p.categoria ?? 'Sin categoría'),
      /** Vacío si ningún producto vendido tiene marca. */
      marcas: productos.some((p) => p.marca) ? agrupar((p) => p.marca ?? 'Sin marca') : [],
      clientes: clientes.map((c) => ({ ...c, total: redondo(c.total), fiado: redondo(c.fiado) })),
      sucursales: sucursales.map((s) => ({ ...s, total: redondo(s.total) })),
      proveedores: proveedores.map((p) => ({ nombre: p.nombre ?? 'Sin proveedor', compras: p.compras, total: redondo(p.total), debe: redondo(p.total - p.pagado) })),
      productos: productos.slice(0, PRODUCTOS).map((p) => ({ ...p, cantidad: Math.round(p.cantidad * 1000) / 1000, total: redondo(p.total), ganancia: p.costo === null ? null : redondo(p.total - p.costo), costo: undefined })),
    };
  }

  /** Los cierres de caja de esos días: cuánto se vendió, cuánto tenía que haber y cuánto se contó. */
  async cajas(businessId: string, desde: string, hasta: string, sucursal?: string) {
    await this.pos.contexto(businessId);
    const { inicio, fin } = this.rango(desde, hasta);
    const filas = await this.prisma.posCaja.findMany({ where: { businessId, branchId: sucursal, cerradaEn: { gte: inicio, lt: fin } }, orderBy: { cerradaEn: 'desc' }, take: CAJAS, select: { id: true } });
    const cajas = await this.pos.cajas(businessId, filas.map((c) => c.id));
    return cajas.map((c) => ({ id: c.id, puesto: c.puesto, sucursal: c.sucursal, abiertaEn: c.abiertaEn, cerradaEn: c.cerradaEn, quien: c.cerradaPor, ventas: c.ventas.cantidad, total: c.ventas.total, esperado: c.esperado, contado: c.contado, diferencia: c.diferencia }));
  }

  /** Lo que hay hoy en mercadería, cuánto vale y qué no se vendió en esos días. */
  async stock(businessId: string, desde: string, hasta: string, sucursal?: string) {
    await this.pos.contexto(businessId);
    const { inicio, fin } = this.rango(desde, hasta);
    const filas = await this.prisma.$queryRaw<{ id: string; nombre: string; detalle: string | null; categoria: string | null; unidad: string | null; cantidad: number; costo: number | null; precio: number; vendido: boolean }[]>`
      SELECT v."id" AS id, p."name" AS nombre, c."name" AS categoria, p."unidad_medida" AS unidad, x.cantidad, coalesce(v."cost", p."cost")::float8 AS costo, v."price"::float8 AS precio,
        (SELECT string_agg(ov."value", ' / ' ORDER BY po."position") FROM "variant_option_values" vo JOIN "product_option_values" ov ON ov."id" = vo."option_value_id" JOIN "product_options" po ON po."id" = ov."option_id" WHERE vo."variant_id" = v."id") AS detalle,
        EXISTS (SELECT 1 FROM "order_items" i JOIN "orders" o ON o."id" = i."order_id" JOIN "pos_ventas" pv ON pv."order_id" = o."id"
          WHERE i."variant_id" = v."id" AND pv."business_id" = ${businessId} AND pv."anulada_en" IS NULL AND pv."fecha" >= ${inicio} AND pv."fecha" < ${fin} ${sucursal ? Prisma.sql`AND o."branch_id" = ${sucursal}` : Prisma.empty}) AS vendido
      FROM (SELECT s."variant_id", sum(s."quantity")::int AS cantidad FROM "variant_stock" s JOIN "branches" b ON b."id" = s."branch_id"
          WHERE b."business_id" = ${businessId} AND s."quantity" > 0 ${sucursal ? Prisma.sql`AND b."id" = ${sucursal}` : Prisma.empty} GROUP BY 1) x
        JOIN "product_variants" v ON v."id" = x."variant_id" AND v."deleted_at" IS NULL JOIN "products" p ON p."id" = v."product_id" AND p."deleted_at" IS NULL AND p."business_id" = ${businessId}
        LEFT JOIN "categories" c ON c."id" = p."category_id"`;
    const valuadas = filas.map((f) => {
      const cantidad = aMostrar(f.cantidad, f.unidad);
      return { id: f.id, nombre: f.nombre, detalle: f.detalle, categoria: f.categoria, unidad: f.unidad, cantidad, vendido: f.vendido, costo: f.costo === null ? null : aPesos(Math.round(aCentavos(f.costo) * cantidad)), venta: aPesos(Math.round(aCentavos(f.precio) * cantidad)) };
    });
    const porCategoria = new Map<string, { costo: number; venta: number }>();
    for (const f of valuadas) {
      const antes = porCategoria.get(f.categoria ?? 'Sin categoría') ?? { costo: 0, venta: 0 };
      porCategoria.set(f.categoria ?? 'Sin categoría', { costo: sumar(antes.costo, f.costo ?? 0), venta: sumar(antes.venta, f.venta) });
    }
    return {
      productos: valuadas.length, costo: sumar(...valuadas.map((f) => f.costo ?? 0)), venta: sumar(...valuadas.map((f) => f.venta)),
      /** Cuántos no tienen el costo cargado: no están en `costo`. */
      sinCosto: valuadas.filter((f) => f.costo === null).length,
      categorias: [...porCategoria].map(([nombre, v]) => ({ nombre, ...v })).sort((a, b) => b.venta - a.venta),
      /** Lo que hay y no se vendió ni una vez, primero donde hay más plata parada. */
      quietos: valuadas.filter((f) => !f.vendido).sort((a, b) => (b.costo ?? b.venta) - (a.costo ?? a.venta)).slice(0, PRODUCTOS).map(({ vendido: _, ...f }) => f),
    };
  }

  /** Lo que se devolvió vuelve al estante: su costo no se perdió. Sin costo cargado, se toma lo que valía (no gana ni pierde). */
  private async costoDe(businessId: string, devueltos: LoQueVolvio[]): Promise<number> {
    const ids = [...new Set(devueltos.flatMap((d) => (d.varianteId ? [d.varianteId] : [])))];
    if (!ids.length) return sumar(...devueltos.map((d) => d.valia));
    const costos = new Map((await this.prisma.productVariant.findMany({ where: { id: { in: ids }, product: { businessId } }, select: { id: true, cost: true, product: { select: { cost: true } } } })).map((v) => [v.id, v.cost ?? v.product.cost]));
    return sumar(...devueltos.map((d) => {
      const costo = d.varianteId ? costos.get(d.varianteId) : null;
      return costo == null ? d.valia : aPesos(Math.round(aCentavos(Number(costo)) * d.cuanto));
    }));
  }
}
