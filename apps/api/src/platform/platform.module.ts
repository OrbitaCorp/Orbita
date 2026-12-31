import { Module } from '@nestjs/common';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';
import { PlatformAuditController } from './audit/platform-audit.controller';
import { PlatformAuditService } from './audit/platform-audit.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WizardAnalyticsModule } from '../wizard-analytics/wizard-analytics.module';
import { PlatformAdminLogModule } from './platform-admin-log.module';
import { CostsModule } from './costs/costs.module';
import { OrbiSaludModule } from '../orbi/salud/orbi-salud.module';
import { OrbiSaludController } from './orbi-salud.controller';
import { CupoOrbiModule } from '../orbi/cupo/cupo-orbi.module';
import { OrbiUsoPlataformaController } from './orbi-uso/orbi-uso.controller';
import { OrbiUsoService } from './orbi-uso/orbi-uso.service';
import { ConversacionesPlataformaController } from './orbi-uso/conversaciones.controller';
import { LecturaConversacionesService } from './orbi-uso/lectura-conversaciones.service';
import { SearchConsoleModule } from '../search-console/search-console.module';
import { CorreoPlataformaController } from './correo/correo.controller';
import { CorreoPlataformaService } from './correo/correo.service';
import { SeguimientoController } from './seguimiento/seguimiento.controller';
import { SeguimientoService } from './seguimiento/seguimiento.service';
import { NegociosAlquileresService } from './negocios-alquileres.service';
import { NegociosTurnosService } from './negocios-turnos.service';
import { MarketingModule } from '../marketing/marketing.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';

@Module({
  // PlatformAdminLogModule: registro en platform_admin_logs de los mails de
  // prueba (y, desde AuthModule, del login y el segundo factor).
  // MarketingModule y WhatsappModule: Seguimiento le escribe al dueño desde el WhatsApp de Órbita.
  imports: [SubscriptionsModule, MarketingModule, WhatsappModule, WizardAnalyticsModule, PlatformAdminLogModule, CostsModule, OrbiSaludModule, CupoOrbiModule, SearchConsoleModule],
  controllers: [PlatformController, PlatformAuditController, OrbiSaludController, OrbiUsoPlataformaController, ConversacionesPlataformaController, CorreoPlataformaController, SeguimientoController],
  providers: [PlatformService, NegociosAlquileresService, NegociosTurnosService, PlatformAuditService, OrbiUsoService, LecturaConversacionesService, CorreoPlataformaService, SeguimientoService],
  // El cron de 5 minutos le pide a Meta sus plantillas (internal-cron).
  exports: [SeguimientoService],
})
export class PlatformModule {}
