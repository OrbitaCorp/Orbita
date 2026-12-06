import { Module } from '@nestjs/common';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappWebhookController } from './whatsapp-webhook.controller';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { WhatsappService } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';
import { AtencionOrbiModule } from '../orbi/atencion/atencion.module';

@Module({
  // AtencionOrbiModule: lo de Orbi que es igual en todos los canales (pedidos por chat, la cadena de IA del bot, el
  // catálogo de la tienda y los avisos al dueño).
  imports: [AtencionOrbiModule],
  controllers: [WhatsappController, WhatsappWebhookController],
  providers: [WhatsappService, WhatsappMediosService, WhatsappBotService, WhatsappRuteoService],
  // ConversationsService responde por WhatsApp; la bandeja enciende y apaga Orbi por chat. WhatsappRuteoService y la IA del
  // bot (AtencionOrbiModule): Orbi en el WhatsApp de la empresa (marketing/whatsapp-ventas).
  exports: [WhatsappService, WhatsappBotService, WhatsappRuteoService, AtencionOrbiModule],
})
export class WhatsappModule {}
