import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { SUBIDA_IMAGEN } from '../common/utils/subida-imagen';
import type { MiembroPos } from './dominio/sucursal';
import { Miembro } from './miembro.decorator';
import { PosService } from './pos.service';
import { PosOperacionesService } from './pos-operaciones.service';
import { PosProductosService } from './pos-productos.service';
import { PosPromosService } from './pos-promos.service';
import { PosMercaderiaService } from './pos-mercaderia.service';
import { PosReportesService } from './pos-reportes.service';
import { PosProveedoresService } from './pos-proveedores.service';
import { PosGastosService } from './pos-gastos.service';
import { PosCuponesService } from './pos-cupones.service';
import { PosDevolucionesService } from './pos-devoluciones.service';
import { PosImportarService } from './pos-importar.service';
import { PosSucursalesService } from './pos-sucursales.service';
import { PosAvisosService } from './pos-avisos.service';
import { PosFotosService } from './pos-fotos.service';
import { ElegirAvisosDto, DevolverCompraDto, DevolverVentaDto, GuardarCuponDto, GuardarSucursalDto, ImportarProductosDto, PaseDto, AbrirBolsaDto, AgregarVariantesDto, AjustarStockDto, CambiarClienteDto, CambiarPreciosDto, CompraDto, DesposteDto, LoteDto, MermaDto, PagarCompraDto, PonerCodigosDto, PuestoDto, ReporteDto, GuardarConfigDto, GuardarGastoDto, GuardarNegocioDto, GuardarProductoDto, GuardarPromoDto, GuardarProveedorDto, SincronizarDto, VerVentasDto } from './dto/pos.dto';

// El punto de venta. Los permisos:
// - pos.sell: vender y manejar la caja (cualquiera del equipo).
// - pos.manage: todo, y la configuración.
// - De a una tarea (dominio/permisos.ts): productos, compras, clientes, devoluciones, descuentos y reportes.
// businessId sale SIEMPRE del token (miembro.decorator.ts), nunca de la URL.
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
    private readonly proveedores: PosProveedoresService,
    private readonly gastos: PosGastosService,
    private readonly cupones: PosCuponesService,
    private readonly devoluciones: PosDevolucionesService,
    private readonly importador: PosImportarService,
    private readonly sucursales: PosSucursalesService,
    private readonly avisos: PosAvisosService,
    private readonly fotos: PosFotosService,
  ) {}

  @Get('arranque')
  @RequirePermission('pos.sell')
  arranque(@Miembro() m: MiembroPos, @Query() q: PuestoDto) {
    return this.pos.arranque(m, q.puesto);
  }

  /** Varias cajas del mismo local salen con la misma IP, y cada venta es un pedido: el tope general no alcanza. */
  @Post('sincronizar')
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @RequirePermission('pos.sell')
  sincronizar(@Miembro() m: MiembroPos, @Body() dto: SincronizarDto) {
    return this.operaciones.sincronizar(m, dto.operaciones);
  }

  // ─── Ventas y caja ────────────────────────────────────────────────────────

  @Get('ventas')
  @RequirePermission('pos.sell')
  ventas(@Miembro() m: MiembroPos, @Query() q: VerVentasDto) {
    return this.pos.ventas(m, q.fecha, q.pagina, q.buscar);
  }

  @Post('ventas/:id/anular')
  @HttpCode(200)
  @RequirePermission('pos.refund', 'pos.manage')
  anular(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: PuestoDto) {
    return this.pos.anular(m, id, dto.puesto);
  }

  /** Una parte de la venta vuelve. Para dejarla entera sin efecto está anular. */
  @Post('ventas/:id/devolver')
  @HttpCode(200)
  @RequirePermission('pos.refund', 'pos.manage')
  devolver(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: DevolverVentaDto) {
    return this.devoluciones.devolver(m, id, dto);
  }

  @Get('cajas')
  @RequirePermission('pos.reports', 'pos.manage')
  cierres(@Miembro() m: MiembroPos) {
    return this.pos.cierres(m.businessId);
  }

  /** Los encargos y presupuestos que ya se cobraron o se cancelaron. Los pendientes viajan en `arranque`. */
  @Get('documentos')
  @RequirePermission('pos.sell')
  documentos(@Miembro() m: MiembroPos) {
    return this.pos.documentosHechos(m.businessId);
  }

  @Get('reportes')
  @RequirePermission('pos.reports', 'pos.manage')
  reporte(@Miembro() m: MiembroPos, @Query() q: ReporteDto) {
    return this.reportes.reporte(m.businessId, q.desde, q.hasta, q.sucursal);
  }

  @Get('reportes/cajas')
  @RequirePermission('pos.reports', 'pos.manage')
  reporteDeCajas(@Miembro() m: MiembroPos, @Query() q: ReporteDto) {
    return this.reportes.cajas(m.businessId, q.desde, q.hasta, q.sucursal);
  }

  @Get('reportes/stock')
  @RequirePermission('pos.reports', 'pos.manage')
  reporteDeStock(@Miembro() m: MiembroPos, @Query() q: ReporteDto) {
    return this.reportes.stock(m.businessId, q.desde, q.hasta, q.sucursal);
  }

  // ─── Fiado ────────────────────────────────────────────────────────────────

  @Get('clientes/:id')
  @RequirePermission('pos.sell')
  cuenta(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.pos.cuenta(m.businessId, id);
  }

  @Put('clientes/:id')
  @RequirePermission('pos.customers', 'pos.manage')
  cambiarCliente(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: CambiarClienteDto) {
    return this.pos.cambiarCliente(m, id, dto);
  }

  // ─── Productos ────────────────────────────────────────────────────────────

  @Post('productos')
  @RequirePermission('pos.products', 'pos.manage')
  crear(@Miembro() m: MiembroPos, @Body() dto: GuardarProductoDto) {
    return this.productos.crear(m, dto);
  }

  /** De a tandas: la planilla la lee el navegador y manda sus filas. */
  @Post('productos/importar')
  @HttpCode(200)
  @RequirePermission('pos.products', 'pos.manage')
  importar(@Miembro() m: MiembroPos, @Body() dto: ImportarProductosDto) {
    return this.importador.importar(m, dto.filas);
  }

  @Get('productos/:id/sucursales')
  @RequirePermission('pos.sell')
  enCadaSucursal(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.sucursales.deUnProducto(m.businessId, id);
  }

  @Put('productos/:id')
  @RequirePermission('pos.products', 'pos.manage')
  cambiar(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: GuardarProductoDto) {
    return this.productos.cambiar(m, id, dto);
  }

  @Post('productos/:id/foto')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @RequirePermission('pos.products', 'pos.manage')
  @UseInterceptors(FileInterceptor('file', SUBIDA_IMAGEN))
  ponerFoto(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Elegí una foto.');
    return this.fotos.poner(m, id, file.buffer);
  }

  @Delete('productos/:id/foto')
  @RequirePermission('pos.products', 'pos.manage')
  quitarFoto(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.fotos.quitar(m, id);
  }

  @Post('productos/:id/stock')
  @HttpCode(200)
  @RequirePermission('pos.products', 'pos.manage')
  stock(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: AjustarStockDto) {
    return this.productos.ajustarStock(m, id, dto);
  }

  @Get('productos/:id/movimientos')
  @RequirePermission('pos.products', 'pos.purchases', 'pos.manage')
  movimientos(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.mercaderia.movimientos(m, id);
  }

  @Delete('productos/:id')
  @RequirePermission('pos.products', 'pos.manage')
  borrar(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.productos.borrar(m, id);
  }

  @Post('productos/:id/variantes')
  @RequirePermission('pos.products', 'pos.manage')
  variantes(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: AgregarVariantesDto) {
    return this.productos.agregarVariantes(m, id, dto.variantes);
  }

  @Post('precios')
  @HttpCode(200)
  @RequirePermission('pos.products', 'pos.manage')
  precios(@Miembro() m: MiembroPos, @Body() dto: CambiarPreciosDto) {
    return this.productos.cambiarPrecios(m, dto.precios);
  }

  /** Para poder etiquetar lo que no trae código de fábrica: una prenda, un pan. */
  @Post('codigos')
  @HttpCode(200)
  @RequirePermission('pos.products', 'pos.manage')
  codigos(@Miembro() m: MiembroPos, @Body() dto: PonerCodigosDto) {
    return this.productos.ponerCodigos(m, dto.ids);
  }

  /** Lo hace quien está vendiendo, en el momento en que se le termina el suelto. */
  @Post('productos/:id/abrir')
  @HttpCode(200)
  @RequirePermission('pos.sell')
  abrirBolsa(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: AbrirBolsaDto) {
    return this.mercaderia.abrirBolsa(m, id, dto);
  }

  // ─── Mercadería ───────────────────────────────────────────────────────────

  @Get('merma')
  @RequirePermission('pos.products', 'pos.manage')
  merma(@Miembro() m: MiembroPos) {
    return this.mercaderia.merma(m);
  }

  @Post('merma')
  @RequirePermission('pos.products', 'pos.manage')
  anotarMerma(@Miembro() m: MiembroPos, @Body() dto: MermaDto) {
    return this.mercaderia.anotarMerma(m, dto);
  }

  @Get('vencimientos')
  @RequirePermission('pos.products', 'pos.manage')
  vencimientos(@Miembro() m: MiembroPos) {
    return this.mercaderia.vencimientos(m);
  }

  @Post('vencimientos')
  @RequirePermission('pos.products', 'pos.manage')
  anotarLote(@Miembro() m: MiembroPos, @Body() dto: LoteDto) {
    return this.mercaderia.anotarLote(m, dto);
  }

  /** Lo que venció y se tira: baja del stock como merma. */
  @Post('vencimientos/:id/tirar')
  @HttpCode(200)
  @RequirePermission('pos.products', 'pos.manage')
  tirarLote(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.mercaderia.sacarLote(m, id, true);
  }

  @Delete('vencimientos/:id')
  @RequirePermission('pos.products', 'pos.manage')
  sacarLote(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.mercaderia.sacarLote(m, id, false);
  }

  @Get('compras')
  @RequirePermission('pos.purchases', 'pos.manage')
  compras(@Miembro() m: MiembroPos) {
    return this.mercaderia.entradas(m.businessId, 'COMPRA');
  }

  @Post('compras')
  @RequirePermission('pos.purchases', 'pos.manage')
  comprar(@Miembro() m: MiembroPos, @Body() dto: CompraDto) {
    return this.mercaderia.comprar(m, dto);
  }

  @Post('compras/:id/pagar')
  @HttpCode(200)
  @RequirePermission('pos.purchases', 'pos.manage')
  pagarCompra(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: PagarCompraDto) {
    return this.mercaderia.pagarCompra(m, id, dto.monto);
  }

  @Post('compras/:id/devolver')
  @HttpCode(200)
  @RequirePermission('pos.purchases', 'pos.manage')
  devolverCompra(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: DevolverCompraDto) {
    return this.mercaderia.devolverCompra(m, id, dto);
  }

  // ─── Proveedores ──────────────────────────────────────────────────────────

  @Get('proveedores')
  @RequirePermission('pos.purchases', 'pos.manage')
  verProveedores(@Miembro() m: MiembroPos) {
    return this.proveedores.lista(m.businessId);
  }

  @Post('proveedores')
  @RequirePermission('pos.purchases', 'pos.manage')
  crearProveedor(@Miembro() m: MiembroPos, @Body() dto: GuardarProveedorDto) {
    return this.proveedores.guardar(m, null, dto);
  }

  @Put('proveedores/:id')
  @RequirePermission('pos.purchases', 'pos.manage')
  cambiarProveedor(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: GuardarProveedorDto) {
    return this.proveedores.guardar(m, id, dto);
  }

  @Get('proveedores/:id/compras')
  @RequirePermission('pos.purchases', 'pos.manage')
  async comprasAlProveedor(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return (await this.mercaderia.entradas(m.businessId, 'COMPRA', id)).entradas;
  }

  /** Un pago a cuenta: va cubriendo las compras más viejas. */
  @Post('proveedores/:id/pagar')
  @HttpCode(200)
  @RequirePermission('pos.purchases', 'pos.manage')
  pagarProveedor(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: PagarCompraDto) {
    return this.proveedores.pagar(m, id, dto.monto);
  }

  @Delete('proveedores/:id')
  @RequirePermission('pos.purchases', 'pos.manage')
  borrarProveedor(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.proveedores.borrar(m, id);
  }

  // ─── Gastos ───────────────────────────────────────────────────────────────

  @Get('gastos')
  @RequirePermission('pos.purchases', 'pos.manage')
  verGastos(@Miembro() m: MiembroPos, @Query() q: ReporteDto) {
    return this.gastos.lista(m.businessId, q.desde, q.hasta);
  }

  @Post('gastos')
  @RequirePermission('pos.purchases', 'pos.manage')
  crearGasto(@Miembro() m: MiembroPos, @Body() dto: GuardarGastoDto) {
    return this.gastos.guardar(m, null, dto);
  }

  @Put('gastos/:id')
  @RequirePermission('pos.purchases', 'pos.manage')
  cambiarGasto(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: GuardarGastoDto) {
    return this.gastos.guardar(m, id, dto);
  }

  @Delete('gastos/:id')
  @RequirePermission('pos.purchases', 'pos.manage')
  borrarGasto(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.gastos.borrar(m, id);
  }

  @Get('despostes')
  @RequirePermission('pos.purchases', 'pos.manage')
  despostes(@Miembro() m: MiembroPos) {
    return this.mercaderia.entradas(m.businessId, 'DESPOSTE');
  }

  @Post('despostes')
  @RequirePermission('pos.purchases', 'pos.manage')
  despostar(@Miembro() m: MiembroPos, @Body() dto: DesposteDto) {
    return this.mercaderia.despostar(m, dto);
  }

  @Delete('entradas/:id')
  @RequirePermission('pos.purchases', 'pos.manage')
  borrarEntrada(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.mercaderia.borrarEntrada(m, id);
  }

  // ─── Promociones ──────────────────────────────────────────────────────────

  @Post('promos')
  @RequirePermission('pos.products', 'pos.manage')
  crearPromo(@Miembro() m: MiembroPos, @Body() dto: GuardarPromoDto) {
    return this.promos.guardar(m, null, dto);
  }

  @Put('promos/:id')
  @RequirePermission('pos.products', 'pos.manage')
  cambiarPromo(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: GuardarPromoDto) {
    return this.promos.guardar(m, id, dto);
  }

  @Delete('promos/:id')
  @RequirePermission('pos.products', 'pos.manage')
  borrarPromo(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.promos.borrar(m, id);
  }

  // ─── Cupones ──────────────────────────────────────────────────────────────

  @Post('cupones')
  @RequirePermission('pos.products', 'pos.manage')
  crearCupon(@Miembro() m: MiembroPos, @Body() dto: GuardarCuponDto) {
    return this.cupones.guardar(m, null, dto);
  }

  @Put('cupones/:id')
  @RequirePermission('pos.products', 'pos.manage')
  cambiarCupon(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: GuardarCuponDto) {
    return this.cupones.guardar(m, id, dto);
  }

  @Delete('cupones/:id')
  @RequirePermission('pos.products', 'pos.manage')
  borrarCupon(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.cupones.borrar(m, id);
  }

  // ─── Sucursales y depósitos ───────────────────────────────────────────────

  @Get('sucursales')
  @RequirePermission('pos.products', 'pos.manage')
  verSucursales(@Miembro() m: MiembroPos) {
    return this.sucursales.lista(m.businessId);
  }

  @Post('sucursales')
  @RequirePermission('pos.manage')
  crearSucursal(@Miembro() m: MiembroPos, @Body() dto: GuardarSucursalDto) {
    return this.sucursales.guardar(m, null, dto);
  }

  @Put('sucursales/:id')
  @RequirePermission('pos.manage')
  cambiarSucursal(@Miembro() m: MiembroPos, @Param('id', ID) id: string, @Body() dto: GuardarSucursalDto) {
    return this.sucursales.guardar(m, id, dto);
  }

  @Delete('sucursales/:id')
  @RequirePermission('pos.manage')
  cerrarSucursal(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.sucursales.cerrar(m, id);
  }

  @Get('sucursales/:id/stock')
  @RequirePermission('pos.products', 'pos.manage')
  stockDeSucursal(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.sucursales.stock(m.businessId, id);
  }

  @Get('pases')
  @RequirePermission('pos.products', 'pos.manage')
  pases(@Miembro() m: MiembroPos) {
    return this.sucursales.pases(m.businessId);
  }

  @Post('pases')
  @RequirePermission('pos.products', 'pos.manage')
  pasar(@Miembro() m: MiembroPos, @Body() dto: PaseDto) {
    return this.sucursales.pasar(m, dto);
  }

  @Post('pases/:id/deshacer')
  @HttpCode(200)
  @RequirePermission('pos.products', 'pos.manage')
  deshacerPase(@Miembro() m: MiembroPos, @Param('id', ID) id: string) {
    return this.sucursales.deshacer(m, id);
  }

  // ─── Configuración ────────────────────────────────────────────────────────

  @Put('negocio')
  @RequirePermission('pos.manage')
  guardarNegocio(@Miembro() m: MiembroPos, @Body() dto: GuardarNegocioDto) {
    return this.pos.guardarNegocio(m, dto);
  }

  /** Los correos que recibe cada persona, para apagarlos desde «Mi cuenta». Los de todos se apagan en la configuración. */
  @Get('mis-avisos')
  @RequirePermission('pos.sell')
  misAvisos(@Miembro() m: MiembroPos) {
    return this.avisos.mios(m);
  }

  @Put('mis-avisos')
  @RequirePermission('pos.sell')
  elegirAvisos(@Miembro() m: MiembroPos, @Body() dto: ElegirAvisosDto) {
    return this.avisos.elegir(m, dto.apagados);
  }

  @Put('config')
  @RequirePermission('pos.manage')
  config(@Miembro() m: MiembroPos, @Body() dto: GuardarConfigDto) {
    return this.pos.guardarConfig(m, dto);
  }
}
