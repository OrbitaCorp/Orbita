import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { NotificacionesAppService } from './notificaciones-app.service';
import { ProbarDispositivoDto, RegistrarDispositivoDto } from './dto/dispositivo.dto';

// Los teléfonos con la app de Órbita. Públicos para el guard de JWT porque los
// autentica otra cosa: el refresh token de la sesión del panel, que el BFF saca
// de la cookie httpOnly (la app no tiene el JWT; ver apps/mobile/README.md).
// Es la misma credencial que /auth/refresh, sin rotarla.
@Controller('app/dispositivos')
export class NotificacionesAppController {
  constructor(private readonly servicio: NotificacionesAppService) {}

  // La web lo manda cada vez que se abre el panel en la app.
  @Post()
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  registrar(@Body() dto: RegistrarDispositivoDto) {
    return this.servicio.registrar(dto.refreshToken, { token: dto.token, plataforma: dto.plataforma, version: dto.version });
  }

  // "Probar en este teléfono" (Configuración → Notificaciones, solo en la app).
  @Post('prueba')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  probar(@Body() dto: ProbarDispositivoDto) {
    return this.servicio.probar(dto.refreshToken, dto.token);
  }
}
