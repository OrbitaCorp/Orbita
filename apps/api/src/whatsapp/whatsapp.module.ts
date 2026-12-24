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
import { WhatsappTurismoLoteService } from './whatsapp-turismo-lote';
import { SupportModule } from '../support/support.module';
import { TranscripcionService } from '../orbi/llm/transcripcion.service';
import { BusinessesModule } from '../businesses/businesses.module';
import { ImageStudioModule } from '../image-studio/image-studio.module';
import { WhatsappDuenoImagenService } from './whatsapp-dueno-imagen.service';
import { MemberProfileModule } from '../member-profile/member-profile.module';
import { OrdersModule } from '../orders/orders.module';
import { WhatsappDuenoPedidosService } from './whatsapp-dueno-pedidos.service';
import { WhatsappPrimerosPasosService } from './whatsapp-dueno-pasos.service';
import { WhatsappFlowsService } from './flows/whatsapp-flows.service';
import { WhatsappFlowsController } from './flows/whatsapp-flows.controller';

@Module({
  // AtencionOrbiModule: lo de Orbi que es igual en todos los canales (pedidos por chat, la cadena de IA del bot, el
  // catálogo de la tienda y los avisos al dueño).
  // ReservasModule: el recordatorio de reservas por WhatsApp usa sus piezas (qué reservas, el reclamo y el email de respaldo).
  // ProductsModule y CategoriesModule: el dueño maneja sus productos por WhatsApp con los mismos servicios que el panel.
  // OrbiModule: lo demás que pide por WhatsApp (precios, stock, descuentos, cupones, pedidos) lo resuelve el mismo Orbi del
  // panel, con sus herramientas, permisos, cuota y acciones que se confirman (OrbiParaElDuenoService).
  // BusinessesModule: aplicar el diseño (plantilla de portada) que el dueño elige por WhatsApp, con las mismas reglas del panel.
  // OrdersModule: confirmar, cancelar y pasar de estado un pedido con los botones del aviso (whatsapp-dueno-pedidos.service.ts).
  // MemberProfileModule: confirmar el email con el código pegado en el chat (los primeros pasos del dueño).
  // ImageStudioModule: la imagen para publicar que el dueño le pide a Orbi ("Fondo con IA" del panel).
  imports: [AtencionOrbiModule, ReservasModule, ProductsModule, CategoriesModule, OrbiModule, SupportModule, BusinessesModule, ImageStudioModule, MemberProfileModule, OrdersModule],
  controllers: [WhatsappController, WhatsappWebhookController, WhatsappFlowsController],
  providers: [
    WhatsappService, WhatsappMediosService, WhatsappBotService, WhatsappRecordatoriosService, WhatsappTurnosAutoService, WhatsappRuteoService,
    WhatsappDuenosService, WhatsappAsistenteDelDuenoService, WhatsappDuenoProductosService, WhatsappDuenoImportacionService, WhatsappTurismoLoteService, WhatsappDuenoImagenService, WhatsappPrimerosPasosService, WhatsappDuenoPedidosService, llmAdapterDelDuenoProvider,
    // Las notas de voz de los clientes, a texto para Orbi (Workers AI → Groq).
    TranscripcionService,
    // El formulario de WhatsApp para sacar turnos (Avanzado de Turnos): su endpoint cifrado y su alta en cada cuenta.
    WhatsappFlowsService,
  ],
  // ConversationsService responde por WhatsApp; la bandeja enciende y apaga Orbi por chat. WhatsappRuteoService y la IA del
  // bot (AtencionOrbiModule): Orbi en el WhatsApp de la empresa (marketing/whatsapp-ventas). WhatsappDuenosService y el
  // asistente del dueño: el dueño también maneja su tienda escribiéndole al número de Órbita.
  exports: [
    WhatsappService, WhatsappBotService, WhatsappRecordatoriosService, WhatsappRuteoService, AtencionOrbiModule,
    WhatsappDuenosService, WhatsappAsistenteDelDuenoService,
    // La muestra de la captación (marketing/whatsapp-ventas/muestra) lee las fotos de la charla, y Orbi escucha los audios.
    WhatsappMediosService, TranscripcionService,
  ],
})
export class WhatsappModule {}
