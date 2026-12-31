import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Req, UnprocessableEntityException, UseGuards } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { SoloSuperadmin } from '../../common/decorators/platform-role.decorator';
import { PlatformAdminContext } from '../../common/types/auth-context.type';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { EmbeddedSignupDto } from '../../whatsapp/dto/embedded-signup.dto';
import { GuardarWhatsappVentasDto } from './dto/guardar-whatsapp-ventas.dto';
import { CambiarBotCharlaDto } from './dto/cambiar-bot-charla.dto';
import { WhatsappVentasService } from './whatsapp-ventas.service';

interface RequestWithAdmin {
  user: PlatformAdminContext;
}

// Superadmin → Marketing → WhatsApp: el número de la empresa y Orbi atendiéndolo. El número se conecta desde acá (y no
// desde el panel del negocio de la empresa, donde el super admin no tiene sesión) con la misma incorporación de Meta
// que usan las tiendas, con coexistencia: sigue andando en el celular.
//
// Solo superadmin, también para leer (29/12/2026): el estado trae quién le escribe al número (las
// charlas en manos del equipo, con nombre, teléfono y lo último que dijeron) y los teléfonos de quienes crearon su
// tienda por WhatsApp. Marketing ve cómo es el recorrido en Plantillas (captacion/flujo) y la lista de Leads, no esto.
@UseGuards(PlatformAdminGuard)
@SoloSuperadmin()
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
