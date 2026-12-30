import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { BlogBorradorService } from './blog-borrador.service';
import { BlogService } from './blog.service';
import { BorradorDto, GuardarNotaDto } from './dto/blog.dto';

@Controller('blog')
export class BlogController {
  constructor(private readonly blog: BlogService, private readonly borradores: BlogBorradorService) {}

  @Get()
  @RequirePermission('catalog.view')
  listar(@CurrentBusiness() ctx: AuthContext) {
    return this.blog.listar(assertMemberContext(ctx).businessId);
  }

  @Post()
  @RequirePermission('config.edit')
  crear(@CurrentBusiness() ctx: AuthContext, @Body() dto: GuardarNotaDto) {
    return this.blog.crear(assertMemberContext(ctx).businessId, dto);
  }

  @Post('borrador')
  @RequirePermission('config.edit')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  borrador(@CurrentBusiness() ctx: AuthContext, @Body() dto: BorradorDto) {
    return this.borradores.escribir(assertMemberContext(ctx).businessId, dto);
  }

  @Put(':id')
  @RequirePermission('config.edit')
  editar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GuardarNotaDto) {
    return this.blog.editar(assertMemberContext(ctx).businessId, id, dto);
  }

  @Delete(':id')
  @RequirePermission('config.edit')
  borrar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.blog.borrar(assertMemberContext(ctx).businessId, id);
  }
}

@Controller('storefront/:slug/blog')
export class StorefrontBlogController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  listar(@Param('slug') slug: string) {
    return this.blog.listarPublicas(slug);
  }

  @Get(':nota')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  ver(@Param('slug') slug: string, @Param('nota') nota: string) {
    return this.blog.verPublica(slug, nota);
  }
}
