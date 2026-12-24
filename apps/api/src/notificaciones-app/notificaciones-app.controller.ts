import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { NotificacionesEquipoService } from './notificaciones-equipo.service';
import { ProbarDispositivoDto, RegistrarDispositivoDto } from './dto/dispositivo.dto';

// Los teléfonos con la app de Órbita, que es del equipo. Públicos para el guard
// de JWT porque los autentica otra cosa: el refresh token de la sesión del
// superadmin, que el BFF saca de la cookie httpOnly (la app no tiene el JWT;
// ver apps/mobile/README.md). Es la misma credencial que /auth/refresh, sin
// rotarla. Con la sesión de un negocio responden 401: la app no es de los negocios.
@Controller('app/dispositivos')
export class NotificacionesAppController {
  constructor(private readonly servicio: NotificacionesEquipoService) {}

  // La web lo manda cada vez que se abre el superadmin en la app.
  @Post()
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  registrar(@Body() dto: RegistrarDispositivoDto) {
    return this.servicio.registrar(dto.refreshToken, { token: dto.token, plataforma: dto.plataforma, version: dto.version });
  }

  // "Probar en este teléfono" (el menú del superadmin, solo en la app).
  @Post('prueba')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  probar(@Body() dto: ProbarDispositivoDto) {
    return this.servicio.probar(dto.refreshToken, dto.token);
  }
}
