import { Body, Controller, Get, Param, Post, Put, StreamableFile } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext, MemberContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { ReservasAlcanceService } from '../reservas/reservas-alcance.service';
import { ArcaService } from './arca.service';
import { EmitirFacturaDto, GuardarConfigArcaDto } from './dto/arca.dto';

// Facturación electrónica de los turnos (contexto panel). Es la misma de Tienda
// (arca.controller.ts) con los permisos de Turnos: los datos fiscales y lo
// emitido son de quien configura el negocio; la factura de un turno, de quien
// cobra en esa agenda (rol → "caja.cobrar").
@Controller('arca/turnos')
export class ArcaTurnosController {
  constructor(
    private readonly arca: ArcaService,
    private readonly alcance: ReservasAlcanceService,
  ) {}

  private async configura(ctx: AuthContext): Promise<MemberContext> {
    const m = assertMemberContext(ctx);
    this.alcance.exige(await this.alcance.de(m, 'TURNOS'), 'config.editar');
    return m;
  }

  private async cobra(ctx: AuthContext, reservaId: string): Promise<MemberContext> {
    const m = assertMemberContext(ctx);
    await this.alcance.enReserva(m, reservaId, 'caja.cobrar');
    return m;
  }

  private async cobraComprobante(ctx: AuthContext, id: string): Promise<MemberContext> {
    return this.cobra(ctx, await this.arca.turnoDe(assertMemberContext(ctx).businessId, id));
  }

  @Get('estado')
  @RequirePermission('reservas.view')
  async estado(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.estado((await this.configura(ctx)).businessId);
  }

  @Put('config')
  @RequirePermission('reservas.config')
  async guardar(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarConfigArcaDto) {
    const m = await this.configura(ctx);
    return this.arca.guardarConfig(m.businessId, m.memberId, { ...dto, concepto: 2 });
  }

  @Post('verificar')
  @RequirePermission('reservas.config')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verificar(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.verificar((await this.configura(ctx)).businessId);
  }

  @Get('comprobantes')
  @RequirePermission('reservas.view')
  async listar(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.listar((await this.configura(ctx)).businessId, 'turno');
  }

  @Get('reservas/:id')
  @RequirePermission('reservas.view')
  async delTurno(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    return this.arca.delTurno((await this.cobra(ctx, id)).businessId, id);
  }

  @Post('reservas/:id/factura')
  @RequirePermission('reservas.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async emitir(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: EmitirFacturaDto) {
    const m = await this.cobra(ctx, id);
    return this.arca.emitirTurno(m.businessId, m.memberId, id, dto);
  }

  @Post('comprobantes/:id/reintentar')
  @RequirePermission('reservas.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async reintentar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    return this.arca.reintentar((await this.cobraComprobante(ctx, id)).businessId, id);
  }

  @Post('comprobantes/:id/anular')
  @RequirePermission('reservas.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async anular(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = await this.cobraComprobante(ctx, id);
    return this.arca.anular(m.businessId, m.memberId, id);
  }

  @Get('comprobantes/:id/pdf')
  @RequirePermission('reservas.view')
  async pdf(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const { nombre, contenido } = await this.arca.pdf((await this.cobraComprobante(ctx, id)).businessId, id);
    return new StreamableFile(contenido, { type: 'application/pdf', disposition: `attachment; filename="${nombre}"` });
  }
}
