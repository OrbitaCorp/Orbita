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
import { AccionInvalida, validarConDto, type ArgsInvalidos, type Invalido, type ResultadoDeValidacion } from '../acciones/validar-args';
import { CreateProductDto } from '../../../products/dto/create-product.dto';
import { entreComillas, limpio, monto, presente } from '../acciones/formato';
import { fallaDeDatos, tieneValor } from '../acciones/requisitos';
import { CATEGORIA, PRODUCTO, cargarCategorias, cargarProductos, invalidoDeResolucion, resolverNombre, type Candidato } from '../acciones/resolver-nombres';

// Editar lo que ya existe: un producto (precio, stock, estado, descripción, una variante puntual), sus fotos, borrarlo; los
// precios de muchos productos a la vez (porcentaje, multiplicar, sumar o fijar, con redondeo); y pausar o activar un descuento o
// un cupón. Nacieron para manejar la tienda por WhatsApp (orbi/whatsapp/orbi-para-el-dueno.service.ts), pero son del panel: Orbi
// las usa en las dos puertas.
//
// Cada una escribe con el MISMO servicio que la pantalla equivalente (precios en lote, ajuste de inventario, publicar, borrar
// producto o foto, el interruptor de descuentos y cupones), así que valen las mismas reglas: no se publica sin stock, el stock no
// queda negativo y todo queda en la auditoría. Y todas se confirman: la tarjeta (o el mensaje con "Confirmar") muestra cada valor.

const MAX_PRECIO = 1_000_000_000; // el de create-product.dto.ts
const MAX_STOCK = 1_000_000; // el de stock-adjustment.dto.ts
/** Entra entera en el mensaje de confirmación de WhatsApp (1024 caracteres). */
const MAX_DESCRIPCION = 800;
const MOTIVO_DEL_AJUSTE = 'Cambio pedido a Orbi';
const REDONDEOS = [1, 10, 50, 100, 500, 1000];

const ESTADOS: Record<string, string> = { PUBLISHED: 'publicado en la tienda', DRAFT: 'oculto (como borrador)' };

type Variante = { id: string; price: unknown; nombre: string; stock: { branchId: string; quantity: number }[] };

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Las variantes activas del producto, con su nombre ("Rojo / M") y su stock por sucursal. Siempre del negocio de la sesión. */
async function variantesDe(prisma: PrismaService, businessId: string, productId: string): Promise<Variante[]> {
  const filas = await prisma.productVariant.findMany({
    where: { productId, isActive: true, deletedAt: null, product: { businessId, deletedAt: null } },
    select: {
      id: true, price: true,
      stock: { select: { branchId: true, quantity: true } },
      optionValues: { select: { optionValue: { select: { value: true, option: { select: { position: true } } } } } },
    },
  });
  return filas.map((v) => ({
    id: v.id,
    price: v.price,
    stock: v.stock,
    nombre: (v.optionValues ?? []).slice().sort((a, b) => a.optionValue.option.position - b.optionValue.option.position).map((x) => x.optionValue.value).join(' / '),
  }));
}

/**
 * Las variantes que nombra el dueño: "Rojo / M" es una, "M" son todas las M. Cada parte tiene que ser un valor de la variante;
 * si separado por barras no coincide nada, se prueba separado por espacios ("rojo m").
 */
function variantesQueCoinciden(variantes: Variante[], buscada: string): Variante[] {
  const valoresDe = (v: Variante) => v.nombre.split(' / ').map(normal);
  const coinciden = (partes: string[]) => variantes.filter((v) => partes.length > 0 && partes.every((p) => valoresDe(v).includes(p)));
  const porBarras = coinciden(normal(buscada).split(/\s*[/,]\s*/).filter(Boolean));
  return porBarras.length > 0 ? porBarras : coinciden(normal(buscada).split(/[\s/,]+/).filter(Boolean));
}

const nombresDe = (vs: Variante[]) => vs.slice(0, 12).map((v) => v.nombre).join(', ') + (vs.length > 12 ? '…' : '');

const mensajeDe = (e: unknown): string => {
  if (e instanceof HttpException) {
    const r = e.getResponse() as { message?: string | string[] } | string;
    const m = typeof r === 'string' ? r : r.message;
    return Array.isArray(m) ? m.join('. ') : m ?? e.message;
  }
  return 'no se pudo aplicar';
};

async function resolverProducto(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; producto: Candidato } | ArgsInvalidos> {
  if (!tieneValor(args.producto)) return fallaDeDatos(['producto']);
  const r = resolverNombre(String(args.producto), await cargarProductos(prisma, ctx.businessId));
  return r.ok ? { ok: true, producto: r.entidad } : fallaDeDatos([], [invalidoDeResolucion('producto', String(args.producto), r, PRODUCTO)]);
}

// ── Lo que se cambia guardando el producto entero (como el formulario) ───────
//
// Nombre, categoría, costo, precio anterior, "por pedido" y los valores de las variantes (sumar un talle, sacar un color) no tienen
// un atajo propio: se guarda el producto ENTERO con el mismo update() del formulario del panel, armado con lo que el producto tiene
// hoy y el cambio encima. Las variantes que ya existen van con su id y sin stock: el service no les toca el stock ni el costo.

type Detalle = Awaited<ReturnType<ProductsService['findOne']>>;
const CAMPOS_DE_ESTRUCTURA = ['nuevoNombre', 'categoria', 'costo', 'precioAnterior', 'porPedido', 'agregarValores', 'quitarValores'];
const MAX_VARIANTES = 200;
const MAX_VALORES = 50;

const lista = (v: unknown): string[] => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean);

async function armarEstructura(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext,
  prisma: PrismaService,
  det: Detalle,
): Promise<{ ok: true; dto: CreateProductDto } | ArgsInvalidos> {
  const invalidos: Invalido[] = [];
  const faltan: string[] = [];
  const opciones = det.options
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((o) => ({ name: o.name, isVisual: o.isVisual, values: o.values.slice().sort((a, b) => a.position - b.position).map((v) => ({ id: v.id, value: v.value })) }));
  const posDeValor = new Map<string, number>();
  opciones.forEach((o, i) => o.values.forEach((v) => posDeValor.set(v.id, i)));
  let variantes = det.variants.map((v) => {
    const valores: string[] = new Array(opciones.length).fill('');
    for (const ov of v.optionValues) {
      const i = posDeValor.get(ov.optionValueId);
      if (i !== undefined) valores[i] = ov.value;
    }
    return {
      id: v.id as string | undefined, sku: v.sku ?? undefined, price: v.price, comparePrice: v.comparePrice ?? undefined,
      optionValues: valores.filter(Boolean), isActive: v.isActive, showStock: v.showStock,
      initialStock: undefined as number | undefined,
    };
  });
  let nombresDeOpciones = opciones.map((o) => ({ name: o.name, isVisual: o.isVisual, values: o.values.map((v) => v.value) }));

  // Categoría y nombre.
  let categoryId = det.categoryId ?? undefined;
  if (tieneValor(args.categoria)) {
    const r = resolverNombre(String(args.categoria), await cargarCategorias(prisma, ctx.businessId));
    if (r.ok) categoryId = r.entidad.id;
    else invalidos.push({ ...invalidoDeResolucion('categoria', String(args.categoria), r, CATEGORIA), motivo: `no hay una categoría "${limpio(args.categoria)}" (si es nueva, creala primero con createCategory)` });
  }
  const name = tieneValor(args.nuevoNombre) ? String(args.nuevoNombre).trim().slice(0, 150) : det.name;
  if ((tieneValor(args.nuevoNombre) || tieneValor(args.categoria)) && !invalidos.length) {
    const repetido = await prisma.product.findFirst({
      where: { businessId: ctx.businessId, deletedAt: null, categoryId: categoryId ?? null, name: { equals: name, mode: 'insensitive' }, id: { not: det.id } },
      select: { id: true },
    });
    if (repetido) invalidos.push({ campo: 'nombre', motivo: 'ya hay otro producto con ese nombre en esa categoría' });
  }

  // Valores de variantes: sumar o sacar.
  const agregar = lista(args.agregarValores);
  const quitar = lista(args.quitarValores);
  const opcionPedida = tieneValor(args.opcionVariante) ? String(args.opcionVariante).trim() : '';
  const stockNuevos = args.stockDeLosNuevos;
  if (presente(stockNuevos) && (typeof stockNuevos !== 'number' || !Number.isInteger(stockNuevos) || stockNuevos < 0 || stockNuevos > MAX_STOCK)) {
    invalidos.push({ campo: 'stockDeLosNuevos', motivo: 'tiene que ser un número entero, 0 o más' });
  }
  const precioNuevo = presente(args.precio) ? Number(args.precio) : undefined;
  const precioDeLosNuevos = precioNuevo ?? det.basePrice;
  const porPedido = typeof args.porPedido === 'boolean' ? args.porPedido : det.byOrder;
  if (agregar.length) {
    const i = nombresDeOpciones.findIndex((o) => normal(o.name) === normal(opcionPedida));
    if (nombresDeOpciones.length === 0) {
      // Un producto sin variantes pasa a tenerlas: la variante única se reemplaza por una por valor.
      if (!opcionPedida) faltan.push('qué variante es (por ejemplo Talle o Color)');
      else if (!presente(stockNuevos) && !porPedido) faltan.push('cuántas unidades hay de cada una (stockDeLosNuevos)');
      else {
        nombresDeOpciones = [{ name: opcionPedida.slice(0, 40), isVisual: /^(color|colores|modelo|diseno|estampa)/.test(normal(opcionPedida)), values: agregar }];
        variantes = agregar.map((valor) => ({ id: undefined, sku: undefined, price: precioDeLosNuevos, comparePrice: det.comparePrice ?? undefined, optionValues: [valor], isActive: true, showStock: true, initialStock: (stockNuevos as number | undefined) ?? 0 }));
      }
    } else if (i < 0) {
      invalidos.push({ campo: 'opcionVariante', motivo: `el producto tiene variantes de ${nombresDeOpciones.map((o) => o.name).join(' y ')}: decime a cuál le sumás valores` });
    } else {
      const op = nombresDeOpciones[i];
      const nuevos = agregar.filter((v) => !op.values.some((x) => normal(x) === normal(v)));
      if (nuevos.length === 0) invalidos.push({ campo: 'agregarValores', motivo: `${op.name} ya tiene esos valores` });
      op.values = [...op.values, ...nuevos];
      const otra = nombresDeOpciones.length === 2 ? nombresDeOpciones[1 - i].values : [null];
      for (const valor of nuevos) {
        for (const o of otra) {
          const combinacion = o === null ? [valor] : i === 0 ? [valor, o] : [o, valor];
          variantes.push({ id: undefined, sku: undefined, price: precioDeLosNuevos, comparePrice: det.comparePrice ?? undefined, optionValues: combinacion, isActive: true, showStock: true, initialStock: (stockNuevos as number | undefined) ?? 0 });
        }
      }
    }
  }
  if (quitar.length) {
    for (const valor of quitar) {
      const i = opcionPedida ? nombresDeOpciones.findIndex((o) => normal(o.name) === normal(opcionPedida)) : nombresDeOpciones.findIndex((o) => o.values.some((x) => normal(x) === normal(valor)));
      const op = nombresDeOpciones[i];
      if (!op || !op.values.some((x) => normal(x) === normal(valor))) {
        invalidos.push({ campo: 'quitarValores', motivo: `no hay una variante "${limpio(valor)}"${nombresDeOpciones.length ? ` (las que hay: ${nombresDeOpciones.map((o) => `${o.name}: ${o.values.join(', ')}`).join(' · ')})` : ''}` });
        continue;
      }
      op.values = op.values.filter((x) => normal(x) !== normal(valor));
      if (op.values.length === 0) invalidos.push({ campo: 'quitarValores', motivo: `${op.name} se quedaría sin valores: para sacarle las variantes al producto, hacelo desde el panel` });
      variantes = variantes.filter((v) => normal(v.optionValues[i] ?? '') !== normal(valor));
    }
  }
  if (nombresDeOpciones.some((o) => o.values.length > MAX_VALORES)) invalidos.push({ campo: 'agregarValores', motivo: `cada variante puede tener hasta ${MAX_VALORES} valores` });
  if (variantes.length > MAX_VARIANTES) invalidos.push({ campo: 'agregarValores', motivo: `el producto quedaría con ${variantes.length} combinaciones: el máximo es ${MAX_VARIANTES}` });

  // Precio (el de las que nombra, o de todas), costo y precio anterior.
  let elegidas = variantes;
  if (presente(args.variante)) {
    const buscadas = normal(String(args.variante)).split(/[\s/,]+/).filter(Boolean);
    elegidas = variantes.filter((v) => buscadas.every((p) => v.optionValues.map(normal).includes(p)));
  }
  if (precioNuevo !== undefined) for (const v of elegidas) v.price = precioNuevo;
  const basePrice = precioNuevo !== undefined && !presente(args.variante) ? precioNuevo : det.basePrice;
  let comparePrice = det.comparePrice ?? undefined;
  if (presente(args.precioAnterior)) {
    const pa = args.precioAnterior;
    if (typeof pa !== 'number' || !Number.isFinite(pa) || pa < 0 || pa > MAX_PRECIO) invalidos.push({ campo: 'precioAnterior', motivo: 'tiene que ser un monto (0 = sacarlo)' });
    else {
      const valor = pa === 0 ? undefined : pa;
      if (!presente(args.variante)) comparePrice = valor;
      for (const v of elegidas) v.comparePrice = valor;
      if (valor !== undefined && elegidas.some((v) => valor <= v.price)) invalidos.push({ campo: 'precioAnterior', motivo: 'tiene que ser mayor al precio actual (si no, no se ve como oferta)' });
    }
  }
  let cost = det.cost ?? undefined;
  if (presente(args.costo)) {
    const c = args.costo;
    if (typeof c !== 'number' || !Number.isFinite(c) || c < 0 || c > MAX_PRECIO) invalidos.push({ campo: 'costo', motivo: 'tiene que ser un monto (0 = sin costo)' });
    else cost = c === 0 ? undefined : c;
  }
  if (faltan.length || invalidos.length) return fallaDeDatos(faltan, invalidos);

  const dto = {
    name,
    ...(presente(args.descripcion) ? { description: String(args.descripcion).trim() } : det.description ? { description: det.description } : {}),
    categoryId,
    basePrice,
    ...(comparePrice !== undefined ? { comparePrice } : {}),
    ...(cost !== undefined ? { cost } : {}),
    status: det.status,
    photoType: det.photoType ?? undefined,
    byOrder: porPedido,
    tagIds: det.tags.map((t) => t.id),
    ...(nombresDeOpciones.length ? { options: nombresDeOpciones.map((o) => ({ name: o.name, values: o.values, ...(o.isVisual ? { isVisual: true } : {}) })) } : {}),
    variants: variantes.map((v) => ({
      ...(v.id ? { id: v.id } : {}), ...(v.sku ? { sku: v.sku } : {}), price: v.price, ...(v.comparePrice !== undefined ? { comparePrice: v.comparePrice } : {}),
      optionValues: v.optionValues, isActive: v.isActive, showStock: v.showStock, ...(v.initialStock !== undefined ? { initialStock: v.initialStock } : {}),
    })),
    specs: det.specs,
    ...(det.videoUrl ? { videoUrl: det.videoUrl } : {}),
  };
  const forma = await validarConDto(CreateProductDto, dto as Record<string, unknown>);
  if (!forma.ok) return forma;
  return { ok: true, dto: forma.valor as CreateProductDto };
}

// ── Un producto: precio, stock, estado, descripción, nombre, categoría, costo, variantes ──

export class UpdateProductTool implements OrbiTool {
  name = 'updateProduct';
  description =
    'Cambiar UN producto que ya existe: precio, stock, estado (publicado u oculto), descripción, nombre, categoría, costo, precio anterior (el tachado de una oferta), si se hace por pedido, ' +
    'o sumarle o sacarle valores a sus variantes (un talle o un color nuevo). Mandá el nombre del producto (el que devolvió listProducts) y SOLO lo que cambia. ' +
    'El stock es cuántas unidades hay AHORA (el total), no cuántas sumar. Si el producto tiene variantes (talles, colores), mandá variante con sus valores ("Rojo / M", o "M" para todas las M): ' +
    'el stock se cambia de a una variante; el precio, de las que nombres (sin variante, de todas). La descripción la escribís vos con lo que pidió el dueño, completa. ' +
    'Para sumar talles o colores: opcionVariante (Talle, Color…), agregarValores y stockDeLosNuevos (las unidades de cada combinación nueva). La categoría tiene que existir (si no, createCategory primero).';
  parameters = {
    type: 'object',
    properties: {
      producto: { type: 'string', description: 'Nombre del producto' },
      variante: { type: 'string', description: 'Solo si tiene variantes: valores de la variante, ej. "Rojo / M" (opcional)' },
      precio: { type: 'number', description: 'Precio nuevo en pesos (opcional)' },
      stock: { type: 'number', description: 'Unidades que hay ahora, en total (opcional)' },
      estado: { type: 'string', enum: ['PUBLISHED', 'DRAFT'], description: 'PUBLISHED = visible en la tienda; DRAFT = oculto, pausado (opcional)' },
      descripcion: { type: 'string', description: `Descripción nueva, completa, hasta ${MAX_DESCRIPCION} caracteres (opcional)` },
      nuevoNombre: { type: 'string', description: 'Nombre nuevo del producto (opcional)' },
      categoria: { type: 'string', description: 'Categoría a la que pasa, una que ya exista (opcional)' },
      costo: { type: 'number', description: 'Lo que le cuesta al dueño, en pesos; 0 = sacarlo (opcional)' },
      precioAnterior: { type: 'number', description: 'El precio "antes" tachado de una oferta, mayor al precio; 0 = sacarlo (opcional)' },
      porPedido: { type: 'boolean', description: 'true = se hace por pedido (sin stock); false = se vende con stock (opcional)' },
      opcionVariante: { type: 'string', description: 'La variante a la que se suman o sacan valores: Talle, Color… (opcional)' },
      agregarValores: { type: 'array', items: { type: 'string' }, description: 'Valores nuevos de esa variante, ej. ["XL"] (opcional)' },
      quitarValores: { type: 'array', items: { type: 'string' }, description: 'Valores que se sacan, ej. ["Rojo"] (opcional)' },
      stockDeLosNuevos: { type: 'number', description: 'Unidades de cada combinación nueva que se agrega (opcional)' },
    },
    required: ['producto'],
  };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['catalog.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly preciosLote: Pick<PreciosLoteService, 'actualizar'>,
    private readonly productos: Pick<ProductsService, 'updateStatus' | 'actualizarDescripcion' | 'findOne' | 'update'>,
    private readonly inventario: Pick<InventoryService, 'adjustment'>,
  ) {}

  private estructural(args: Record<string, unknown>): boolean {
    return CAMPOS_DE_ESTRUCTURA.some((k) => (k === 'agregarValores' || k === 'quitarValores' ? lista(args[k]).length > 0 : presente(args[k])));
  }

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
    if (presente(args.descripcion)) cambios.push(`descripción: "${limpio(args.descripcion)}"`);
    if (tieneValor(args.nuevoNombre)) cambios.push(`nombre a ${entreComillas(args.nuevoNombre)}`);
    if (tieneValor(args.categoria)) cambios.push(`categoría a ${entreComillas(args.categoria)}`);
    if (presente(args.costo)) cambios.push(args.costo === 0 ? 'sin costo' : `costo ${monto(args.costo)}`);
    if (presente(args.precioAnterior)) cambios.push(args.precioAnterior === 0 ? 'sin precio anterior' : `precio anterior (tachado) ${monto(args.precioAnterior)}`);
    if (typeof args.porPedido === 'boolean') cambios.push(args.porPedido ? 'se hace por pedido' : 'se vende con stock (no por pedido)');
    const op = tieneValor(args.opcionVariante) ? ` de ${entreComillas(args.opcionVariante)}` : '';
    if (lista(args.agregarValores).length) {
      cambios.push(`sumar${op}: ${lista(args.agregarValores).map(limpio).join(', ')}${presente(args.stockDeLosNuevos) ? ` (${args.stockDeLosNuevos} unidades de cada una)` : ''}`);
    } else if (presente(args.stockDeLosNuevos)) cambios.push(`${args.stockDeLosNuevos} unidades de cada variante nueva`);
    if (lista(args.quitarValores).length) cambios.push(`sacar${op}: ${lista(args.quitarValores).map(limpio).join(', ')}`);
    else if (!lista(args.agregarValores).length && op) cambios.push(`variante${op}`);
    const variante = presente(args.variante) ? ` (variante ${entreComillas(args.variante)})` : '';
    return `Cambiar ${entreComillas(r.producto.name)}${variante}: ${cambios.join(', ') || 'nada'}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return r;
    if (!presente(args.precio) && !presente(args.stock) && !presente(args.estado) && !presente(args.descripcion) && !this.estructural(args)) {
      return fallaDeDatos(['qué cambiar: precio, stock, estado, descripción, nombre, categoría, costo, precio anterior o variantes']);
    }
    if (this.estructural(args)) {
      if (presente(args.stock) && (lista(args.agregarValores).length || lista(args.quitarValores).length)) {
        return fallaDeDatos([], [{ campo: 'stock', motivo: 'primero sumá o sacá las variantes, y el stock de cada una cambialo en otro paso' }]);
      }
      const e = await armarEstructura(args, ctx, this.prisma, await this.productos.findOne(ctx.businessId, r.producto.id));
      if (!e.ok) return e;
    }
    const invalidos: Invalido[] = [];
    const precio = args.precio;
    if (presente(precio) && (typeof precio !== 'number' || !Number.isFinite(precio) || precio <= 0 || precio > MAX_PRECIO)) {
      invalidos.push({ campo: 'precio', motivo: 'tiene que ser un número mayor a 0' });
    }
    if (presente(args.descripcion)) {
      const d = String(args.descripcion).trim();
      if (d.length < 1 || d.length > MAX_DESCRIPCION) invalidos.push({ campo: 'descripción', motivo: `tiene que tener entre 1 y ${MAX_DESCRIPCION} caracteres` });
    }
    const variantes = await variantesDe(this.prisma, ctx.businessId, r.producto.id);
    const conVariantes = variantes.length > 1 || variantes.some((v) => v.nombre);
    let elegidas = variantes;
    if (presente(args.variante)) {
      if (!conVariantes) invalidos.push({ campo: 'variante', motivo: 'el producto no tiene variantes: no mandes variante' });
      else {
        elegidas = variantesQueCoinciden(variantes, String(args.variante));
        if (elegidas.length === 0) invalidos.push({ campo: 'variante', motivo: `no hay una variante "${limpio(args.variante)}". Las que hay: ${nombresDe(variantes)}` });
      }
    }
    const stock = args.stock;
    if (presente(stock)) {
      if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK) invalidos.push({ campo: 'stock', motivo: 'tiene que ser un número entero, 0 o más' });
      else if (!ctx.permissions.includes('inventory.manage')) invalidos.push({ campo: 'stock', motivo: 'su usuario no puede cambiar el stock (le falta "Gestionar inventario")' });
      else if (elegidas.length > 1) invalidos.push({ campo: 'stock', motivo: `el stock va de a una variante: decime cuál (${nombresDe(elegidas)})` });
      else if (elegidas.length === 1 && new Set(elegidas[0].stock.map((s) => s.branchId)).size > 1) invalidos.push({ campo: 'stock', motivo: 'tiene stock en varias sucursales: se cambia desde Inventario en el panel' });
    }
    if (presente(args.estado) && !ESTADOS[String(args.estado)]) invalidos.push({ campo: 'estado', motivo: 'tiene que ser publicado u oculto' });
    return invalidos.length ? fallaDeDatos([], invalidos) : { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return { success: false, error: r.error, label: 'No encontré el producto' };
    const hecho: string[] = [];
    try {
      const todas = await variantesDe(this.prisma, ctx.businessId, r.producto.id);
      const variantes = presente(args.variante) ? variantesQueCoinciden(todas, String(args.variante)) : todas;
      if (variantes.length === 0) return { success: false, error: 'No encontré esa variante', label: 'No encontré la variante' };
      // Nombre, categoría, costo, oferta, por pedido o variantes: se guarda el producto entero (con el precio y la descripción, si
      // vinieron), con el mismo update() del formulario.
      if (this.estructural(args)) {
        const e = await armarEstructura(args, ctx, this.prisma, await this.productos.findOne(ctx.businessId, r.producto.id));
        if (!e.ok) return { success: false, error: e.error, label: 'No pude cambiar el producto' };
        await this.productos.update(ctx.businessId, ctx.userId, r.producto.id, e.dto);
        hecho.push('datos del producto');
        if (presente(args.precio)) hecho.push(`precio ${monto(Number(args.precio))}`);
        if (presente(args.descripcion)) hecho.push('descripción');
      }
      if (presente(args.precio) && !this.estructural(args)) {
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
      if (presente(args.descripcion) && !this.estructural(args)) {
        await this.productos.actualizarDescripcion(ctx.businessId, r.producto.id, String(args.descripcion).trim(), ctx.userId);
        hecho.push('descripción');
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

// ── Borrar un producto ───────────────────────────────────────────────────────

export class DeleteProductTool implements OrbiTool {
  name = 'deleteProduct';
  description = 'Borrar UN producto de la tienda (deja de verse y de venderse; los pedidos que ya lo tienen no cambian). Mandá su nombre exacto (buscalo antes con listProducts). Uno por vez.';
  parameters = { type: 'object', properties: { producto: { type: 'string', description: 'Nombre del producto a borrar' } }, required: ['producto'] };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['catalog.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly productos: Pick<ProductsService, 'remove'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) throw new AccionInvalida(r.error, r);
    return `Borrar el producto ${entreComillas(r.producto.name)}. Deja de verse en la tienda; los pedidos que ya lo tienen no cambian.`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const r = await resolverProducto(args, ctx, this.prisma);
    return r.ok ? { ok: true } : r;
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return { success: false, error: r.error, label: 'No encontré el producto' };
    try {
      await this.productos.remove(ctx.businessId, r.producto.id, ctx.userId);
      return { success: true, label: `Borré "${r.producto.name}"` };
    } catch (e) {
      return { success: false, error: mensajeDe(e), label: 'No pude borrar el producto' };
    }
  }
}

// ── Sacar una foto de un producto ────────────────────────────────────────────

async function fotosDe(prisma: PrismaService, businessId: string, productId: string) {
  return prisma.productImage.findMany({ where: { productId, product: { businessId, deletedAt: null } }, orderBy: { position: 'asc' }, select: { id: true } });
}

export class DeleteProductPhotoTool implements OrbiTool {
  name = 'deleteProductPhoto';
  description = 'Sacar UNA foto de un producto que ya existe. foto es su número en el orden en que se ven (1 = la primera). Para sumar o cambiar fotos, el dueño las manda por WhatsApp o las sube desde el panel.';
  parameters = {
    type: 'object',
    properties: {
      producto: { type: 'string', description: 'Nombre del producto' },
      foto: { type: 'number', description: 'Número de la foto (1 = la primera)' },
    },
    required: ['producto', 'foto'],
  };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['catalog.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly productos: Pick<ProductsService, 'removeImage'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) throw new AccionInvalida(r.error, r);
    return `Sacar la foto ${args.foto} de ${entreComillas(r.producto.name)}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return r;
    const n = args.foto;
    const fotos = await fotosDe(this.prisma, ctx.businessId, r.producto.id);
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > fotos.length) {
      return fallaDeDatos([], [{ campo: 'foto', motivo: fotos.length === 0 ? 'el producto no tiene fotos' : `tiene que ser un número de 1 a ${fotos.length} (el producto tiene ${fotos.length} foto${fotos.length === 1 ? '' : 's'})` }]);
    }
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const r = await resolverProducto(args, ctx, this.prisma);
    if (!r.ok) return { success: false, error: r.error, label: 'No encontré el producto' };
    const fotos = await fotosDe(this.prisma, ctx.businessId, r.producto.id);
    const foto = fotos[Number(args.foto) - 1];
    if (!foto) return { success: false, error: 'Esa foto ya no está', label: 'No encontré la foto' };
    try {
      await this.productos.removeImage(ctx.businessId, r.producto.id, foto.id);
      return { success: true, label: `Saqué la foto ${args.foto} de "${r.producto.name}"` };
    } catch (e) {
      return { success: false, error: mensajeDe(e), label: 'No pude sacar la foto' };
    }
  }
}

// ── Precios de muchos productos a la vez ─────────────────────────────────────

type Operacion = 'porcentaje' | 'multiplicar' | 'sumar' | 'fijar';

interface Alcance {
  productos: Candidato[];
  categoria: Candidato | null;
}

async function alcanceDePrecios(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; alcance: Alcance } | ArgsInvalidos> {
  const invalidos: Invalido[] = [];
  let categoria: Candidato | null = null;
  if (tieneValor(args.categoria)) {
    const r = resolverNombre(String(args.categoria), await cargarCategorias(prisma, ctx.businessId));
    if (r.ok) categoria = r.entidad; else invalidos.push(invalidoDeResolucion('categoría', String(args.categoria), r, CATEGORIA));
  }
  const productos: Candidato[] = [];
  const nombres = Array.isArray(args.productos) ? args.productos.filter((x) => tieneValor(x)).map(String) : [];
  if (nombres.length > 0) {
    const todos = await cargarProductos(prisma, ctx.businessId);
    for (const n of nombres) {
      const r = resolverNombre(n, todos);
      if (r.ok) { if (!productos.some((p) => p.id === r.entidad.id)) productos.push(r.entidad); } else invalidos.push(invalidoDeResolucion('producto', n, r, PRODUCTO));
    }
  }
  return invalidos.length ? fallaDeDatos([], invalidos) : { ok: true, alcance: { productos, categoria } };
}

/** Productos y categoría juntos suman ("la remera y todo lo de buzos"). Sin ninguno: toda la tienda. */
function filtroDeProductos(businessId: string, a: Alcance) {
  const o: Record<string, unknown>[] = [];
  if (a.productos.length) o.push({ id: { in: a.productos.map((p) => p.id) } });
  if (a.categoria) o.push({ categoryId: a.categoria.id });
  return { businessId, deletedAt: null, ...(o.length ? { OR: o } : {}) };
}

function precioNuevo(precio: number, op: Operacion, valor: number, redondeo: number): number {
  const crudo = op === 'porcentaje' ? precio * (1 + valor / 100) : op === 'multiplicar' ? precio * valor : op === 'sumar' ? precio + valor : valor;
  return Math.max(redondeo, Math.round(crudo / redondeo) * redondeo);
}

export class AdjustPricesTool implements OrbiTool {
  name = 'adjustPrices';
  description =
    'Cambiar el precio de MUCHOS productos a la vez: los de una categoría, una lista de productos, o toda la tienda (sin categoría ni productos). operacion: ' +
    '"porcentaje" (valor 10 = sube 10%, -5 = baja 5%), "multiplicar" (valor 1.5, 2 para duplicar), "sumar" (valor en pesos, negativo resta) o "fijar" (todos quedan en ese precio). ' +
    'redondear_a redondea el resultado (1, 10, 50, 100, 500 o 1000; sin él, al peso). Ej.: "subí 10% las remeras" → porcentaje 10, categoria "Remeras"; ' +
    '"duplicá todo" → multiplicar 2; "aumentá $500 la remera y el buzo" → sumar 500, productos ["Remera","Buzo"]; "poné todas las medias a 3000" → fijar 3000; ' +
    '"redondeá todos los precios a la centena" → multiplicar 1, redondear_a 100. Para un solo producto usá updateProduct.';
  parameters = {
    type: 'object',
    properties: {
      operacion: { type: 'string', enum: ['porcentaje', 'multiplicar', 'sumar', 'fijar'], description: 'Cómo cambian los precios' },
      valor: { type: 'number', description: 'El porcentaje, el factor, los pesos a sumar o el precio fijo' },
      categoria: { type: 'string', description: 'Nombre de la categoría (opcional)' },
      productos: { type: 'array', items: { type: 'string' }, description: 'Nombres de productos (opcional)' },
      redondear_a: { type: 'number', description: 'Redondeo del resultado: 1, 10, 50, 100, 500 o 1000 (opcional)' },
    },
    required: ['operacion', 'valor'],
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

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const a = await alcanceDePrecios(args, ctx, this.prisma);
    if (!a.ok) throw new AccionInvalida(a.error, a);
    const n = (await this.prisma.product.findMany({ where: filtroDeProductos(ctx.businessId, a.alcance), select: { id: true } })).length;
    const v = Number(args.valor);
    const que =
      args.operacion === 'porcentaje' ? `${v < 0 ? 'Bajar' : 'Subir'} ${Math.abs(v)}% el precio`
        : args.operacion === 'multiplicar' ? `Multiplicar por ${v} el precio`
          : args.operacion === 'sumar' ? `${v < 0 ? 'Restar' : 'Sumar'} ${monto(Math.abs(v))} al precio`
            : `Poner en ${monto(v)} el precio`;
    const partes: string[] = [];
    if (a.alcance.productos.length) partes.push(`${a.alcance.productos.length === 1 ? 'el producto' : 'los productos'} ${a.alcance.productos.map((p) => entreComillas(p.name)).join(', ')}`);
    if (a.alcance.categoria) partes.push(`la categoría ${entreComillas(a.alcance.categoria.name)}`);
    const donde = partes.length ? `de ${partes.join(' y de ')}` : 'de toda la tienda';
    const redondeo = presente(args.redondear_a) ? `, redondeado a ${monto(args.redondear_a)}` : ', redondeado al peso';
    return `${que} ${donde} (${n} producto${n === 1 ? '' : 's'})${redondeo}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const op = args.operacion;
    if (!['porcentaje', 'multiplicar', 'sumar', 'fijar'].includes(String(op))) return fallaDeDatos(['operacion: porcentaje, multiplicar, sumar o fijar']);
    if (!presente(args.valor)) return fallaDeDatos(['valor']);
    const v = args.valor;
    const r = args.redondear_a;
    const invalidos: Invalido[] = [];
    if (presente(r) && !REDONDEOS.includes(Number(r))) invalidos.push({ campo: 'redondeo', motivo: `tiene que ser ${REDONDEOS.join(', ')}` });
    if (typeof v !== 'number' || !Number.isFinite(v)) invalidos.push({ campo: 'valor', motivo: 'tiene que ser un número' });
    else if (op === 'porcentaje' && (v === 0 || v <= -90 || v > 300)) invalidos.push({ campo: 'valor', motivo: 'el porcentaje tiene que ser distinto de 0, entre -90 y 300' });
    else if (op === 'multiplicar' && (v <= 0 || v > 10 || (v === 1 && !(Number(r) > 1)))) invalidos.push({ campo: 'valor', motivo: 'el factor tiene que ser mayor a 0 y hasta 10 (1 solo para redondear)' });
    else if (op === 'sumar' && (v === 0 || Math.abs(v) > MAX_PRECIO)) invalidos.push({ campo: 'valor', motivo: 'los pesos a sumar tienen que ser distintos de 0' });
    else if (op === 'fijar' && (v <= 0 || v > MAX_PRECIO)) invalidos.push({ campo: 'valor', motivo: 'el precio tiene que ser mayor a 0' });
    if (invalidos.length) return fallaDeDatos([], invalidos);
    const a = await alcanceDePrecios(args, ctx, this.prisma);
    if (!a.ok) return a;
    const productos = await this.prisma.product.findMany({ where: filtroDeProductos(ctx.businessId, a.alcance), select: { id: true } });
    if (productos.length === 0) return fallaDeDatos([], [{ campo: 'productos', motivo: 'no hay productos para cambiar' }]);
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const a = await alcanceDePrecios(args, ctx, this.prisma);
    if (!a.ok) return { success: false, error: a.error, label: 'No encontré lo que había que cambiar' };
    const op = args.operacion as Operacion;
    const valor = Number(args.valor);
    const redondeo = presente(args.redondear_a) ? Number(args.redondear_a) : 1;
    try {
      const variantes = await this.prisma.productVariant.findMany({
        where: { isActive: true, deletedAt: null, product: filtroDeProductos(ctx.businessId, a.alcance) },
        select: { id: true, price: true },
      });
      const items = variantes
        .map((v) => ({ variantId: v.id, price: precioNuevo(Number(v.price), op, valor, redondeo) }))
        .filter((it, i) => it.price !== Number(variantes[i].price) && it.price <= MAX_PRECIO);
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

type Promo = Candidato & { esCupon: boolean; isActive: boolean; type?: string };

export async function resolverPromo(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; promo: Promo } | ArgsInvalidos> {
  if (!tieneValor(args.nombre)) return fallaDeDatos(['nombre']);
  const filas = await prisma.discount.findMany({ where: { businessId: ctx.businessId, deletedAt: null }, select: { id: true, name: true, code: true, isActive: true, type: true }, take: 5000 });
  // Un cupón se nombra por su código (lo que escribe el cliente); un descuento automático, por su nombre.
  const candidatos: Promo[] = filas.map((f) => ({ id: f.id, name: f.code ?? f.name, esCupon: f.code !== null, isActive: f.isActive, type: f.type }));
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
