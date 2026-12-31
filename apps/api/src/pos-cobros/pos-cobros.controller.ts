import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { ConectarPaywayDto, CrearCobroDto, CrearSucursalDto, ElegirPosnetDto, ElegirPuntoDto, ElegirSucursalDto, ElegirTerminalDto, LotePaywayDto, PuestoDto, VincularCloverDto } from './dto/pos-cobros.dto';
import { clover } from './clover.api';
import { CloverCuenta } from './clover.cuenta';
import { MercadopagoProcesador } from './mercadopago.procesador';
import { leerAvisoNave } from './nave.api';
import { NaveProcesador } from './nave.procesador';
import { PaywayLotes } from './payway.lotes';
import { PaywayProcesador } from './payway.procesador';
import { PosCobrosService } from './pos-cobros.service';

// Cobrar desde la caja del punto de venta: el QR con importe y los posnet. Cobra cualquiera que vende; configurarlo y devolver plata, quien administra.
// La caja pregunta cada dos segundos si ya se pagó, y varias cajas salen con la misma IP: de ahí el tope más alto.
const ID = new ParseUUIDPipe();
const SEGUIDO = { default: { limit: 600, ttl: 60_000 } };

/** Lo que se usa de la respuesta de express, que no es una dependencia directa. */
interface Respuesta { redirect(url: string): void; setHeader(nombre: string, valor: string): void }
/** Qué negocio está vinculando su Clover en este navegador. Se llama así porque Firebase Hosting borra todas las demás. */
const GALLETA = '__session';
const DONDE = '/api/v1/pos/clover';
const galleta = (todas: string | undefined) => todas?.split(/;\s*/).find((c) => c.startsWith(`${GALLETA}=`))?.slice(GALLETA.length + 1);
function ir(res: Respuesta, url: string, vinculo?: string) {
  if (vinculo !== undefined) res.setHeader('Set-Cookie', `${GALLETA}=${vinculo}; Path=${DONDE}; HttpOnly; SameSite=Lax; Max-Age=${vinculo ? 900 : 0}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.redirect(url);
}

@Controller('pos')
export class PosCobrosController {
  constructor(private readonly cobros: PosCobrosService, private readonly mercadopago: MercadopagoProcesador, private readonly payway: PaywayProcesador, private readonly lotes: PaywayLotes, private readonly nave: NaveProcesador, private readonly clover: CloverCuenta) {}

  @Post('cobros')
  @HttpCode(200)
  @RequirePermission('pos.sell')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  crear(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearCobroDto) {
    return this.cobros.crear(assertMemberContext(ctx), dto);
  }

  @Get('cobros/sueltos')
  @RequirePermission('pos.sell')
  @Throttle(SEGUIDO)
  sueltos(@CurrentBusiness() ctx: AuthContext, @Query() q: PuestoDto) {
    return this.cobros.sueltos(assertMemberContext(ctx).businessId, q.puesto);
  }

  @Get('cobros/:id')
  @RequirePermission('pos.sell')
  @Throttle(SEGUIDO)
  ver(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.cobros.ver(assertMemberContext(ctx).businessId, id);
  }

  @Post('cobros/:id/cancelar')
  @HttpCode(200)
  @RequirePermission('pos.sell')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  cancelar(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.cobros.cancelar(assertMemberContext(ctx).businessId, id);
  }

  @Post('cobros/:id/devolver')
  @HttpCode(200)
  @RequirePermission('pos.refund', 'pos.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  devolver(@CurrentBusiness() ctx: AuthContext, @Param('id', ID) id: string) {
    return this.cobros.devolver(assertMemberContext(ctx), id);
  }

  // ─── Mercado Pago ───

  @Get('mercadopago')
  @RequirePermission('pos.manage')
  estadoMp(@CurrentBusiness() ctx: AuthContext) {
    return this.mercadopago.estado(assertMemberContext(ctx).businessId);
  }

  @Put('mercadopago/sucursal')
  @RequirePermission('pos.manage')
  elegirSucursal(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirSucursalDto) {
    return this.mercadopago.elegirSucursal(assertMemberContext(ctx), dto.id);
  }

  @Post('mercadopago/sucursal')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  crearSucursal(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearSucursalDto) {
    return this.mercadopago.crearSucursal(assertMemberContext(ctx), dto);
  }

  @Get('mercadopago/posnets')
  @RequirePermission('pos.manage')
  posnets(@CurrentBusiness() ctx: AuthContext) {
    return this.mercadopago.posnets(assertMemberContext(ctx).businessId);
  }

  @Put('mercadopago/posnets')
  @RequirePermission('pos.manage')
  elegirPosnet(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirPosnetDto) {
    return this.mercadopago.elegirPosnet(assertMemberContext(ctx), dto.puesto ?? '', dto.posnet);
  }

  // ─── Payway ───

  @Get('payway')
  @RequirePermission('pos.manage')
  estadoPayway(@CurrentBusiness() ctx: AuthContext) {
    return this.payway.estado(assertMemberContext(ctx).businessId);
  }

  @Put('payway')
  @RequirePermission('pos.manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  conectarPayway(@CurrentBusiness() ctx: AuthContext, @Body() dto: ConectarPaywayDto) {
    return this.payway.conectar(assertMemberContext(ctx), dto);
  }

  @Delete('payway')
  @RequirePermission('pos.manage')
  desconectarPayway(@CurrentBusiness() ctx: AuthContext) {
    return this.payway.desconectar(assertMemberContext(ctx));
  }

  @Put('payway/terminal')
  @RequirePermission('pos.manage')
  elegirTerminal(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirTerminalDto) {
    return this.payway.elegirTerminal(assertMemberContext(ctx), dto.puesto ?? '', dto.terminal);
  }

  /** Cómo está el cierre de lote del posnet de esta caja. Lo ve y lo pide quien cierra la caja. */
  @Get('payway/lote')
  @RequirePermission('pos.sell')
  @Throttle(SEGUIDO)
  lote(@CurrentBusiness() ctx: AuthContext, @Query() q: PuestoDto) {
    return this.lotes.estado(assertMemberContext(ctx).businessId, q.puesto);
  }

  @Post('payway/lote')
  @HttpCode(200)
  @RequirePermission('pos.sell')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  cerrarLote(@CurrentBusiness() ctx: AuthContext, @Body() dto: LotePaywayDto) {
    return this.lotes.cerrar(assertMemberContext(ctx).businessId, dto.puesto, dto.aMano);
  }

  // ─── Nave ───

  @Get('nave')
  @RequirePermission('pos.manage')
  estadoNave(@CurrentBusiness() ctx: AuthContext) {
    return this.nave.estado(assertMemberContext(ctx).businessId);
  }

  @Put('nave/punto')
  @RequirePermission('pos.manage')
  elegirPunto(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirPuntoDto) {
    return this.nave.elegirPunto(assertMemberContext(ctx), dto.puesto ?? '', dto.punto);
  }

  // ─── Clover ───

  @Get('clover')
  @RequirePermission('pos.manage')
  estadoClover(@CurrentBusiness() ctx: AuthContext) {
    return this.clover.estado(assertMemberContext(ctx).businessId);
  }

  @Get('clover/conectar')
  @RequirePermission('pos.manage')
  empezarClover(@CurrentBusiness() ctx: AuthContext) {
    return this.clover.empezar(assertMemberContext(ctx));
  }

  @Post('clover')
  @HttpCode(200)
  @RequirePermission('pos.manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  terminarClover(@CurrentBusiness() ctx: AuthContext, @Body() dto: VincularCloverDto) {
    return this.clover.terminar(assertMemberContext(ctx), dto);
  }

  @Delete('clover')
  @RequirePermission('pos.manage')
  desconectarClover(@CurrentBusiness() ctx: AuthContext) {
    return this.clover.desconectar(assertMemberContext(ctx));
  }

  @Get('clover/posnets')
  @RequirePermission('pos.manage')
  aparatosClover(@CurrentBusiness() ctx: AuthContext) {
    return this.clover.aparatos(assertMemberContext(ctx).businessId);
  }

  @Put('clover/posnets')
  @RequirePermission('pos.manage')
  elegirAparato(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirPosnetDto) {
    return this.clover.elegir(assertMemberContext(ctx), dto.puesto ?? '', dto.posnet);
  }

  // Las tres que abre el navegador, sin sesión. La dirección de la primera es la Site URL cargada en Clover (CLOVER_VUELTA).

  @Get('clover/vuelta')
  @Public()
  async vueltaClover(@Query('merchant_id') comercio: unknown, @Query('code') code: unknown, @Headers('cookie') galletas: string | undefined, @Res() res: Respuesta) {
    const texto = (x: unknown) => (typeof x === 'string' ? x : undefined);
    ir(res, await this.clover.volver(galleta(galletas), texto(comercio), texto(code)), '');
  }

  @Get('clover/vuelta/ir/:vinculo')
  @Public()
  async irAClover(@Param('vinculo') vinculo: string, @Res() res: Respuesta) {
    if (this.clover.vale(vinculo)) ir(res, clover.entrar(), vinculo);
    else ir(res, await this.clover.volver(undefined, undefined, undefined));
  }

  /** Clover manda acá cuando recién instala la app: hay que pedirle el permiso de nuevo (Alternate Launch Path: /api/v1/pos/clover/vuelta/abrir, entero). */
  @Get('clover/vuelta/abrir')
  @Public()
  async abrirClover(@Headers('cookie') galletas: string | undefined, @Res() res: Respuesta) {
    if (this.clover.vale(galleta(galletas))) ir(res, clover.entrar());
    else ir(res, await this.clover.volver(undefined, undefined, undefined));
  }

  /** Lo llama Nave, con una sola dirección para todos los negocios. Contesta igual exista o no el cobro. */
  @Post('cobros/avisos/nave')
  @HttpCode(200)
  @Public()
  @Throttle(SEGUIDO)
  async avisoNave(@Body() cuerpo: Record<string, unknown>) {
    const aviso = leerAvisoNave(cuerpo);
    if (aviso) await this.cobros.avisado('NAVE', aviso);
    return { ok: true };
  }
}
