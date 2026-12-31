import { Body, Controller, Get, NotFoundException, UnprocessableEntityException, Param, Post, Put, StreamableFile } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { PrismaService } from '../prisma/prisma.service';
import { ArcaService } from './arca.service';
import { EmitirFacturaDto, GuardarConfigArcaDto } from './dto/arca.dto';

// Facturación electrónica del punto de venta. Es la misma de Tienda (arca.controller.ts) con los permisos del mostrador:
// factura cualquiera que vende; los datos fiscales y las notas de crédito son de quien administra. Una venta de la caja
// es un Order con su PosVenta al lado: acá se pide por el id de la PosVenta, que es el que conoce la caja.
@Controller('arca/pos')
export class ArcaPosController {
  constructor(
    private readonly arca: ArcaService,
    private readonly prisma: PrismaService,
  ) {}

  private async ordenDe(businessId: string, ventaId: string): Promise<string> {
    const v = await this.prisma.posVenta.findFirst({ where: { id: ventaId, businessId }, select: { orderId: true } });
    if (!v) throw new NotFoundException('No encontramos esa venta.');
    return v.orderId;
  }

  @Get('estado')
  @RequirePermission('pos.manage')
  estado(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.estado(assertMemberContext(ctx).businessId);
  }

  @Put('config')
  @RequirePermission('pos.manage')
  guardar(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarConfigArcaDto) {
    const m = assertMemberContext(ctx);
    return this.arca.guardarConfig(m.businessId, m.memberId, dto);
  }

  @Post('verificar')
  @RequirePermission('pos.manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verificar(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.verificar(assertMemberContext(ctx).businessId);
  }

  @Get('comprobantes')
  @RequirePermission('pos.manage')
  listar(@CurrentBusiness() ctx: AuthContext) {
    return this.arca.listar(assertMemberContext(ctx).businessId);
  }

  @Get('ventas/:id')
  @RequirePermission('pos.sell')
  async deLaVenta(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const { businessId } = assertMemberContext(ctx);
    return this.arca.delPedido(businessId, await this.ordenDe(businessId, id));
  }

  @Post('ventas/:id/factura')
  @RequirePermission('pos.sell')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async emitir(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: EmitirFacturaDto) {
    const m = assertMemberContext(ctx);
    const orden = await this.ordenDe(m.businessId, id);
    // La factura sale por el total de la venta: si ya volvió una parte, diría que se cobró de más.
    if (await this.prisma.posDevolucion.count({ where: { ventaId: id, businessId: m.businessId } })) throw new UnprocessableEntityException('De esta venta se devolvió una parte: la factura saldría por el total.');
    return this.arca.emitir(m.businessId, m.memberId, orden, dto);
  }

  @Post('comprobantes/:id/reintentar')
  @RequirePermission('pos.sell')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reintentar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    return this.arca.reintentar(assertMemberContext(ctx).businessId, id);
  }

  @Post('comprobantes/:id/anular')
  @RequirePermission('pos.refund', 'pos.manage')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  anular(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    return this.arca.anular(m.businessId, m.memberId, id);
  }

  @Get('comprobantes/:id/pdf')
  @RequirePermission('pos.sell')
  async pdf(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const { nombre, contenido } = await this.arca.pdf(assertMemberContext(ctx).businessId, id);
    return new StreamableFile(contenido, { type: 'application/pdf', disposition: `attachment; filename="${nombre}"` });
  }
}
