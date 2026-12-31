import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MiembroPos } from './dominio/sucursal';
import { aMostrar } from './dominio/medida';
import { codigoPropio, numeroPropio } from './dominio/producto';
import { gastarLotes, guardable } from './pos-stock';
import { PosService } from './pos.service';
import type { AjustarStockDto, ExtraProductoDto, GuardarProductoDto, PrecioDto, VarianteDto } from './dto/pos.dto';

/** Los números cortos (los de la balanza) son el mismo con ceros adelante o sin ellos: "12", "012", "0012". */
const igualesA = (codigo: string): string[] => {
  if (!/^\d{1,6}$/.test(codigo)) return [codigo];
  const corto = codigo.replace(/^0+(?=\d)/, '');
  return Array.from({ length: 7 - corto.length }, (_, i) => corto.padStart(corto.length + i, '0'));
};

/** De lo propio del mostrador, los precios: los que comparten los talles de un producto. */
interface Precios { precioMayor: number | Prisma.Decimal | null; precioDocena: number | Prisma.Decimal | null; bultoUnidades: number | null; bultoPrecio: number | Prisma.Decimal | null; envase: number | Prisma.Decimal | null }
const soloPrecios = (e: Precios | null): Precios => ({ precioMayor: e?.precioMayor ?? null, precioDocena: e?.precioDocena ?? null, bultoUnidades: e?.bultoUnidades ?? null, bultoPrecio: e?.bultoPrecio ?? null, envase: e?.envase ?? null });
const hayPrecios = (e: Precios): boolean => Object.values(e).some(Boolean);

export const slugDe = (nombre: string) => nombre.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-+|-+$)/g, '');

/**
 * Los productos del mostrador: nombre, precio, código de barras y stock. Son los mismos Product de Tienda, cargados en
 * borrador: así no aparecen en ninguna vidriera pública. El día que un negocio tenga las dos cosas, publicar un producto
 * del mostrador será cambiarle el estado.
 */
@Injectable()
export class PosProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async crear(m: MiembroPos, dto: GuardarProductoDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    if (dto.variantes?.length) return this.crearConVariantes(m, branchId, dto, dto.variantes);
    const codigo = await this.codigoLibre(businessId, dto.codigo);
    const extra = await this.extra(businessId, dto.extra);
    const categoryId = await this.categoria(businessId, dto.categoria);
    const unidad = dto.unidad ?? null;
    const stock = dto.stock == null ? null : guardable(dto.stock, unidad);
    const stockMin = guardable(dto.stockMin ?? 0, unidad);
    const p = await this.prisma.product.create({
      data: {
        businessId, name: dto.nombre, basePrice: dto.precio, cost: dto.costo ?? null, status: 'DRAFT', categoryId, marca: dto.marca || null, unidadMedida: unidad,
        variants: {
          create: {
            price: dto.precio, cost: dto.costo ?? null, barcode: codigo, isDefault: true,
            ...(extra ? { pos: { create: { businessId, ...extra } } } : {}),
            ...(stock !== null ? { stock: { create: { branchId, quantity: stock, stockMin } } } : {}),
            ...(stock ? { stockMovements: { create: { businessId, branchId, type: 'ENTRADA' as const, quantity: stock, reason: 'Carga inicial', createdBy: memberId } } } : {}),
          },
        },
      },
      select: { id: true, variants: { select: { id: true } } },
    });
    await this.audit.registrar({ businessId, memberId, entityType: 'product', entityId: p.id, action: 'CREATE' });
    return { id: p.variants[0].id, productoId: p.id };
  }

  /** Un producto con talles, colores o los dos: una variante por combinación, todas al mismo precio. */
  private async crearConVariantes(m: MiembroPos, branchId: string, dto: GuardarProductoDto, pedidas: VarianteDto[]) {
    const { businessId, memberId } = m;
    if (dto.unidad) throw new BadRequestException('Lo que va por kilo o por metro no lleva talles.');
    const precios = soloPrecios((await this.extra(businessId, dto.extra)) ?? null);
    const categoryId = await this.categoria(businessId, dto.categoria);
    const p = await this.prisma.$transaction(async (tx) => {
      const nuevo = await tx.product.create({ data: { businessId, name: dto.nombre, basePrice: dto.precio, cost: dto.costo ?? null, status: 'DRAFT', categoryId, marca: dto.marca || null }, select: { id: true } });
      await this.sumarVariantes(tx, { businessId, branchId, memberId, productId: nuevo.id, precio: dto.precio, costo: dto.costo ?? null, precios }, pedidas);
      return tx.product.findUniqueOrThrow({ where: { id: nuevo.id }, select: { id: true, variants: { select: { id: true } } } });
    }, { timeout: 30_000 });
    await this.audit.registrar({ businessId, memberId, entityType: 'product', entityId: p.id, action: 'CREATE' });
    return { id: p.variants[0].id, productoId: p.id };
  }

  /** Suma talles o colores a un producto que ya los tiene. Los que ya están no se tocan. */
  async agregarVariantes(m: MiembroPos, productId: string, pedidas: VarianteDto[]) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const p = await this.prisma.product.findFirst({
      where: { id: productId, businessId, deletedAt: null },
      select: { name: true, _count: { select: { options: true } }, variants: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' }, take: 1, select: { price: true, cost: true, pos: true } } },
    });
    if (!p) throw new NotFoundException('No encontramos ese producto.');
    if (!p._count.options || !p.variants.length) throw new BadRequestException(`«${p.name}» se cargó sin talles ni colores. Cargalo de nuevo con ellos.`);
    const { price, cost, pos } = p.variants[0];
    await this.prisma.$transaction((tx) => this.sumarVariantes(tx, { businessId, branchId, memberId, productId, precio: Number(price), costo: cost && Number(cost), precios: soloPrecios(pos) }, pedidas), { timeout: 30_000 });
    await this.audit.registrar({ businessId, memberId, entityType: 'product', entityId: productId, action: 'UPDATE' });
    return { productoId: productId };
  }

  private async sumarVariantes(tx: Prisma.TransactionClient, x: { businessId: string; branchId: string; memberId: string; productId: string; precio: number; costo: number | null; precios: Precios }, pedidas: VarianteDto[]) {
    const { productId, businessId, branchId } = x;
    const opciones = new Map((await tx.productOption.findMany({ where: { productId }, select: { id: true, name: true, values: { select: { id: true, value: true } } } })).map((o) => [o.name, { id: o.id, valores: new Map(o.values.map((v) => [v.value.toLowerCase(), v.id])) }]));
    const nueva = !opciones.size;
    const valorDe = async (opcion: 'Talle' | 'Color', valor: string | null | undefined): Promise<string | null> => {
      if (!valor) {
        if (opciones.has(opcion)) throw new BadRequestException(`Falta el ${opcion.toLowerCase()}.`);
        return null;
      }
      let o = opciones.get(opcion);
      if (!o) {
        // Sumar colores a algo que solo tenía talles dejaría a los que ya están sin color.
        if (!nueva) throw new BadRequestException(`Este producto se cargó sin ${opcion.toLowerCase()}.`);
        const { id } = await tx.productOption.create({ data: { productId, name: opcion, position: opcion === 'Talle' ? 0 : 1 }, select: { id: true } });
        opciones.set(opcion, (o = { id, valores: new Map() }));
      }
      const clave = valor.toLowerCase();
      if (!o.valores.has(clave)) o.valores.set(clave, (await tx.productOptionValue.create({ data: { optionId: o.id, value: valor, position: o.valores.size }, select: { id: true } })).id);
      return o.valores.get(clave)!;
    };
    const yaEstan = new Set((await tx.productVariant.findMany({ where: { productId, deletedAt: null }, select: { optionValues: { select: { optionValueId: true } } } })).map((v) => v.optionValues.map((o) => o.optionValueId).sort().join()));
    for (const v of pedidas) {
      const valores = [await valorDe('Talle', v.talle), await valorDe('Color', v.color)].filter((y): y is string => !!y);
      if (!valores.length) throw new BadRequestException('Falta el talle o el color.');
      const clave = [...valores].sort().join();
      if (yaEstan.has(clave)) continue;
      yaEstan.add(clave);
      await tx.productVariant.create({
        data: {
          productId, price: x.precio, cost: x.costo, optionValues: { create: valores.map((optionValueId) => ({ optionValueId })) },
          ...(hayPrecios(x.precios) ? { pos: { create: { businessId, ...x.precios } } } : {}),
          ...(v.stock != null ? { stock: { create: { branchId, quantity: v.stock } } } : {}),
          ...(v.stock ? { stockMovements: { create: { businessId, branchId, type: 'ENTRADA' as const, quantity: v.stock, reason: 'Carga inicial', createdBy: x.memberId } } } : {}),
        },
      });
    }
  }

  /** Cambia muchos precios de una vez. Los que ya no están se saltean. */
  async cambiarPrecios(m: MiembroPos, precios: PrecioDto[]) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const ids = precios.map((p) => p.id);
    const montos = precios.map((p) => p.precio);
    const costos = precios.map((p) => p.costo ?? -1);
    const cambiados = await this.prisma.$transaction(async (tx) => {
      const n = await tx.$executeRaw`
        UPDATE "product_variants" v SET "price" = x.precio, "cost" = CASE WHEN x.costo < 0 THEN v."cost" ELSE x.costo END, "updated_at" = NOW()
        FROM unnest(${ids}::text[], ${montos}::float8[], ${costos}::float8[]) AS x(id, precio, costo), "products" p
        WHERE v."id" = x.id AND p."id" = v."product_id" AND p."business_id" = ${businessId} AND v."deleted_at" IS NULL`;
      // El precio y el costo del producto acompañan cuando tiene una sola variante, como al editarlo de a uno.
      await tx.$executeRaw`
        UPDATE "products" p SET "base_price" = v."price", "cost" = COALESCE(v."cost", p."cost"), "updated_at" = NOW()
        FROM "product_variants" v
        WHERE v."id" = ANY(${ids}::text[]) AND p."id" = v."product_id" AND p."business_id" = ${businessId}
          AND NOT EXISTS (SELECT 1 FROM "product_variants" o WHERE o."product_id" = p."id" AND o."id" <> v."id" AND o."deleted_at" IS NULL)`;
      return n;
    });
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_precios', entityId: businessId, action: 'UPDATE', changes: [{ field: 'precios', before: null, after: cambiados }] });
    return { cambiados };
  }

  /**
   * Un código propio para los que no tienen. Va con 04 adelante, que está reservado para uso interno: no puede ser el de
   * un producto de fábrica, y no se confunde con las etiquetas de la balanza (que empiezan con 2).
   */
  async ponerCodigos({ businessId, memberId }: MiembroPos, ids: string[]) {
    await this.pos.contexto(businessId);
    const [sin, usados] = await Promise.all([
      this.prisma.productVariant.findMany({ where: { id: { in: ids }, deletedAt: null, barcode: null, product: { businessId, deletedAt: null } }, select: { id: true } }),
      this.prisma.productVariant.findMany({ where: { barcode: { startsWith: '04' }, product: { businessId } }, select: { barcode: true } }),
    ]);
    let ultimo = usados.reduce((t, u) => Math.max(t, numeroPropio(u.barcode!)), 0);
    // El `barcode: null` de nuevo: si alguien le cargó uno en el medio, queda ese.
    await this.prisma.$transaction(sin.map((v) => this.prisma.productVariant.updateMany({ where: { id: v.id, barcode: null }, data: { barcode: codigoPropio(++ultimo) } })));
    if (sin.length) await this.audit.registrar({ businessId, memberId, entityType: 'pos_codigos', entityId: businessId, action: 'UPDATE', changes: [{ field: 'codigos', before: null, after: sin.length }] });
    return { puestos: sin.length };
  }

  async cambiar(m: MiembroPos, id: string, dto: GuardarProductoDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const v = await this.buscar(businessId, id);
    const codigo = await this.codigoLibre(businessId, dto.codigo, id);
    const categoryId = await this.categoria(businessId, dto.categoria);
    const unica = v.product._count.variants === 1;
    const antes = v.product.unidadMedida;
    const unidad = dto.unidad === undefined ? antes : dto.unidad;
    const stockMin = guardable(dto.stockMin ?? 0, unidad);
    const extra = await this.extra(businessId, dto.extra, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id: v.productId }, data: { name: dto.nombre, categoryId, marca: dto.marca === undefined ? undefined : dto.marca || null, unidadMedida: unidad, ...(unica ? { basePrice: dto.precio, cost: dto.costo ?? null } : {}) } });
      await tx.productVariant.update({ where: { id }, data: { price: dto.precio, cost: dto.costo ?? null, barcode: codigo } });
      if (dto.todos && !unica) {
        await tx.productVariant.updateMany({ where: { productId: v.productId, deletedAt: null }, data: { price: dto.precio, cost: dto.costo ?? null } });
        await tx.product.update({ where: { id: v.productId }, data: { basePrice: dto.precio, cost: dto.costo ?? null } });
        if (extra !== undefined) {
          const precios = soloPrecios(extra);
          const hermanos = { variantId: { not: id }, variant: { productId: v.productId, deletedAt: null } };
          await tx.posVariante.updateMany({ where: hermanos, data: precios });
          if (hayPrecios(precios)) {
            const faltan = await tx.productVariant.findMany({ where: { productId: v.productId, deletedAt: null, id: { not: id }, pos: null }, select: { id: true } });
            await tx.posVariante.createMany({ data: faltan.map((f) => ({ variantId: f.id, businessId, ...precios })) });
          }
        }
      }
      if (extra) await tx.posVariante.upsert({ where: { variantId: id }, create: { variantId: id, businessId, ...extra }, update: extra });
      if (extra === null) await tx.posVariante.deleteMany({ where: { variantId: id } });
      // De unidad a kilo (o al revés): 10 siguen siendo 10, pero se guardan en milésimas (o dejan de estarlo).
      if (!antes !== !unidad) {
        await tx.$executeRaw`UPDATE "variant_stock" SET "quantity" = ROUND("quantity" * ${unidad ? 1000 : 0.001}::numeric)::int, "stock_min" = ROUND("stock_min" * ${unidad ? 1000 : 0.001}::numeric)::int, "updated_at" = NOW() WHERE "variant_id" IN (SELECT "id" FROM "product_variants" WHERE "product_id" = ${v.productId})`;
      }
      // El mínimo se guarda si se le lleva el stock; la cantidad se cambia aparte, para que quede el movimiento.
      await tx.variantStock.updateMany({ where: { variantId: id, branchId }, data: { stockMin } });
    });
    await this.audit.registrar({
      businessId, memberId, entityType: 'product', entityId: v.productId, action: 'UPDATE',
      changes: [
        ...(v.product.name !== dto.nombre ? [{ field: 'name', before: v.product.name, after: dto.nombre }] : []),
        ...(Number(v.price) !== dto.precio ? [{ field: 'price', before: Number(v.price), after: dto.precio }] : []),
        ...(antes !== unidad ? [{ field: 'unidadMedida', before: antes, after: unidad }] : []),
        ...(v.barcode !== codigo ? [{ field: 'barcode', before: v.barcode, after: codigo }] : []),
      ],
    });
    return { id, productoId: v.productId };
  }

  /** `sumar`: llegó mercadería. `contar`: se contó y hay tanto. `dejar`: no se le lleva más el stock. */
  async ajustarStock(m: MiembroPos, id: string, dto: AjustarStockDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const unidad = (await this.buscar(businessId, id)).product.unidadMedida;
    if (dto.accion === 'dejar') {
      await this.prisma.variantStock.deleteMany({ where: { variantId: id, branchId } });
      return { id, stock: null };
    }
    if (dto.cantidad === undefined) throw new BadRequestException('Falta la cantidad.');
    const cantidad = guardable(dto.cantidad, unidad);
    if (dto.accion === 'sumar' && cantidad === 0) throw new BadRequestException('La cantidad no puede ser cero.');
    return this.prisma.$transaction(async (tx) => {
      const clave = { variantId_branchId: { variantId: id, branchId } };
      let diferencia = cantidad;
      let stock: number;
      if (cantidad > 0) await gastarLotes(tx, businessId, id, branchId);
      if (dto.accion === 'sumar') {
        stock = (await tx.variantStock.upsert({ where: clave, create: { variantId: id, branchId, quantity: cantidad }, update: { quantity: { increment: cantidad } } })).quantity;
      } else {
        // La fila queda tomada hasta el final: una venta en el medio espera y se descuenta de lo contado.
        const [fila] = await tx.$queryRaw<{ quantity: number }[]>`SELECT "quantity" FROM "variant_stock" WHERE "variant_id" = ${id} AND "branch_id" = ${branchId} FOR UPDATE`;
        diferencia = cantidad - (fila?.quantity ?? 0);
        stock = (await tx.variantStock.upsert({ where: clave, create: { variantId: id, branchId, quantity: cantidad }, update: { quantity: cantidad } })).quantity;
      }
      if (diferencia) {
        await tx.stockMovement.create({
          data: { businessId, branchId, variantId: id, type: dto.accion === 'sumar' && cantidad > 0 ? 'ENTRADA' : 'AJUSTE', quantity: diferencia, reason: dto.accion === 'sumar' ? 'Entrada de mercadería' : 'Conteo', createdBy: memberId },
        });
      }
      return { id, stock: aMostrar(stock, unidad) };
    });
  }

  async borrar(m: MiembroPos, id: string) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const v = await this.buscar(businessId, id);
    const ahora = new Date();
    await this.prisma.$transaction([
      this.prisma.productVariant.update({ where: { id }, data: { deletedAt: ahora, isActive: false } }),
      ...(v.product._count.variants === 1 ? [this.prisma.product.update({ where: { id: v.productId }, data: { deletedAt: ahora } })] : []),
    ]);
    await this.audit.registrar({ businessId, memberId, entityType: 'product', entityId: v.productId, action: 'DELETE' });
    return { id };
  }

  private async buscar(businessId: string, id: string) {
    const v = await this.prisma.productVariant.findFirst({
      where: { id, deletedAt: null, product: { businessId, deletedAt: null } },
      select: { id: true, productId: true, price: true, barcode: true, product: { select: { name: true, unidadMedida: true, _count: { select: { variants: { where: { deletedAt: null } } } } } } },
    });
    if (!v) throw new NotFoundException('No encontramos ese producto.');
    return v;
  }

  /** Los datos del mostrador para guardar. undefined: no vinieron, quedan como están. null: no tiene ninguno. */
  private async extra(businessId: string, e: ExtraProductoDto | undefined, id?: string) {
    if (!e) return undefined;
    if (!e.bultoUnidades !== !e.bultoPrecio) throw new BadRequestException('Para el precio por bulto hacen falta las dos cosas: cuántas trae y cuánto vale.');
    if (!e.sueltoId !== !e.sueltoTrae) throw new BadRequestException('Para abrir la bolsa hacen falta las dos cosas: a qué producto pasa y cuánto trae.');
    if (e.sueltoId) {
      if (e.sueltoId === id) throw new BadRequestException('El suelto tiene que ser otro producto.');
      await this.buscar(businessId, e.sueltoId);
    }
    const datos = {
      precioMayor: e.mayor ?? null, precioDocena: e.docena ?? null, bultoUnidades: e.bultoUnidades ?? null, bultoPrecio: e.bultoPrecio ?? null, envase: e.envase ?? null,
      pideSerie: e.pideSerie ?? false, sueltoId: e.sueltoId ?? null, sueltoMilesimas: e.sueltoTrae ? Math.round(e.sueltoTrae * 1000) : null,
    };
    return Object.values(datos).some(Boolean) ? datos : null;
  }

  /** Dos productos con el mismo código harían que el lector traiga cualquiera de los dos. */
  private async codigoLibre(businessId: string, crudo: string | null | undefined, salvo?: string): Promise<string | null> {
    const codigo = crudo?.replace(/\s+/g, '') || null;
    if (!codigo) return null;
    const otro = await this.prisma.productVariant.findFirst({
      where: { barcode: { in: igualesA(codigo) }, deletedAt: null, product: { businessId, deletedAt: null }, ...(salvo ? { id: { not: salvo } } : {}) },
      select: { product: { select: { name: true } } },
    });
    if (otro) throw new BadRequestException(`Ese código ya lo tiene «${otro.product.name}».`);
    return codigo;
  }

  /** La categoría se escribe: si no existe, se crea. */
  private async categoria(businessId: string, nombre: string | null | undefined): Promise<string | null> {
    const limpio = nombre?.trim().replace(/\s+/g, ' ');
    if (!limpio) return null;
    const slug = slugDe(limpio);
    if (!slug) throw new BadRequestException('El nombre de la categoría tiene que tener al menos una letra o un número.');
    const buscar = () => this.prisma.category.findFirst({ where: { businessId, slug }, select: { id: true } });
    const existe = await buscar();
    if (existe) return existe.id;
    try {
      return (await this.prisma.category.create({ data: { businessId, name: limpio, slug }, select: { id: true } })).id;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      return (await buscar())?.id ?? null;
    }
  }
}
