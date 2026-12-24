import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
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
import { WhatsappRecordatoriosService } from './whatsapp-recordatorios.service';
import { WhatsappTurnosAutoService } from './whatsapp-turnos-auto.service';
import { MensajeTurnoAutoDto } from './dto/mensaje-turno-auto.dto';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappDuenosService } from './whatsapp-duenos';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';

// Conexión de WhatsApp del negocio, desde el panel. Conectar y desconectar son
// cosa de propietario/admin (igual que Mercado Pago): cambian a dónde llegan
// los mensajes de los clientes.
@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly bot: WhatsappBotService,
    private readonly duenos: WhatsappDuenosService,
    private readonly ruteo: WhatsappRuteoService,
    private readonly recordatorios: WhatsappRecordatoriosService,
    private readonly turnosAuto: WhatsappTurnosAutoService,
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

  // Los mensajes de después del turno que salen solos (Turnos → Recordatorios y mensajes): cómo va cada uno, mandar
  // un texto a revisión de Meta y prenderlo o apagarlo. Sin WhatsApp conectado, `mensajes` es null.
  @Get('turnos/automaticos')
  @Roles('owner', 'admin')
  async mensajesAutomaticos(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return { mensajes: await this.turnosAuto.estado(businessId) };
  }

  @Post('turnos/automaticos/revision')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async revisionMensajeAutomatico(@CurrentBusiness() ctx: AuthContext, @Body() dto: MensajeTurnoAutoDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    if (!dto.texto?.trim()) throw new BadRequestException('Escribí el mensaje.');
    return { mensaje: await this.turnosAuto.enviarARevision(businessId, dto.id, dto.texto) };
  }

  @Post('turnos/automaticos/activo')
  @Roles('owner', 'admin')
  async activarMensajeAutomatico(@CurrentBusiness() ctx: AuthContext, @Body() dto: MensajeTurnoAutoDto) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    if (typeof dto.activo !== 'boolean') throw new BadRequestException('Falta si va prendido o apagado.');
    return { mensaje: await this.turnosAuto.activar(businessId, dto.id, dto.activo) };
  }

  // La plantilla de "te toca volver" (Avanzado de Turnos): cómo va y crearla (al prender la función en el panel).
  @Get('plantillas/volver')
  @Roles('owner', 'admin')
  async plantillaVolver(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return { plantilla: await this.recordatorios.estadoPlantillaVolver(businessId) };
  }

  @Post('plantillas/volver')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async crearPlantillaVolver(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return { plantilla: await this.recordatorios.asegurarPlantillaVolver(businessId) };
  }

  @Delete('connection')
  @Roles('owner', 'admin')
  async desconectar(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.whatsapp.desconectar(businessId);
  }
  // Los otros números de WhatsApp (el celular personal del dueño, un socio, un empleado) desde los que se le escribe al número del
  // negocio para cargar productos. Se vinculan con un código de un solo uso.
  @Get('duenos')
  @Roles('owner', 'admin')
  async numerosDelDueno(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    return this.estadoDeLosNumeros(businessId);
  }

  private async estadoDeLosNumeros(businessId: string) {
    const [estado, conexion, pack] = await Promise.all([this.duenos.estado(businessId), this.whatsapp.estado(businessId), this.bot.tienePack(businessId)]);
    return { ...estado, disponible: pack, conectado: conexion.connected, numeroDelNegocio: conexion.connected ? (conexion.displayPhone ?? null) : null };
  }

  @Post('duenos/codigo')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async codigoParaVincular(@CurrentBusiness() ctx: AuthContext) {
    const { businessId, memberId } = assertMemberContext(ctx);
    await this.whatsapp.asegurarHabilitado(businessId);
    if (!(await this.bot.tienePack(businessId))) throw new BadRequestException('Cargar productos desde WhatsApp es una función del paquete Avanzado.');
    if (!(await this.whatsapp.estado(businessId)).connected) throw new BadRequestException('Primero conectá tu cuenta de WhatsApp Business.');
    return this.duenos.generarCodigo(businessId, memberId ?? null);
  }

  // Manejar la tienda por WhatsApp escribiéndole al número de ÓRBITA: con el plan Avanzado (o en la prueba) y sin conectar
  // nada. Sin el plan, `disponible` es false y la tarjeta del Inicio cuenta que es del Avanzado. Lo prende
  // el superadmin (Marketing → WhatsApp); apagado, `numero` es null y el panel no muestra la tarjeta. Sin el filtro de
  // WHATSAPP_NEGOCIOS_HABILITADOS: la tienda no conecta su WhatsApp, usa el de Órbita.
  @Get('orbita')
  @Roles('owner', 'admin')
  async porOrbita(@CurrentBusiness() ctx: AuthContext) {
    const { businessId } = assertMemberContext(ctx);
    const [estado, numero, disponible] = await Promise.all([this.duenos.estado(businessId), this.ruteo.numeroParaDuenos(), this.bot.tienePack(businessId)]);
    return { ...estado, numero, disponible };
  }

  @Post('orbita/codigo')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async codigoPorOrbita(@CurrentBusiness() ctx: AuthContext) {
    const { businessId, memberId } = assertMemberContext(ctx);
    const numero = await this.ruteo.numeroParaDuenos();
    if (!numero) throw new BadRequestException('Manejar tu negocio por WhatsApp todavía no está disponible.');
    if (!(await this.bot.tienePack(businessId))) throw new BadRequestException('Manejar tu negocio por WhatsApp es una función del plan Avanzado.');
    return { ...(await this.duenos.generarCodigo(businessId, memberId ?? null)), numero };
  }

  @Patch('duenos/:id')
  @Roles('owner', 'admin')
  async renombrarNumero(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() body: { nombre?: string }) {
    const { businessId } = assertMemberContext(ctx);
    await this.duenos.renombrar(businessId, id, typeof body?.nombre === 'string' ? body.nombre : '');
    return this.estadoDeLosNumeros(businessId);
  }

  @Delete('duenos/:id')
  @Roles('owner', 'admin')
  async quitarNumero(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const { businessId } = assertMemberContext(ctx);
    await this.duenos.quitar(businessId, id);
    return this.estadoDeLosNumeros(businessId);
  }
}
