import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsInt, Max, Min } from 'class-validator';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { SoloSuperadmin } from '../../common/decorators/platform-role.decorator';
import { PlatformAdminContext } from '../../common/types/auth-context.type';
import { CaptacionService } from './captacion.service';

interface RequestWithAdmin {
  user: PlatformAdminContext;
}

export class GuardarCaptacionDto {
  @IsBoolean()
  activa!: boolean;

  @IsInt()
  @Min(1)
  @Max(30)
  porDia!: number;
}

export class MarcarInstagramDto {
  @IsIn(['enviado', 'respondio', 'baja'])
  accion!: 'enviado' | 'respondio' | 'baja';
}

// Superadmin → Marketing → WhatsApp → «Captación de tiendas». Solo superadmin: decide a quién le escribe Órbita.
@UseGuards(PlatformAdminGuard)
@SoloSuperadmin()
@Controller('platform/marketing/whatsapp/captacion')
export class CaptacionController {
  constructor(private readonly captacion: CaptacionService) {}

  @Get()
  estado() {
    return this.captacion.estado();
  }

  @Put()
  guardar(@Req() req: RequestWithAdmin, @Body() dto: GuardarCaptacionDto) {
    return this.captacion.guardar(req.user.adminId, dto);
  }

  // La cola de Instagram: una persona manda el mensaje desde la app y lo anota acá.
  @Post('instagram/:id')
  instagram(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: MarcarInstagramDto) {
    return this.captacion.marcarInstagram(req.user.adminId, id, dto.accion);
  }

}
