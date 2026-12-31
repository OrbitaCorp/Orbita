import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { CuotaModule } from './common/cuota/cuota.module';
import { DemoModule } from './demo/demo.module';
import { MailModule } from './mail/mail.module';
import { SupabaseModule } from './supabase/supabase.module';
import { R2Module } from './r2/r2.module';

import { AuthGuard } from './common/guards/auth.guard';
import { DemoGuard } from './common/guards/demo.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { BusinessModeGuard } from './common/guards/business-mode.guard';
import { AddonGuard } from './common/guards/addon.guard';
import { SubscriptionActiveGuard } from './common/guards/subscription-active.guard';
import { ClientIpThrottlerGuard } from './common/guards/client-ip-throttler.guard';

import { AuthModule } from './auth/auth.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { BusinessesModule } from './businesses/businesses.module';
import { GamesModule } from './games/games.module';
import { PromoModalModule } from './promo-modal/promo-modal.module';
import { TwoForOneModule } from './two-for-one/two-for-one.module';
import { BranchesModule } from './branches/branches.module';
import { MembersModule } from './members/members.module';
import { RolesModule } from './roles/roles.module';
import { CategoriesModule } from './categories/categories.module';
import { TagsModule } from './tags/tags.module';
import { ProductsModule } from './products/products.module';
import { InventoryModule } from './inventory/inventory.module';
import { CustomersModule } from './customers/customers.module';
import { OrdersModule } from './orders/orders.module';
import { MercadopagoModule } from './mercadopago/mercadopago.module';
import { DiscountsModule } from './discounts/discounts.module';
import { CouponsModule } from './coupons/coupons.module';
import { ReturnsModule } from './returns/returns.module';
import { CancellationsModule } from './cancellations/cancellations.module';
import { ConversationsModule } from './conversations/conversations.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { InstagramModule } from './instagram/instagram.module';
import { TiktokModule } from './marketing/tiktok/tiktok.module';
import { MarketingModule } from './marketing/marketing.module';
import { ProspeccionModule } from './marketing/prospeccion/prospeccion.module';
import { MessageTemplatesModule } from './message-templates/message-templates.module';
import { NotificationsModule } from './notifications/notifications.module';
import { NotificacionesAppModule } from './notificaciones-app/notificaciones-app.module';
import { SistemaModule } from './notificaciones-app/sistema/sistema.module';
import { ReviewsModule } from './reviews/reviews.module';
import { TestimonialsModule } from './testimonials/testimonials.module';
import { BlogModule } from './blog/blog.module';
import { ContactosModule } from './contactos/contactos.module';
import { IdiomasModule } from './idiomas/idiomas.module';
import { GoogleAdsModule } from './google-ads/google-ads.module';
import { AuditModule } from './audit/audit.module';
import { ReportsModule } from './reports/reports.module';
import { SearchModule } from './search/search.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { PlatformModule } from './platform/platform.module';
import { SitioModule } from './sitio/sitio.module';
import { DomainsModule } from './domains/domains.module';
import { StorefrontModule } from './storefront/storefront.module';
import { ReturnRequestsModule } from './return-requests/return-requests.module';
import { SocialProofModule } from './social-proof/social-proof.module';
import { MetaPixelModule } from './meta-pixel/meta-pixel.module';
import { WeeklyReportsModule } from './weekly-reports/weekly-reports.module';
import { CountdownModule } from './countdown/countdown.module';
import { MeModule } from './me/me.module';
import { MemberProfileModule } from './member-profile/member-profile.module';
import { OrbiModule } from './orbi/orbi.module';
import { InternalCronModule } from './internal-cron/internal-cron.module';
import { WizardAnalyticsModule } from './wizard-analytics/wizard-analytics.module';
import { SupportModule } from './support/support.module';
import { ImageStudioModule } from './image-studio/image-studio.module';
import { ArcaModule } from './arca/arca.module';
import { ReservasModule } from './reservas/reservas.module';
import { GimnasioModule } from './gimnasio/gimnasio.module';
import { PosModule } from './pos/pos.module';
import { PosCobrosModule } from './pos-cobros/pos-cobros.module';
import { AlquileresModule } from './alquileres/alquileres.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }]),
    PrismaModule,
    CuotaModule,
    DemoModule,
    MailModule,
    SupabaseModule,
    R2Module,
    AuthModule,
    OnboardingModule,
    BusinessesModule,
    GamesModule,
    PromoModalModule,
    TwoForOneModule,
    BranchesModule,
    MembersModule,
    RolesModule,
    CategoriesModule,
    TagsModule,
    ProductsModule,
    InventoryModule,
    CustomersModule,
    OrdersModule,
    // PaymentsModule (src/payments/) quedó fuera el 10/09 (auditoría interna,
    // ítem api.payments): era un stub con dos rutas vivas que respondían "not
    // implemented", una sin permiso. Los pagos se registran en OrdersService
    // (caja y offline) y MercadopagoService (webhook); se leen con el pedido.
    MercadopagoModule,
    DiscountsModule,
    CouponsModule,
    ReturnsModule,
    CancellationsModule,
    ConversationsModule,
    WhatsappModule,
    InstagramModule,
    TiktokModule,
    MarketingModule,
    ProspeccionModule,
    MessageTemplatesModule,
    NotificationsModule,
    NotificacionesAppModule,
    SistemaModule,
    ReviewsModule,
    TestimonialsModule,
    BlogModule,
    ContactosModule,
    IdiomasModule,
    GoogleAdsModule,
    AuditModule,
    ReportsModule,
    SearchModule,
    SubscriptionsModule,
    PlatformModule,
    SitioModule,
    DomainsModule,
    StorefrontModule,
    ReturnRequestsModule,
    SocialProofModule,
    MetaPixelModule,
    WeeklyReportsModule,
    CountdownModule,
    MeModule,
    MemberProfileModule,
    OrbiModule,
    InternalCronModule,
    WizardAnalyticsModule,
    SupportModule,
    ImageStudioModule,
    // Facturación electrónica ARCA de las ventas de cada negocio (14/12/2026). Apagada sin certificado.
    ArcaModule,
    // Reservas: el backend compartido de Turnos, Alquileres y Gimnasio (03/11/2026).
    ReservasModule,
    // Gimnasio: lo que no es una reserva (planes, alumnos y el plan de cada alumno), al lado del motor (24/11/2026).
    GimnasioModule,
    // Punto de venta: la caja de un comercio, también sin internet (28/12/2026).
    PosModule,
    PosCobrosModule,
    // Alquileres: lo que un alojamiento cobró afuera (las ganancias de Airbnb), al lado del motor (26/11/2026).
    AlquileresModule,
  ],
  controllers: [AppController],
  providers: [
    // Orden de guards: AuthGuard primero (valida token y puebla req.user),
    // DemoGuard (corta escrituras sobre la demo pública — ver demo.guard.ts),
    // luego RolesGuard/PermissionsGuard (leen req.user ya poblado), BusinessModeGuard,
    // AddonGuard (paquete "Avanzado" — ver requires-addon.decorator.ts) y por
    // último SubscriptionActiveGuard (modo solo-lectura si la suscripción está
    // SUSPENDED — ver allow-when-paused.decorator.ts).
    //
    // El throttler global es el propio (ClientIpThrottlerGuard) y no el de
    // @nestjs/throttler: trackea por la IP real del cliente también cuando el
    // pedido pasa por el BFF de Vercel (hallazgo rate-limit-ip-proxy).
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: DemoGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: BusinessModeGuard },
    { provide: APP_GUARD, useClass: AddonGuard },
    { provide: APP_GUARD, useClass: SubscriptionActiveGuard },
  ],
})
export class AppModule {}
