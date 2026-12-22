import { Body, Controller, Delete, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard';
import { ConPermiso, SoloSuperadmin } from '../common/decorators/platform-role.decorator';
import { PlatformAdminContext } from '../common/types/auth-context.type';
import { SitioService } from './sitio.service';
import { DescartarBorradorDto, GuardarSitioDto, PlantillaSitioDto, ProgramacionSitioDto } from './sitio.dto';

interface RequestWithAdmin {
  user: PlatformAdminContext;
}

// Super admin → Sitio web. Guardar, publicar y programar es de SUPERADMIN
// (decisión de Ale, 29/11). Mirar lo puede también el OPERATOR, que lee todo el
// panel; MARKETING no entra, como a todo lo que no se le abrió a propósito.
//
// La excepción es el permiso «sitio» (ConPermiso, en la clase): un superadmin se
// lo habilita a una persona puntual desde Superadmin → Admins (por ejemplo a
// alguien de marketing) y con él mira, guarda, publica y programa, sea cual sea
// su rol. Se lo saca desde el mismo lugar y deja de valer en el próximo pedido.
@UseGuards(PlatformAdminGuard)
@ConPermiso('sitio')
@Controller('platform/sitio')
export class SitioPlataformaController {
  constructor(private readonly sitio: SitioService) {}

  @Get()
  estado() {
    return this.sitio.estado();
  }

  @Put('borrador')
  @SoloSuperadmin()
  guardarBorrador(@Req() req: RequestWithAdmin, @Body() dto: GuardarSitioDto) {
    return this.sitio.guardarBorrador(req.user.adminId, dto);
  }

  // POST y no DELETE: lleva cuerpo (la versión que tenía abierta quien descarta).
  @Post('borrador/descartar')
  @SoloSuperadmin()
  descartarBorrador(@Req() req: RequestWithAdmin, @Body() dto: DescartarBorradorDto) {
    return this.sitio.descartarBorrador(req.user.adminId, dto);
  }

  @Post('publicar')
  @SoloSuperadmin()
  publicar(@Req() req: RequestWithAdmin, @Body() dto: GuardarSitioDto) {
    return this.sitio.publicar(req.user.adminId, dto);
  }

  @Get('versiones')
  versiones() {
    return this.sitio.versiones();
  }

  @Get('versiones/:id')
  version(@Param('id') id: string) {
    return this.sitio.version(id);
  }

  @Get('plantillas')
  plantillas() {
    return this.sitio.plantillas();
  }

  @Post('plantillas')
  @SoloSuperadmin()
  crearPlantilla(@Req() req: RequestWithAdmin, @Body() dto: PlantillaSitioDto) {
    return this.sitio.crearPlantilla(req.user.adminId, dto);
  }

  @Put('plantillas/:id')
  @SoloSuperadmin()
  editarPlantilla(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: PlantillaSitioDto) {
    return this.sitio.editarPlantilla(req.user.adminId, id, dto);
  }

  @Delete('plantillas/:id')
  @SoloSuperadmin()
  borrarPlantilla(@Req() req: RequestWithAdmin, @Param('id') id: string) {
    return this.sitio.borrarPlantilla(req.user.adminId, id);
  }

  @Get('programaciones')
  programaciones() {
    return this.sitio.programaciones();
  }

  @Post('programaciones')
  @SoloSuperadmin()
  crearProgramacion(@Req() req: RequestWithAdmin, @Body() dto: ProgramacionSitioDto) {
    return this.sitio.crearProgramacion(req.user.adminId, dto);
  }

  @Put('programaciones/:id')
  @SoloSuperadmin()
  editarProgramacion(@Req() req: RequestWithAdmin, @Param('id') id: string, @Body() dto: ProgramacionSitioDto) {
    return this.sitio.editarProgramacion(req.user.adminId, id, dto);
  }

  @Delete('programaciones/:id')
  @SoloSuperadmin()
  borrarProgramacion(@Req() req: RequestWithAdmin, @Param('id') id: string) {
    return this.sitio.borrarProgramacion(req.user.adminId, id);
  }
}
