import { Module } from '@nestjs/common';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { MailModule } from '../mail/mail.module';
import { PosModule } from '../pos/pos.module';
import { AnalisisDeLaPaginaController, WeeklyReportsController } from './weekly-reports.controller';
import { WeeklyReportsService } from './weekly-reports.service';

@Module({
  imports: [WhatsappModule, MailModule, PosModule],
  controllers: [WeeklyReportsController, AnalisisDeLaPaginaController],
  providers: [WeeklyReportsService],
  exports: [WeeklyReportsService],
})
export class WeeklyReportsModule {}
