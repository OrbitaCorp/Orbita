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
import { WhatsappTurnosAutoService } from './whatsapp-turnos-auto.service';
import { WhatsappDuenosService } from './whatsapp-duenos';
import { WhatsappAsistenteDelDuenoService } from './whatsapp-dueno-asistente';
import { WhatsappDuenoProductosService } from './whatsapp-dueno-productos';
import { ProductsModule } from '../products/products.module';
import { CategoriesModule } from '../categories/categories.module';
import { llmAdapterDelDuenoProvider } from '../orbi/llm/llm-adapter.provider';
import { OrbiModule } from '../orbi/orbi.module';
import { WhatsappDuenoImportacionService } from './whatsapp-dueno-importacion';
import { SupportModule } from '../support/support.module';
import { TranscripcionService } from '../orbi/llm/transcripcion.service';

@Module({
  // AtencionOrbiModule: lo de Orbi que es igual en todos los canales (pedidos por chat, la cadena de IA del bot, el
  // catálogo de la tienda y los avisos al dueño).
  // ReservasModule: el recordatorio de reservas por WhatsApp usa sus piezas (qué reservas, el reclamo y el email de respaldo).
  // ProductsModule y CategoriesModule: el dueño maneja sus productos por WhatsApp con los mismos servicios que el panel.
  // OrbiModule: lo demás que pide por WhatsApp (precios, stock, descuentos, cupones, pedidos) lo resuelve el mismo Orbi del
  // panel, con sus herramientas, permisos, cuota y acciones que se confirman (OrbiParaElDuenoService).
  imports: [AtencionOrbiModule, ReservasModule, ProductsModule, CategoriesModule, OrbiModule, SupportModule],
  controllers: [WhatsappController, WhatsappWebhookController],
  providers: [
    WhatsappService, WhatsappMediosService, WhatsappBotService, WhatsappRecordatoriosService, WhatsappTurnosAutoService, WhatsappRuteoService,
    WhatsappDuenosService, WhatsappAsistenteDelDuenoService, WhatsappDuenoProductosService, WhatsappDuenoImportacionService, llmAdapterDelDuenoProvider,
    // Las notas de voz de los clientes, a texto para Orbi (Workers AI → Groq).
    TranscripcionService,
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
