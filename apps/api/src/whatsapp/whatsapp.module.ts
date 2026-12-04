import { Module } from '@nestjs/common';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappWebhookController } from './whatsapp-webhook.controller';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { WhatsappService } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { AtencionOrbiModule } from '../orbi/atencion/atencion.module';
import { ReservasModule } from '../reservas/reservas.module';
import { WhatsappRecordatoriosService } from './whatsapp-recordatorios.service';

@Module({
  // AtencionOrbiModule: lo de Orbi que es igual en todos los canales (pedidos por chat, la cadena de IA del bot, el
  // catálogo de la tienda y los avisos al dueño).
  // ReservasModule: el recordatorio de reservas por WhatsApp usa sus piezas (qué reservas, el reclamo y el email de respaldo).
  imports: [AtencionOrbiModule, ReservasModule],
  controllers: [WhatsappController, WhatsappWebhookController],
  providers: [WhatsappService, WhatsappMediosService, WhatsappBotService, WhatsappRecordatoriosService],
  exports: [WhatsappService, WhatsappBotService, WhatsappRecordatoriosService], // ConversationsService responde por WhatsApp; la bandeja enciende y apaga Orbi por chat
})
export class WhatsappModule {}
