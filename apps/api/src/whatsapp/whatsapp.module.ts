import { Module } from '@nestjs/common';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappWebhookController } from './whatsapp-webhook.controller';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { WhatsappService } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';
import { AtencionOrbiModule } from '../orbi/atencion/atencion.module';
import { ReservasModule } from '../reservas/reservas.module';
import { WhatsappRecordatoriosService } from './whatsapp-recordatorios.service';
import { WhatsappDuenosService } from './whatsapp-duenos';
import { WhatsappAsistenteDelDuenoService } from './whatsapp-dueno-asistente';
import { WhatsappDuenoProductosService } from './whatsapp-dueno-productos';
import { ProductsModule } from '../products/products.module';
import { CategoriesModule } from '../categories/categories.module';
import { llmAdapterDelDuenoProvider } from '../orbi/llm/llm-adapter.provider';

@Module({
  // AtencionOrbiModule: lo de Orbi que es igual en todos los canales (pedidos por chat, la cadena de IA del bot, el
  // catálogo de la tienda y los avisos al dueño).
  // ReservasModule: el recordatorio de reservas por WhatsApp usa sus piezas (qué reservas, el reclamo y el email de respaldo).
  // ProductsModule y CategoriesModule: el dueño maneja sus productos por WhatsApp con los mismos servicios que el panel.
  imports: [AtencionOrbiModule, ReservasModule, ProductsModule, CategoriesModule],
  controllers: [WhatsappController, WhatsappWebhookController],
  providers: [
    WhatsappService, WhatsappMediosService, WhatsappBotService, WhatsappRecordatoriosService, WhatsappRuteoService,
    WhatsappDuenosService, WhatsappAsistenteDelDuenoService, WhatsappDuenoProductosService, llmAdapterDelDuenoProvider,
  ],
  // ConversationsService responde por WhatsApp; la bandeja enciende y apaga Orbi por chat. WhatsappRuteoService y la IA del
  // bot (AtencionOrbiModule): Orbi en el WhatsApp de la empresa (marketing/whatsapp-ventas). WhatsappDuenosService y el
  // asistente del dueño: el dueño también maneja su tienda escribiéndole al número de Órbita.
  exports: [
    WhatsappService, WhatsappBotService, WhatsappRecordatoriosService, WhatsappRuteoService, AtencionOrbiModule,
    WhatsappDuenosService, WhatsappAsistenteDelDuenoService,
  ],
})
export class WhatsappModule {}
