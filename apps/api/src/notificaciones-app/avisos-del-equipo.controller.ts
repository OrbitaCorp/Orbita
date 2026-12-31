import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { TodoElEquipo } from '../common/decorators/platform-role.decorator';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard';
import { PlatformAdminContext } from '../common/types/auth-context.type';
import { ElegirAvisoDto } from './dto/elegir-aviso.dto';
import { NotificacionesEquipoService } from './notificaciones-equipo.service';

interface RequestWithAdmin {
  user: PlatformAdminContext;
}

// «Notificaciones», al pie del menú del superadmin: qué avisos recibe cada
// persona del equipo, si muestran los montos y los mensajes, y los últimos que
// le llegaron. Cada una ve y cambia solo lo suyo. A la cuenta de demostración
// (REVISOR) le contesta la web con un ejemplo (apps/web/src/lib/platform/demo):
// acá no entra, como en el resto.
@UseGuards(PlatformAdminGuard)
@TodoElEquipo()
@Controller('platform/me/avisos')
export class AvisosDelEquipoController {
  constructor(private readonly servicio: NotificacionesEquipoService) {}

  @Get()
  mios(@Req() req: RequestWithAdmin) {
    return this.servicio.misAvisos(req.user.adminId, req.user.adminRole);
  }

  @Get('recibidos')
  recibidos(@Req() req: RequestWithAdmin) {
    return this.servicio.recibidos(req.user.adminId, req.user.adminRole);
  }

  @Put()
  elegir(@Req() req: RequestWithAdmin, @Body() dto: ElegirAvisoDto) {
    return this.servicio.elegirAviso(req.user.adminId, req.user.adminRole, dto.tipo, dto.recibe);
  }
}
