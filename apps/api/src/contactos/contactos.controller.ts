import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { ContactosService } from './contactos.service';
import { GuardarConversionDto, RegistrarContactoDto } from './dto/contactos.dto';

@Controller('contactos')
export class ContactosController {
  constructor(private readonly contactos: ContactosService) {}

  @Get()
  @RequirePermission('catalog.view')
  resumen(@CurrentBusiness() ctx: AuthContext) {
    return this.contactos.resumen(assertMemberContext(ctx).businessId);
  }

  @Get('google')
  @RequirePermission('catalog.view')
  conversion(@CurrentBusiness() ctx: AuthContext) {
    return this.contactos.conversion(assertMemberContext(ctx).businessId);
  }

  @Put('google')
  @RequirePermission('config.edit')
  guardarConversion(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarConversionDto) {
    return this.contactos.guardarConversion(assertMemberContext(ctx).businessId, dto.codigo);
  }

  @Delete('google')
  @RequirePermission('config.edit')
  quitarConversion(@CurrentBusiness() ctx: AuthContext) {
    return this.contactos.quitarConversion(assertMemberContext(ctx).businessId);
  }
}

@Controller('storefront/:slug/contacto')
export class StorefrontContactosController {
  constructor(private readonly contactos: ContactosService) {}

  @Post()
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  registrar(@Param('slug') slug: string, @Body() dto: RegistrarContactoDto) {
    return this.contactos.registrar(slug, dto);
  }
}
