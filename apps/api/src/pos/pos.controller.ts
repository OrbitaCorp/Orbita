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
import { PosMercaderiaService } from './pos-mercaderia.service';
import { PosReportesService } from './pos-reportes.service';
import { AbrirBolsaDto, AgregarVariantesDto, AjustarStockDto, CambiarClienteDto, CambiarPreciosDto, CompraDto, DesposteDto, LoteDto, MermaDto, PagarCompraDto, PonerCodigosDto, PuestoDto, ReporteDto, GuardarConfigDto, GuardarNegocioDto, GuardarProductoDto, GuardarPromoDto, SincronizarDto, VerVentasDto } from './dto/pos.dto';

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
    private readonly mercaderia: PosMercaderiaService,
    private readonly reportes: PosReportesService,
  ) {}

  @Get('arranque')
  @RequirePermission('pos.sell')
  arranque(@CurrentBusiness() ctx: AuthContext, @Query() q: PuestoDto) {
    return this.pos.arranque(assertMemberContext(ctx), q.puesto);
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
    return this.pos.ventas(assertMemberContext(ctx).businessId, q.fecha, q.pagina, q.buscar);
  }

  @Post('ventas/:id/anular')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  anular(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: PuestoDto) {
    return this.pos.anular(assertMemberContext(ctx), id, dto.puesto);
  }

  @Get('cajas')
  @RequirePermission('pos.manage')
  cierres(@CurrentBusiness() ctx: AuthContext) {
    return this.pos.cierres(assertMemberContext(ctx).businessId);
  }

  /** Los encargos y presupuestos que ya se cobraron o se cancelaron. Los pendientes viajan en `arranque`. */
  @Get('documentos')
  @RequirePermission('pos.sell')
  documentos(@CurrentBusiness() ctx: AuthContext) {
    return this.pos.documentosHechos(assertMemberContext(ctx).businessId);
  }

  @Get('reportes')
  @RequirePermission('pos.manage')
  reporte(@CurrentBusiness() ctx: AuthContext, @Query() q: ReporteDto) {
    return this.reportes.reporte(assertMemberContext(ctx).businessId, q.desde, q.hasta);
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

  @Post('productos/:id/variantes')
  @RequirePermission('pos.manage')
  variantes(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: AgregarVariantesDto) {
    return this.productos.agregarVariantes(assertMemberContext(ctx), id, dto.variantes);
  }

  @Post('precios')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  precios(@CurrentBusiness() ctx: AuthContext, @Body() dto: CambiarPreciosDto) {
    return this.productos.cambiarPrecios(assertMemberContext(ctx), dto.precios);
  }

  /** Para poder etiquetar lo que no trae código de fábrica: una prenda, un pan. */
  @Post('codigos')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  codigos(@CurrentBusiness() ctx: AuthContext, @Body() dto: PonerCodigosDto) {
    return this.productos.ponerCodigos(assertMemberContext(ctx), dto.ids);
  }

  /** Lo hace quien está vendiendo, en el momento en que se le termina el suelto. */
  @Post('productos/:id/abrir')
  @HttpCode(200)
  @RequirePermission('pos.sell')
  abrirBolsa(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: AbrirBolsaDto) {
    return this.mercaderia.abrirBolsa(assertMemberContext(ctx), id, dto);
  }

  // ─── Mercadería ───────────────────────────────────────────────────────────

  @Get('merma')
  @RequirePermission('pos.manage')
  merma(@CurrentBusiness() ctx: AuthContext) {
    return this.mercaderia.merma(assertMemberContext(ctx).businessId);
  }

  @Post('merma')
  @RequirePermission('pos.manage')
  anotarMerma(@CurrentBusiness() ctx: AuthContext, @Body() dto: MermaDto) {
    return this.mercaderia.anotarMerma(assertMemberContext(ctx), dto);
  }

  @Get('vencimientos')
  @RequirePermission('pos.manage')
  vencimientos(@CurrentBusiness() ctx: AuthContext) {
    return this.mercaderia.vencimientos(assertMemberContext(ctx).businessId);
  }

  @Post('vencimientos')
  @RequirePermission('pos.manage')
  anotarLote(@CurrentBusiness() ctx: AuthContext, @Body() dto: LoteDto) {
    return this.mercaderia.anotarLote(assertMemberContext(ctx), dto);
  }

  /** Lo que venció y se tira: baja del stock como merma. */
  @Post('vencimientos/:id/tirar')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  tirarLote(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.mercaderia.sacarLote(assertMemberContext(ctx), id, true);
  }

  @Delete('vencimientos/:id')
  @RequirePermission('pos.manage')
  sacarLote(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.mercaderia.sacarLote(assertMemberContext(ctx), id, false);
  }

  @Get('compras')
  @RequirePermission('pos.manage')
  compras(@CurrentBusiness() ctx: AuthContext) {
    return this.mercaderia.entradas(assertMemberContext(ctx).businessId, 'COMPRA');
  }

  @Post('compras')
  @RequirePermission('pos.manage')
  comprar(@CurrentBusiness() ctx: AuthContext, @Body() dto: CompraDto) {
    return this.mercaderia.comprar(assertMemberContext(ctx), dto);
  }

  @Post('compras/:id/pagar')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  pagarCompra(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string, @Body() dto: PagarCompraDto) {
    return this.mercaderia.pagarCompra(assertMemberContext(ctx), id, dto.monto);
  }

  @Get('despostes')
  @RequirePermission('pos.manage')
  despostes(@CurrentBusiness() ctx: AuthContext) {
    return this.mercaderia.entradas(assertMemberContext(ctx).businessId, 'DESPOSTE');
  }

  @Post('despostes')
  @RequirePermission('pos.manage')
  despostar(@CurrentBusiness() ctx: AuthContext, @Body() dto: DesposteDto) {
    return this.mercaderia.despostar(assertMemberContext(ctx), dto);
  }

  @Delete('entradas/:id')
  @RequirePermission('pos.manage')
  borrarEntrada(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.mercaderia.borrarEntrada(assertMemberContext(ctx), id);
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
