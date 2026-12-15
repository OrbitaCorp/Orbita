import { OrbiSurface } from '../../dto/orbi-chat.dto';
import type { OrbiTool, ToolExecutionContext, ToolResult } from '../tool.interface';
import type { LlmToolDefinition } from '../../llm/llm-adapter.interface';
import type { PrismaService } from '../../../prisma/prisma.service';
import { fechaArgentina, inicioDeDiaArgentina } from '../../../common/utils/hora-argentina';
import { PERIODOS, rangoDelPeriodo, sumarDias, type Periodo } from './periodo.tools';

// Qué productos mira la gente (pedido de Mateo, 2026-12-14: "¿qué producto
// miran más?" no tenía respuesta). Las visitas de getResumenDelPeriodo son de
// la tienda entera (StoreVisit, solo la página de entrada); las de cada ficha
// están en ProductViewDaily, que hasta acá solo leía el reporte semanal. Mismo
// criterio que ese reporte (WeeklyReportsService.calcular): una vista es una
// persona que abrió la ficha (una por sesión), "vendido" es todo pedido no
// cancelado, y "lo miran y no lo compran" pide unas cuantas aperturas.

/** Desde este día (migración del reporte semanal) se cuentan las vistas de cada producto. */
export const VISTAS_DESDE = '2026-12-08';
const MIN_VISTAS_SIN_VENTA = 3;
const TOP = 10;

export class GetVistasDeProductosTool implements OrbiTool {
  name = 'getVistasDeProductos';
  description =
    'Qué productos mira más la gente en la tienda en un período (cuántas personas abrieron la ficha de cada uno) y cuántas unidades vendió cada uno; ' +
    'también los que miran mucho pero nadie compra y los que miran pero están sin stock. ' +
    'Usalo para "qué producto miran más", "qué les interesa", "qué miran y no compran".';
  surfaces = [OrbiSurface.PANEL];
  // El mismo permiso que getProductReport: es un reporte de productos.
  requiredPermissions = ['reports.view'];
  parameters = {
    type: 'object',
    properties: {
      periodo: { type: 'string', enum: [...PERIODOS], description: 'El período. "rango" pide además desde y hasta.' },
      desde: { type: 'string', description: 'Solo con periodo "rango": primer día, AAAA-MM-DD' },
      hasta: { type: 'string', description: 'Solo con periodo "rango": último día (inclusive), AAAA-MM-DD' },
    },
    required: ['periodo'],
  };

  /** `ahora` se inyecta para las evals y los tests. */
  constructor(
    private readonly prisma: PrismaService,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const label = 'Productos más vistos';
    const periodo = args.periodo;
    if (typeof periodo !== 'string' || !(PERIODOS as readonly string[]).includes(periodo)) {
      return { success: false, error: `Período inválido. Opciones: ${PERIODOS.join(', ')}.`, label };
    }

    try {
      const hoy = fechaArgentina(this.ahora());
      const rango = rangoDelPeriodo(periodo as Periodo, hoy, args.desde, args.hasta);
      if ('error' in rango) return { success: false, error: rango.error, label };
      if (rango.hasta < VISTAS_DESDE) {
        return {
          success: false,
          error: `Las vistas de cada producto se cuentan desde el ${VISTAS_DESDE}: de antes no hay datos.`,
          label,
        };
      }
      const businessId = ctx.businessId;

      const [vistas, items] = await Promise.all([
        this.prisma.productViewDaily.groupBy({
          by: ['productId'],
          where: {
            businessId,
            day: { gte: new Date(`${rango.desde}T00:00:00Z`), lte: new Date(`${rango.hasta}T00:00:00Z`) },
          },
          _sum: { views: true },
        }),
        this.prisma.orderItem.findMany({
          where: {
            isConcept: false,
            order: {
              businessId,
              deletedAt: null,
              status: { not: 'CANCELLED' },
              createdAt: { gte: inicioDeDiaArgentina(rango.desde), lt: inicioDeDiaArgentina(sumarDias(rango.hasta, 1)) },
            },
          },
          select: { quantity: true, variant: { select: { productId: true } } },
        }),
      ]);

      const vendidos = new Map<string, number>();
      for (const it of items) {
        vendidos.set(it.variant.productId, (vendidos.get(it.variant.productId) ?? 0) + it.quantity);
      }
      const porVistas = vistas
        .map((v) => [v.productId, v._sum.views ?? 0] as const)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1]);
      const totalVistas = porVistas.reduce((s, [, n]) => s + n, 0);

      const productos = porVistas.length
        ? await this.prisma.product.findMany({
            where: { id: { in: porVistas.map(([id]) => id) }, businessId },
            select: {
              id: true,
              name: true,
              status: true,
              byOrder: true,
              deletedAt: true,
              variants: { where: { deletedAt: null }, select: { showStock: true, stock: { select: { quantity: true } } } },
            },
          })
        : [];
      const porId = new Map(productos.map((p) => [p.id, p]));
      const vivo = (id: string) => {
        const p = porId.get(id);
        return !!p && !p.deletedAt && p.status !== 'DRAFT';
      };
      const sinStock = (id: string): boolean => {
        const p = porId.get(id);
        if (!p || p.byOrder) return false;
        if (p.status === 'OUT_OF_STOCK') return true;
        const conStock = p.variants.filter((v) => v.showStock);
        if (conStock.length === 0) return false;
        return conStock.every((v) => v.stock.reduce((s, st) => s + st.quantity, 0) <= 0);
      };
      const nombre = (id: string) => porId.get(id)!.name;
      const enLaTienda = porVistas.filter(([id]) => vivo(id));

      return {
        success: true,
        label,
        data: {
          periodo: { desde: rango.desde, hasta: rango.hasta },
          ...(rango.desde < VISTAS_DESDE
            ? { notaDelPeriodo: `Las vistas de cada producto se cuentan desde el ${VISTAS_DESDE}: los días anteriores no suman.` }
            : {}),
          queEsUnaVista: 'Una persona que abrió la ficha del producto (una vez por visita, no cuenta recargas).',
          totalDeVistas: totalVistas,
          productosVistos: enLaTienda.length,
          masVistos: enLaTienda.slice(0, TOP).map(([id, n]) => ({
            nombre: nombre(id),
            vistas: n,
            unidadesVendidas: vendidos.get(id) ?? 0,
            ...(sinStock(id) ? { sinStock: true } : {}),
          })),
          // Sin stock no vendió porque no había: va en su propia lista.
          miranPeroNoCompran: enLaTienda
            .filter(([id, n]) => n >= MIN_VISTAS_SIN_VENTA && !vendidos.has(id) && !sinStock(id))
            .slice(0, 5)
            .map(([id, n]) => ({ nombre: nombre(id), vistas: n })),
          sinStockYLosMiran: enLaTienda
            .filter(([id]) => sinStock(id))
            .slice(0, 5)
            .map(([id, n]) => ({ nombre: nombre(id), vistas: n })),
        },
      };
    } catch {
      return { success: false, error: 'No pude calcular las vistas de los productos de ese período.', label };
    }
  }
}
