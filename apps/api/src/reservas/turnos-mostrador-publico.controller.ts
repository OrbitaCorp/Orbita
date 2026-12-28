import { Body, Controller, Get, Headers, NotFoundException, Param, Post, UnprocessableEntityException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { StorefrontService } from '../storefront/storefront.service';
import { esToken } from './dominio/codigos';
import { CodigoDto, LlegueDto, PagoDto, PedirMembresiaDto, PedirPremioDto, QuienDto, SesionDto } from './dto/mostrador.dto';
import { TurnosMostradorService } from './turnos-mostrador.service';

// <slug>.orbita.site/mostrador: a donde lleva el QR impreso de un negocio de Turnos, y donde se piden las membresías.
// Sin login. Todo por POST salvo leer: la sesión y el código van en el cuerpo, nunca en la dirección.
@Controller('storefront/:slug/mostrador')
@Public()
export class TurnosMostradorPublicoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storefront: StorefrontService,
    private readonly mostrador: TurnosMostradorService,
  ) {}

  private async negocio(slug: string): Promise<string> {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { isActive: true, isPaused: true } });
    if (!b?.isActive) throw new NotFoundException('Negocio no encontrado');
    if (b.isPaused) throw new UnprocessableEntityException('Este negocio está pausado temporalmente.');
    return businessId;
  }

  private token(t: string): string {
    if (!esToken(t)) throw new NotFoundException('Ese pedido no existe.');
    return t;
  }

  @Get()
  async pagina(@Param('slug') slug: string) {
    return this.mostrador.pagina(await this.negocio(slug));
  }

  @Post('entrar')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async entrar(@Param('slug') slug: string, @Body() dto: QuienDto) {
    return this.mostrador.entrar(await this.negocio(slug), dto);
  }

  @Post('mio')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async mio(@Param('slug') slug: string, @Body() dto: SesionDto) {
    return this.mostrador.mio(await this.negocio(slug), dto.sesion);
  }

  @Post('premio')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async premio(@Param('slug') slug: string, @Body() dto: PedirPremioDto) {
    return this.mostrador.pedirPremio(await this.negocio(slug), dto);
  }

  @Post('llegada')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async llegada(@Param('slug') slug: string, @Body() dto: LlegueDto) {
    return this.mostrador.llegue(await this.negocio(slug), dto);
  }

  @Post('membresia')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async membresia(@Param('slug') slug: string, @Body() dto: PedirMembresiaDto) {
    return this.mostrador.pedirMembresia(await this.negocio(slug), dto);
  }

  @Get('pedido/:token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async ver(@Param('slug') slug: string, @Param('token') token: string) {
    return this.mostrador.ver(await this.negocio(slug), this.token(token));
  }

  @Post('pedido/:token/codigo')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async codigo(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: CodigoDto) {
    return this.mostrador.conCodigo(await this.negocio(slug), this.token(token), dto.codigo);
  }

  @Post('pedido/:token/en-el-local')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async enElLocal(@Param('slug') slug: string, @Param('token') token: string) {
    return this.mostrador.enElLocal(await this.negocio(slug), this.token(token));
  }

  @Post('pedido/:token/cancelar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async cancelar(@Param('slug') slug: string, @Param('token') token: string) {
    return this.mostrador.cancelar(await this.negocio(slug), this.token(token));
  }

  /** El link de Mercado Pago para pagar la membresía pedida, si el negocio lo tiene conectado. */
  @Post('pedido/:token/pagar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async pagar(@Param('slug') slug: string, @Param('token') token: string, @Headers('origin') origin?: string) {
    return this.mostrador.pagar(await this.negocio(slug), this.token(token), origin);
  }

  @Post('pedido/:token/pago')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async pago(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: PagoDto) {
    return this.mostrador.confirmarPago(await this.negocio(slug), this.token(token), dto.pago);
  }
}
