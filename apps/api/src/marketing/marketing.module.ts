import { Module } from '@nestjs/common';
import { CanalesService } from './canales.service';
import { MarketingController } from './marketing.controller';
import { InstagramBandejaController } from './instagram-bandeja.controller';
import { InstagramBandejaService } from './instagram-bandeja.service';
import { InstagramContenidoController } from './instagram-contenido.controller';
import { InstagramContenidoService } from './instagram-contenido.service';
import { ConversationsModule } from '../conversations/conversations.module';
import { InstagramModule } from '../instagram/instagram.module';
import { TiktokModule } from './tiktok/tiktok.module';
import { TutorialesController, TutorialesPanelController, VideosController } from './videos/videos.controller';
import { VideosModule } from './videos/videos.module';
import { VideosPublicarService } from './videos/videos-publicar.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { InstagramVentasController } from './instagram-ventas/instagram-ventas.controller';
import { InstagramVentasService } from './instagram-ventas/instagram-ventas.service';
import { WhatsappVentasController } from './whatsapp-ventas/whatsapp-ventas.controller';
import { WhatsappVentasService } from './whatsapp-ventas/whatsapp-ventas.service';
import { AvisoPagoWhatsappService } from './whatsapp-ventas/aviso-pago.service';
import { AvisoPedidoWhatsappService } from './whatsapp-ventas/aviso-pedido.service';
import { AltaWhatsappService } from './whatsapp-ventas/alta/alta-whatsapp.service';
import { MuestraWhatsappService } from './whatsapp-ventas/muestra/muestra-whatsapp.service';
import { ProductsModule } from '../products/products.module';
import { OnboardingModule } from '../onboarding/onboarding.module';
import { AuthModule } from '../auth/auth.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { StorefrontModule } from '../storefront/storefront.module';
import { LeadsController } from './leads/leads.controller';
import { LeadsDiscoveryService } from './leads/leads-discovery.service';
import { LeadsService } from './leads/leads.service';
import { CaptacionController } from './captacion/captacion.controller';
import { CaptacionService } from './captacion/captacion.service';

// Pantalla Marketing del super panel. TikTok tiene su propio módulo (marketing/tiktok).
@Module({
  // WhatsappModule: Orbi en el WhatsApp de la empresa (marketing/whatsapp-ventas).
  imports: [ConversationsModule, InstagramModule, WhatsappModule, TiktokModule, VideosModule, SubscriptionsModule, OnboardingModule, AuthModule, StorefrontModule, ProductsModule], // ProductsModule: las fotos de la muestra // StorefrontModule: el directorio, para mostrar una tienda real // SubscriptionsModule: los precios que dice el bot de ventas // contestar y desconectar Instagram con los mismos servicios del panel
  controllers: [MarketingController, InstagramBandejaController, InstagramContenidoController, InstagramVentasController, WhatsappVentasController, VideosController, TutorialesController, TutorialesPanelController, LeadsController, CaptacionController],
  providers: [CanalesService, InstagramBandejaService, InstagramContenidoService, InstagramVentasService, WhatsappVentasService, AvisoPedidoWhatsappService, AvisoPagoWhatsappService, AltaWhatsappService, MuestraWhatsappService, VideosPublicarService, LeadsService, LeadsDiscoveryService, CaptacionService],
  // El cron de 5 minutos manda el recordatorio de las altas por WhatsApp abandonadas (internal-cron).
  exports: [WhatsappVentasService, AvisoPedidoWhatsappService, AvisoPagoWhatsappService, CaptacionService],
})
export class MarketingModule {}
