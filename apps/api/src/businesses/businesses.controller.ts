import { BadRequestException, Body, Controller, Get, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SUBIDA_IMAGEN } from '../common/utils/subida-imagen';
import { SUBIDA_VIDEO } from '../common/utils/subida-video';
import { Roles } from '../common/decorators/roles.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { BusinessesService } from './businesses.service';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { UpdateBusinessConfigDto } from './dto/update-business-config.dto';
import { UpdateStorefrontConfigDto } from './dto/update-storefront-config.dto';
import { SetHomeTemplateDto, SetTurismoTemplateDto } from './dto/set-home-template.dto';
import { UploadStorefrontImageDto } from './dto/upload-storefront-image.dto';
import { UpdateNotificationConfigDto } from './dto/update-notification-config.dto';
import { PauseBusinessDto } from './dto/pause-business.dto';
import { AllowWhenPaused } from '../common/decorators/allow-when-paused.decorator';
import { ChangeModeDto } from './dto/change-mode.dto';
import { UpdateTutorialDto } from './dto/update-tutorial.dto';
import { PresignVideoUploadDto } from './dto/presign-video-upload.dto';

@Controller('business')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @Get()
  getBusiness(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.getMe(member.businessId);
  }

  @Put()
  @RequirePermission('config.edit')
  updateBusiness(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpdateBusinessDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.updateMe(member.businessId, dto);
  }

  // ── Tutorial de primeros pasos ─────────────────────────────────────────
  // Progreso de la Checklist del panel, por negocio (no por member: es el
  // negocio el que se está armando). Cualquier member lo lee y lo avanza.

  @Get('tutorial')
  getTutorial(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.getTutorial(member.businessId);
  }

  @Put('tutorial')
  updateTutorial(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpdateTutorialDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.updateTutorial(member.businessId, dto);
  }

  @Get('config')
  getConfig(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.getConfig(member.businessId);
  }

  @Put('config')
  @RequirePermission('config.edit')
  updateConfig(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpdateBusinessConfigDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.updateConfig(member.businessId, dto);
  }

  @Get('storefront-config')
  getStorefrontConfig(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.getAppearance(member.businessId);
  }

  @Put('storefront-config')
  @RequirePermission('config.edit')
  updateStorefrontConfig(
    @CurrentBusiness() ctx: AuthContext,
    @Body() dto: UpdateStorefrontConfigDto,
  ) {
    const member = assertMemberContext(ctx);
    return this.businessesService.updateAppearance(member.businessId, dto);
  }

  // Enganche real de plantilla de Home (Avanzado → Plantillas). Separado del
  // PUT general de arriba a propósito — ver el comentario en
  // businesses.service.ts#setHomeTemplate. Va con advanced.manage, no
  // config.edit: aunque vive en este controller junto al resto de
  // Apariencia, la acción es del módulo Avanzado (mismo criterio que
  // games/promo-modal/social-proof/two-for-one/countdown-settings
  // .controller.ts).
  //
  // Los dos gates (add-on y permiso) dependen de QUÉ plantilla se pide, así que
  // no van como decoradores sino adentro (ver puedeElegirPlantilla):
  //   · una paga exige el add-on Avanzado y advanced.manage — sin el add-on,
  //     un negocio en plan Base podía dejarse una plantilla paga aplicada de
  //     forma permanente (auditoría interna 09/09, ítem `api.common`,
  //     verificación 5);
  //   · una libre (HOME_TEMPLATES_LIBRES) o volver a la clásica (null) es
  //     editar la apariencia: alcanza con config.edit o advanced.manage, con
  //     cualquier plan. Volver a la clásica sin el add-on también destraba a
  //     un negocio al que se le venció el paquete con una paga puesta.
  @Post('storefront-config/home-template')
  async setHomeTemplate(@CurrentBusiness() ctx: AuthContext, @Body() dto: SetHomeTemplateDto) {
    const member = assertMemberContext(ctx);
    await this.businessesService.puedeElegirPlantilla(member, dto.template);
    return this.businessesService.setHomeTemplate(member.businessId, dto);
  }

  // Selector de plantilla para el rubro Turismo (10 plantillas incluidas en el
  // plan base del rubro). Verifica `business.industry === 'turismo'` en el
  // service: una tienda online común no puede usar este endpoint para saltar
  // el addon Avanzado.
  @Post('storefront-config/turismo-template')
  @RequirePermission('config.edit')
  setTurismoTemplate(@CurrentBusiness() ctx: AuthContext, @Body() dto: SetTurismoTemplateDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.setTurismoTemplate(member.businessId, dto);
  }

  // Sube el archivo a Supabase Storage y guarda la URL en storefrontConfig.logoUrl
  // — mismo patrón que POST /products/:id/images (ver products.service.ts).
  @Post('storefront-config/logo')
  @RequirePermission('config.edit')
  @UseInterceptors(FileInterceptor('file', SUBIDA_IMAGEN))
  uploadLogo(@CurrentBusiness() ctx: AuthContext, @UploadedFile() file?: Express.Multer.File) {
    const member = assertMemberContext(ctx);
    if (!file) throw new BadRequestException('Falta el archivo "file"');
    return this.businessesService.uploadLogo(member.businessId, file);
  }

  // Genérico: favicon, imágenes de los slides del hero — cualquier imagen de
  // Apariencia que no sea el logo (que tiene su propio endpoint de arriba,
  // usado también por el wizard de onboarding, no se toca).
  @Post('storefront-config/upload-image')
  @RequirePermission('config.edit')
  @UseInterceptors(FileInterceptor('file', SUBIDA_IMAGEN))
  uploadStorefrontImage(
    @CurrentBusiness() ctx: AuthContext,
    @Body() dto: UploadStorefrontImageDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const member = assertMemberContext(ctx);
    if (!file) throw new BadRequestException('Falta el archivo "file"');
    return this.businessesService.uploadStorefrontImage(member.businessId, file, dto.removeBackground);
  }

  // Alternativa a pegar un link en la sección de video de Apariencia — ver
  // el comentario de uploadStorefrontVideo() en el service para el porqué de
  // no reencodear.
  @Post('storefront-config/upload-video')
  @RequirePermission('config.edit')
  @UseInterceptors(FileInterceptor('file', SUBIDA_VIDEO))
  uploadStorefrontVideo(@CurrentBusiness() ctx: AuthContext, @UploadedFile() file?: Express.Multer.File) {
    const member = assertMemberContext(ctx);
    if (!file) throw new BadRequestException('Falta el archivo "file"');
    return this.businessesService.uploadStorefrontVideo(member.businessId, file);
  }

  // Subida directa a R2 desde el navegador (ver R2Service.presignUpload y el
  // comentario de uploadStorefrontVideo de arriba sobre por qué el camino de
  // multer tiene un tope de 40 MB). Mismos roles que el endpoint de arriba:
  // esto reemplaza a esa subida, no es un permiso nuevo.
  @Post('storefront-config/video-upload-url')
  @RequirePermission('config.edit')
  presignStorefrontVideo(@CurrentBusiness() ctx: AuthContext, @Body() dto: PresignVideoUploadDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.presignStorefrontVideo(member.businessId, dto.mimetype);
  }

  @Get('notification-config')
  getNotificationConfig(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.getNotifications(member.businessId);
  }

  @Put('notification-config')
  @RequirePermission('config.edit')
  updateNotificationConfig(
    @CurrentBusiness() ctx: AuthContext,
    @Body() dto: UpdateNotificationConfigDto,
  ) {
    const member = assertMemberContext(ctx);
    return this.businessesService.updateNotifications(member.businessId, dto);
  }

  @Post('publish')
  @Roles('owner', 'admin')
  publish(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.publish(member.businessId, member.memberId);
  }

  // Fuera del modo "solo lectura" a propósito (ver SubscriptionActiveGuard):
  // el toggle manual de pausa tiene que seguir andando aunque la suscripción
  // esté suspendida, sin depender de a qué se debe la pausa.
  @Post('pause')
  @Roles('owner')
  @AllowWhenPaused()
  pause(@CurrentBusiness() ctx: AuthContext, @Body() dto: PauseBusinessDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.pause(member.businessId, dto.paused, member.memberId);
  }

  // (Fase 1 — Alex) La puerta de entrada para cambiar el modo de la tienda
  // (completa o solo catálogo). Va separada del resto de los datos porque cambia
  // cómo funciona toda la tienda (carrito, compras, cupones). Solo el dueño puede
  // tocarla, igual que todo lo de la zona peligrosa. Anotado en PENDIENTES.md.
  @Post('mode')
  @Roles('owner')
  changeMode(@CurrentBusiness() ctx: AuthContext, @Body() dto: ChangeModeDto) {
    const member = assertMemberContext(ctx);
    return this.businessesService.changeMode(member.businessId, dto.mode, member.memberId);
  }

  // DELETE /business (eliminar negocio) queda fuera de esta fase: interactúa con
  // `subscriptions` (cancelación) y cascadas que todavía no están implementadas.
  // Ver decisión documentada en el resumen final.

  // Paquete "Avanzado" — el panel lo usa para decidir si mostrar el módulo
  // desbloqueado o con overlay de upgrade (ver AddonGuard para el gate real
  // de los endpoints de cada feature, esto es solo lectura de estado).
  @Get('addons')
  getAddons(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.businessesService.getAddons(member.businessId);
  }
}
