import { OrbiSurface } from '../../dto/orbi-chat.dto';
import type { OrbiTool, ToolExecutionContext, ToolResult } from '../tool.interface';
import type { LlmToolDefinition } from '../../llm/llm-adapter.interface';
import type { DiscountsService } from '../../../discounts/discounts.service';
import type { CouponsService } from '../../../coupons/coupons.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import { UpsertDiscountDto } from '../../../discounts/dto/upsert-discount.dto';
import { UpsertCouponDto } from '../../../coupons/dto/upsert-coupon.dto';
import { AccionInvalida, validarConDto, validarConServicio, type ArgsInvalidos, type Invalido, type ResultadoDeValidacion } from '../acciones/validar-args';
import { dato, entreComillas, monto, presente } from '../acciones/formato';
import { DIAS_DE_LA_SEMANA, FICHAS, descripcionDe, fallaDeDatos, faltantes, invalidoDelDto, parametrosDe, tieneValor, type FichaDeAccion } from '../acciones/requisitos';
import {
  CATEGORIA,
  PRODUCTO,
  cargarCategorias,
  cargarProductos,
  normalizarNombre,
  resolverLista,
  type Candidato,
} from '../acciones/resolver-nombres';
import { resolverPromo } from './gestion.tools';
import { vigenciaDe } from '../../../discounts/discount-status.util';

export class ListDiscountsTool implements OrbiTool {
  name = 'listDiscounts';
  description = 'Listar los descuentos automáticos del negocio (sin código). Úsalo para mostrar qué descuentos existen o dar contexto antes de crear uno nuevo.';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.view'];
  parameters = {
    type: 'object',
    properties: {
      search: { type: 'string', description: 'Texto para buscar por nombre (opcional)' },
    },
  };

  constructor(private readonly discountsService: DiscountsService) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const result = await this.discountsService.findAll(ctx.businessId, {
        search: args.search as string | undefined,
        page: 1,
        limit: 10,
      });

      return {
        success: true,
        label: `Encontré ${result.total} descuento${result.total === 1 ? '' : 's'}`,
        data: {
          discounts: result.data.map(d => ({ id: d.id, name: d.name, type: d.type, value: d.value, estado: d.estado })),
          total: result.total,
        },
      };
    } catch (error) {
      return { success: false, error: `Error al listar descuentos: ${error}`, label: 'Error listando descuentos' };
    }
  }
}

/**
 * "20% off en cada producto" o "$500 off sobre el total de la compra", según
 * el tipo. Va en el botón de confirmación: la persona tiene que poder ver de
 * un vistazo si el modelo entendió bien, y "PERCENT_TICKET / 20" no se lee de
 * un vistazo.
 */
function formatearValor(tipo: unknown, valor: unknown): string {
  const n = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(n)) return 'valor inválido';
  const cuanto = String(tipo).startsWith('PERCENT') ? `${n}% off` : `$${n} off`;
  const donde = String(tipo).endsWith('_TICKET') ? 'sobre el total de la compra' : 'en cada producto';
  return `${cuanto} ${donde}`;
}

const ALCANCE: Record<string, string> = {
  PRODUCT: 'productos elegidos',
  CATEGORY: 'categorías elegidas',
  TICKET: 'toda la compra',
};

const TIPOS_DE_TICKET = ['PERCENT_TICKET', 'AMOUNT_TICKET'];
const TIPOS_DE_PRODUCTO = ['PERCENT_PRODUCT', 'AMOUNT_PRODUCT'];
const A_QUE_APLICA = 'a qué aplica';

/**
 * El alcance sale del tipo y de lo que se eligió, como en el panel (tipo ×
 * alcance, ver couponApi.ts del front): un tipo "sobre el total" es TICKET; uno
 * "por producto" es PRODUCT con productos o CATEGORY con categorías. El motor
 * de descuentos NO aplica un tipo por producto con alcance TICKET ni uno de
 * ticket con productos: esa mezcla quedaba guardada y no descontaba nada.
 *
 * `scope`, si el modelo lo manda, tiene que coincidir.
 */
function alcanceDe(args: Record<string, unknown>): { scope?: string; faltan: string[]; invalidos: Invalido[] } {
  const tipo = String(args.type ?? '');
  const hayProductos = tieneValor(args.productos);
  const hayCategorias = tieneValor(args.categorias);
  const faltan: string[] = [];
  const invalidos: Invalido[] = [];
  let scope: string | undefined;

  if (TIPOS_DE_TICKET.includes(tipo)) {
    scope = 'TICKET';
    if (hayProductos || hayCategorias) {
      invalidos.push({
        campo: A_QUE_APLICA,
        motivo: 'un descuento sobre el total de la compra no lleva productos ni categorías: o es sobre el total, o es de un tipo "en productos o categorías elegidos"',
        opciones: TIPOS_DE_PRODUCTO,
      });
    }
  } else if (TIPOS_DE_PRODUCTO.includes(tipo)) {
    if (hayProductos && hayCategorias) {
      invalidos.push({ campo: A_QUE_APLICA, motivo: 'va productos o categorías, no las dos a la vez' });
    } else if (hayProductos) {
      scope = 'PRODUCT';
    } else if (hayCategorias) {
      scope = 'CATEGORY';
    } else if (args.scope === 'TICKET') {
      invalidos.push({ campo: 'tipo', motivo: 'para toda la compra el tipo es "sobre el total de la compra"', opciones: TIPOS_DE_TICKET });
    } else {
      faltan.push('a qué productos o categorías aplica (o si es sobre el total de la compra)');
    }
  }
  if (scope && presente(args.scope) && args.scope !== scope) {
    invalidos.push({ campo: A_QUE_APLICA, motivo: `scope ${dato(args.scope)} no coincide con lo pedido (${ALCANCE[scope]}): mandalo como ${scope} o no lo mandes` });
  }
  return { scope: scope ?? (presente(args.scope) ? String(args.scope) : undefined), faltan, invalidos };
}

/** Los productos y categorías por nombre (o id), acotados al negocio de la sesión. */
async function resolverElegidos(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService, ficha: FichaDeAccion) {
  const invalidos: Invalido[] = [];
  let productos: Candidato[] = [];
  let categorias: Candidato[] = [];
  if (tieneValor(args.productos)) {
    const r = resolverLista(ficha.campos.productos.etiqueta, args.productos, await cargarProductos(prisma, ctx.businessId), PRODUCTO);
    productos = r.entidades;
    invalidos.push(...r.invalidos);
  }
  if (tieneValor(args.categorias)) {
    const r = resolverLista(ficha.campos.categorias.etiqueta, args.categorias, await cargarCategorias(prisma, ctx.businessId), CATEGORIA);
    categorias = r.entidades;
    invalidos.push(...r.invalidos);
  }
  return { productos, categorias, invalidos };
}

/** "martes", "Miércoles" → 2, 3 (0 = domingo, como el DTO). */
function diasDe(args: Record<string, unknown>): { dias?: number[]; invalidos: Invalido[] } {
  if (!tieneValor(args.activeDays)) return { invalidos: [] };
  const valores = DIAS_DE_LA_SEMANA.map((d) => d.valor);
  const dias: number[] = [];
  const invalidos: Invalido[] = [];
  for (const d of (Array.isArray(args.activeDays) ? args.activeDays : []) as unknown[]) {
    const i = valores.indexOf(normalizarNombre(String(d)));
    if (i >= 0) dias.push(i);
    else invalidos.push({ campo: 'días', motivo: `"${dato(d)}" no es un día de la semana`, opciones: valores });
  }
  return { dias: [...new Set(dias)].sort(), invalidos };
}

const nombresEnLista = (lista: Candidato[]) => {
  const muestra = lista.slice(0, 5).map((c) => entreComillas(c.name)).join(', ');
  return lista.length > 5 ? `${muestra} y ${lista.length - 5} más` : muestra;
};

/** El nombre que se le pone si la persona no dio uno: "15% en Perfumería", "$2000 sobre el total". */
function nombrePorDefecto(tipo: unknown, valor: unknown, productos: Candidato[], categorias: Candidato[]): string {
  const cuanto = String(tipo).startsWith('PERCENT') ? `${dato(valor)}%` : `$${dato(valor)}`;
  const elegidos = [...categorias, ...productos];
  const donde = String(tipo).endsWith('_TICKET') || elegidos.length === 0
    ? 'sobre el total'
    : elegidos.length === 1 ? `en ${elegidos[0].name}` : `en ${elegidos.length} ${categorias.length ? 'categorías' : 'productos'}`;
  return `${cuanto} ${donde}`.slice(0, 120);
}

const DIAS_EN_PALABRAS = DIAS_DE_LA_SEMANA.map((d) => d.dice);

/**
 * Lo que va en la tarjeta además del valor: a qué aplica (con los nombres
 * reales de productos y categorías), la vigencia y las condiciones. Cada
 * valor que se escribe se ve (invariante 4 del catálogo).
 */
function alcanceYCondiciones(args: Record<string, unknown>, scope: string | undefined, productos: Candidato[], categorias: Candidato[], dias?: number[]): string {
  const partes = [`para ${ALCANCE[String(scope)] ?? dato(scope)}`];
  if (productos.length) partes.push(`${productos.length === 1 ? 'el producto' : `${productos.length} productos:`} ${nombresEnLista(productos)}`);
  if (categorias.length) partes.push(`${categorias.length === 1 ? 'la categoría' : `${categorias.length} categorías:`} ${nombresEnLista(categorias)}`);
  const desde = presente(args.startDate) ? `desde ${dato(args.startDate)}` : 'desde ahora';
  const hasta = presente(args.endDate) ? `hasta ${dato(args.endDate)}` : 'sin fecha de fin';
  const condiciones: string[] = [];
  if (presente(args.minAmount)) condiciones.push(`con compra mínima de ${monto(args.minAmount)}`);
  if (presente(args.maxUsesTotal)) condiciones.push(`hasta ${dato(args.maxUsesTotal)} usos en total`);
  if (presente(args.maxUsesPerCustomer)) condiciones.push(`hasta ${dato(args.maxUsesPerCustomer)} por cliente`);
  if (dias?.length) condiciones.push(`solo ${dias.map((d) => DIAS_EN_PALABRAS[d]).join(', ')}`);
  if (presente(args.startTime) || presente(args.endTime)) {
    condiciones.push(`de ${presente(args.startTime) ? dato(args.startTime) : '00:00'} a ${presente(args.endTime) ? dato(args.endTime) : '23:59'}`);
  }
  return [`${partes.join(', ')}; ${desde}, ${hasta}`, ...condiciones].join('; ');
}

type PromoArmada<T> = { dto: T; scope: string; productos: Candidato[]; categorias: Candidato[]; dias?: number[] };

/**
 * Lo que se le manda al service, armado en un solo lugar: validarArgs() lo
 * pasa por el DTO del endpoint y execute() lo escribe, así lo validado es
 * exactamente lo escrito. Un null del modelo en un opcional es "no mandar":
 * no se escribe nada que la tarjeta no muestre. Sin conversiones de tipo: si
 * el modelo manda "20" en vez de 20, el DTO lo rechaza, igual que por HTTP.
 *
 * Faltantes, alcance y nombres se juntan antes de devolver: el modelo recibe
 * TODO lo que hay que preguntar de una vez.
 */
async function armarDescuento(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext,
  prisma: PrismaService,
  ficha: FichaDeAccion,
): Promise<{ ok: true; promo: PromoArmada<UpsertDiscountDto> } | ArgsInvalidos> {
  const alcance = alcanceDe(args);
  const elegidos = await resolverElegidos(args, ctx, prisma, ficha);
  const { dias, invalidos: diasInvalidos } = diasDe(args);
  const faltan = [...faltantes(ficha, args), ...alcance.faltan];
  const invalidos = [...alcance.invalidos, ...elegidos.invalidos, ...diasInvalidos];
  if (faltan.length || invalidos.length || !alcance.scope) return fallaDeDatos(faltan, invalidos);

  const scope = alcance.scope;
  const opcional = <T>(v: unknown) => (presente(v) ? (v as T) : undefined);
  const dto: UpsertDiscountDto = {
    name: tieneValor(args.name) ? (args.name as string) : nombrePorDefecto(args.type, args.value, elegidos.productos, elegidos.categorias),
    type: args.type as string,
    value: args.value as number,
    scope,
    productIds: elegidos.productos.length ? elegidos.productos.map((p) => p.id) : undefined,
    // Orbi elige productos, nunca variantes. El service exige el nivel con
    // scope PRODUCT: sin esto, todo descuento por producto de Orbi fallaba
    // DESPUÉS de que la persona lo confirmara.
    productLevel: scope === 'PRODUCT' ? 'padre' : undefined,
    categoryIds: elegidos.categorias.length ? elegidos.categorias.map((c) => c.id) : undefined,
    startDate: (args.startDate as string | undefined) ?? new Date().toISOString(),
    endDate: opcional<string>(args.endDate),
    minAmount: opcional<number>(args.minAmount),
    maxUsesTotal: opcional<number>(args.maxUsesTotal),
    maxUsesPerCustomer: opcional<number>(args.maxUsesPerCustomer),
    activeDays: dias,
    startTime: opcional<string>(args.startTime),
    endTime: opcional<string>(args.endTime),
  };
  // Lo que no vino no viaja: el DTO del cupón no declara días ni horario.
  for (const k of Object.keys(dto) as (keyof UpsertDiscountDto)[]) if (dto[k] === undefined) delete dto[k];
  return { ok: true, promo: { dto, scope, productos: elegidos.productos, categorias: elegidos.categorias, dias } };
}

// Las propiedades del DTO que en la tool se llaman distinto.
const PARAMETRO_DEL_DTO = { productIds: 'productos', categoryIds: 'categorias' };

/** Validación completa: datos, alcance y nombres; el DTO del endpoint; y las reglas del service. */
async function validarPromo<T extends object>(
  armado: { ok: true; promo: PromoArmada<T> } | ArgsInvalidos,
  Dto: new () => T,
  ficha: FichaDeAccion,
  servicio: (dto: T) => Promise<unknown>,
): Promise<ResultadoDeValidacion> {
  if (!armado.ok) return armado;
  const forma = await validarConDto(Dto, { ...armado.promo.dto } as Record<string, unknown>);
  if (!forma.ok) return invalidoDelDto(ficha, forma, PARAMETRO_DEL_DTO);
  return validarConServicio(() => servicio(armado.promo.dto));
}

/** Para la tarjeta: los nombres reales (si alguno no existe, no hay tarjeta) y el alcance que se va a escribir. */
async function vistaDePromo(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService, ficha: FichaDeAccion) {
  const elegidos = await resolverElegidos(args, ctx, prisma, ficha);
  const { dias, invalidos } = diasDe(args);
  if (elegidos.invalidos.length || invalidos.length) {
    const falla = fallaDeDatos([], [...elegidos.invalidos, ...invalidos]);
    throw new AccionInvalida(falla.error, falla);
  }
  return { productos: elegidos.productos, categorias: elegidos.categorias, dias, scope: alcanceDe(args).scope };
}

const FICHA_DESCUENTO = FICHAS.createDiscount;

export class CreateDiscountTool implements OrbiTool {
  name = 'createDiscount';
  description = descripcionDe(FICHA_DESCUENTO);
  parameters = parametrosDe(FICHA_DESCUENTO);
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly discountsService: DiscountsService,
    private readonly prisma: PrismaService,
  ) {}

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const v = await vistaDePromo(args, ctx, this.prisma, FICHA_DESCUENTO);
    const nombre = tieneValor(args.name) ? args.name : nombrePorDefecto(args.type, args.value, v.productos, v.categorias);
    return `Crear el descuento ${entreComillas(nombre)} de ${formatearValor(args.type, args.value)}, ${alcanceYCondiciones(args, v.scope, v.productos, v.categorias, v.dias)}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const armado = await armarDescuento(args, ctx, this.prisma, FICHA_DESCUENTO);
    return validarPromo(armado, UpsertDiscountDto, FICHA_DESCUENTO, (dto) => this.discountsService.validarAlta(ctx.businessId, dto));
  }

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const armado = await armarDescuento(args, ctx, this.prisma, FICHA_DESCUENTO);
      if (!armado.ok) return { success: false, error: `No pude crear el descuento: ${armado.error}`, label: 'Error creando descuento' };
      const discount = await this.discountsService.create(ctx.businessId, ctx.userId, armado.promo.dto);

      return {
        success: true,
        label: `Descuento "${discount.name}" creado`,
        data: { discountId: discount.id, name: discount.name },
      };
    } catch (error: any) {
      const msg = error?.response?.message ?? error?.message ?? String(error);
      return { success: false, error: `No pude crear el descuento: ${msg}`, label: 'Error creando descuento' };
    }
  }
}

const FICHA_CUPON = FICHAS.createCoupon;

// Mismo criterio que armarDescuento, con el código. Sin nombre, va el código.
async function armarCupon(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext,
  prisma: PrismaService,
): Promise<{ ok: true; promo: PromoArmada<UpsertCouponDto> } | ArgsInvalidos> {
  const armado = await armarDescuento(args, ctx, prisma, FICHA_CUPON);
  if (!armado.ok) return armado;
  const { dto, ...resto } = armado.promo;
  const cupon: UpsertCouponDto = { ...dto, code: args.code as string, name: tieneValor(args.name) ? (args.name as string) : String(args.code) };
  return { ok: true, promo: { dto: cupon, ...resto } };
}

export class CreateCouponTool implements OrbiTool {
  name = 'createCoupon';
  description = descripcionDe(FICHA_CUPON);
  parameters = parametrosDe(FICHA_CUPON);
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly couponsService: CouponsService,
    private readonly prisma: PrismaService,
  ) {}

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const v = await vistaDePromo(args, ctx, this.prisma, FICHA_CUPON);
    const nombre = tieneValor(args.name) && args.name !== args.code ? ` (${entreComillas(args.name)})` : '';
    return `Crear el cupón ${entreComillas(args.code ?? '(sin código)')}${nombre} de ${formatearValor(args.type, args.value)}, ${alcanceYCondiciones(args, v.scope, v.productos, v.categorias)}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const armado = await armarCupon(args, ctx, this.prisma);
    return validarPromo(armado, UpsertCouponDto, FICHA_CUPON, (dto) => this.couponsService.validarAlta(ctx.businessId, dto));
  }

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const armado = await armarCupon(args, ctx, this.prisma);
      if (!armado.ok) return { success: false, error: `No pude crear el cupón: ${armado.error}`, label: 'Error creando cupón' };
      const coupon = await this.couponsService.create(ctx.businessId, ctx.userId, armado.promo.dto);

      return {
        success: true,
        label: `Cupón "${args.code}" creado`,
        data: { couponId: coupon.id, code: coupon.code, name: coupon.name },
      };
    } catch (error: any) {
      const msg = error?.response?.message ?? error?.message ?? String(error);
      return { success: false, error: `No pude crear el cupón: ${msg}`, label: 'Error creando cupón' };
    }
  }
}

// ── Cupones: listar ──────────────────────────────────────────────────────────

export class ListCouponsTool implements OrbiTool {
  name = 'listCoupons';
  description = 'Listar los cupones del negocio (con código), con su valor, a qué aplican, su vigencia y cuántas veces se usaron. Úsalo para mostrar qué cupones hay o antes de cambiar o borrar uno.';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.view'];
  parameters = {
    type: 'object',
    properties: {
      search: { type: 'string', description: 'Texto para buscar por código o nombre (opcional)' },
    },
  };

  constructor(private readonly couponsService: Pick<CouponsService, 'findAll'>) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const r = await this.couponsService.findAll(ctx.businessId, { search: typeof args.search === 'string' ? args.search : undefined, page: 1, limit: 20 } as never);
      return {
        success: true,
        label: `Encontré ${r.total} cupón${r.total === 1 ? '' : 'es'}`,
        data: {
          cupones: r.data.map((c) => ({
            codigo: c.code, nombre: c.name, valor: formatearValor(c.type, c.value), aplica: c.alcanceResumen, estado: c.estado,
            usos: c.maxUsesTotal ? `${c.usesConsumed} de ${c.maxUsesTotal}` : `${c.usesConsumed}`,
            hasta: c.endDate ? new Date(c.endDate).toISOString().slice(0, 10) : null,
          })),
          total: r.total,
        },
      };
    } catch (error) {
      return { success: false, error: `Error al listar cupones: ${error}`, label: 'Error listando cupones' };
    }
  }
}

// ── Descuentos y cupones: cambiar y borrar ───────────────────────────────────

const TIPOS_SIMPLES = [...TIPOS_DE_PRODUCTO, ...TIPOS_DE_TICKET];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const aTicket = (t: string) => t.replace('_PRODUCT', '_TICKET');
const aProducto = (t: string) => t.replace('_TICKET', '_PRODUCT');

type Edicion = { esCupon: boolean; id: string; nombre: string; dto: UpsertDiscountDto | UpsertCouponDto };

/**
 * Lo que queda guardado después del cambio: la promo como está (leída de la base, del negocio de la sesión) con lo que pidió el
 * dueño encima. Se manda entera al mismo update() que usa la pantalla de Descuentos o Cupones; lo que no se tocó viaja igual.
 */
async function armarEdicion(args: Record<string, unknown>, ctx: ToolExecutionContext, prisma: PrismaService): Promise<{ ok: true; edicion: Edicion } | ArgsInvalidos> {
  const r = await resolverPromo(args, ctx, prisma);
  if (!r.ok) return r;
  const d = await prisma.discount.findFirst({
    where: { id: r.promo.id, businessId: ctx.businessId, deletedAt: null },
    include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } } },
  });
  if (!d) return fallaDeDatos([], [{ campo: 'nombre', motivo: 'ese descuento o cupón ya no existe' }]);
  const esCupon = d.code !== null;
  const cambia = ['valor', 'tipo', 'nuevoNombre', 'nuevoCodigo', 'desde', 'hasta', 'sinFechaDeFin', 'compraMinima', 'usosTotales', 'usosPorCliente', 'productos', 'categorias', 'todaLaCompra'].some((k) => presente(args[k]));
  if (!cambia) return fallaDeDatos(['qué cambiar: el valor, las fechas, la compra mínima, los usos, el nombre o a qué aplica']);

  const invalidos: Invalido[] = [];
  let type: string = d.type;
  let scope: string = d.scope;
  let productIds = d.products.map((p) => p.productId);
  let categoryIds = d.categories.map((c) => c.categoryId);
  let productLevel: string | undefined = d.productLevel ?? undefined;

  if (presente(args.tipo)) {
    if (!TIPOS_SIMPLES.includes(String(args.tipo))) invalidos.push({ campo: 'tipo', motivo: 'no es un tipo válido', opciones: TIPOS_SIMPLES });
    else if (d.type === 'BUY_X_PAY_Y') invalidos.push({ campo: 'tipo', motivo: 'un 2x1 no cambia de tipo: creá un descuento nuevo' });
    else type = String(args.tipo);
  }
  const elegidos = await resolverElegidos(args, ctx, prisma, FICHAS.createDiscount);
  invalidos.push(...elegidos.invalidos);
  if (args.todaLaCompra === true) {
    if (elegidos.productos.length || elegidos.categorias.length) invalidos.push({ campo: A_QUE_APLICA, motivo: 'o es sobre toda la compra, o es para productos o categorías: no las dos' });
    scope = 'TICKET';
  } else if (elegidos.productos.length && elegidos.categorias.length) {
    invalidos.push({ campo: A_QUE_APLICA, motivo: 'va productos o categorías, no las dos a la vez' });
  } else if (elegidos.productos.length) {
    scope = 'PRODUCT';
  } else if (elegidos.categorias.length) {
    scope = 'CATEGORY';
  } else if (presente(args.tipo) && TIPOS_DE_TICKET.includes(type)) {
    scope = 'TICKET';
  }
  if (type !== 'BUY_X_PAY_Y') type = scope === 'TICKET' ? aTicket(type) : aProducto(type);
  if (scope === 'TICKET') {
    productIds = [];
    categoryIds = [];
    productLevel = undefined;
  } else if (elegidos.productos.length) {
    productIds = elegidos.productos.map((p) => p.id);
    categoryIds = [];
    productLevel = 'padre';
  } else if (elegidos.categorias.length) {
    categoryIds = elegidos.categorias.map((c) => c.id);
    productIds = [];
    productLevel = undefined;
  }
  if (scope !== 'TICKET' && !productIds.length && !categoryIds.length) invalidos.push({ campo: A_QUE_APLICA, motivo: 'decime a qué productos o categorías aplica, o si es sobre toda la compra' });

  const value = presente(args.valor) ? (args.valor as number) : Number(d.value);
  if (presente(args.valor) && (typeof args.valor !== 'number' || !Number.isFinite(args.valor))) invalidos.push({ campo: 'valor', motivo: 'tiene que ser un número' });
  else if (type.startsWith('PERCENT') && (value <= 0 || value > 99)) invalidos.push({ campo: 'valor', motivo: 'el porcentaje tiene que estar entre 1 y 99' });
  else if (type.startsWith('AMOUNT') && value <= 0) invalidos.push({ campo: 'valor', motivo: 'el monto tiene que ser mayor a 0' });

  for (const k of ['desde', 'hasta'] as const) if (presente(args[k]) && !FECHA.test(String(args[k]))) invalidos.push({ campo: k, motivo: 'la fecha va como AAAA-MM-DD' });
  const startDate = presente(args.desde) ? String(args.desde) : d.startDate.toISOString();
  const endDate = args.sinFechaDeFin === true ? undefined : presente(args.hasta) ? String(args.hasta) : d.endDate?.toISOString();
  if (endDate && !invalidos.some((i) => i.campo === 'desde' || i.campo === 'hasta')) {
    const { startDate: ini, endDate: fin } = vigenciaDe({ startDate, endDate });
    if (fin && fin <= ini) invalidos.push({ campo: 'hasta', motivo: 'la fecha de fin tiene que ser posterior a la de inicio' });
  }
  const entero = (k: string, max: number) => {
    const v = args[k];
    if (!presente(v)) return undefined;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > max) {
      invalidos.push({ campo: k, motivo: 'tiene que ser un número entero, 0 o más (0 = sin tope)' });
      return undefined;
    }
    return v === 0 ? null : v;
  };
  const usosTotales = entero('usosTotales', 10_000_000);
  const usosPorCliente = entero('usosPorCliente', 10_000);
  if (presente(args.compraMinima) && (typeof args.compraMinima !== 'number' || args.compraMinima < 0)) invalidos.push({ campo: 'compra mínima', motivo: 'tiene que ser un monto, 0 = sin mínimo' });
  if (presente(args.nuevoCodigo) && !esCupon) invalidos.push({ campo: 'nuevoCodigo', motivo: 'un descuento automático no tiene código: si querés uno con código, creá un cupón' });
  if (invalidos.length) return fallaDeDatos([], invalidos);

  const minAmount = presente(args.compraMinima) ? (args.compraMinima === 0 ? undefined : (args.compraMinima as number)) : d.minAmount != null ? Number(d.minAmount) : undefined;
  const comun = {
    name: tieneValor(args.nuevoNombre) ? String(args.nuevoNombre).trim() : d.name,
    type, value, scope, productLevel, startDate, endDate, minAmount,
    maxUsesTotal: usosTotales === undefined ? d.maxUsesTotal ?? undefined : usosTotales ?? undefined,
    maxUsesPerCustomer: usosPorCliente === undefined ? d.maxUsesPerCustomer ?? undefined : usosPorCliente ?? undefined,
    isPrivate: d.isPrivate,
    linkActive: d.linkActive,
    productIds: productIds.length ? productIds : undefined,
    categoryIds: categoryIds.length ? categoryIds : undefined,
  };
  const dto: UpsertDiscountDto | UpsertCouponDto = esCupon
    ? { ...comun, code: tieneValor(args.nuevoCodigo) ? String(args.nuevoCodigo).trim() : (d.code as string), ...(d.linkRedirect ? { linkRedirect: d.linkRedirect } : {}) }
    : {
        ...comun,
        ...(d.minQuantity != null ? { minQuantity: d.minQuantity } : {}),
        application: d.application,
        activeDays: d.activeDays,
        ...(d.startTime ? { startTime: d.startTime } : {}),
        ...(d.endTime ? { endTime: d.endTime } : {}),
        priority: d.priority,
      };
  for (const k of Object.keys(dto) as (keyof typeof dto)[]) if (dto[k] === undefined) delete dto[k];
  const forma = await validarConDto((esCupon ? UpsertCouponDto : UpsertDiscountDto) as new () => object, { ...dto } as Record<string, unknown>);
  if (!forma.ok) return forma;
  return { ok: true, edicion: { esCupon, id: d.id, nombre: d.code ?? d.name, dto } };
}

const TIPO_EN_PALABRAS: Record<string, string> = {
  PERCENT_PRODUCT: 'porcentaje en cada producto', AMOUNT_PRODUCT: 'monto fijo en cada producto',
  PERCENT_TICKET: 'porcentaje sobre el total de la compra', AMOUNT_TICKET: 'monto fijo sobre el total de la compra',
};

const PARAMETROS_DE_EDICION = {
  type: 'object',
  properties: {
    nombre: { type: 'string', description: 'Nombre del descuento, o código del cupón (el que devolvió listDiscounts o listCoupons)' },
    valor: { type: 'number', description: 'Valor nuevo: el porcentaje (20 = 20%) o el monto en pesos (opcional)' },
    tipo: { type: 'string', enum: TIPOS_SIMPLES, description: 'Solo si cambia de porcentaje a monto fijo o al revés (opcional)' },
    nuevoNombre: { type: 'string', description: 'Nombre nuevo (opcional)' },
    nuevoCodigo: { type: 'string', description: 'Solo cupones: código nuevo (opcional)' },
    desde: { type: 'string', description: 'Fecha de inicio nueva, AAAA-MM-DD (opcional)' },
    hasta: { type: 'string', description: 'Fecha de fin nueva, AAAA-MM-DD (opcional)' },
    sinFechaDeFin: { type: 'boolean', description: 'true = que no venza (opcional)' },
    compraMinima: { type: 'number', description: 'Compra mínima en pesos; 0 = sin mínimo (opcional)' },
    usosTotales: { type: 'number', description: 'Tope de usos en total; 0 = sin tope (opcional)' },
    usosPorCliente: { type: 'number', description: 'Tope de usos por cliente; 0 = sin tope (opcional)' },
    productos: { type: 'array', items: { type: 'string' }, description: 'Si cambia a qué productos aplica: la lista nueva, por nombre (opcional)' },
    categorias: { type: 'array', items: { type: 'string' }, description: 'Si cambia a qué categorías aplica: la lista nueva, por nombre (opcional)' },
    todaLaCompra: { type: 'boolean', description: 'true = pasa a ser sobre el total de la compra (opcional)' },
  },
  required: ['nombre'],
};

export class UpdatePromoTool implements OrbiTool {
  name = 'updatePromo';
  description =
    'Cambiar un descuento automático (por su nombre) o un cupón (por su código) que ya existe: el valor, las fechas, la compra mínima, los topes de uso, el nombre, el código o a qué aplica. ' +
    'Mandá SOLO lo que cambia. Para pausarlo o activarlo usá setDiscountStatus; para ver cuáles hay, listDiscounts o listCoupons.';
  parameters = PARAMETROS_DE_EDICION;
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly descuentos: Pick<DiscountsService, 'update'>,
    private readonly cupones: Pick<CouponsService, 'update'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const r = await resolverPromo(args, ctx, this.prisma);
    if (!r.ok) throw new AccionInvalida(r.error, r);
    const v = await resolverElegidos(args, ctx, this.prisma, FICHAS.createDiscount);
    if (v.invalidos.length) {
      const falla = fallaDeDatos([], v.invalidos);
      throw new AccionInvalida(falla.error, falla);
    }
    const c: string[] = [];
    const enMonto = String(args.tipo ?? r.promo.type ?? '').startsWith('AMOUNT');
    if (presente(args.valor)) c.push(`valor a ${enMonto ? monto(args.valor) : `${dato(args.valor)}%`}`);
    if (presente(args.tipo)) c.push(`tipo: ${TIPO_EN_PALABRAS[String(args.tipo)] ?? dato(args.tipo)}`);
    if (tieneValor(args.nuevoNombre)) c.push(`nombre a ${entreComillas(args.nuevoNombre)}`);
    if (tieneValor(args.nuevoCodigo)) c.push(`código a ${entreComillas(args.nuevoCodigo)}`);
    if (presente(args.desde)) c.push(`desde ${dato(args.desde)}`);
    if (presente(args.hasta)) c.push(`hasta ${dato(args.hasta)}`);
    if (args.sinFechaDeFin === true) c.push('sin fecha de fin');
    if (presente(args.compraMinima)) c.push(args.compraMinima === 0 ? 'sin compra mínima' : `compra mínima ${monto(args.compraMinima)}`);
    if (presente(args.usosTotales)) c.push(args.usosTotales === 0 ? 'sin tope de usos' : `hasta ${dato(args.usosTotales)} usos en total`);
    if (presente(args.usosPorCliente)) c.push(args.usosPorCliente === 0 ? 'sin tope por cliente' : `hasta ${dato(args.usosPorCliente)} por cliente`);
    if (v.productos.length) c.push(`para ${v.productos.length === 1 ? 'el producto' : `${v.productos.length} productos:`} ${nombresEnLista(v.productos)}`);
    if (v.categorias.length) c.push(`para ${v.categorias.length === 1 ? 'la categoría' : `${v.categorias.length} categorías:`} ${nombresEnLista(v.categorias)}`);
    if (args.todaLaCompra === true) c.push('para toda la compra');
    return `Cambiar ${r.promo.esCupon ? 'el cupón' : 'el descuento'} ${entreComillas(r.promo.name)}: ${c.join(', ') || 'nada'}`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const r = await armarEdicion(args, ctx, this.prisma);
    return r.ok ? { ok: true } : r;
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const r = await armarEdicion(args, ctx, this.prisma);
      if (!r.ok) return { success: false, error: r.error, label: 'No pude cambiarlo' };
      const { edicion: e } = r;
      if (e.esCupon) await this.cupones.update(ctx.businessId, e.id, e.dto as UpsertCouponDto, ctx.userId);
      else await this.descuentos.update(ctx.businessId, e.id, e.dto as UpsertDiscountDto, ctx.userId);
      return { success: true, label: `${e.esCupon ? 'Cupón' : 'Descuento'} "${e.nombre}" actualizado` };
    } catch (error: any) {
      const msg = error?.response?.message ?? error?.message ?? String(error);
      return { success: false, error: `No pude cambiarlo: ${Array.isArray(msg) ? msg.join('. ') : msg}`, label: 'No pude cambiarlo' };
    }
  }
}

export class DeletePromoTool implements OrbiTool {
  name = 'deletePromo';
  description = 'Borrar un descuento automático (por su nombre) o un cupón (por su código). Deja de aplicarse; las ventas donde ya se usó no cambian. Si solo quiere frenarlo un tiempo, mejor pausarlo con setDiscountStatus.';
  parameters = {
    type: 'object',
    properties: { nombre: { type: 'string', description: 'Nombre del descuento, o código del cupón' } },
    required: ['nombre'],
  };
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['discounts.manage'];
  requiresConfirmation = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly descuentos: Pick<DiscountsService, 'remove'>,
    private readonly cupones: Pick<CouponsService, 'remove'>,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const r = await resolverPromo(args, ctx, this.prisma);
    if (!r.ok) throw new AccionInvalida(r.error, r);
    return `Borrar ${r.promo.esCupon ? 'el cupón' : 'el descuento'} ${entreComillas(r.promo.name)}: deja de aplicarse (las ventas donde se usó no cambian)`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const r = await resolverPromo(args, ctx, this.prisma);
    return r.ok ? { ok: true } : r;
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const r = await resolverPromo(args, ctx, this.prisma);
    if (!r.ok) return { success: false, error: r.error, label: 'No lo encontré' };
    try {
      if (r.promo.esCupon) await this.cupones.remove(ctx.businessId, r.promo.id, ctx.userId);
      else await this.descuentos.remove(ctx.businessId, r.promo.id, ctx.userId);
      return { success: true, label: `${r.promo.esCupon ? 'Cupón' : 'Descuento'} "${r.promo.name}" borrado` };
    } catch (error: any) {
      const msg = error?.response?.message ?? error?.message ?? String(error);
      return { success: false, error: `No pude borrarlo: ${msg}`, label: 'No pude borrarlo' };
    }
  }
}
