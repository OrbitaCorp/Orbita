import { Body, Controller, Get, Param, Post, Put, StreamableFile } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { ArcaService } from './arca.service';
import { EmitirFacturaDto, GuardarConfigArcaDto } from './dto/arca.dto';

// Facturación electrónica de las ventas del negocio (contexto panel).
@Controller('arca')
export class ArcaController {
  constructor(private readonly arca: ArcaService) {}

  @Get('estado')
  @RequirePermission('orders.view')
  estado(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.estado(assertMemberContext(ctx).businessId);
  }

  @Put('config')
  @RequirePermission('config.edit')
  guardar(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarConfigArcaDto) {
    const m = assertMemberContext(ctx);
    return this.arca.guardarConfig(m.businessId, m.memberId, dto);
  }

  @Post('verificar')
  @RequirePermission('config.edit')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verificar(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.verificar(assertMemberContext(ctx).businessId);
  }

  @Get('comprobantes')
  @RequirePermission('orders.view')
  listar(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.listar(assertMemberContext(ctx).businessId);
  }

  @Get('pedidos/:orderId')
  @RequirePermission('orders.view')
  delPedido(@CurrentBusiness() ctx: AuthContext, @Param('orderId') orderId: string) {
    return this.arca.delPedido(assertMemberContext(ctx).businessId, orderId);
  }

  @Post('pedidos/:orderId/factura')
  @RequirePermission('orders.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  emitir(@CurrentBusiness() ctx: AuthContext, @Param('orderId') orderId: string, @Body() dto: EmitirFacturaDto) {
    const m = assertMemberContext(ctx);
    return this.arca.emitir(m.businessId, m.memberId, orderId, dto);
  }

  @Post('comprobantes/:id/reintentar')
  @RequirePermission('orders.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reintentar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    return this.arca.reintentar(assertMemberContext(ctx).businessId, id);
  }

  @Post('comprobantes/:id/anular')
  @RequirePermission('orders.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  anular(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    return this.arca.anular(m.businessId, m.memberId, id);
  }

  @Get('comprobantes/:id/pdf')
  @RequirePermission('orders.view')
  async pdf(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const { nombre, contenido } = await this.arca.pdf(assertMemberContext(ctx).businessId, id);
    return new StreamableFile(contenido, { type: 'application/pdf', disposition: `attachment; filename="${nombre}"` });
  }
}
