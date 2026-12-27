import { Body, Controller, Delete, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { AlquileresIngresosService } from './alquileres-ingresos.service';
import { AlquileresRegistrosService } from './alquileres-registros.service';
import { AlquileresSeriesService } from './alquileres-series.service';
import { CambiarRegistroDto, CrearRegistroDto, CrearSerieDto } from './dto/registros.dto';
import { BorrarAvisoDto, ImportarCsvDto, IngresosQueryDto, VistaPreviaCsvDto } from './dto/ingresos.dto';

// El panel de Alquileres: lo que no es una reserva del motor. Lo que el
// alojamiento cobró por Airbnb, y lo que anotan los módulos de cada subrubro. Usa los permisos de reservas (no suma otros):
// - reservas.view: ver lo importado (lo usan las Estadísticas) y lo anotado.
// - reservas.manage: anotar, cambiar y borrar, y los turnos fijos. Con un precio acordado, además, reservas.config.
// - reservas.config: importar el archivo de ganancias y borrar lo importado.
// businessId sale SIEMPRE del token (assertMemberContext), nunca de la URL.
@Controller('alquileres')
export class AlquileresPanelController {
  constructor(
    private readonly ingresosDeAfuera: AlquileresIngresosService,
    private readonly registros: AlquileresRegistrosService,
    private readonly series: AlquileresSeriesService,
  ) {}

  // ─── Lo que anotan los módulos ────────────────────────────────────────────

  /** `{ data, desde }`: todo lo abierto o sin fecha, y lo fechado desde ese día. */
  @Get('registros')
  @RequirePermission('reservas.view')
  listarRegistros(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    return this.registros.listar(m.businessId);
  }

  /** `{ data }`: quién vino y quién faltó en los últimos dos años. */
  @Get('visitas')
  @RequirePermission('reservas.view')
  visitas(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    return this.registros.visitas(m.businessId);
  }

  @Post('registros')
  @RequirePermission('reservas.manage')
  crearRegistro(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearRegistroDto) {
    const m = assertMemberContext(ctx);
    return this.registros.crear(m.businessId, m.memberId, dto);
  }

  /** 409 si alguien lo cambió antes. */
  @Patch('registros/:id')
  @RequirePermission('reservas.manage')
  cambiarRegistro(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CambiarRegistroDto) {
    const m = assertMemberContext(ctx);
    return this.registros.cambiar(m.businessId, m.memberId, id, dto);
  }

  @Delete('registros/:id')
  @RequirePermission('reservas.manage')
  borrarRegistro(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const m = assertMemberContext(ctx);
    return this.registros.borrar(m.businessId, m.memberId, id);
  }

  /** Un turno fijo: la serie y una reserva por semana. */
  @Post('series')
  @RequirePermission('reservas.manage')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  crearSerie(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearSerieDto) {
    const m = assertMemberContext(ctx);
    // Un precio a mano es tocar la plata, igual que al cargar una reserva (reservas-panel.controller.ts).
    if (dto.precio !== undefined && dto.precio !== null && m.roleName !== 'owner' && !m.permissions.includes('reservas.config')) {
      throw new ForbiddenException('Permiso requerido: reservas.config');
    }
    return this.series.crear(m.businessId, m.memberId, dto);
  }

  /** Termina el turno fijo y cancela lo que quedaba por delante sin pagar. */
  @Post('series/:id/terminar')
  @RequirePermission('reservas.manage')
  terminarSerie(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const m = assertMemberContext(ctx);
    return this.series.terminar(m.businessId, m.memberId, id);
  }

  // ─── Lo cobrado por Airbnb ────────────────────────────────────────────────

  /** Las estadías importadas que tocan el rango, y el resumen de todo lo importado. */
  @Get('ingresos')
  @RequirePermission('reservas.view')
  ingresos(@CurrentBusiness() ctx: AuthContext, @Query() q: IngresosQueryDto) {
    const m = assertMemberContext(ctx);
    return this.ingresosDeAfuera.listar(m.businessId, q.desde, q.hasta);
  }

  /** Lee el archivo y cuenta qué trae. No guarda nada. */
  @Post('ingresos/airbnb/vista-previa')
  @RequirePermission('reservas.config')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  vistaPrevia(@CurrentBusiness() ctx: AuthContext, @Body() dto: VistaPreviaCsvDto) {
    const m = assertMemberContext(ctx);
    return this.ingresosDeAfuera.vistaPrevia(m.businessId, dto.texto);
  }

  /** Guarda las estadías del archivo, cada aviso con su propiedad. Todo o nada. */
  @Post('ingresos/airbnb/importar')
  @RequirePermission('reservas.config')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  importar(@CurrentBusiness() ctx: AuthContext, @Body() dto: ImportarCsvDto) {
    const m = assertMemberContext(ctx);
    return this.ingresosDeAfuera.importar(m.businessId, m.memberId, { texto: dto.texto, avisos: dto.avisos });
  }

  /** Borra todo lo importado de Airbnb. Las uniones de avisos con propiedades se conservan. */
  @Delete('ingresos/airbnb')
  @RequirePermission('reservas.config')
  borrar(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    return this.ingresosDeAfuera.borrarTodo(m.businessId, m.memberId, 'airbnb');
  }

  /**
   * Borra lo importado de un solo aviso de Airbnb y olvida su unión con la propiedad. El nombre va en el
   * cuerpo (es un POST): tiene espacios, acentos y hasta 200 caracteres, y no es para una URL.
   */
  @Post('ingresos/airbnb/borrar-aviso')
  @RequirePermission('reservas.config')
  borrarAviso(@CurrentBusiness() ctx: AuthContext, @Body() dto: BorrarAvisoDto) {
    const m = assertMemberContext(ctx);
    return this.ingresosDeAfuera.borrarAviso(m.businessId, m.memberId, 'airbnb', dto.nombre);
  }
}
