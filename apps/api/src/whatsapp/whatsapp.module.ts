import { Module } from '@nestjs/common';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappWebhookController } from './whatsapp-webhook.controller';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { WhatsappService } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappBotPedidosService } from './whatsapp-bot-pedidos';
import { WhatsappDuenosService } from './whatsapp-duenos';
import { WhatsappAsistenteDelDuenoService } from './whatsapp-dueno-asistente';
import { WhatsappDuenoProductosService } from './whatsapp-dueno-productos';
import { ProductsModule } from '../products/products.module';
import { CategoriesModule } from '../categories/categories.module';
import { StorefrontModule } from '../storefront/storefront.module';
import { OrdersModule } from '../orders/orders.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { llmAdapterDelBotProvider, llmAdapterDelDuenoProvider } from '../orbi/llm/llm-adapter.provider';

@Module({
  imports: [StorefrontModule, OrdersModule, NotificationsModule, ProductsModule, CategoriesModule], // ProductsModule y CategoriesModule: el dueño carga productos por WhatsApp con el mismo servicio que el formulario; // OrdersModule: Orbi crea pedidos; NotificationsModule: avisa al dueño // Orbi lee el catálogo y los datos de la tienda con el mismo servicio que la tienda pública
  controllers: [WhatsappController, WhatsappWebhookController],
  // llmAdapterDelBotProvider: Groq → Workers AI (Cloudflare) → Gemini, del más barato al más caro.
  providers: [WhatsappService, WhatsappMediosService, WhatsappBotService, WhatsappBotPedidosService, WhatsappDuenosService, WhatsappAsistenteDelDuenoService, WhatsappDuenoProductosService, llmAdapterDelBotProvider, llmAdapterDelDuenoProvider],
  exports: [WhatsappService, WhatsappBotService], // ConversationsService responde por WhatsApp; la bandeja enciende y apaga Orbi por chat
})
export class WhatsappModule {}
