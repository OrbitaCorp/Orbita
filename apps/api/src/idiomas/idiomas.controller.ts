import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { ElegirIdiomasDto } from './dto/idiomas.dto';
import { esIdioma, type Idioma } from './idiomas-del-sitio';
import { IdiomasService } from './idiomas.service';

@Controller('idiomas')
export class IdiomasController {
  constructor(private readonly idiomas: IdiomasService) {}

  @Get()
  @RequirePermission('catalog.view')
  estado(@CurrentBusiness() ctx: AuthContext) {
    return this.idiomas.estado(assertMemberContext(ctx).businessId);
  }

  @Put()
  @RequirePermission('config.edit')
  elegir(@CurrentBusiness() ctx: AuthContext, @Body() dto: ElegirIdiomasDto) {
    return this.idiomas.elegir(assertMemberContext(ctx).businessId, dto.idiomas);
  }

  /** Traduce lo nuevo. Lo llama el panel después de guardar. */
  @Post('al-dia')
  @RequirePermission('catalog.view')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  alDia(@CurrentBusiness() ctx: AuthContext) {
    return this.idiomas.ponerAlDia(assertMemberContext(ctx).businessId);
  }
}

const exigirIdioma = (x: string): Idioma => {
  if (!esIdioma(x)) throw new NotFoundException();
  return x;
};

@Controller('storefront/:slug/textos/:idioma')
export class StorefrontIdiomasController {
  constructor(private readonly idiomas: IdiomasService) {}

  /** Solo lo que ya está traducido: nunca espera a la IA. */
  @Get()
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  textos(@Param('slug') slug: string, @Param('idioma') idioma: string) {
    return this.idiomas.publico(slug, exigirIdioma(idioma), false);
  }

  /** Lo pide el navegador del visitante cuando algo quedó en español: lo traduce y queda guardado para todos. */
  @Post()
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  completar(@Param('slug') slug: string, @Param('idioma') idioma: string) {
    return this.idiomas.publico(slug, exigirIdioma(idioma), true);
  }
}
