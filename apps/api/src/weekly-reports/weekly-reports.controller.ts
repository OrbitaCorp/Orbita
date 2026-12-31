import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { analizarPagina, negocioDelAnalisis, type AnalisisDeLaPagina } from './analisis-de-la-pagina';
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

// orbita.site/analisis/<token>: lo que Orbi contesta a «analizá mi página» (analisis-de-la-pagina.ts). El token va firmado.
@Controller('analisis-de-la-pagina')
export class AnalisisDeLaPaginaController {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  @Get(':token')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async porToken(@Param('token') token: string): Promise<AnalisisDeLaPagina> {
    const businessId = negocioDelAnalisis(token, this.config);
    const analisis = businessId ? await analizarPagina(this.prisma, businessId) : null;
    if (!analisis) throw new NotFoundException('Este análisis no existe.');
    return analisis;
  }
}
