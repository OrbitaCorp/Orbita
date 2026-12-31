import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { decidirFilas } from './dominio/importar';
import { aGuardar } from './dominio/medida';
import type { MiembroPos } from './dominio/sucursal';
import { slugDe } from './pos-productos.service';
import { gastarLotes } from './pos-stock';
import { PosService } from './pos.service';
import type { FilaProductoDto } from './dto/pos.dto';

const limpio = (v: string | null | undefined): string | null => v?.trim().replace(/\s+/g, ' ') || null;

/**
 * Los productos de una planilla, de a tandas: los que ya están se actualizan y los demás se crean. Se hace en bloque,
 * con pocas consultas: de a uno, mil productos son miles de idas a la base.
 */
@Injectable()
export class PosImportarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async importar(m: MiembroPos, filas: FilaProductoDto[]) {
    const { businessId, memberId } = m;
    const { config, branchId } = await this.pos.contexto(m);
    const hay = await this.prisma.productVariant.findMany({
      where: { deletedAt: null, product: { businessId, deletedAt: null }, ...(config.varianteLibreId ? { id: { not: config.varianteLibreId } } : {}) },
      select: { id: true, productId: true, barcode: true, product: { select: { name: true, unidadMedida: true, _count: { select: { variants: { where: { deletedAt: null } } } } } }, optionValues: { select: { optionValue: { select: { value: true } } }, orderBy: { optionValue: { option: { position: 'asc' } } } } },
    });
    const existente = new Map(hay.map((v) => [v.id, v]));
    const destinos = decidirFilas(filas, hay.map((v) => ({ id: v.id, producto: v.product.name, detalle: v.optionValues.map((o) => o.optionValue.value).join(' / ') || null, codigo: v.barcode })));
    const errores = destinos.flatMap((d) => (d.que === 'error' ? [{ fila: d.fila, motivo: d.motivo }] : []));

    // Medio paquete no existe: los decimales son solo de lo que va por kilo o por metro.
    const unidadDe = (d: (typeof destinos)[number]): string | null => (d.que === 'cambiar' ? existente.get(d.id)!.product.unidadMedida : filas[d.fila].unidad ?? null);
    const buenos = destinos.filter((d) => {
      if (d.que === 'error') return false;
      const f = filas[d.fila];
      if (unidadDe(d) || [f.stock, f.stockMin].every((x) => x == null || Number.isInteger(x))) return true;
      errores.push({ fila: d.fila, motivo: 'El stock tiene que ser un número entero: se vende por unidad.' });
      return false;
    });
    const categoria = await this.categorias(businessId, buenos.map((d) => limpio(filas[d.fila].categoria)));
    const categoriaDe = (f: FilaProductoDto) => { const c = limpio(f.categoria); return c ? (categoria.get(slugDe(c)) ?? null) : null; };

    const nuevos = buenos.flatMap((d) => (d.que === 'crear' ? [{ f: filas[d.fila], productId: crypto.randomUUID(), id: crypto.randomUUID() }] : []));
    const cambian = buenos.flatMap((d) => (d.que === 'cambiar' ? [{ f: filas[d.fila], id: d.id, v: existente.get(d.id)! }] : []));

    if (nuevos.length || cambian.length) {
      await this.prisma.$transaction(async (tx) => {
        if (nuevos.length) {
          await tx.product.createMany({ data: nuevos.map(({ f, productId }) => ({ id: productId, businessId, name: f.nombre, basePrice: f.precio!, cost: f.costo ?? null, status: 'DRAFT' as const, categoryId: categoriaDe(f), marca: limpio(f.marca), unidadMedida: f.unidad ?? null })) });
          await tx.productVariant.createMany({ data: nuevos.map(({ f, id, productId }) => ({ id, productId, price: f.precio!, cost: f.costo ?? null, barcode: f.codigo?.replace(/\s+/g, '') || null, isDefault: true })) });
        }
        if (cambian.length) {
          // NULL es «no vino en la planilla»: queda como estaba. Un número se manda como texto para no perder centavos.
          const col = <T,>(leer: (x: (typeof cambian)[number]) => T) => cambian.map(leer);
          const texto = (n: number | null | undefined) => (n == null ? null : String(n));
          await tx.$executeRaw`
            UPDATE "product_variants" v SET "price" = coalesce(x.precio::numeric, v."price"), "cost" = coalesce(x.costo::numeric, v."cost"), "barcode" = coalesce(v."barcode", x.codigo), "updated_at" = NOW()
            FROM unnest(${col((x) => x.id)}::text[], ${col((x) => texto(x.f.precio))}::text[], ${col((x) => texto(x.f.costo))}::text[], ${col((x) => x.f.codigo?.replace(/\s+/g, '') || null)}::text[]) AS x(id, precio, costo, codigo), "products" p
            WHERE v."id" = x.id AND p."id" = v."product_id" AND p."business_id" = ${businessId}`;
          // El nombre y el precio del producto acompañan solo si tiene una variante: con talles son de todos.
          await tx.$executeRaw`
            UPDATE "products" p SET "name" = coalesce(x.nombre, p."name"), "base_price" = CASE WHEN x.unica THEN coalesce(x.precio::numeric, p."base_price") ELSE p."base_price" END,
              "cost" = CASE WHEN x.unica THEN coalesce(x.costo::numeric, p."cost") ELSE p."cost" END, "category_id" = coalesce(x.categoria, p."category_id"), "marca" = coalesce(x.marca, p."marca"), "updated_at" = NOW()
            FROM unnest(${col((x) => x.v.productId)}::text[], ${col((x) => x.v.product._count.variants === 1)}::boolean[], ${col((x) => (x.v.optionValues.length ? null : x.f.nombre))}::text[], ${col((x) => texto(x.f.precio))}::text[], ${col((x) => texto(x.f.costo))}::text[], ${col((x) => categoriaDe(x.f))}::text[], ${col((x) => limpio(x.f.marca))}::text[]) AS x(id, unica, nombre, precio, costo, categoria, marca)
            WHERE p."id" = x.id AND p."business_id" = ${businessId}`;
        }

        // El stock de la planilla es lo que hay: se deja en eso y queda anotada la diferencia.
        const conStock = [
          ...nuevos.flatMap(({ f, id }) => (f.stock != null ? [{ id, cantidad: aGuardar(f.stock, f.unidad ?? null), minimo: f.stockMin != null ? aGuardar(f.stockMin, f.unidad ?? null) : 0 as number | null }] : [])),
          ...cambian.flatMap(({ f, id, v }) => (f.stock != null || f.stockMin != null ? [{ id, cantidad: f.stock != null ? aGuardar(f.stock, v.product.unidadMedida) : null, minimo: f.stockMin != null ? aGuardar(f.stockMin, v.product.unidadMedida) : null }] : [])),
        ].sort((a, b) => a.id.localeCompare(b.id));
        if (!conStock.length) return;
        const ids = conStock.map((s) => s.id);
        const conLotes = await tx.posLote.findMany({ where: { businessId, branchId, variantId: { in: ids } }, distinct: ['variantId'], select: { variantId: true } });
        for (const { variantId } of conLotes) await gastarLotes(tx, businessId, variantId, branchId);
        const antes = new Map((await tx.$queryRaw<{ id: string; cantidad: number }[]>`SELECT "variant_id" AS id, "quantity" AS cantidad FROM "variant_stock" WHERE "variant_id" = ANY(${ids}::text[]) AND "branch_id" = ${branchId} ORDER BY "variant_id" FOR UPDATE`).map((s) => [s.id, s.cantidad]));
        const faltan = conStock.filter((s) => !antes.has(s.id) && s.cantidad !== null);
        const estan = conStock.filter((s) => antes.has(s.id));
        if (faltan.length) await tx.variantStock.createMany({ data: faltan.map((s) => ({ variantId: s.id, branchId, quantity: s.cantidad!, stockMin: s.minimo ?? 0 })) });
        if (estan.length) {
          await tx.$executeRaw`
            UPDATE "variant_stock" s SET "quantity" = coalesce(x.cantidad, s."quantity"), "stock_min" = coalesce(x.minimo, s."stock_min"), "updated_at" = NOW()
            FROM unnest(${estan.map((s) => s.id)}::text[], ${estan.map((s) => s.cantidad)}::int[], ${estan.map((s) => s.minimo)}::int[]) AS x(id, cantidad, minimo)
            WHERE s."variant_id" = x.id AND s."branch_id" = ${branchId}`;
        }
        const movidos = conStock.flatMap((s) => { const dif = s.cantidad === null ? 0 : s.cantidad - (antes.get(s.id) ?? 0); return dif ? [{ businessId, branchId, variantId: s.id, type: dif > 0 && !antes.has(s.id) ? 'ENTRADA' as const : 'AJUSTE' as const, quantity: dif, reason: 'Importado de Excel', createdBy: memberId }] : []; });
        if (movidos.length) await tx.stockMovement.createMany({ data: movidos });
      }, { timeout: 60_000, maxWait: 15_000 });
      await this.audit.registrar({ businessId, memberId, entityType: 'pos_importar', entityId: businessId, action: 'CREATE', changes: [{ field: 'productos', before: null, after: nuevos.length + cambian.length }] });
    }
    return { creados: nuevos.length, actualizados: cambian.length, errores: errores.sort((a, b) => a.fila - b.fila) };
  }

  /** Las categorías que nombra la planilla, por su slug. Las que no existen se crean. */
  private async categorias(businessId: string, nombres: (string | null)[]): Promise<Map<string, string>> {
    const pedidas = new Map<string, string>();
    for (const n of nombres) { const slug = n && slugDe(n); if (slug && !pedidas.has(slug)) pedidas.set(slug, n!); }
    if (!pedidas.size) return new Map();
    const buscar = async () => new Map((await this.prisma.category.findMany({ where: { businessId, slug: { in: [...pedidas.keys()] } }, select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
    const hay = await buscar();
    const faltan = [...pedidas].filter(([slug]) => !hay.has(slug));
    if (!faltan.length) return hay;
    await this.prisma.category.createMany({ data: faltan.map(([slug, name]) => ({ businessId, slug, name })), skipDuplicates: true });
    return buscar();
  }
}
