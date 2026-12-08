import { Controller, Get, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { WeeklyReportsService } from './weekly-reports.service';

// La página pública del reporte semanal (orbita.site/reporte/<token>). Sin
// sesión a propósito: el dueño lo abre desde WhatsApp en el celular, y el
// token (32 bytes al azar, vence a los 90 días) es la llave. Throttle bajo
// para que no se puedan probar tokens a ciegas.
@Controller('reportes-semanales')
export class WeeklyReportsController {
  constructor(private readonly reportes: WeeklyReportsService) {}

  @Get(':token')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  porToken(@Param('token') token: string) {
    return this.reportes.porToken(token);
  }
}
