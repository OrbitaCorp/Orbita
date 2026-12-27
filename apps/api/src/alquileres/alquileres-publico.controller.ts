import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { StorefrontService } from '../storefront/storefront.service';
import { ReservasService } from '../reservas/reservas.service';
import { esToken } from '../reservas/dominio/codigos';
import { AlquileresRegistrosService } from './alquileres-registros.service';

// Lo que el sitio de un alojamiento lee de Alquileres: la guía del huésped.
// Como "mi reserva" (reservas-publico.controller.ts): el secreto es el token
// del enlace personal, nada se busca por código ni por teléfono, y anda aunque
// el negocio esté en pausa (quien ya reservó tiene que poder llegar).
@Controller('storefront/:slug/alquileres')
export class AlquileresPublicoController {
  constructor(
    private readonly storefront: StorefrontService,
    private readonly reservas: ReservasService,
    private readonly registros: AlquileresRegistrosService,
  ) {}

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
