import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { AnunciosGoogleAdsService } from './anuncios.service';
import { ConexionGoogleAdsService } from './conexion.service';
import { BorradorDeAnuncioDto, CambiarAnuncioDto, ConectarDto, CrearAnuncioDto, ElegirCuentaDto } from './dto/google-ads.dto';

// `express` es solo dependencia transitiva: mismo motivo que en mercadopago.controller.ts.
interface RedirectableResponse {
  redirect(url: string): void;
}

/** Google Ads desde el panel de Traslados. Todo es del dueño o de un administrador: se gasta plata de verdad. */
@Controller('google-ads')
export class GoogleAdsController {
  private readonly frontendUrl: string;

  constructor(
    private readonly conexion: ConexionGoogleAdsService,
    private readonly anuncios: AnunciosGoogleAdsService,
    config: ConfigService,
  ) {
    this.frontendUrl = config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';
  }

  @Get()
  @Roles('owner', 'admin')
  estado(@CurrentBusiness() ctx: AuthContext) {
    return this.conexion.estado(assertMemberContext(ctx).businessId);
  }

  @Get('conectar')
  @Roles('owner', 'admin')
  conectar(@CurrentBusiness() ctx: AuthContext) {
    const { businessId, memberId } = assertMemberContext(ctx);
    return this.conexion.conectar(businessId, memberId);
  }

  /** La vuelta de Google. No conecta nada: le pasa el código al panel, que termina con la sesión del dueño. */
  @Get('callback')
  @Public()
  async callback(@Query('code') code: string | undefined, @Query('state') state: string | undefined, @Res() res: RedirectableResponse): Promise<void> {
    const subdominio = await this.conexion.panelDelState(state).catch(() => null);
    if (!subdominio) return res.redirect(`${this.frontendUrl}/login`);
    const query = code && state ? new URLSearchParams({ code, state }) : new URLSearchParams({ google: 'cancelado' });
    res.redirect(`${this.frontendUrl}/admin/${subdominio}/ventas/google-ads?${query}`);
  }

  @Post('conectar')
  @Roles('owner', 'admin')
  @HttpCode(200)
  terminar(@CurrentBusiness() ctx: AuthContext, @Body() dto: ConectarDto) {
    const { businessId, memberId } = assertMemberContext(ctx);
    return this.conexion.terminar(businessId, memberId, dto.code, dto.state);
  }

  @Delete()
  @Roles('owner', 'admin')
  desconectar(@CurrentBusiness() ctx: AuthContext) {
    const { businessId, memberId } = assertMemberContext(ctx);
    return this.anuncios.desconectar(businessId, memberId);
  }

  @Get('cuentas')
  @Roles('owner', 'admin')
  cuentas(@CurrentBusiness() ctx: AuthContext) {
    return this.conexion.cuentas(assertMemberContext(ctx).businessId);
  }

  @Put('cuenta')
  @Roles('owner', 'admin')
  elegir(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirCuentaDto) {
    return this.conexion.elegir(assertMemberContext(ctx).businessId, dto.customerId);
  }

  @Get('lugares')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  lugares(@CurrentBusiness() ctx: AuthContext, @Query('q') q?: string) {
    return this.anuncios.lugares(assertMemberContext(ctx).businessId, String(q ?? ''));
  }

  @Get('anuncios')
  @Roles('owner', 'admin')
  listar(@CurrentBusiness() ctx: AuthContext) {
    return this.anuncios.listar(assertMemberContext(ctx).businessId);
  }

  @Post('borrador')
  @Roles('owner', 'admin')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  borrador(@CurrentBusiness() ctx: AuthContext, @Body() dto: BorradorDeAnuncioDto) {
    return this.anuncios.borrador(assertMemberContext(ctx).businessId, dto.productId);
  }

  @Post('anuncios')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  crear(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearAnuncioDto) {
    const { businessId, memberId } = assertMemberContext(ctx);
    return this.anuncios.crear(businessId, memberId, dto);
  }

  @Patch('anuncios/:id')
  @Roles('owner', 'admin')
  cambiar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CambiarAnuncioDto) {
    const { businessId, memberId } = assertMemberContext(ctx);
    return this.anuncios.cambiar(businessId, memberId, id, dto);
  }
}
