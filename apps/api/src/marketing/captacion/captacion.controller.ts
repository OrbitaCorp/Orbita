import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { SoloSuperadmin, SuperadminYMarketing } from '../../common/decorators/platform-role.decorator';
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

  /**
   * Superadmin → Plantillas: a dónde lleva cada botón de cada plantilla. Marketing también lo ve (29/12/2026): es el
   * recorrido, con los textos y cuántas salieron de cada una; no dice a quién se le escribió ni qué contestó nadie.
   */
  @Get('flujo')
  @SuperadminYMarketing()
  flujo() {
    return this.captacion.flujo();
  }
}
