import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard';
import { AbiertoAlRevisor, SoloSuperadmin, TodoElEquipo } from '../common/decorators/platform-role.decorator';
import { PlatformAdminContext } from '../common/types/auth-context.type';
import { PlatformService } from './platform.service';
import { WizardAnalyticsService } from '../wizard-analytics/wizard-analytics.service';
import { SearchConsoleService } from '../search-console/search-console.service';
import { ListBusinessesQueryDto } from './dto/list-businesses-query.dto';
import { SuspendBusinessDto } from './dto/suspend-business.dto';
import { GrantCompDto, UpdateCompDto } from './dto/grant-comp.dto';
import { CrearNegocioAlquileresDto } from './dto/crear-negocio-alquileres.dto';
import { NegociosAlquileresService } from './negocios-alquileres.service';
import { CrearNegocioTurnosDto } from './dto/crear-negocio-turnos.dto';
import { NegociosTurnosService } from './negocios-turnos.service';
import { UpsertPlatformAdminDto } from './dto/upsert-platform-admin.dto';
import { ResetAdminPasswordDto } from './dto/reset-admin-password.dto';
import { ChangeOwnPasswordDto } from './dto/change-own-password.dto';
import { ListLogsQueryDto } from './dto/list-logs-query.dto';
import { SeriesQueryDto } from './dto/series-query.dto';
import { SendMailTestDto } from './dto/send-mail-test.dto';
import { CreateDiscountCodeDto, UpdateDiscountCodeDto, SendDiscountOfferDto } from './dto/discount-code.dto';
import { CreatePriceCampaignDto, UpdatePriceCampaignDto, UpdatePlanPricesDto, UpdateTurnosPlanPricesDto, SetAltaModuloDto } from './dto/price-campaign.dto';

// El AuthGuard global ya pobló req.user con el contexto del admin (verificado y
// activo). Acá se lee el adminId para la auditoría de las acciones.
interface RequestWithAdmin {
  user: PlatformAdminContext;
}

// Todos los endpoints exigen un super admin autenticado (PlatformAdminGuard).
//
// Además, los que tocan plata, accesos o el estado de un negocio llevan
// @SoloSuperadmin(): un OPERATOR (soporte/operaciones) lee todo el panel pero
// no suspende negocios, no regala suscripciones, no da de alta ni de baja
// admins de plataforma y no crea códigos de descuento. Hasta la auditoría
// interna del 09/09 (ítem `api.platform`, verificación 3) el rol existía en
// el schema y viajaba en el token, pero no se leía en ningún lado: los dos
// roles podían exactamente lo mismo.
@UseGuards(PlatformAdminGuard)
@Controller('platform')
export class PlatformController {
  constructor(
    private readonly platformService: PlatformService,
    private readonly wizardAnalytics: WizardAnalyticsService,
    // Cómo ve Google a cada tienda (ver search-console/). Opcional por compatibilidad con specs unitarios.
    private readonly searchConsole?: SearchConsoleService,
    // Crear negocios de Alquileres mientras el alta pública los tenga en "Próximamente". Opcional por los specs unitarios.
    private readonly negociosAlquileres?: NegociosAlquileresService,
    private readonly negociosTurnos?: NegociosTurnosService,
  ) {}

  // ── Analítica del wizard de onboarding ────────────────────────────────────
  // Vive acá y no en wizard-analytics.controller porque LEER estos datos es
  // una facultad de super admin, y el guard que lo garantiza ya está puesto a
  // nivel de este controller. El módulo de analítica solo expone la ESCRITURA,
  // que sí es pública.
  // La lee todo el equipo, marketing incluido (29/12/2026): son visitas sin nombre, mail ni cuenta, y es donde se ve en
  // qué paso del alta se traba la gente. Las preguntas a Orbi ya llegan con mails y teléfonos tapados (redact.ts).

  @Get('wizard/funnel')
  @TodoElEquipo()
  wizardFunnel(@Query() query: SeriesQueryDto) {
    return this.wizardAnalytics.funnel(query.days ?? 30);
  }

  // De dónde llega la gente a orbita.site (anuncio de Instagram, Google, directo…) y cuánto avanza en el alta.
  @Get('wizard/origenes')
  @TodoElEquipo()
  wizardOrigenes(@Query() query: SeriesQueryDto) {
    return this.wizardAnalytics.origenes(query.days ?? 30);
  }

  @Get('wizard/friction')
  @TodoElEquipo()
  wizardFriction(@Query() query: SeriesQueryDto) {
    return this.wizardAnalytics.friction(query.days ?? 30);
  }

  @Get('wizard/ai')
  @TodoElEquipo()
  wizardAi(@Query() query: SeriesQueryDto) {
    return this.wizardAnalytics.aiOverview(query.days ?? 30);
  }

  @Get('wizard/ai-topics')
  @TodoElEquipo()
  wizardAiTopics(@Query() query: SeriesQueryDto) {
    return this.wizardAnalytics.aiTopics(query.days ?? 30);
  }

  @Get('wizard/ai-questions')
  @TodoElEquipo()
  wizardAiQuestions(@Query() query: SeriesQueryDto) {
    return this.wizardAnalytics.aiRecentQuestions(query.days ?? 30);
  }

  // ── Dashboard / lecturas ──────────────────────────────────────────────────

  // Marketing ve cómo crece la plataforma, no la facturación: a su rol se le saca lo que es plata (el resto del Resumen es conteo de negocios).
  @Get('overview')
  @TodoElEquipo()
  async overview(@Req() req: RequestWithAdmin) {
    const resumen = await this.platformService.overview();
    if (req.user.adminRole !== 'MARKETING') return resumen;
    return { ...resumen, subscriptions: { byStatus: {}, byOrigin: {}, mrr: 0, currency: resumen.subscriptions.currency } };
  }

  // Series para los gráficos del dashboard (RBT — dashboard de super admin).
  @Get('growth-series')
  @TodoElEquipo()
  growthSeries(@Query() query: SeriesQueryDto) {
    return this.platformService.growthSeries(query);
  }

  @Get('revenue-series')
  revenueSeries(@Query() query: SeriesQueryDto) {
    return this.platformService.revenueSeries(query);
  }

  // La cartera (la sección de los clientes del panel): los negocios reales con su plan, si pagan y renovaron, cómo vienen armando,
  // cómo venden, su tamaño y cómo contactarlos, sin plata (ver cartera.ts). Es lo único de los negocios que ve el rol
  // MARKETING: la lista completa y la ficha de abajo le siguen cerradas (no llevan decorador de rol, y el guard deja
  // afuera a MARKETING de todo lo que no lo nombra).
  @Get('cartera')
  @TodoElEquipo()
  cartera() {
    return this.platformService.cartera();
  }

  @Get('businesses')
  listBusinesses(@Query() query: ListBusinessesQueryDto) {
    return this.platformService.listBusinesses(query);
  }

  @Get('businesses/:businessId')
  getBusiness(@Param('businessId') businessId: string) {
    return this.platformService.getBusiness(businessId);
  }

  @Get('businesses/:businessId/series')
  businessSeries(@Param('businessId') businessId: string, @Query() query: SeriesQueryDto) {
    return this.platformService.businessSeries(businessId, query);
  }

  @Get('businesses/:businessId/products')
  businessProducts(@Param('businessId') businessId: string) {
    return this.platformService.businessProducts(businessId);
  }

  @Get('businesses/:businessId/reviews')
  businessReviews(@Param('businessId') businessId: string) {
    return this.platformService.businessReviews(businessId);
  }

  @Get('domains')
  listDomains() {
    return this.platformService.listDomains();
  }

  @Get('owners')
  listOwners() {
    return this.platformService.listOwners();
  }

  @Get('subscriptions')
  listSubscriptions() {
    return this.platformService.listSubscriptions();
  }

  // Declarado antes de que cualquier ruta ambigua pueda pisarla — no hay
  // conflicto real hoy (no existe 'logs' como :businessId en otra ruta), pero
  // mismo criterio defensivo que products.controller.ts con 'stats'.
  @Get('logs')
  listLogs(@Query() query: ListLogsQueryDto) {
    return this.platformService.listLogs(query);
  }

  // ── Acciones ──────────────────────────────────────────────────────────────

  @Post('businesses/:businessId/suspend')
  @SoloSuperadmin()
  suspend(
    @Req() req: RequestWithAdmin,
    @Param('businessId') businessId: string,
    @Body() dto: SuspendBusinessDto,
  ) {
    return this.platformService.suspendBusiness(req.user.adminId, businessId, dto);
  }

  // Moderación: sacar la tienda de Google y del directorio sin suspenderla
  // (sigue vendiendo). Ver PlatformService#hideFromSearch.
  @Post('businesses/:businessId/hide-from-search')
  @SoloSuperadmin()
  hideFromSearch(
    @Req() req: RequestWithAdmin,
    @Param('businessId') businessId: string,
    @Body() dto: SuspendBusinessDto,
  ) {
    return this.platformService.hideFromSearch(req.user.adminId, businessId, dto);
  }

  // Search Console: cómo ve Google a la tienda (clics, impresiones, búsquedas, si la portada está
  // en el índice) y el botón para verificar su dominio y enviarle el sitemap ahora mismo.
  @Get('businesses/:businessId/search-console')
  searchConsoleDeTienda(@Param('businessId') businessId: string) {
    if (!this.searchConsole) throw new ServiceUnavailableException('Search Console no está disponible');
    return this.searchConsole.resumenDeTienda(businessId);
  }

  @Post('businesses/:businessId/search-console/sync')
  @SoloSuperadmin()
  sincronizarConGoogle(@Param('businessId') businessId: string) {
    if (!this.searchConsole) throw new ServiceUnavailableException('Search Console no está disponible');
    return this.searchConsole.sincronizarTienda(businessId);
  }

  // Marcar o desmarcar un negocio como de prueba (no cuenta en las métricas).
  @Post('businesses/:businessId/mark-test')
  @SoloSuperadmin()
  markTest(@Req() req: RequestWithAdmin, @Param('businessId') businessId: string) {
    return this.platformService.setTest(req.user.adminId, businessId, true);
  }

  @Post('businesses/:businessId/unmark-test')
  @SoloSuperadmin()
  unmarkTest(@Req() req: RequestWithAdmin, @Param('businessId') businessId: string) {
    return this.platformService.setTest(req.user.adminId, businessId, false);
  }

  @Post('businesses/:businessId/show-in-search')
  @SoloSuperadmin()
  showInSearch(@Req() req: RequestWithAdmin, @Param('businessId') businessId: string) {
    return this.platformService.showInSearch(req.user.adminId, businessId);
  }

  @Post('businesses/:businessId/reactivate')
  @SoloSuperadmin()
  reactivate(@Req() req: RequestWithAdmin, @Param('businessId') businessId: string) {
    return this.platformService.reactivateBusiness(req.user.adminId, businessId);
  }

  // Cancelación voluntaria a pedido del equipo de Órbita (ej. lo pidió el
  // dueño por otro canal) — mismo efecto que si lo hiciera el dueño desde su
  // panel: 60 días guardada antes del borrado definitivo simulado.
  @Post('businesses/:businessId/cancel')
  @SoloSuperadmin()
  cancelBusiness(@Req() req: RequestWithAdmin, @Param('businessId') businessId: string) {
    return this.platformService.cancelBusiness(req.user.adminId, businessId);
  }

  // Crea un negocio de Alquileres (oculto de buscadores y con cortesía).
  @Post('businesses/alquileres')
  @SoloSuperadmin()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  createAlquileresBusiness(@Req() req: RequestWithAdmin, @Body() dto: CrearNegocioAlquileresDto) {
    if (!this.negociosAlquileres) throw new ServiceUnavailableException('No se pueden crear negocios de Alquileres ahora.');
    return this.negociosAlquileres.crear(req.user.adminId, dto);
  }

  // Crea un negocio de Turnos con cortesía hasta una fecha (los pilotos), aunque el alta de Turnos esté cerrada.
  @Post('businesses/turnos')
  @SoloSuperadmin()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  createTurnosBusiness(@Req() req: RequestWithAdmin, @Body() dto: CrearNegocioTurnosDto) {
    if (!this.negociosTurnos) throw new ServiceUnavailableException('No se pueden crear negocios de Turnos ahora.');
    return this.negociosTurnos.crear(req.user.adminId, dto);
  }

  // El link para pagar el plan sin iniciar sesión (/activar/{token}): para pasárselo a un dueño que no se acuerda cómo
  // entrar al panel. Solo deja elegir el plan y pagar en Mercado Pago, pero igual es del superadmin.
  @Get('subscriptions/:businessId/link-de-pago')
  @SoloSuperadmin()
  linkDePago(@Param('businessId') businessId: string) {
    return this.platformService.linkDePago(businessId);
  }

  @Post('subscriptions/:businessId/grant-comp')
  @SoloSuperadmin()
  grantComp(
    @Req() req: RequestWithAdmin,
    @Param('businessId') businessId: string,
    @Body() dto: GrantCompDto,
  ) {
    return this.platformService.grantComp(req.user.adminId, businessId, dto);
  }

  // Extender o acortar una cortesía ya cedida (fecha de fin y motivo).
  @Put('subscriptions/:businessId/comp')
  @SoloSuperadmin()
  updateComp(
    @Req() req: RequestWithAdmin,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateCompDto,
  ) {
    return this.platformService.updateComp(req.user.adminId, businessId, dto);
  }

  // ── Admins de plataforma ──────────────────────────────────────────────────

  @Get('admins')
  listAdmins() {
    return this.platformService.listAdmins();
  }

  @Post('admins')
  @SoloSuperadmin()
  createAdmin(@Req() req: RequestWithAdmin, @Body() dto: UpsertPlatformAdminDto) {
    return this.platformService.createAdmin(req.user.adminId, dto);
  }

  @Put('admins/:id')
  @SoloSuperadmin()
  updateAdmin(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: UpsertPlatformAdminDto) {
    return this.platformService.updateAdmin(req.user.adminId, id, dto);
  }

  // Genera una contraseña temporal y se la manda por mail al correo personal de ese admin (con el correo de la cuenta).
  @Post('admins/:id/reset-password')
  @SoloSuperadmin()
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  resetAdminPassword(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: ResetAdminPasswordDto) {
    return this.platformService.resetAdminPassword(req.user.adminId, id, dto);
  }

  // Cualquier admin cambia SU contraseña (la actual como verificación). Es la salida de la contraseña temporal.
  // La cuenta de demostración solo puede usarlo para eso, mientras tiene la temporal (lo corta el servicio).
  @Post('me/change-password')
  @AbiertoAlRevisor()
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  changeOwnPassword(@Req() req: RequestWithAdmin, @Body() dto: ChangeOwnPasswordDto) {
    return this.platformService.changeOwnPassword(req.user.adminId, dto);
  }

  @Delete('admins/:id')
  @SoloSuperadmin()
  removeAdmin(@Req() req: RequestWithAdmin, @Param('id') id: string) {
    return this.platformService.removeAdmin(req.user.adminId, id);
  }

  // Vuelve a habilitar a un admin que se había desactivado.
  @Post('admins/:id/reactivate')
  @SoloSuperadmin()
  reactivateAdmin(@Req() req: RequestWithAdmin, @Param('id') id: string) {
    return this.platformService.reactivateAdmin(req.user.adminId, id);
  }

  // ── Testeo de plantillas de email (RBT-607) ─────────────────────────────

  @Get('mail-templates')
  listMailTemplates() {
    return this.platformService.listMailTemplates();
  }

  @Get('mail-templates/:id/preview')
  previewMailTemplate(@Param('id') id: string) {
    return this.platformService.previewMailTemplate(id);
  }

  @Post('mail-templates/:id/send-test')
  sendMailTest(@Param('id') id: string, @Body() dto: SendMailTestDto, @Req() req: RequestWithAdmin) {
    return this.platformService.sendMailTest(id, dto.to, req.user.adminId);
  }

  // ── Códigos de descuento de plataforma ────────────────────────────────────

  @Get('discount-codes')
  listDiscountCodes() {
    return this.platformService.listDiscountCodes();
  }

  // ANTES de 'discount-codes/:id': Nest resuelve por orden de declaracion y
  // 'limits' entraria como si fuera un id.
  @Get('discount-codes/limits')
  discountLimits() {
    return this.platformService.discountLimits();
  }

  @Get('discount-codes/:id')
  getDiscountCode(@Param('id') id: string) {
    return this.platformService.getDiscountCode(id);
  }

  @Post('discount-codes')
  @SoloSuperadmin()
  createDiscountCode(@Req() req: RequestWithAdmin, @Body() dto: CreateDiscountCodeDto) {
    return this.platformService.createDiscountCode(req.user.adminId, dto);
  }

  @Post('discount-codes/:id/send')
  @SoloSuperadmin()
  sendDiscountOffer(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: SendDiscountOfferDto) {
    return this.platformService.sendDiscountOffer(req.user.adminId, id, dto);
  }

  @Put('discount-codes/:id')
  @SoloSuperadmin()
  updateDiscountCode(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: UpdateDiscountCodeDto) {
    return this.platformService.updateDiscountCode(req.user.adminId, id, dto);
  }

  // ── Campañas de precio congelado ──────────────────────────────────────────

  // Precios de lista de los planes. Cambian lo que paga toda alta y toda
  // activación de plan de ahí en más.
  @Put('plan-prices')
  @SoloSuperadmin()
  updatePlanPrices(@Req() req: RequestWithAdmin, @Body() dto: UpdatePlanPricesDto) {
    return this.platformService.updatePlanPrices(req.user.adminId, dto);
  }

  // Qué módulos se pueden crear desde el alta (Superadmin → Wizard). Lo lee quien ve esa pantalla; cambiarlo, abajo, es de superadmin.
  @Get('alta-modulos')
  @TodoElEquipo()
  altaModulos() {
    return this.platformService.altaModulos();
  }

  @Put('alta-modulos/:modulo')
  @SoloSuperadmin()
  setAltaModulo(@Req() req: RequestWithAdmin, @Param('modulo') modulo: string, @Body() dto: SetAltaModuloDto) {
    return this.platformService.setAltaModulo(req.user.adminId, modulo, dto.activo);
  }

  // Los nueve precios de Turnos (grupo de rubros × plan). Cambian lo que
  // muestran el alta y la landing de ahí en más.
  @Put('turnos-plan-prices')
  @SoloSuperadmin()
  updateTurnosPlanPrices(@Req() req: RequestWithAdmin, @Body() dto: UpdateTurnosPlanPricesDto) {
    return this.platformService.updateTurnosPlanPrices(req.user.adminId, dto);
  }

  @Get('price-campaigns')
  listPriceCampaigns() {
    return this.platformService.listPriceCampaigns();
  }

  @Post('price-campaigns')
  @SoloSuperadmin()
  createPriceCampaign(@Req() req: RequestWithAdmin, @Body() dto: CreatePriceCampaignDto) {
    return this.platformService.createPriceCampaign(req.user.adminId, dto);
  }

  @Put('price-campaigns/:id')
  @SoloSuperadmin()
  updatePriceCampaign(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: UpdatePriceCampaignDto) {
    return this.platformService.updatePriceCampaign(req.user.adminId, id, dto);
  }
}
