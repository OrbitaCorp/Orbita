import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { PosService } from './pos.service';
import { PosOperacionesService } from './pos-operaciones.service';
import { PosProductosService } from './pos-productos.service';
import { PosPromosService } from './pos-promos.service';
import { AjustarStockDto, CambiarClienteDto, GuardarConfigDto, GuardarNegocioDto, GuardarProductoDto, GuardarPromoDto, SincronizarDto, VerVentasDto } from './dto/pos.dto';

// El punto de venta. Dos permisos:
// - pos.sell: vender y manejar la caja (cualquiera del equipo).
// - pos.manage: productos y precios, anular una venta, límites de fiado, cierres anteriores y configuración.
// businessId sale SIEMPRE del token (assertMemberContext), nunca de la URL.
const ID = new ParseUUIDPipe();

@Controller('pos')
export class PosController {
  constructor(
    private readonly pos: PosService,
    private readonly operaciones: PosOperacionesService,
    private readonly productos: PosProductosService,
    private readonly promos: PosPromosService,
  ) {}

  @Get('arranque')
  @RequirePermission('pos.sell')
  arranque(@CurrentBusiness() ctx: AuthContext) {
    return this.pos.arranque(assertMemberContext(ctx));
  }

  /** Varias cajas del mismo local salen con la misma IP, y cada venta es un pedido: el tope general no alcanza. */
  @Post('sincronizar')
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @RequirePermission('pos.sell')
  sincronizar(@CurrentBusiness() ctx: AuthContext, @Body() dto: SincronizarDto) {
    return this.operaciones.sincronizar(assertMemberContext(ctx), dto.operaciones);
  }

  // ─── Ventas y caja ────────────────────────────────────────────────────────

  @Get('ventas')
  @RequirePermission('pos.sell')
  ventas(@CurrentBusiness() ctx: AuthContext, @Query() q: VerVentasDto) {
    return this.pos.ventas(assertMemberContext(ctx).businessId, q.fecha, q.pagina);
  }

  @Post('ventas/:id/anular')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  anular(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.pos.anular(assertMemberContext(ctx), id);
  }

  @Get('cajas')
  @RequirePermission('pos.manage')
  cierres(@CurrentBusiness() ctx: AuthContext) {
    return this.pos.cierres(assertMemberContext(ctx).businessId);
  }

  // ─── Fiado ────────────────────────────────────────────────────────────────

  @Get('clientes/:id')
  @RequirePermission('pos.sell')
  cuenta(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.pos.cuenta(assertMemberContext(ctx).businessId, id);
  }

  @Put('clientes/:id')
  @RequirePermission('pos.manage')
  cambiarCliente(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: CambiarClienteDto) {
    return this.pos.cambiarCliente(assertMemberContext(ctx), id, dto);
  }

  // ─── Productos ────────────────────────────────────────────────────────────

  @Post('productos')
  @RequirePermission('pos.manage')
  crear(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarProductoDto) {
    return this.productos.crear(assertMemberContext(ctx), dto);
  }

  @Put('productos/:id')
  @RequirePermission('pos.manage')
  cambiar(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: GuardarProductoDto) {
    return this.productos.cambiar(assertMemberContext(ctx), id, dto);
  }

  @Post('productos/:id/stock')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  stock(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: AjustarStockDto) {
    return this.productos.ajustarStock(assertMemberContext(ctx), id, dto);
  }

  @Delete('productos/:id')
  @RequirePermission('pos.manage')
  borrar(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.productos.borrar(assertMemberContext(ctx), id);
  }

  // ─── Promociones ──────────────────────────────────────────────────────────

  @Post('promos')
  @RequirePermission('pos.manage')
  crearPromo(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarPromoDto) {
    return this.promos.guardar(assertMemberContext(ctx), null, dto);
  }

  @Put('promos/:id')
  @RequirePermission('pos.manage')
  cambiarPromo(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: GuardarPromoDto) {
    return this.promos.guardar(assertMemberContext(ctx), id, dto);
  }

  @Delete('promos/:id')
  @RequirePermission('pos.manage')
  borrarPromo(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.promos.borrar(assertMemberContext(ctx), id);
  }

  // ─── Configuración ────────────────────────────────────────────────────────

  @Put('negocio')
  @RequirePermission('pos.manage')
  guardarNegocio(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarNegocioDto) {
    return this.pos.guardarNegocio(assertMemberContext(ctx), dto);
  }

  @Put('config')
  @RequirePermission('pos.manage')
  config(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarConfigDto) {
    return this.pos.guardarConfig(assertMemberContext(ctx), dto);
  }
}
