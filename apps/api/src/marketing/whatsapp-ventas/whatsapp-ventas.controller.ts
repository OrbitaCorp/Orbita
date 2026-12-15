import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UnprocessableEntityException, UseGuards } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { SoloSuperadmin, SuperadminYMarketing } from '../../common/decorators/platform-role.decorator';
import { PlatformAdminContext } from '../../common/types/auth-context.type';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { EmbeddedSignupDto } from '../../whatsapp/dto/embedded-signup.dto';
import { GuardarWhatsappVentasDto } from './dto/guardar-whatsapp-ventas.dto';
import { CambiarBotCharlaDto } from './dto/cambiar-bot-charla.dto';
import { WhatsappVentasService } from './whatsapp-ventas.service';

interface RequestWithAdmin {
  user: PlatformAdminContext;
}

// Superadmin → Marketing → WhatsApp: el número de la empresa y Orbi atendiéndolo. Mismo permiso que el bot de ventas
// de Instagram. El número se conecta desde acá (y no desde el panel del negocio de la empresa, donde el super admin no
// tiene sesión) con la misma incorporación de Meta que usan las tiendas, con coexistencia: sigue andando en el celular.
@UseGuards(PlatformAdminGuard)
@SuperadminYMarketing()
@Controller('platform/marketing/whatsapp')
export class WhatsappVentasController {
  constructor(
    private readonly ventas: WhatsappVentasService,
    private readonly whatsapp: WhatsappService,
  ) {}

  @Get('bot')
  estado() {
    return this.ventas.estado();
  }

  @Put('bot')
  guardar(@Req() req: RequestWithAdmin, @Body() dto: GuardarWhatsappVentasDto) {
    return this.ventas.guardar(req.user.adminId, dto, req.user.adminRole);
  }

  // Aviso único a los dueños: "tu tienda se maneja por WhatsApp". Lo dispara una persona; nunca sale solo.
  @Get('aviso-duenos')
  @SoloSuperadmin()
  estadoDelAviso(@Query('revisar') revisar?: string) {
    return this.ventas.estadoDelAviso(revisar === '1');
  }

  @Post('aviso-duenos/plantilla')
  @SoloSuperadmin()
  pedirPlantillaDelAviso() {
    return this.ventas.pedirPlantillaDelAviso();
  }

  @Post('aviso-duenos/enviar')
  @SoloSuperadmin()
  enviarAviso(@Req() req: RequestWithAdmin) {
    return this.ventas.enviarAviso(req.user.adminId);
  }

  // La bandeja del número de la empresa (solo lectura). Solo superadmin: tiene las charlas de los socios con datos internos.
  @Get('bandeja')
  @SoloSuperadmin()
  bandeja() {
    return this.ventas.bandeja();
  }

  @Get('bandeja/:waId')
  @SoloSuperadmin()
  charla(@Param('waId') waId: string) {
    return this.ventas.charla(waId);
  }

  // Pausar o volver a activar la IA en una charla puntual desde la bandeja (clientes y dueños).
  @Put('bandeja/:waId/bot')
  @SoloSuperadmin()
  cambiarBotDeCharla(@Param('waId') waId: string, @Body() dto: CambiarBotCharlaDto) {
    return this.ventas.cambiarBotDeCharla(waId, dto.activo);
  }

  // Volver a poner a Orbi en una charla que estaba en manos del equipo.
  @Post('conversations/:id/bot')
  reactivar(@Param('id', ParseUUIDPipe) id: string) {
    return this.ventas.reactivar(id);
  }

  @Post('embedded-signup')
  async conectar(@Body() dto: EmbeddedSignupDto) {
    return this.whatsapp.conectarConEmbeddedSignup(await this.negocio(), dto);
  }

  @Delete('connection')
  async desconectar() {
    return this.whatsapp.desconectar(await this.negocio());
  }

  private async negocio(): Promise<string> {
    const id = await this.ventas.negocioId();
    if (!id) throw new UnprocessableEntityException('No se encontró el negocio de la empresa');
    return id;
  }
}
