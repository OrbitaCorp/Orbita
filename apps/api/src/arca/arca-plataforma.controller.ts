import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { SoloSuperadmin } from '../common/decorators/platform-role.decorator';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard';
import { PlatformAdminContext } from '../common/types/auth-context.type';
import { ArcaService } from './arca.service';
import { HabilitarArcaDto } from './dto/arca.dto';

// Superadmin: habilitar el CUIT de cada negocio. Se hace después de aceptar en
// ARCA la delegación de ese CUIT y de confirmar que es de ese negocio.
@UseGuards(PlatformAdminGuard)
@Controller('platform')
export class ArcaPlataformaController {
  constructor(private readonly arca: ArcaService) {}

  @Get('arca')
  @SoloSuperadmin()
  listar() {
    return this.arca.paraHabilitar();
  }

  @Post('businesses/:id/arca')
  @SoloSuperadmin()
  habilitar(@Req() req: { user: PlatformAdminContext }, @Param('id') id: string, @Body() dto: HabilitarArcaDto) {
    return this.arca.habilitar(req.user.adminId, id, dto.habilitar);
  }
}
