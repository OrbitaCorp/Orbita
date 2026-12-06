import { Body, Controller, Delete, Get, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { WhatsappService } from './whatsapp.service';
import { ConnectWhatsappDto } from './dto/connect-whatsapp.dto';
import { EmbeddedSignupDto } from './dto/embedded-signup.dto';
import { UpdateWhatsappBotDto } from './dto/update-whatsapp-bot.dto';
import { PlantillaRecordatorioDto } from './dto/plantilla-recordatorio.dto';
import { WhatsappBotService } from './whatsapp-bot.service';

// Conexión de WhatsApp del negocio, desde el panel. Conectar y desconectar son
// cosa de propietario/admin (igual que Mercado Pago): cambian a dónde llegan
// los mensajes de los clientes.
@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly bot: WhatsappBotService,
  ) {}

  @Get('connection')
  @Roles('owner', 'admin')
  async estado(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.whatsapp.estado(businessId);
  }

  @Post('connection')
  @Roles('owner', 'admin')
  async conectar(@CurrentBusiness() ctx: AuthContext, @Body() dto: ConnectWhatsappDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.whatsapp.conectar(businessId, dto);
  }

  // Conexión por Embedded Signup (el botón de Meta dentro del panel): el cliente conecta su propia cuenta sin pegar nada.
  @Post('embedded-signup')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async conectarIntegrado(@CurrentBusiness() ctx: AuthContext, @Body() dto: EmbeddedSignupDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.whatsapp.conectarConEmbeddedSignup(businessId, dto);
  }

  // Orbi como atención al público por WhatsApp (paquete Avanzado): su configuración y lo que va gastado del cupo del mes.
  @Get('bot')
  @Roles('owner', 'admin')
  async estadoDelBot(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.bot.estado(businessId);
  }

  @Patch('bot')
  @Roles('owner', 'admin')
  async guardarBot(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpdateWhatsappBotDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.bot.guardar(businessId, dto);
  }

  // La plantilla del recordatorio de reservas en la cuenta conectada: cómo va (null si no se creó) y crearla.
  @Get('plantillas/recordatorio')
  @Roles('owner', 'admin')
  async plantillaRecordatorio(@CurrentBusiness() ctx: AuthContext, @Query() q: PlantillaRecordatorioDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return { plantilla: await this.whatsapp.estadoPlantillaRecordatorio(businessId, q.modulo) };
  }

  @Post('plantillas/recordatorio')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async crearPlantillaRecordatorio(@CurrentBusiness() ctx: AuthContext, @Body() dto: PlantillaRecordatorioDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return { plantilla: await this.whatsapp.asegurarPlantillaRecordatorio(businessId, dto.modulo) };
  }

  @Delete('connection')
  @Roles('owner', 'admin')
  async desconectar(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.whatsapp.desconectar(businessId);
  }
}
