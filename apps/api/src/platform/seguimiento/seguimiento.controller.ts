import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { SoloSuperadmin } from '../../common/decorators/platform-role.decorator';
import { PlatformAdminContext } from '../../common/types/auth-context.type';
import { SeguimientoService } from './seguimiento.service';
import { SeguimientoDto } from './seguimiento.dto';

interface RequestWithAdmin {
  user: PlatformAdminContext;
}

// Superadmin → Seguimiento. Mirar (lista, etapas y cómo le llegaría el mensaje)
// lo puede el equipo (SUPERADMIN y OPERATOR; marketing no, son datos de los
// clientes). Escribirle al dueño de una tienda en nombre de Órbita es solo de
// SUPERADMIN.
@UseGuards(PlatformAdminGuard)
@Controller('platform/seguimiento')
export class SeguimientoController {
  constructor(private readonly seguimiento: SeguimientoService) {}

  @Get()
  listar() {
    return this.seguimiento.listar();
  }

  @Get('etapas')
  etapas() {
    return this.seguimiento.etapas();
  }

  @Post('mensaje')
  mensaje(@Body() dto: SeguimientoDto) {
    return this.seguimiento.mensaje(dto);
  }

  @Post('enviar')
  @SoloSuperadmin()
  enviar(@Req() req: RequestWithAdmin, @Body() dto: SeguimientoDto) {
    return this.seguimiento.enviar(req.user.adminId, dto);
  }
}
