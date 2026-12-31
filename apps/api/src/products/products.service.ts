import { randomUUID } from 'crypto';
import { fondoIaEnMantenimiento } from '../common/utils/fondo-ia-mantenimiento';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import sharp from 'sharp';
import { ENTRADA_IMAGEN } from '../common/utils/subida-imagen';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { DESTINO_FUERA, avisarYEsperar } from '../google-ads/eventos';
import { AuditService } from '../audit/audit.service';

const MAX_IMAGENES_POR_PRODUCTO = 30;
import { SupabaseService } from '../supabase/supabase.service';
import { BackgroundRemovalService } from '../background-removal/background-removal.service';
import { pickPrimaryImageUrl, orderedImageUrls } from '../common/utils/product-image.util';
import { buscarSucursalPrincipal } from '../common/utils/sucursal-principal';
import { CreateProductDto } from './dto/create-product.dto';
import { FindProductsQueryDto } from './dto/find-products-query.dto';
import { ReorderImagesDto } from './dto/reorder-images.dto';
import { ReorderProductsDto } from './dto/reorder-products.dto';
import { AddImageDto } from './dto/add-image.dto';
import { ToggleFeaturedDto } from './dto/toggle-featured.dto';
import { UpdateProductStatusDto } from './dto/update-product-status.dto';
import { UpdateProductContentDto } from './dto/update-product-content.dto';
import { valorizarInventario } from '../common/utils/inventario';

const PRODUCT_IMAGES_BUCKET = 'product-images';

// `Product.specs` es Json? — sin tabla propia, nunca se consulta suelto (ver
// el comentario en schema.prisma). Acá se valida la forma real antes de
// exponerlo: una fila vieja/corrupta con `Json` inesperado no debe romper
// el detalle del producto entero, mejor mostrar "sin especificaciones".
function normalizarSpecs(raw: Prisma.JsonValue | null): { label: string; value: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is { label: string; value: string } =>
      typeof s === 'object' && s !== null && !Array.isArray(s) &&
      typeof (s as Record<string, unknown>).label === 'string' && typeof (s as Record<string, unknown>).value === 'string',
  );
}

// Mismo criterio que normalizarSpecs: `contentBlocks` es Json? y una fila con
// forma inesperada no tiene que romper la ficha — se descartan los bloques
// sin link y se quedan solo los campos conocidos.
type BloqueContenido = { id: string; url: string; eyebrow?: string; title?: string; text?: string; ctaText?: string };
function normalizarBloques(raw: Prisma.JsonValue | null): BloqueContenido[] {
  if (!Array.isArray(raw)) return [];
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
  return raw.flatMap((b) => {
    if (typeof b !== 'object' || b === null || Array.isArray(b)) return [];
    const o = b as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.url !== 'string' || !o.url) return [];
    return [{ id: o.id, url: o.url, eyebrow: texto(o.eyebrow), title: texto(o.title), text: texto(o.text), ctaText: texto(o.ctaText) }];
  });
}

const productDetailInclude = {
  productTags: { include: { tag: true } },
  options: { include: { values: { orderBy: { position: 'asc' as const } } }, orderBy: { position: 'asc' as const } },
  variants: {
    where: { deletedAt: null },
    include: {
      optionValues: {
        include: { optionValue: true },
        orderBy: { optionValue: { option: { position: 'asc' as const } } },
      },
      stock: true,
    },
  },
  images: { orderBy: { position: 'asc' as const } },
} satisfies Prisma.ProductInclude;

type ProductWithDetail = Prisma.ProductGetPayload<{ include: typeof productDetailInclude }>;

/**
 * El WHERE del listado de productos del panel (búsqueda, categoría y estado).
 * Lo comparten el listado y el Excel de "Actualizar precios", así el archivo
 * trae exactamente lo que el dueño está viendo filtrado.
 */
export function whereDelListado(businessId: string, query: Pick<FindProductsQueryDto, 'search' | 'categoryId' | 'status'>): Prisma.ProductWhereInput {
  // "Sin stock" es un estado de la UI, no un ProductStatus: se traduce a
  // "todas las variantes con todo su stock en cero". Pasarlo crudo como
  // `status` reventaría el enum de Prisma.
  const filtroEstado: Prisma.ProductWhereInput =
    query.status === 'OUT_OF_STOCK'
      ? { variants: { every: { OR: [{ deletedAt: { not: null } }, { isActive: false }, { showStock: true, stock: { every: { quantity: 0 } } }] } } } // las de stock en blanco (vidriera), inactivas y borradas no cuentan
      : query.status
        ? { status: query.status }
        : {};

  // La búsqueda cubre nombre y SKU de cualquiera de sus variantes (RBT-304):
  // el dueño busca tanto por lo que ve en la tienda como por el código interno.
  return {
    businessId,
    deletedAt: null,
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...filtroEstado,
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' as const } },
            { variants: { some: { deletedAt: null, isActive: true, sku: { contains: query.search, mode: 'insensitive' as const } } } },
          ],
        }
      : {}),
  };
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabase: SupabaseService,
    private readonly backgroundRemoval: BackgroundRemovalService,
    // Registro de auditoría (cambios de precio/estado y borrados). Opcional
    // solo para los tests que construyen el service a mano.
    private readonly audit?: AuditService,
    // Traslados: sacar un destino pausa su anuncio de Google (src/google-ads/eventos.ts).
    private readonly eventos?: EventEmitter2,
  ) {}

  // ── Listado ──────────────────────────────────────────────────────────────

  async findAll(businessId: string, query: FindProductsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where = whereDelListado(businessId, query);

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { name: true } },
          options: { select: { id: true } },
          variants: {
            where: { deletedAt: null, isActive: true },
            select: {
              id: true,
              showStock: true,
              stock: { select: { quantity: true } },
              optionValues: { select: { optionValueId: true } },
            },
          },
          // Se traen todas (no `take:1` filtrado por isPrimary): si el producto
          // es puramente de variantes y nunca se marcó una principal a mano,
          // igual hay que poder resolver una — ver pickPrimaryImageUrl().
          images: { select: { url: true, isPrimary: true, optionValueId: true }, orderBy: { position: 'asc' } },
        },
        orderBy: query.categoryId
          ? [{ position: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }]
          : { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data: products.map((p) => {
        const variantesVisibles = p.options.length > 0
          ? p.variants.filter((v) => v.optionValues.length > 0)
          : p.variants;
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          categoryId: p.categoryId,
          categoryName: p.category?.name ?? null,
          basePrice: Number(p.basePrice),
          comparePrice: p.comparePrice ? Number(p.comparePrice) : null,
          cost: p.cost ? Number(p.cost) : null,
          status: p.status,
          isFeatured: p.isFeatured,
          totalStock: variantesVisibles.reduce((sum, v) => sum + v.stock.reduce((s, st) => s + st.quantity, 0), 0),
          // false = ninguna variante tiene el stock cargado (vidriera): el panel muestra "—" en vez de "0".
          showStock: variantesVisibles.some((v) => v.showStock),
          byOrder: p.byOrder,
          variantCount: p.options.length > 0 ? variantesVisibles.length : Math.min(variantesVisibles.length, 1),
          primaryImageUrl: pickPrimaryImageUrl(p.images),
          // Todas las fotos (no solo la principal), en el mismo orden de
          // preferencia que pickPrimaryImageUrl — para el carrusel de la vista
          // en grilla del panel (navegar entre fotos de un producto sin abrir
          // el detalle).
          images: orderedImageUrls(p.images),
          createdAt: p.createdAt.toISOString(),
        };
      }),
      total,
      page,
      limit,
    };
  }

  // ── Detalle ──────────────────────────────────────────────────────────────

  async findOne(businessId: string, id: string) {
    const product = await this.findOneRaw(businessId, id);
    return this.toDetailResponse(product);
  }

  // ── Crear (transacción completa) ────────────────────────────────────────

  async create(businessId: string, dto: CreateProductDto) {
    if (dto.categoryId) await this.validateCategory(businessId, dto.categoryId);
    if (dto.tagIds?.length) await this.validateTags(businessId, dto.tagIds);
    await this.validateUniqueName(businessId, dto.name, dto.categoryId);
    this.validateVariantShape(dto);
    this.validateVisualOption(dto);
    this.validateNoDuplicateVariants(dto);
    const { vidriera, esTurismo } = await this.obtenerModoYRubro(businessId);
    this.validatePricing(dto, esTurismo);
    const porPedido = esTurismo || dto.byOrder === true;
    this.validateStockOnPublish(dto, undefined, vidriera || porPedido);

    const defaultBranch = await this.getDefaultBranch(businessId);

    // Timeout explícito: esta transacción hace un round-trip por cada
    // opción/valor/variante (secuencial, no en batch) — con varias opciones
    // puede superar el default de Prisma (5s) y tirar "Transaction not
    // found" aunque cada query individual sea rápida. Mismo criterio ya
    // usado en OnboardingService.registerBusiness().
    const productId = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          businessId,
          categoryId: dto.categoryId ?? null,
          name: dto.name,
          description: dto.description ?? null,
          basePrice: dto.basePrice,
          comparePrice: dto.comparePrice ?? null,
          cost: dto.cost ?? null,
          status: dto.status ?? 'DRAFT',
          specs: dto.specs ? (dto.specs.map((s) => ({ label: s.label, value: s.value })) as Prisma.InputJsonValue) : undefined,
          videoUrl: dto.videoUrl || null,
          photoType: dto.photoType ?? 'flat',
          byOrder: porPedido,
        },
      });

      // Opciones + valores, en el mismo orden que llegaron (la correspondencia
      // posicional con variant.optionValues depende de este orden). Cada
      // opción es independiente de las demás, y cada valor solo depende del
      // id de SU opción — se crean en paralelo (Promise.all preserva el
      // orden del array de entrada, más allá de en qué orden resuelvan las
      // promesas). Antes era un round-trip secuencial por cada valor de cada
      // opción, que con 2-3 opciones sumaba varios segundos.
      const createdOptions: { id: string; values: { id: string; value: string }[] }[] = await Promise.all(
        (dto.options ?? []).map(async (opt, i) => {
          const option = await tx.productOption.create({
            data: { productId: product.id, name: opt.name, position: i, isVisual: opt.isVisual ?? false },
          });
          const values = await Promise.all(
            opt.values.map((value, j) =>
              tx.productOptionValue.create({ data: { optionId: option.id, value, position: j } }),
            ),
          );
          return { id: option.id, values: values.map((v) => ({ id: v.id, value: v.value })) };
        }),
      );

      // Sin variantes explícitas (producto sin variación): se crea una única
      // variante isDefault que hereda basePrice/comparePrice del producto,
      // con stock inicial en 0 (se carga después desde Inventario).
      const variantInputs =
        dto.variants.length > 0
          ? dto.variants
          : [{ price: dto.basePrice, comparePrice: dto.comparePrice, optionValues: [], initialStock: 0, stockMin: 0 }];
      const isSingleDefault = dto.variants.length === 0;

      // Cada variante es independiente de las demás — mismo criterio que
      // arriba, en paralelo.
      await Promise.all(
        variantInputs.map(async (v) => {
          const optionValueIds = this.resolveOptionValueIds(v.optionValues, createdOptions);
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: v.sku ?? null,
              price: v.price,
              comparePrice: v.comparePrice ?? null,
              cost: v.cost ?? null,
              isDefault: isSingleDefault,
              isActive: v.isActive ?? true,
              showStock: porPedido ? false : vidriera ? (v.showStock ?? true) : true,
            },
          });
          await Promise.all([
            optionValueIds.length > 0
              ? tx.variantOptionValue.createMany({
                  data: optionValueIds.map((optionValueId) => ({ variantId: variant.id, optionValueId })),
                })
              : Promise.resolve(),
            tx.variantStock.create({
              data: {
                variantId: variant.id,
                branchId: defaultBranch.id,
                quantity: porPedido || (v.showStock === false && vidriera) ? 0 : (v.initialStock ?? 0),
                stockMin: v.stockMin ?? 0,
              },
            }),
          ]);
        }),
      );

      if (dto.tagIds?.length) {
        await tx.productTag.createMany({
          data: dto.tagIds.map((tagId) => ({ productId: product.id, tagId })),
        });
      }

      return product.id;
    }, { timeout: 30000 });

    return this.findOne(businessId, productId);
  }

  // ── Actualizar ───────────────────────────────────────────────────────────
  // Reconcilia el producto entero: opciones/valores, variantes y stock.
  //
  // Criterios (RBT-302 los dejaba abiertos en el contrato):
  //  · Opciones y valores se matchean por NOMBRE, no por id — el wizard del
  //    panel trabaja con strings ("Talle" → ["S","M"]) y no arrastra ids.
  //  · Nunca se borra físicamente algo con historial: ProductVariant tiene
  //    orderItems/stockMovements sin onDelete:Cascade. Una variante ausente del
  //    body se borra físicamente SOLO si nunca se vendió ni tuvo movimientos;
  //    si tiene historial se archiva con soft-delete (`deletedAt`, `isActive: false`),
  //    desvinculando sus `VariantOptionValue` y dejando su stock en 0, para
  //    preservar pedidos y movimientos históricos sin que siga apareciendo.
  //  · El stock no se pisa a mano: si cambia la cantidad de una variante que ya
  //    existía se registra un movimiento de AJUSTE con el delta, igual que
  //    hace Inventario (ver inventory.service.ts → applyMovement).

  async update(businessId: string, memberId: string, id: string, dto: CreateProductDto) {
    const existing = await this.findOneRaw(businessId, id);
    if (dto.categoryId) await this.validateCategory(businessId, dto.categoryId);
    if (dto.tagIds?.length) await this.validateTags(businessId, dto.tagIds);
    await this.validateUniqueName(businessId, dto.name, dto.categoryId, id);
    this.validateVariantOwnership(dto, existing);
    this.validateVariantShape(dto);
    this.validateVisualOption(dto);
    this.validateNoDuplicateVariants(dto);
    const { vidriera, esTurismo } = await this.obtenerModoYRubro(businessId);
    this.validatePricing(dto, esTurismo);
    // Un PUT que no menciona byOrder (el stock rápido, Orbi…) lo deja como estaba.
    const porPedido = esTurismo || (dto.byOrder ?? existing.byOrder);
    this.validateStockOnPublish(dto, existing, vidriera || porPedido);

    const defaultBranch = await this.getDefaultBranch(businessId);
    const existingById = new Map(existing.variants.map((v) => [v.id, v]));
    const existingVariantIds = new Set(existingById.keys());

    // Variantes que el body ya no incluye. Se decide fuera de la transacción
    // cuáles son borrables (sin ventas ni movimientos) y cuáles deben archivarse
    // con soft-delete (`deletedAt`) para no romper FKs de pedidos/movimientos.
    const idsEnDto = new Set(dto.variants.map((v) => v.id).filter((x): x is string => !!x));
    const salientes = existing.variants.filter((v) => !idsEnDto.has(v.id));
    const borrables: string[] = [];
    const archivables: typeof salientes = [];
    if (salientes.length > 0) {
      const idsSalientes = salientes.map((v) => v.id);
      const [conVentas, conMovimientos] = await Promise.all([
        this.prisma.orderItem.findMany({ where: { variantId: { in: idsSalientes } }, select: { variantId: true }, distinct: ['variantId'] }),
        this.prisma.stockMovement.findMany({ where: { variantId: { in: idsSalientes } }, select: { variantId: true }, distinct: ['variantId'] }),
      ]);
      const conHistorial = new Set([...conVentas.map((r) => r.variantId), ...conMovimientos.map((r) => r.variantId)]);
      for (const v of salientes) {
        if (conHistorial.has(v.id)) archivables.push(v);
        else borrables.push(v.id);
      }
    }

    // Timeout explícito: reconcilia opciones/valores/variantes con un
    // round-trip por cada uno — con productos de varias variantes supera el
    // default de Prisma (5s), tirando "Transaction not found" en producción
    // (confirmado, ver log real del 2026-07-28).
    //
    // BUG encontrado 2026-08-25: con 15000ms TAMBIÉN volvió a pasar en
    // producción — un producto de 9 variantes tardó 15198ms y Prisma cortó
    // la transacción a mitad de `variantOptionValue.createMany()` (log real:
    // "Transaction already closed... 15198 ms passed since the start").
    // Causa real: una transacción interactiva de Prisma corre sobre UNA sola
    // conexión — los `Promise.all` de acá abajo evitan awaits secuenciales
    // del lado de JS, pero Postgres igual procesa esas queries una por una
    // sobre esa conexión, así que la latencia de red a la base (Supabase)
    // se sigue acumulando por cada round-trip, no se paraleliza de verdad.
    // Con 9 variantes existentes, `syncStock()` solo (más abajo) ya suma
    // hasta 3 round-trips por variante (findUnique + update + stockMovement
    // opcional) — sin contar options/values/tags. Subir el timeout a 30s es
    // un colchón, no una solución real: si esto vuelve a pasar con MÁS
    // variantes, lo que hace falta es reducir la CANTIDAD de round-trips
    // (ej. batchear el ajuste de stock en vez de un findUnique+update por
    // variante), no seguir subiendo el número.
    await this.prisma.$transaction(async (tx) => {
      // businessId va en el where del updateMany, dentro de la misma tx — no
      // depende del findOneRaw de arriba para el aislamiento.
      // OJO: no incluir `isFeatured` acá. Ese flag se maneja únicamente desde
      // toggleFeatured() (estrella en la grilla del panel) — si un guardado
      // normal del wizard lo tocara, cada edición de producto resetearía el
      // destacado a lo que sea que traiga el DTO (que nunca lo envía).
      const { count } = await tx.product.updateMany({
        where: { id, businessId },
        data: {
          categoryId: dto.categoryId ?? null,
          ...(existing.categoryId !== (dto.categoryId ?? null) ? { position: null } : {}),
          name: dto.name,
          description: dto.description ?? null,
          basePrice: dto.basePrice,
          comparePrice: dto.comparePrice ?? null,
          cost: dto.cost ?? null,
          status: dto.status ?? undefined,
          specs: (dto.specs ?? []).map((s) => ({ label: s.label, value: s.value })) as Prisma.InputJsonValue,
          videoUrl: dto.videoUrl || null,
          photoType: dto.photoType ?? undefined,
          byOrder: dto.byOrder ?? undefined,
        },
      });
      if (count === 0) throw new NotFoundException('Producto no encontrado');

      await tx.productTag.deleteMany({ where: { productId: id } });
      if (dto.tagIds?.length) {
        await tx.productTag.createMany({ data: dto.tagIds.map((tagId) => ({ productId: id, tagId })) });
      }

      // 1. Opciones y valores: se reusan los que ya existían con el mismo
      //    nombre/valor (así las imágenes ya asociadas no pierden su vínculo).
      //    Cada opción se resuelve contra `existing.options` (una foto de
      //    ANTES de esta transacción, no se muta entre iteraciones) — son
      //    independientes entre sí, igual que sus valores dentro de cada una,
      //    así que se resuelven en paralelo. Antes era secuencial: un
      //    round-trip por cada valor de cada opción.
      const opciones: { id: string; values: { id: string; value: string }[] }[] = await Promise.all(
        (dto.options ?? []).map(async (opt, i) => {
          const previa = existing.options.find((o) => o.name === opt.name);
          const isVisual = opt.isVisual ?? false;
          const optionId = previa
            ? (await tx.productOption.update({ where: { id: previa.id }, data: { position: i, isVisual } })).id
            : (await tx.productOption.create({ data: { productId: id, name: opt.name, position: i, isVisual } })).id;

          const values = await Promise.all(
            opt.values.map(async (value, j) => {
              const previo = previa?.values.find((v) => v.value === value);
              const valueId = previo
                ? (await tx.productOptionValue.update({ where: { id: previo.id }, data: { position: j } })).id
                : (await tx.productOptionValue.create({ data: { optionId, value, position: j } })).id;
              return { id: valueId, value };
            }),
          );
          return { id: optionId, values };
        }),
      );

      // 2. Variantes que ya no van: sin historial se borran físicamente; con
      //    historial se archivan con soft-delete (`deletedAt`) y se desvinculan
      //    de sus valores de opción para poder barrer los valores eliminados.
      if (borrables.length > 0) {
        await tx.productVariant.deleteMany({ where: { id: { in: borrables }, productId: id } });
      }
      if (archivables.length > 0) {
        const idsArchivables = archivables.map((v) => v.id);
        await tx.productVariant.updateMany({
          where: { id: { in: idsArchivables }, productId: id },
          data: { deletedAt: new Date(), isActive: false, isDefault: false },
        });
        await tx.variantOptionValue.deleteMany({
          where: { variantId: { in: idsArchivables } },
        });
        const stocksConSaldo = archivables.flatMap((v) =>
          v.stock.filter((st) => st.quantity !== 0).map((st) => ({ ...st, variantId: v.id })),
        );
        for (const st of stocksConSaldo) {
          await tx.variantStock.update({ where: { id: st.id }, data: { quantity: 0 } });
          await tx.stockMovement.create({
            data: {
              businessId,
              branchId: st.branchId,
              variantId: st.variantId,
              type: 'AJUSTE',
              quantity: -st.quantity,
              reason: 'Variante eliminada',
              createdBy: memberId,
            },
          });
        }
      }

      // 3. Alta/edición de variantes — cada una es independiente de las
      //    demás, en paralelo (mismo criterio que el paso 1).
      await Promise.all(
        dto.variants.map(async (v) => {
          const existente = v.id ? existingById.get(v.id) : undefined;
          if (v.id && existente && existingVariantIds.has(v.id)) {
            await tx.productVariant.update({
              where: { id: v.id },
              data: {
                sku: v.sku ?? null, price: v.price, comparePrice: v.comparePrice ?? null, isActive: v.isActive ?? true,
                // Ausente = no se toca (otros callers, como Orbi, no lo mandan); null = vuelve a usar el del producto.
                ...(v.cost !== undefined ? { cost: v.cost } : {}),
                // Por pedido = nunca muestra stock; una tienda con checkout normal lo vuelve a mostrar (por si se destildó).
                ...(porPedido ? { showStock: false } : vidriera ? (v.showStock !== undefined ? { showStock: v.showStock } : {}) : { showStock: true }),
              },
            });
            // Si cambió el nombre de una opción (ej. "Talle" → "Tamaño") o se quitaron todas
            // las opciones, re-vinculamos la variante existente a los nuevos ProductOptionValue.
            if (opciones.length > 0 && v.optionValues.length === opciones.length) {
              const esperados = this.resolveOptionValueIds(v.optionValues, opciones);
              const actuales = new Set(existente.optionValues.map((ov) => ov.optionValueId));
              if (esperados.length !== actuales.size || esperados.some((ovId) => !actuales.has(ovId))) {
                await tx.variantOptionValue.deleteMany({ where: { variantId: v.id } });
                await tx.variantOptionValue.createMany({
                  data: esperados.map((optionValueId) => ({ variantId: v.id!, optionValueId })),
                });
              }
            } else if (opciones.length === 0 && existente.optionValues.length > 0) {
              await tx.variantOptionValue.deleteMany({ where: { variantId: v.id } });
            }
            // Vidriera con el stock en blanco: no se toca la cantidad (no hay un número que ajustar).
            if (!porPedido && !(vidriera && v.showStock === false)) {
              await this.syncStock(tx, {
                businessId,
                memberId,
                variantId: v.id,
                branchId: defaultBranch.id,
                target: v.initialStock,
                stockMin: v.stockMin,
              });
            }
            return;
          }

          const optionValueIds = this.resolveOptionValueIds(v.optionValues, opciones);
          const variant = await tx.productVariant.create({
            data: {
              productId: id,
              sku: v.sku ?? null,
              price: v.price,
              comparePrice: v.comparePrice ?? null,
              cost: v.cost ?? null,
              isDefault: opciones.length === 0 && dto.variants.length === 1,
              isActive: v.isActive ?? true,
              showStock: porPedido ? false : vidriera ? (v.showStock ?? true) : true,
            },
          });
          await Promise.all([
            optionValueIds.length > 0
              ? tx.variantOptionValue.createMany({
                  data: optionValueIds.map((optionValueId) => ({ variantId: variant.id, optionValueId })),
                })
              : Promise.resolve(),
            tx.variantStock.create({
              data: {
                variantId: variant.id,
                branchId: defaultBranch.id,
                quantity: porPedido || (v.showStock === false && vidriera) ? 0 : (v.initialStock ?? 0),
                stockMin: v.stockMin ?? 0,
              },
            }),
          ]);
        }),
      );

      // 4. Barrer opciones/valores que quedaron sin uso. Primero desvinculamos
      //    las fotos etiquetadas a valores eliminados para que el FK no bloquee
      //    su limpieza (la foto sigue en la galería del producto como general).
      const NINGUNO = '00000000-0000-0000-0000-000000000000';
      const idsValores = opciones.flatMap((o) => o.values.map((v) => v.id));
      await tx.productImage.updateMany({
        where: {
          productId: id,
          AND: [
            { optionValueId: { not: null } },
            ...(idsValores.length > 0 ? [{ optionValueId: { notIn: idsValores } }] : []),
          ],
        },
        data: { optionValueId: null },
      });
      await tx.productOptionValue.deleteMany({
        where: {
          option: { productId: id },
          id: { notIn: idsValores.length > 0 ? idsValores : [NINGUNO] },
          variantOptionValues: { none: {} },
          images: { none: {} },
        },
      });
      const idsOpciones = opciones.map((o) => o.id);
      await tx.productOption.deleteMany({
        where: {
          productId: id,
          id: { notIn: idsOpciones.length > 0 ? idsOpciones : [NINGUNO] },
          values: { none: {} },
        },
      });
    }, { timeout: 30000 });

    // Auditoría (ítem `api.audit`, 10/09): cambios de nombre, precio, costo y
    // estado del producto, y de precio de cada variante que ya existía.
    const cambios = AuditService.diferencias(
      { name: existing.name, basePrice: existing.basePrice, comparePrice: existing.comparePrice, cost: existing.cost, status: existing.status },
      { name: dto.name, basePrice: dto.basePrice, comparePrice: dto.comparePrice ?? null, cost: dto.cost ?? null, status: dto.status ?? existing.status },
      ['name', 'basePrice', 'comparePrice', 'cost', 'status'],
    );
    const preciosAntes = new Map(existing.variants.map((v) => [v.id, Number(v.price)]));
    for (const v of dto.variants) {
      if (v.id && preciosAntes.has(v.id) && preciosAntes.get(v.id) !== Number(v.price)) {
        cambios.push({ field: `variante ${v.sku ?? v.id}: precio`, before: preciosAntes.get(v.id), after: Number(v.price) });
      }
      const antes = v.id ? existingById.get(v.id) : undefined;
      if (antes && v.cost !== undefined) {
        const costoAntes = antes.cost !== null ? Number(antes.cost) : null;
        const costoDespues = v.cost ?? null;
        if (costoAntes !== costoDespues) {
          cambios.push({ field: `variante ${v.sku ?? v.id}: costo`, before: costoAntes, after: costoDespues });
        }
      }
    }
    if (cambios.length > 0) {
      await this.audit?.registrar({ businessId, memberId, entityType: 'product', entityId: id, action: 'UPDATE', changes: cambios });
    }
    if (dto.status === 'DRAFT' && existing.status !== 'DRAFT') await avisarYEsperar(this.eventos, DESTINO_FUERA, { businessId, productId: id });

    return this.findOne(businessId, id);
  }

  /** Solo la descripción (Orbi, "cambiale la descripción a…"). El resto del producto no se toca y queda en la auditoría. */
  async actualizarDescripcion(businessId: string, id: string, descripcion: string, memberId?: string) {
    const producto = await this.findOneRaw(businessId, id);
    const { count } = await this.prisma.product.updateMany({ where: { id, businessId, deletedAt: null }, data: { description: descripcion } });
    if (count === 0) throw new NotFoundException('Producto no encontrado');
    await this.audit?.registrar({
      businessId, memberId, entityType: 'product', entityId: id, action: 'UPDATE',
      changes: [{ field: 'description', before: producto.description ?? null, after: descripcion }],
    });
    return { ok: true };
  }

  async remove(businessId: string, id: string, memberId?: string) {
    const producto = await this.findOneRaw(businessId, id);
    const { count } = await this.prisma.product.updateMany({
      where: { id, businessId },
      data: { deletedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException('Producto no encontrado');
    await this.audit?.registrar({
      businessId, memberId, entityType: 'product', entityId: id, action: 'DELETE',
      changes: [{ field: 'name', before: producto.name, after: null }],
    });
    if (producto.status !== 'DRAFT') await avisarYEsperar(this.eventos, DESTINO_FUERA, { businessId, productId: id });
    return { ok: true };
  }

  // ── Métricas del encabezado (RBT-304) ────────────────────────────────────

  // "Sin stock" y "valor de inventario" no se pueden resolver con un count():
  // dependen de sumar el stock de todas las sucursales por variante. Se traen
  // los campos mínimos (stock + costo/precio) y se agrega en memoria, en vez de
  // hacer una query por producto.
  async stats(businessId: string) {
    const products = await this.prisma.product.findMany({
      where: { businessId, deletedAt: null },
      select: {
        status: true,
        cost: true,
        variants: { where: { deletedAt: null, isActive: true }, select: { price: true, cost: true, stock: { select: { quantity: true } } } },
      },
    });

    let publicados = 0;
    let borradores = 0;
    let sinStock = 0;

    for (const p of products) {
      if (p.status === 'PUBLISHED') publicados++;
      else borradores++;

      let stockProducto = 0;
      for (const v of p.variants) {
        stockProducto += v.stock.reduce((s, st) => s + st.quantity, 0);
      }
      if (stockProducto === 0) sinStock++;
    }

    // Valor de inventario = costo cargado × unidades en stock, y NADA MÁS: un
    // producto sin costo cargado no se suma (antes se estimaba con el precio de
    // venta, y el número mezclaba plata invertida con plata a cobrar). La
    // ganancia estimada sale del mismo cálculo: (precio − costo) × stock.
    // Ver valorizarInventario() para las reglas completas.
    const inv = valorizarInventario(products);

    return {
      total: products.length,
      publicados,
      borradores,
      sinStock,
      valorInventario: inv.valorCosto,
      // Productos con stock a los que les falta el costo: no entran en el valor
      // de inventario ni en la ganancia, y la tarjeta del panel avisa cuántos son.
      sinCostoCargado: inv.sinCosto,
      gananciaEstimada: inv.gananciaPotencial,
      margenEstimadoPct: inv.margenPct,
    };
  }

  // ── Historial de variantes ───────────────────────────────────────────────

  // Las opciones de variante y los valores que el negocio ya usó en sus productos
  // (no borrados), del más al menos usado. No es una tabla aparte: sale de lo que
  // ya está guardado en los productos, así "queda guardado" solo con crear el
  // producto y no hay nada que mantener sincronizado. Opciones y valores se
  // juntan sin distinguir mayúsculas ("color" y "Color" son la misma); queda la
  // grafía más usada.
  async variantHistory(businessId: string) {
    const opciones = await this.prisma.productOption.findMany({
      where: { product: { businessId, deletedAt: null } },
      select: { name: true, isVisual: true, values: { select: { value: true } } },
    });

    type Cuenta = { texto: Map<string, number>; n: number };
    const masUsado = (c: Cuenta) => [...c.texto.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const sumar = (c: Cuenta, texto: string) => {
      c.texto.set(texto, (c.texto.get(texto) ?? 0) + 1);
      c.n += 1;
    };

    const porNombre = new Map<string, { nombre: Cuenta; visual: boolean; valores: Map<string, Cuenta> }>();
    for (const o of opciones) {
      const nombre = o.name.trim();
      if (!nombre) continue;
      const clave = nombre.toLowerCase();
      const e = porNombre.get(clave) ?? { nombre: { texto: new Map(), n: 0 }, visual: false, valores: new Map() };
      sumar(e.nombre, nombre);
      e.visual = e.visual || o.isVisual;
      for (const v of o.values) {
        const valor = v.value.trim();
        if (!valor) continue;
        const cv = e.valores.get(valor.toLowerCase()) ?? { texto: new Map(), n: 0 };
        sumar(cv, valor);
        e.valores.set(valor.toLowerCase(), cv);
      }
      porNombre.set(clave, e);
    }

    return [...porNombre.values()]
      .sort((a, b) => b.nombre.n - a.nombre.n)
      .slice(0, 30)
      .map((e) => ({
        name: masUsado(e.nombre),
        isVisual: e.visual,
        values: [...e.valores.values()]
          .sort((a, b) => b.n - a.n)
          .slice(0, 60)
          .map(masUsado),
      }));
  }

  // ── Duplicar (RBT-302) ───────────────────────────────────────────────────

  // Clona el producto entero (opciones, valores, variantes, imágenes y tags).
  // Nace como DRAFT y con stock en 0: es un producto nuevo, no una copia del
  // inventario del original.
  async duplicate(businessId: string, id: string) {
    const original = await this.findOneRaw(businessId, id);
    const defaultBranch = await this.getDefaultBranch(businessId);

    // Mismo riesgo de timeout que create()/update() — round-trips secuenciales
    // por cada opción/valor/variante/imagen copiada.
    const newId = await this.prisma.$transaction(async (tx) => {
      const copia = await tx.product.create({
        data: {
          businessId,
          categoryId: original.categoryId,
          name: `${original.name} (copia)`,
          description: original.description,
          basePrice: original.basePrice,
          comparePrice: original.comparePrice,
          cost: original.cost,
          byOrder: original.byOrder,
          status: 'DRAFT',
        },
      });

      // Mapa optionValueId original → nuevo, para reapuntar variantes e imágenes.
      const valueIdMap = new Map<string, string>();
      for (const opt of original.options) {
        const nuevaOpcion = await tx.productOption.create({
          data: { productId: copia.id, name: opt.name, position: opt.position, isVisual: opt.isVisual },
        });
        for (const val of opt.values) {
          const nuevoValor = await tx.productOptionValue.create({
            data: { optionId: nuevaOpcion.id, value: val.value, position: val.position },
          });
          valueIdMap.set(val.id, nuevoValor.id);
        }
      }

      for (const v of original.variants) {
        const nuevaVariante = await tx.productVariant.create({
          data: {
            productId: copia.id,
            sku: v.sku ? `${v.sku}-COPIA` : null,
            price: v.price,
            comparePrice: v.comparePrice,
            cost: v.cost,
            isDefault: v.isDefault,
            isActive: v.isActive,
            showStock: v.showStock,
          },
        });
        const nuevosValores = v.optionValues
          .map((ov) => valueIdMap.get(ov.optionValueId))
          .filter((x): x is string => !!x);
        if (nuevosValores.length > 0) {
          await tx.variantOptionValue.createMany({
            data: nuevosValores.map((optionValueId) => ({ variantId: nuevaVariante.id, optionValueId })),
          });
        }
        await tx.variantStock.create({
          data: {
            variantId: nuevaVariante.id,
            branchId: defaultBranch.id,
            quantity: 0,
            stockMin: v.stock[0]?.stockMin ?? 0,
          },
        });
      }

      // Las imágenes se reusan por URL (no se copia el archivo en Storage): son
      // públicas. Por eso removeImage()/rotateImage() no borran un archivo que
      // otra foto sigue usando (archivoSinOtroUso).
      for (const img of original.images) {
        await tx.productImage.create({
          data: {
            productId: copia.id,
            optionValueId: img.optionValueId ? (valueIdMap.get(img.optionValueId) ?? null) : null,
            url: img.url,
            position: img.position,
            isPrimary: img.isPrimary,
            hasAiBackground: img.hasAiBackground,
            backgroundRemoved: img.backgroundRemoved,
            originalUrl: img.originalUrl,
          },
        });
      }

      if (original.productTags.length > 0) {
        await tx.productTag.createMany({
          data: original.productTags.map((pt) => ({ productId: copia.id, tagId: pt.tagId })),
        });
      }

      return copia.id;
    }, { timeout: 30000 });

    return this.findOne(businessId, newId);
  }

  // ── Imágenes ─────────────────────────────────────────────────────────────

  /**
   * Lo que hace falta para buscarle una foto en la web a un producto ya
   * guardado (Importar Excel → paso Fotos): nombre, categoría, rubro del
   * negocio y, si se buscan las fotos de un color, el valor de esa variante.
   */
  async datosParaFotoWeb(businessId: string, productId: string, optionValueId?: string) {
    const producto = await this.prisma.product.findFirst({
      where: { id: productId, businessId, deletedAt: null },
      select: { name: true, category: { select: { name: true } }, business: { select: { industry: true } } },
    });
    if (!producto) throw new NotFoundException('Producto no encontrado');

    let variant: string | null = null;
    if (optionValueId) {
      const valor = await this.prisma.productOptionValue.findFirst({
        where: { id: optionValueId, option: { productId, isVisual: true } },
        select: { value: true },
      });
      if (!valor) throw new BadRequestException('optionValueId inválido para este producto');
      variant = valor.value;
    }

    return {
      name: producto.name,
      category: producto.category?.name ?? null,
      industry: producto.business.industry ?? null,
      variant,
    };
  }

  async addImage(
    businessId: string,
    productId: string,
    dto: AddImageDto,
    file: { buffer: Buffer; mimetype: string; originalname: string },
  ) {
    await this.findOneRaw(businessId, productId);
    if (dto.optionValueId) await this.validateOptionValue(productId, dto.optionValueId);
    // Tope de fotos por producto (auditoría interna 10/09, ítem
    // `api.products`): cada una es un archivo en Storage y no había límite. En
    // producción el que más tiene, 20.
    const fotos = await this.prisma.productImage.count({ where: { productId } });
    if (fotos >= MAX_IMAGENES_POR_PRODUCTO) {
      throw new UnprocessableEntityException(`Un producto puede tener hasta ${MAX_IMAGENES_POR_PRODUCTO} fotos. Borrá alguna para subir otra.`);
    }

    let sourceBuffer = file.buffer;
    let originalUrl: string | null = null;
    if (dto.removeBackground) {
      await this.exigirQuitarFondo(businessId);
      // Corre el modelo local ANTES de convertir a webp — mismo orden que
      // uploadStorefrontImage() en businesses.service.ts, para no codificar
      // la imagen dos veces.
      sourceBuffer = await this.backgroundRemoval.removeBackground(file.buffer, businessId);
      // La foto tal cual se subió queda guardada para poder volver atrás al
      // editar el producto (botón "Sin fondo", ver setImageBackground).
      originalUrl = await this.subirImagenWebp(businessId, productId, file.buffer);
    }

    const url = await this.subirImagenWebp(businessId, productId, sourceBuffer);

    const maxPosition = await this.prisma.productImage.aggregate({
      where: { productId },
      _max: { position: true },
    });

    const isPrimary = dto.isPrimary ?? false;
    if (isPrimary) {
      await this.prisma.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
    }

    const image = await this.prisma.productImage.create({
      data: {
        productId,
        optionValueId: dto.optionValueId ?? null,
        url,
        position: (maxPosition._max.position ?? -1) + 1,
        isPrimary,
        hasAiBackground: dto.hasAiBackground ?? false,
        backgroundRemoved: !!dto.removeBackground,
        originalUrl,
      },
    });

    return {
      id: image.id,
      url: image.url,
      position: image.position,
      isPrimary: image.isPrimary,
      optionValueId: image.optionValueId,
      hasAiBackground: image.hasAiBackground,
      backgroundRemoved: image.backgroundRemoved,
    };
  }

  // Paquete "Avanzado": quitar el fondo es un extra pago — se valida acá
  // (no con @RequiresAddon en el endpoint, porque el resto de addImage — subir
  // una foto normal — sigue disponible sin el add-on). Mismo mensaje que
  // AddonGuard para que el frontend lo reconozca igual.
  private async exigirQuitarFondo(businessId: string): Promise<void> {
    const addon = await this.prisma.businessAddon.findFirst({
      where: {
        businessId,
        type: 'ADVANCED',
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    });
    if (!addon) throw new ForbiddenException('ADDON_REQUIRED:ADVANCED');
    // EN MANTENIMIENTO (24/09/2026, pedido explícito): se está reconstruyendo
    // el pipeline de "Fondo con IA" de producto. uploadStorefrontImage() en
    // businesses.service.ts (sliders de Apariencia/Plantillas) NO se toca.
    if (fondoIaEnMantenimiento()) throw new ServiceUnavailableException('"Quitar fondo" está en mantenimiento — vuelve pronto.');
  }

  // Convierte a webp y sube a Storage; devuelve la URL pública. Nunca se
  // persiste el archivo tal cual en su formato original: reduce bastante el
  // peso (catálogos con decenas de fotos) y estandariza el formato servido a
  // la tienda. webp soporta canal alfa, así que no rompe la transparencia.
  private async subirImagenWebp(businessId: string, productId: string, source: Buffer): Promise<string> {
    let webpBuffer: Buffer;
    try {
      // Con tope de píxeles (ver ENTRADA_IMAGEN en subida-imagen.ts).
      // .rotate() auto-orienta la imagen respetando los metadatos EXIF de orientación
      // (evita que fotos sacadas con celular en vertical se guarden de costado/horizontales).
      webpBuffer = await sharp(source, ENTRADA_IMAGEN)
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      throw new BadRequestException('El archivo no es una imagen válida, está corrupto o supera los 60 megapíxeles');
    }

    const path = `${businessId}/${productId}/${randomUUID()}.webp`;
    const { error: uploadError } = await this.supabase.adminClient.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .upload(path, webpBuffer, { contentType: 'image/webp', upsert: false });
    // El detalle de Supabase va al log, no al panel (auditoría interna 10/09,
    // ítem `api.businesses`: mismo arreglo que BusinessesService.uploadToStorage).
    if (uploadError) {
      new Logger(ProductsService.name).error(`Subida a ${PRODUCT_IMAGES_BUCKET} falló para ${businessId}: ${uploadError.message}`);
      throw new ServiceUnavailableException('No se pudo subir la imagen: el almacenamiento no respondió, probá de nuevo en un rato');
    }
    return this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
  }

  // Quita (o devuelve) el fondo de una foto YA guardada — el botón "Quitar
  // fondo"/"Sin fondo" de la miniatura al editar un producto, tanto en las
  // fotos principales como en las de variantes (mismo registro).
  // - true: baja la foto, corre el modelo local, sube el resultado y guarda la
  //   foto vigente como `originalUrl`.
  // - false: vuelve a `originalUrl`. El archivo sin fondo NO se borra de
  //   Storage: las copias de un producto duplicado comparten URLs (ver
  //   duplicate()), así que borrar acá podría romper otra ficha.
  async setImageBackground(businessId: string, productId: string, imageId: string, removeBackground: boolean) {
    await this.findOneRaw(businessId, productId);
    const image = await this.prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new NotFoundException('Imagen no encontrada');

    if (!removeBackground) {
      if (!image.backgroundRemoved || !image.originalUrl) {
        return { id: image.id, url: image.url, backgroundRemoved: false };
      }
      const restored = await this.prisma.productImage.update({
        where: { id: image.id },
        data: { url: image.originalUrl, originalUrl: null, backgroundRemoved: false },
      });
      return { id: restored.id, url: restored.url, backgroundRemoved: false };
    }

    if (image.backgroundRemoved) return { id: image.id, url: image.url, backgroundRemoved: true };
    await this.exigirQuitarFondo(businessId);

    // Solo se baja lo que está en NUESTRO bucket: la URL sale de la base, pero
    // extractStoragePath la valida igual antes de pedirla.
    const path = this.extractStoragePath(image.url);
    if (!path) throw new BadRequestException('La foto no está en el almacenamiento del sistema');
    const { data: blob, error } = await this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).download(path);
    if (error || !blob) throw new ServiceUnavailableException('No se pudo leer la foto: el almacenamiento no respondió, probá de nuevo en un rato');

    const sinFondo = await this.backgroundRemoval.removeBackground(Buffer.from(await blob.arrayBuffer()), businessId);
    const url = await this.subirImagenWebp(businessId, productId, sinFondo);
    const updated = await this.prisma.productImage.update({
      where: { id: image.id },
      data: { url, originalUrl: image.url, backgroundRemoved: true },
    });
    return { id: updated.id, url: updated.url, backgroundRemoved: true };
  }

  // Rota 90° en sentido horario una foto ya guardada (útil si se subió
  // desde un dispositivo o ángulo sin metadatos y quedó de costado).
  async rotateImage(businessId: string, productId: string, imageId: string, degrees = 90) {
    await this.findOneRaw(businessId, productId);
    const image = await this.prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new NotFoundException('Imagen no encontrada');

    const path = this.extractStoragePath(image.url);
    if (!path) throw new BadRequestException('La foto no está en el almacenamiento del sistema');
    const { data: blob, error } = await this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).download(path);
    if (error || !blob) throw new ServiceUnavailableException('No se pudo leer la foto: el almacenamiento no respondió, probá de nuevo en un rato');

    let rotatedBuffer: Buffer;
    try {
      rotatedBuffer = await sharp(Buffer.from(await blob.arrayBuffer()), ENTRADA_IMAGEN)
        .rotate(degrees)
        .toBuffer();
    } catch {
      throw new BadRequestException('No se pudo rotar la imagen');
    }

    const newUrl = await this.subirImagenWebp(businessId, productId, rotatedBuffer);
    const pathViejo = await this.archivoSinOtroUso(image.id, image.url);
    if (pathViejo) {
      await this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).remove([pathViejo]).catch(() => {});
    }

    let rotatedOriginalUrl = image.originalUrl;
    if (image.originalUrl) {
      const origPath = this.extractStoragePath(image.originalUrl);
      if (origPath) {
        const { data: origBlob } = await this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).download(origPath);
        if (origBlob) {
          try {
            const rotOrig = await sharp(Buffer.from(await origBlob.arrayBuffer()), ENTRADA_IMAGEN)
              .rotate(degrees)
              .toBuffer();
            rotatedOriginalUrl = await this.subirImagenWebp(businessId, productId, rotOrig);
            const origViejo = await this.archivoSinOtroUso(image.id, image.originalUrl);
            if (origViejo) {
              await this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).remove([origViejo]).catch(() => {});
            }
          } catch {
            // si falla el original, mantenemos lo que había
          }
        }
      }
    }

    const updated = await this.prisma.productImage.update({
      where: { id: image.id },
      data: { url: newUrl, originalUrl: rotatedOriginalUrl },
    });
    return { id: updated.id, url: updated.url };
  }

  async removeImage(businessId: string, productId: string, imageId: string) {
    await this.findOneRaw(businessId, productId);
    const image = await this.prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new NotFoundException('Imagen no encontrada');

    // Best-effort: si falla el borrado en Storage no bloqueamos el borrado
    // del registro (evita imágenes "zombie" en la UI por un error de red).
    const path = await this.archivoSinOtroUso(image.id, image.url);
    const pathOriginal = await this.archivoSinOtroUso(image.id, image.originalUrl);
    const aBorrar = [path, pathOriginal].filter((x): x is string => !!x);
    if (aBorrar.length > 0) {
      await this.supabase.adminClient.storage.from(PRODUCT_IMAGES_BUCKET).remove(aBorrar).catch(() => {});
    }

    // ProductImage no tiene businessId propio (solo productId) — el where lleva
    // productId además de id, así el aislamiento no depende únicamente del
    // findFirst de arriba. productId a su vez ya fue validado contra businessId
    // por el findOneRaw() al inicio de este método.
    const { count } = await this.prisma.productImage.deleteMany({ where: { id: imageId, productId } });
    if (count === 0) throw new NotFoundException('Imagen no encontrada');
    return { ok: true };
  }

  // ── Destacado ────────────────────────────────────────────────────────────

  // Estrella de la grilla del panel — deliberadamente fuera de create()/
  // update() (ver comentario en update()) para que nunca se resetee por un
  // guardado normal del wizard.
  async toggleFeatured(businessId: string, id: string, dto: ToggleFeaturedDto) {
    const { count } = await this.prisma.product.updateMany({
      where: { id, businessId, deletedAt: null },
      data: { isFeatured: dto.isFeatured },
    });
    if (count === 0) throw new NotFoundException('Producto no encontrado');
    return { ok: true };
  }

  // Cambio rápido de estado (Borrador <-> Publicado) desde la card/fila del catálogo
  async updateStatus(businessId: string, id: string, dto: UpdateProductStatusDto) {
    const product = await this.prisma.product.findFirst({
      where: { id, businessId, deletedAt: null },
      include: {
        variants: {
          where: { deletedAt: null, isActive: true },
          select: {
            stock: { select: { quantity: true } },
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Producto no encontrado');

    // Una vidriera no maneja inventario: publicar no exige stock (ver ProductVariant.showStock).
    if (dto.status === 'PUBLISHED' && !product.byOrder && !(await this.esVidriera(businessId))) {
      const totalStock = product.variants.reduce(
        (sum, v) => sum + v.stock.reduce((s, st) => s + st.quantity, 0),
        0,
      );
      if (totalStock <= 0) {
        throw new BadRequestException(
          'No podés publicar un producto sin stock. Cargá stock inicial o guardalo como borrador.',
        );
      }
    }

    await this.prisma.product.update({
      where: { id: product.id },
      data: { status: dto.status },
    });
    if (dto.status === 'DRAFT' && product.status !== 'DRAFT') await avisarYEsperar(this.eventos, DESTINO_FUERA, { businessId, productId: product.id });

    return { ok: true, status: dto.status };
  }

  // Contenido de la ficha — separado de PUT :id por el mismo motivo que
  // toggleFeatured(): se edita desde su propio editor, y un guardado normal
  // del wizard (que no lo manda) no tiene que borrarlo.
  async updateContent(businessId: string, id: string, dto: UpdateProductContentDto) {
    const blocks = dto.blocks.map((b) => ({
      id: b.id,
      url: b.url.trim(),
      ...(b.eyebrow?.trim() ? { eyebrow: b.eyebrow.trim() } : {}),
      ...(b.title?.trim() ? { title: b.title.trim() } : {}),
      ...(b.text?.trim() ? { text: b.text.trim() } : {}),
      ...(b.ctaText?.trim() ? { ctaText: b.ctaText.trim() } : {}),
    }));
    const { count } = await this.prisma.product.updateMany({
      where: { id, businessId, deletedAt: null },
      data: { contentBlocks: blocks.length > 0 ? (blocks as Prisma.InputJsonValue) : Prisma.DbNull },
    });
    if (count === 0) throw new NotFoundException('Producto no encontrado');
    return { contentBlocks: blocks };
  }

  async reorderImages(businessId: string, productId: string, dto: ReorderImagesDto) {
    await this.findOneRaw(businessId, productId);

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        await tx.productImage.updateMany({
          where: { id: item.id, productId },
          data: { position: item.position },
        });
      }
      if (dto.primaryId) {
        await tx.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
        await tx.productImage.updateMany({
          where: { id: dto.primaryId, productId },
          data: { isPrimary: true },
        });
      } else {
        // Sin una principal explícita, la principal es la PRIMERA foto general
        // del orden nuevo: el panel dice "La primera es la principal", pero el
        // listado (y la tienda) muestran la marcada isPrimary, que al reordenar
        // se quedaba en la que se subió primero — la miniatura no respetaba el
        // orden que armó el vendedor. Solo si el reordenamiento toca fotos
        // generales (no las de color/talle) y la primera todavía no lo es.
        const generales = await tx.productImage.findMany({
          where: { productId, optionValueId: null },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
          select: { id: true, isPrimary: true },
        });
        const idsGenerales = new Set(generales.map((g) => g.id));
        const primera = generales[0];
        if (primera && !primera.isPrimary && dto.items.some((it) => idsGenerales.has(it.id))) {
          await tx.productImage.updateMany({ where: { productId }, data: { isPrimary: false } });
          await tx.productImage.updateMany({ where: { id: primera.id, productId }, data: { isPrimary: true } });
        }
      }
    });

    return { ok: true };
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  // Deja el stock de una variante existente en `target`, registrando la
  // diferencia como movimiento de AJUSTE para que Inventario siga cuadrando.
  // Si `target` viene undefined, solo se toca el umbral de alerta.
  private async syncStock(
    tx: Prisma.TransactionClient,
    input: {
      businessId: string;
      memberId: string;
      variantId: string;
      branchId: string;
      target?: number;
      stockMin?: number;
    },
  ) {
    const actual = await tx.variantStock.findUnique({
      where: { variantId_branchId: { variantId: input.variantId, branchId: input.branchId } },
    });

    if (!actual) {
      await tx.variantStock.create({
        data: {
          variantId: input.variantId,
          branchId: input.branchId,
          quantity: input.target ?? 0,
          stockMin: input.stockMin ?? 0,
        },
      });
      return;
    }

    const nuevoMin = input.stockMin ?? actual.stockMin;
    const delta = input.target === undefined ? 0 : input.target - actual.quantity;

    await tx.variantStock.update({
      where: { id: actual.id },
      data: { quantity: actual.quantity + delta, stockMin: nuevoMin },
    });

    if (delta !== 0) {
      await tx.stockMovement.create({
        data: {
          businessId: input.businessId,
          branchId: input.branchId,
          variantId: input.variantId,
          type: 'AJUSTE',
          quantity: delta,
          reason: 'Ajuste manual desde la edición del producto',
          createdBy: input.memberId,
        },
      });
    }
  }

  private async findOneRaw(businessId: string, id: string): Promise<ProductWithDetail> {
    const product = await this.prisma.product.findFirst({
      where: { id, businessId, deletedAt: null },
      include: productDetailInclude,
    });
    if (!product) throw new NotFoundException('Producto no encontrado');
    return product;
  }

  private toDetailResponse(p: ProductWithDetail) {
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      categoryId: p.categoryId,
      basePrice: Number(p.basePrice),
      comparePrice: p.comparePrice ? Number(p.comparePrice) : null,
      cost: p.cost ? Number(p.cost) : null,
      status: p.status,
      isFeatured: p.isFeatured,
      photoType: p.photoType,
      byOrder: p.byOrder,
      specs: normalizarSpecs(p.specs),
      videoUrl: p.videoUrl,
      contentBlocks: normalizarBloques(p.contentBlocks),
      tags: p.productTags.map((pt) => ({ id: pt.tag.id, name: pt.tag.name })),
      options: p.options.map((o) => ({
        id: o.id,
        name: o.name,
        position: o.position,
        isVisual: o.isVisual,
        values: o.values.map((v) => ({ id: v.id, value: v.value, position: v.position })),
      })),
      variants: p.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        price: Number(v.price),
        comparePrice: v.comparePrice ? Number(v.comparePrice) : null,
        // Solo el propio: null = usa el del producto (`cost` de arriba).
        cost: v.cost !== null ? Number(v.cost) : null,
        isDefault: v.isDefault,
        isActive: v.isActive,
        showStock: v.showStock,
        optionValues: v.optionValues.map((ov) => ({
          optionValueId: ov.optionValueId,
          value: ov.optionValue.value,
        })),
        stock: v.stock.map((s) => ({ branchId: s.branchId, quantity: s.quantity, stockMin: s.stockMin })),
      })),
      images: p.images.map((img) => ({
        id: img.id,
        url: img.url,
        position: img.position,
        isPrimary: img.isPrimary,
        optionValueId: img.optionValueId,
        hasAiBackground: img.hasAiBackground,
        backgroundRemoved: img.backgroundRemoved,
      })),
    };
  }

  async reorder(businessId: string, dto: ReorderProductsDto) {
    await this.validateCategory(businessId, dto.categoryId);

    const productosCategoria = await this.prisma.product.findMany({
      where: { businessId, categoryId: dto.categoryId, deletedAt: null },
      select: { id: true },
    });
    const validos = new Set(productosCategoria.map((p) => p.id));
    for (const id of dto.productIds) {
      if (!validos.has(id)) {
        throw new BadRequestException('Algún producto no pertenece a esa categoría');
      }
    }

    await this.prisma.$transaction(
      dto.productIds.map((id, position) =>
        this.prisma.product.updateMany({
          where: { id, businessId, categoryId: dto.categoryId, deletedAt: null },
          data: { position },
        }),
      ),
    );

    return { ok: true };
  }

  private async validateCategory(businessId: string, categoryId: string) {
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, businessId } });
    if (!category) throw new UnprocessableEntityException('Categoría inexistente');
  }

  // Sin esto, un doble click en "Publicar" (o un reintento tras un error de
  // red que en realidad sí había creado el producto) generaba duplicados
  // idénticos — pasó en producción con "Remera Oversize negra" x5. Comparación
  // insensible a mayúsculas y a espacios al borde, como el resto de los checks
  // de unicidad del proyecto (ver OnboardingService.checkEmail).
  //
  // El nombre es único DENTRO DE CADA CATEGORÍA, no en toda la tienda (07/11,
  // pedido explícito): una perfumería tiene "CK IN2U EDT 100ML" en Femeninos y
  // en Masculinos, con precios distintos, y la categoría ya dice cuál es cuál.
  // El doble click de arriba sigue frenado: el reintento manda la misma categoría.
  private async validateUniqueName(businessId: string, name: string, categoryId: string | null | undefined, excludeId?: string) {
    const existente = await this.prisma.product.findFirst({
      where: {
        businessId,
        deletedAt: null,
        categoryId: categoryId ?? null,
        name: { equals: name.trim(), mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    if (existente) throw new ConflictException('Ya existe un producto con este nombre en esta categoría');
  }

  private async validateTags(businessId: string, tagIds: string[]) {
    const found = await this.prisma.tag.findMany({ where: { id: { in: tagIds }, businessId } });
    if (found.length !== new Set(tagIds).size) {
      throw new BadRequestException('Uno o más tags no pertenecen a este negocio');
    }
  }

  // Las fotos por variante solo tienen sentido en la dimensión "visual" del
  // producto (ej. Color) — asociar una foto a un valor de Talle no tiene
  // sentido visual y confunde en la tienda. Se valida acá además de en el
  // wizard: el wizard ya filtra qué opción ofrece, pero un body armado a mano
  // no debería poder saltearse esa regla.
  private async validateOptionValue(productId: string, optionValueId: string) {
    const value = await this.prisma.productOptionValue.findFirst({
      where: { id: optionValueId, option: { productId } },
      include: { option: { select: { isVisual: true } } },
    });
    if (!value) throw new BadRequestException('optionValueId inválido para este producto');
    if (!value.option.isVisual) {
      throw new BadRequestException(
        'Este valor de opción no pertenece a la dimensión visual del producto (la única que admite fotos)',
      );
    }
  }

  // A lo sumo una opción del producto puede ser la "visual" (con fotos).
  private validateVisualOption(dto: CreateProductDto) {
    const visuales = (dto.options ?? []).filter((o) => o.isVisual);
    if (visuales.length > 1) {
      throw new BadRequestException('Solo una opción puede ser la dimensión visual (con fotos) del producto');
    }
  }

  // Un comparePrice menor o igual al precio real no es una oferta — es un
  // dato mal cargado que en el storefront se vería como un descuento al
  // revés (o directamente no se mostraría, según cómo se calcule el badge),
  // sin que el dueño se entere al guardar. Se valida a nivel producto y por
  // variante (cada variante puede tener su propio precio/comparePrice).
  private validatePricing(dto: CreateProductDto, permitePrecioCero = false) {
    if (!permitePrecioCero && dto.basePrice < 0.01) {
      throw new BadRequestException('El precio debe ser mayor a $0');
    }
    if (dto.comparePrice !== undefined && dto.comparePrice <= dto.basePrice) {
      throw new BadRequestException(
        'El precio de comparación (el "antes" tachado) debe ser mayor al precio actual, si no, no se ve como oferta.',
      );
    }
    for (const v of dto.variants) {
      if (!permitePrecioCero && v.price < 0.01) {
        throw new BadRequestException('El precio de la variante debe ser mayor a $0');
      }
      if (v.comparePrice !== undefined && v.comparePrice <= v.price) {
        throw new BadRequestException(
          `El precio de comparación de una variante (precio $${v.price}) debe ser mayor a su precio actual.`,
        );
      }
    }
  }

  // Dos variantes nuevas con exactamente la misma combinación de valores de
  // opción (ej. dos filas "M" + "Negro") generan dos filas de
  // ProductVariant indistinguibles para el comprador — el storefront no
  // tiene forma de mostrar "cuál es cuál" al elegir talle/color.
  private validateNoDuplicateVariants(dto: CreateProductDto) {
    const vistas = new Set<string>();
    for (const v of dto.variants) {
      if (v.id) continue; // ya existe, no es una combinación nueva
      const clave = v.optionValues.join('||');
      if (vistas.has(clave)) {
        throw new BadRequestException(
          `Hay más de una variante con la misma combinación${v.optionValues.length ? ` (${v.optionValues.join(' / ')})` : ''}, cada combinación debe ser única.`,
        );
      }
      vistas.add(clave);
    }
  }

  // Un producto PUBLICADO con stock total en cero aparece en la tienda "sin
  // stock" desde el instante en que se guarda — se permite igual como
  // BORRADOR (todavía se está cargando), pero no publicado. En edición
  // (`existing` presente), una variante existente que no manda `initialStock`
  // no cambia de stock (ver syncStock) — se usa su stock real actual, no 0,
  // para no bloquear ediciones que no tocan el stock.
  private validateStockOnPublish(dto: CreateProductDto, existing?: ProductWithDetail, vidriera = false) {
    if ((dto.status ?? 'DRAFT') !== 'PUBLISHED') return;
    // Una vidriera no maneja inventario: el stock es opcional y no puede impedir publicar.
    if (vidriera) return;

    const stockActualPorVariante = new Map<string, number>();
    for (const v of existing?.variants ?? []) {
      stockActualPorVariante.set(v.id, v.stock.reduce((s, st) => s + st.quantity, 0));
    }

    const total = dto.variants.reduce((sum, v) => {
      if (v.initialStock !== undefined) return sum + v.initialStock;
      if (v.id) return sum + (stockActualPorVariante.get(v.id) ?? 0);
      return sum;
    }, 0);

    if (total <= 0) {
      throw new BadRequestException(
        'No podés publicar un producto sin stock. Cargá stock inicial en alguna variante, o guardalo como borrador.',
      );
    }
  }

  // Las variantes que llegan con `id` (edición) no necesitan reenviar sus
  // optionValues: su combinación ya está persistida y no se reasigna.
  private validateVariantShape(dto: CreateProductDto) {
    const optionCount = dto.options?.length ?? 0;
    if (optionCount === 0) return;
    for (const v of dto.variants) {
      if (v.id) continue;
      if (v.optionValues.length !== optionCount) {
        throw new BadRequestException(
          `Cada variante debe definir exactamente ${optionCount} valor(es) de opción (uno por cada opción, en el mismo orden)`,
        );
      }
    }
  }

  // variant.optionValues es un array de strings ["M","Negro"] en el mismo
  // orden posicional que dto.options — no vienen tipados por optionId.
  private resolveOptionValueIds(
    optionValues: string[],
    createdOptions: { id: string; values: { id: string; value: string }[] }[],
  ): string[] {
    return optionValues.map((val, i) => {
      const option = createdOptions[i];
      const match = option?.values.find((v) => v.value === val);
      if (!match) {
        throw new BadRequestException(`Valor de opción "${val}" no encontrado en la opción correspondiente`);
      }
      return match.id;
    });
  }

  // Un `id` de variante que no sea de ESTE producto se rechaza en vez de caer
  // silenciosamente en la rama de "crear nueva": evita que un body armado a
  // mano toque variantes de otro producto (o de otro negocio).
  private validateVariantOwnership(dto: CreateProductDto, existing: ProductWithDetail) {
    const propias = new Set(existing.variants.map((v) => v.id));
    for (const v of dto.variants) {
      if (v.id && !propias.has(v.id)) {
        throw new BadRequestException(`La variante ${v.id} no pertenece a este producto`);
      }
    }
  }

  // La sucursal contra la que se carga el stock de un producto nuevo o editado.
  // La definición de "principal" es una sola para todo el backend y vive en
  // `buscarSucursalPrincipal()` — ver ahí el porqué de `isDefault`.
  /** ¿La tienda es una vidriera digital (sin checkout)? Ahí el stock es opcional (ver ProductVariant.showStock). */
  private async obtenerModoYRubro(businessId: string): Promise<{ vidriera: boolean; esTurismo: boolean }> {
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { mode: true, industry: true } });
    return {
      vidriera: negocio?.mode === 'SHOWCASE',
      esTurismo: (negocio?.industry ?? '').toLowerCase() === 'turismo',
    };
  }

  private async esVidriera(businessId: string): Promise<boolean> {
    const { vidriera } = await this.obtenerModoYRubro(businessId);
    return vidriera;
  }

  private async getDefaultBranch(businessId: string) {
    const branch = await buscarSucursalPrincipal(this.prisma, businessId);
    if (!branch) throw new UnprocessableEntityException('El negocio no tiene una sucursal principal configurada');
    return branch;
  }

  private extractStoragePath(url: string): string | null {
    const marker = `/${PRODUCT_IMAGES_BUCKET}/`;
    const idx = url.indexOf(marker);
    return idx === -1 ? null : url.slice(idx + marker.length);
  }

  // duplicate() reusa las URLs de las fotos (no copia el archivo), así que el
  // mismo archivo puede estar en varias fichas. Antes de borrarlo de Storage hay
  // que ver que ninguna otra foto lo use (como `url` o como `originalUrl`): si
  // no, borrar o rotar la foto de una copia rompe la del original (o al revés).
  private async archivoSinOtroUso(imageId: string, url: string | null): Promise<string | null> {
    if (!url) return null;
    const path = this.extractStoragePath(url);
    if (!path) return null;
    const otros = await this.prisma.productImage.count({
      where: { id: { not: imageId }, OR: [{ url }, { originalUrl: url }] },
    });
    return otros === 0 ? path : null;
  }
}
