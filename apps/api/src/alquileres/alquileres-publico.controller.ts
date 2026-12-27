import { Body, Controller, Get, Header, HttpCode, NotFoundException, Param, Post, UnprocessableEntityException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { StorefrontService } from '../storefront/storefront.service';
import { ReservasService } from '../reservas/reservas.service';
import { esToken } from '../reservas/dominio/codigos';
import { PrismaService } from '../prisma/prisma.service';
import { AlquileresEsperaService } from './alquileres-espera.service';
import { PedirAvisoDto } from './dto/espera.dto';
import { AlquileresRegistrosService } from './alquileres-registros.service';

// Lo que el sitio lee y pide de Alquileres: la guía del huésped y «Avisame si se
// libera» (un lugar ocupado; ver alquileres-espera.service.ts).
// Como "mi reserva" (reservas-publico.controller.ts): el secreto es el token
// del enlace personal, nada se busca por código ni por teléfono, y anda aunque
// el negocio esté en pausa (quien ya reservó tiene que poder llegar).
@Controller('storefront/:slug/alquileres')
export class AlquileresPublicoController {
  constructor(
    private readonly storefront: StorefrontService,
    private readonly reservas: ReservasService,
    private readonly registros: AlquileresRegistrosService,
    private readonly espera: AlquileresEsperaService,
    private readonly prisma: PrismaService,
  ) {}

  /** Si el sitio puede ofrecer «Avisame si se libera». */
  @Get('espera')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async esperaAbierta(@Param('slug') slug: string) {
    return { abierta: await this.espera.abierta(await this.storefront.resolveBusinessId(slug)) };
  }

  /** Pedir que le avisen. Sin sesión: por eso el tope por IP, además de los de adentro. */
  @Post('espera')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async pedirAviso(@Param('slug') slug: string, @Body() dto: PedirAvisoDto) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { isActive: true, isPaused: true } });
    if (!b?.isActive) throw new NotFoundException('Negocio no encontrado');
    if (b.isPaused) throw new UnprocessableEntityException('Este negocio está pausado temporalmente.');
    return this.espera.pedir(businessId, dto);
  }

  /** La guía de la unidad de esa reserva, o `{ guia: null }` si no hay o si la reserva no está confirmada. */
  @Get('guia/:token')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  // Trae la clave del wifi y cómo entrar: que no quede guardada en el navegador ni en un proxy.
  @Header('Cache-Control', 'no-store')
  async guia(@Param('slug') slug: string, @Param('token') token: string) {
    if (!esToken(token)) throw new NotFoundException('Esa reserva no existe.');
    const businessId = await this.storefront.resolveBusinessId(slug);
    const reserva = await this.reservas.porTokenOFalla(businessId, token);
    return { guia: await this.registros.guiaDelHuesped(businessId, reserva) };
  }
}
