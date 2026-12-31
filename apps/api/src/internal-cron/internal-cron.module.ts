import { Module } from '@nestjs/common';
import { InternalCronController } from './internal-cron.controller';
import { InternalCronSecretGuard } from './internal-cron-secret.guard';
import { CronRunsService } from './cron-runs.service';
import { RetencionLogsService } from './retencion-logs.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WizardAnalyticsModule } from '../wizard-analytics/wizard-analytics.module';
import { DomainsModule } from '../domains/domains.module';
import { MemberProfileModule } from '../member-profile/member-profile.module';
import { CostsModule } from '../platform/costs/costs.module';
import { SearchConsoleModule } from '../search-console/search-console.module';
import { TiktokModule } from '../marketing/tiktok/tiktok.module';
import { InstagramModule } from '../instagram/instagram.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { ReservasModule } from '../reservas/reservas.module';
import { AlquileresModule } from '../alquileres/alquileres.module';
import { MarketingModule } from '../marketing/marketing.module';
import { GoogleAdsModule } from '../google-ads/google-ads.module';
import { WeeklyReportsModule } from '../weekly-reports/weekly-reports.module';
import { ResumenesService } from '../notificaciones-app/vigilancia/resumenes.service';
import { VigilanciaService } from '../notificaciones-app/vigilancia/vigilancia.service';
import { ArcaModule } from '../arca/arca.module';
import { PlatformModule } from '../platform/platform.module';
import { PosModule } from '../pos/pos.module';
import { PosCobrosModule } from '../pos-cobros/pos-cobros.module';

@Module({
  imports: [SubscriptionsModule, NotificationsModule, WizardAnalyticsModule, DomainsModule, MemberProfileModule, CostsModule, SearchConsoleModule, TiktokModule, InstagramModule, ReservasModule, AlquileresModule, WhatsappModule, MarketingModule, WeeklyReportsModule, ArcaModule, GoogleAdsModule, PlatformModule, PosModule, PosCobrosModule],
  controllers: [InternalCronController],
  providers: [InternalCronSecretGuard, CronRunsService, RetencionLogsService, ResumenesService, VigilanciaService],
})
export class InternalCronModule {}
