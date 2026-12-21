import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { RequiresAddon } from '../common/decorators/requires-addon.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { MetaPixelService } from './meta-pixel.service';
import { GuardarClaveMetaDto, GuardarPixelDto } from './dto/meta-pixel.dto';

// Píxel de Meta de la tienda (panel → Difusión → Anuncios). Ver el estado no exige Avanzado: con Base la pantalla
// muestra para qué sirve y que viene con Avanzado (`tieneAvanzado`). Cambiarlo sí, y es una decisión del dueño:
// mismo permiso que el resto de Difusión y de Avanzado.
@Controller('meta-pixel')
export class MetaPixelController {
  constructor(private readonly metaPixel: MetaPixelService) {}

  @Get()
  @RequirePermission('advanced.manage')
  estado(@CurrentBusiness() ctx: AuthContext) {
    return this.metaPixel.estado(assertMemberContext(ctx).businessId);
  }

  @Put()
  @RequirePermission('advanced.manage')
  @RequiresAddon('ADVANCED')
  guardar(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarPixelDto) {
    return this.metaPixel.guardarPixel(assertMemberContext(ctx).businessId, dto.pixelId);
  }

  @Delete()
  @RequirePermission('advanced.manage')
  quitar(@CurrentBusiness() ctx: AuthContext) {
    return this.metaPixel.quitar(assertMemberContext(ctx).businessId);
  }

  @Put('clave')
  @RequirePermission('advanced.manage')
  @RequiresAddon('ADVANCED')
  guardarClave(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarClaveMetaDto) {
    return this.metaPixel.guardarClave(assertMemberContext(ctx).businessId, dto.clave);
  }

  @Delete('clave')
  @RequirePermission('advanced.manage')
  quitarClave(@CurrentBusiness() ctx: AuthContext) {
    return this.metaPixel.quitarClave(assertMemberContext(ctx).businessId);
  }
}
