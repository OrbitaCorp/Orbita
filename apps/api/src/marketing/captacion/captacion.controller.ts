import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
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

export class PermisoCaptacionDto {
  @IsString()
  @MinLength(10)
  @MaxLength(300)
  como!: string;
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

  @Post('permiso')
  confirmarPermiso(@Req() req: RequestWithAdmin, @Body() dto: PermisoCaptacionDto) {
    return this.captacion.confirmarPermiso(req.user.adminId, dto.como);
  }
}
