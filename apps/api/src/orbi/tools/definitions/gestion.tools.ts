import { HttpException } from '@nestjs/common';
import { OrbiSurface } from '../../dto/orbi-chat.dto';
import type { OrbiTool, ToolExecutionContext, ToolResult } from '../tool.interface';
import type { LlmToolDefinition } from '../../llm/llm-adapter.interface';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { PreciosLoteService } from '../../../products/precios-lote.service';
import type { ProductsService } from '../../../products/products.service';
import type { InventoryService } from '../../../inventory/inventory.service';
import type { DiscountsService } from '../../../discounts/discounts.service';
import type { CouponsService } from '../../../coupons/coupons.service';
import { AccionInvalida, type ArgsInvalidos, type Invalido, type ResultadoDeValidacion } from '../acciones/validar-args';
import { entreComillas, monto, presente } from '../acciones/formato';
import { fallaDeDatos, tieneValor } from '../acciones/requisitos';
import { CATEGORIA, PRODUCTO, cargarCategorias, cargarProductos, invalidoDeResolucion, resolverNombre, type Candidato } from '../acciones/resolver-nombres';

// Editar lo que ya existe: el precio, el stock o el estado de un producto; los precios de una categoría (o de todo) por
// porcentaje; y pausar o activar un descuento o un cupón. Nacieron para manejar la tienda por WhatsApp
// (orbi/whatsapp/orbi-para-el-dueno.service.ts), pero son del panel: Orbi las usa en las dos puertas.
//
// Cada una escribe con el MISMO servicio que la pantalla equivalente (precios en lote, ajuste de inventario, publicar,
// el interruptor de descuentos y cupones), así que valen las mismas reglas: no se publica sin stock, el stock no queda
// negativo y todo queda en la auditoría. Y todas se confirman: la tarjeta (o el mensaje con "Confirmar") muestra cada valor.

const MAX_PRECIO = 1_000_000_000; // el de create-product.dto.ts
const MAX_STOCK = 1_000_000; // el de stock-adjustment.dto.ts
const MOTIVO_DEL_AJUSTE = 'Cambio pedido a Orbi';

const ESTADOS: Record<string, string> = { PUBLISHED: 'publicado en la tienda', DRAFT: 'oculto (como borrador)' };

type Variante = { id: string; price: unknown; stock: { branchId: string; quantity: number }[] };

/** Las variantes activas del producto, con su stock por sucursal. Siempre del negocio de la sesión. */
function variantesDe(prisma: PrismaService, businessId: string, productId: string): Promise<Variante[]> {
  return prisma.productVariant.findMany({
    where: { productId, isActive: true, deletedAt: null, product: { businessId, deletedAt: null } },
    select: { id: true, price: true, stock: { select: { branchId: true, quantity: true } } },
  });
}

const mensajeDe = (e: unknown): string => {
  if (e instanceof HttpException) {
    const r = e.getResponse() as { message?: string | string[] } | string;
    const m = typeof r === 'string' ? r : r.message;
    return Array.isArray(m) ? m.join('. ') : m ?? e.message;
  }
  return 'no se pudo aplicar';
};

// ── Un producto: precio, stock o estado ──────────────────────────────────────

async function resolverProducto(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; producto: Candidato } | ArgsInvalidos> {
  if (!tieneValor(args.producto)) return fallaDeDatos(['producto']);
  const r = resolverNombre(String(args.producto), await cargarProductos(prisma, ctx.businessId));
  return r.ok ? { ok: true, producto: r.entidad } : fallaDeDatos([], [invalidoDeResolucion('producto', String(args.producto), r, PRODUCTO)]);
}

export class UpdateProductTool implements OrbiTool {
  name = 'updateProduct';
  description =
    'Cambiar el precio, el stock o el estado (publicado u oculto) de UN producto que ya existe. Mandá el nombre del producto (el que devolvió listProducts) y SOLO lo que cambia. ' +
    'El stock es cuántas unidades hay AHORA (el total), no cuántas sumar. Si el producto tiene variantes (talles, colores), el precio nuevo va a todas y el stock se cambia desde el panel.';
  parameters = {
    type: 'object',
    properties: {
      producto: { type: 'string', description: 'Nombre del producto' },
      precio: { type: 'number', description: 'Precio nuevo en pesos (opcional)' },
      stock: { type: 'number', description: 'Unidades que hay ahora, en total (opcional)' },
      estado: { type: 'string', enum: ['PUBLISHED', 'DRAFT'], description: 'PUBLISHED = visible en la tienda; DRAFT = oculto, pausado (opcional)' },
    },
    required: ['producto'],
  };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['catalog.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly preciosLote: Pick<PreciosLoteService, 'actualizar'>,
    private readonly productos: Pick<ProductsService, 'updateStatus'>,
    private readonly inventario: Pick<InventoryService, 'adjustment'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) throw new AccionInvalida(r.error, r);
    const cambios: string[] = [];
    if (presente(args.precio)) cambios.push(`precio a ${monto(args.precio)}`);
    if (presente(args.stock)) cambios.push(`stock a ${args.stock} unidades`);
    if (presente(args.estado)) cambios.push(ESTADOS[String(args.estado)] ?? String(args.estado));
    return `Cambiar ${entreComillas(r.producto.name)}: ${cambios.join(', ') || 'nada'}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return r;
    if (!presente(args.precio) && !presente(args.stock) && !presente(args.estado)) return fallaDeDatos(['qué cambiar: precio, stock o estado']);
    const invalidos: Invalido[] = [];
    const precio = args.precio;
    if (presente(precio) && (typeof precio !== 'number' || !Number.isFinite(precio) || precio <= 0 || precio > MAX_PRECIO)) {
      invalidos.push({ campo: 'precio', motivo: 'tiene que ser un número mayor a 0' });
    }
    const stock = args.stock;
    if (presente(stock)) {
      if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK) invalidos.push({ campo: 'stock', motivo: 'tiene que ser un número entero, 0 o más' });
      else if (!ctx.permissions.includes('inventory.manage')) invalidos.push({ campo: 'stock', motivo: 'su usuario no puede cambiar el stock (le falta "Gestionar inventario")' });
      else {
        const variantes = await variantesDe(this.prisma, ctx.businessId, r.producto.id);
        if (variantes.length !== 1) invalidos.push({ campo: 'stock', motivo: 'el producto tiene variantes (talles, colores): el stock de cada una se cambia desde el panel' });
        else if (new Set(variantes[0].stock.map((s) => s.branchId)).size > 1) invalidos.push({ campo: 'stock', motivo: 'el producto tiene stock en varias sucursales: se cambia desde Inventario en el panel' });
      }
    }
    if (presente(args.estado) && !ESTADOS[String(args.estado)]) invalidos.push({ campo: 'estado', motivo: 'tiene que ser publicado u oculto' });
    return invalidos.length ? fallaDeDatos([], invalidos) : { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return { success: false, error: r.error, label: 'No encontré el producto' };
    const hecho: string[] = [];
    try {
      const variantes = await variantesDe(this.prisma, ctx.businessId, r.producto.id);
      if (presente(args.precio)) {
        const precio = Number(args.precio);
        const distintas = variantes.filter((v) => Number(v.price) !== precio);
        if (distintas.length) await this.preciosLote.actualizar(ctx.businessId, ctx.userId, { items: distintas.map((v) => ({ variantId: v.id, price: precio })) });
        hecho.push(`precio ${monto(precio)}`);
      }
      if (presente(args.stock) && variantes.length === 1) {
        const actual = variantes[0].stock.reduce((s, x) => s + x.quantity, 0);
        const delta = Number(args.stock) - actual;
        if (delta !== 0) await this.inventario.adjustment(ctx.businessId, ctx.userId, { variantId: variantes[0].id, quantity: delta, reason: MOTIVO_DEL_AJUSTE });
        hecho.push(`stock ${args.stock}`);
      }
      // Después del stock: publicar exige tener stock.
      if (presente(args.estado)) {
        await this.productos.updateStatus(ctx.businessId, r.producto.id, { status: args.estado as 'PUBLISHED' | 'DRAFT' });
        hecho.push(args.estado === 'PUBLISHED' ? 'publicado' : 'oculto');
      }
      return { success: true, label: `"${r.producto.name}" actualizado`, data: { producto: r.producto.name, cambios: hecho } };
    } catch (e) {
      const ya = hecho.length ? ` (ya quedó: ${hecho.join(', ')})` : '';
      return { success: false, error: `${mensajeDe(e)}${ya}`, label: 'No pude cambiar el producto' };
    }
  }
}

// ── Precios por porcentaje ───────────────────────────────────────────────────

async function alcanceDePrecios(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; categoria: Candidato | null } | ArgsInvalidos> {
  if (!tieneValor(args.categoria)) return { ok: true, categoria: null };
  const r = resolverNombre(String(args.categoria), await cargarCategorias(prisma, ctx.businessId));
  return r.ok ? { ok: true, categoria: r.entidad } : fallaDeDatos([], [invalidoDeResolucion('categoría', String(args.categoria), r, CATEGORIA)]);
}

export class AdjustPricesTool implements OrbiTool {
  name = 'adjustPrices';
  description =
    'Subir o bajar por PORCENTAJE los precios de todos los productos de una categoría, o de toda la tienda si no se nombra una categoría. ' +
    'Ej.: "subí 10% las remeras" → porcentaje 10, categoria "Remeras"; "bajá 5% todo" → porcentaje -5. Los precios nuevos se redondean al peso.';
  parameters = {
    type: 'object',
    properties: {
      porcentaje: { type: 'number', description: 'Cuánto cambian, en %: positivo sube, negativo baja' },
      categoria: { type: 'string', description: 'Nombre de la categoría (opcional: sin categoría, toda la tienda)' },
    },
    required: ['porcentaje'],
  };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['catalog.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly preciosLote: Pick<PreciosLoteService, 'actualizar'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  private productos(businessId: string, categoria: Candidato | null) {
    return this.prisma.product.findMany({ where: { businessId, deletedAt: null, ...(categoria ? { categoryId: categoria.id } : {}) }, select: { id: true } });
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const a = await alcanceDePrecios(args, ctx, this.prisma);
    if (!a.ok) throw new AccionInvalida(a.error, a);
    const n = (await this.productos(ctx.businessId, a.categoria)).length;
    const p = Number(args.porcentaje);
    const donde = a.categoria ? `de la categoría ${entreComillas(a.categoria.name)}` : 'de toda la tienda';
    return `${p < 0 ? 'Bajar' : 'Subir'} ${Math.abs(p)}% los precios ${donde} (${n} producto${n === 1 ? '' : 's'}), redondeados al peso`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    if (!presente(args.porcentaje)) return fallaDeDatos(['porcentaje']);
    const p = args.porcentaje;
    if (typeof p !== 'number' || !Number.isFinite(p) || p === 0 || p <= -90 || p > 300) {
      return fallaDeDatos([], [{ campo: 'porcentaje', motivo: 'tiene que ser un número distinto de 0, entre -90 y 300' }]);
    }
    const a = await alcanceDePrecios(args, ctx, this.prisma);
    if (!a.ok) return a;
    if ((await this.productos(ctx.businessId, a.categoria)).length === 0) return fallaDeDatos([], [{ campo: 'categoría', motivo: 'no hay productos para cambiar' }]);
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const a = await alcanceDePrecios(args, ctx, this.prisma);
    if (!a.ok) return { success: false, error: a.error, label: 'No encontré la categoría' };
    const factor = 1 + Number(args.porcentaje) / 100;
    try {
      const variantes = await this.prisma.productVariant.findMany({
        where: { isActive: true, deletedAt: null, product: { businessId: ctx.businessId, deletedAt: null, ...(a.categoria ? { categoryId: a.categoria.id } : {}) } },
        select: { id: true, price: true },
      });
      const items = variantes
        .map((v) => ({ variantId: v.id, price: Math.max(1, Math.round(Number(v.price) * factor)) }))
        .filter((it, i) => it.price !== Number(variantes[i].price));
      if (items.length === 0) return { success: true, label: 'Los precios ya estaban así', data: { cambiados: 0 } };
      const r = await this.preciosLote.actualizar(ctx.businessId, ctx.userId, { items });
      const productos = new Set(r.cambios.map((c) => c.productId)).size;
      return { success: true, label: `Cambié ${productos} producto${productos === 1 ? '' : 's'}`, data: { productos, variantes: r.cambios.length } };
    } catch (e) {
      return { success: false, error: mensajeDe(e), label: 'No pude cambiar los precios' };
    }
  }
}

// ── Pausar o activar un descuento o un cupón ─────────────────────────────────

type Promo = Candidato & { esCupon: boolean; isActive: boolean };

async function resolverPromo(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; promo: Promo } | ArgsInvalidos> {
  if (!tieneValor(args.nombre)) return fallaDeDatos(['nombre']);
  const filas = await prisma.discount.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, select: { id: true, name: true, code: true, isActive: true }, take: 5000 });
  // Un cupón se nombra por su código (lo que escribe el cliente); un descuento automático, por su nombre.
  const candidatos: Promo[] = filas.map((f) => ({ id: f.id, name: f.code ?? f.name, esCupon: f.code !== null, isActive: f.isActive }));
  const r = resolverNombre(String(args.nombre), candidatos);
  return r.ok
    ? { ok: true, promo: r.entidad }
    : fallaDeDatos([], [invalidoDeResolucion('nombre', String(args.nombre), r, { singular: 'descuento o cupón', plural: 'descuentos ni cupones' })]);
}

export class SetDiscountStatusTool implements OrbiTool {
  name = 'setDiscountStatus';
  description = 'Pausar o volver a activar un descuento automático (por su nombre) o un cupón (por su código). Para ver cuáles hay, usá listDiscounts.';
  parameters = {
    type: 'object',
    properties: {
      nombre: { type: 'string', description: 'Nombre del descuento, o código del cupón' },
      activo: { type: 'boolean', description: 'true = activarlo; false = pausarlo' },
    },
    required: ['nombre', 'activo'],
  };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly descuentos: Pick<DiscountsService, 'toggle'>,
    private readonly cupones: Pick<CouponsService, 'toggle'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const r = await resolverPromo(args, ctx, this.prisma);
    if (!r.ok) throw new AccionInvalida(r.error, r);
    return `${args.activo === true ? 'Activar' : 'Pausar'} ${r.promo.esCupon ? 'el cupón' : 'el descuento'} ${entreComillas(r.promo.name)}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    if (typeof args.activo !== 'boolean') return fallaDeDatos(['si lo activás o lo pausás']);
    const r = await resolverPromo(args, ctx, this.prisma);
    return r.ok ? { ok: true } : r;
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const r = await resolverPromo(args, ctx, this.prisma);
    if (!r.ok) return { success: false, error: r.error, label: 'No encontré el descuento' };
    const activo = args.activo === true;
    const que = `${r.promo.esCupon ? 'El cupón' : 'El descuento'} "${r.promo.name}"`;
    if (r.promo.isActive === activo) return { success: true, label: `${que} ya estaba ${activo ? 'activo' : 'pausado'}` };
    try {
      // El interruptor de la pantalla: invierte el estado (por eso se mira antes) y lo deja en la auditoría.
      if (r.promo.esCupon) await this.cupones.toggle(ctx.businessId, r.promo.id, ctx.userId);
      else await this.descuentos.toggle(ctx.businessId, r.promo.id, ctx.userId);
      return { success: true, label: `${que} quedó ${activo ? 'activo' : 'pausado'}` };
    } catch (e) {
      return { success: false, error: mensajeDe(e), label: 'No pude cambiarlo' };
    }
  }
}
