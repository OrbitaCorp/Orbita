import type { Reserva } from '@prisma/client';
import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext, MemberContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { DisponibilidadService } from './disponibilidad.service';
import { ReservasService } from './reservas.service';
import { ReservasCalendariosService } from './calendarios/reservas-calendarios.service';
import { ConectarCalendarioDto } from './dto/calendarios.dto';
import { CrearBloqueoDto, ListarBloqueosQueryDto, ListarCatalogoQueryDto, UpsertConfigDto, UpsertRecursoDto, UpsertServicioDto } from './dto/catalogo.dto';
import { ClienteDto, ModuloQueryDto } from './dto/comunes.dto';
import { CrearMovimientoDto, ListarMovimientosQueryDto } from './dto/movimientos.dto';
import { AjustarPuntosDto, CanjearPuntosDto, PuntosQueryDto } from './dto/puntos.dto';
import {
  AnotarseEnEsperaDto, AnularPagoDto, PrecioDelTurnoDto, CambioDeEstadoDto, CancelarDto, CrearReservaPanelDto, DisponibilidadQueryDto, DisponibilidadRangoQueryDto, ListarEsperaQueryDto,
  CambiarServicioDto, EditarClienteDto, HistorialClienteQueryDto, ListarReservasQueryDto, NotaInternaDto, RegistrarPagoDto, ReprogramarDto, ResumenQueryDto, UnirClientesDto,
} from './dto/reservas.dto';
import { llega, recortarDatos, recortarReserva, taparClave, taparTelefono, clavesTapadas, PREFIJO_OCULTA, veQuien, veTurnos, type AlcanceTurnos } from './dominio/alcance-turnos';
import { ReservasAlcanceService } from './reservas-alcance.service';
import { RUTA_MI_RESERVA } from './reservas-avisos.service';
import { ReservasAvanzadoService } from './reservas-avanzado.service';
import { ReservasMovimientosService } from './reservas-movimientos.service';
import { ReservasPuntosService } from './reservas-puntos.service';
import { ReservasTurnosPanelService } from './reservas-turnos-panel.service';
import { configDto, esperaDto, recursoDto, reservaDto, servicioDto } from './reservas.types';
import { sinClavesDeModulo } from './dominio/datos-del-modulo';

// El panel de Turnos, Alquileres y Gimnasio. Tres permisos:
// - reservas.view: ver la agenda, las reservas, los recursos y las reglas.
// - reservas.manage: dar, mover, confirmar, cancelar, cobrar, bloquear fechas y pedir una sincronización.
// - reservas.config: recursos, servicios, reglas, y conectar o desconectar un calendario externo.
// En Turnos, además, cada cuenta del equipo alcanza lo que dice su rol del panel (solo su agenda,
// teléfonos tapados, etc.): lo resuelve ReservasAlcanceService y acá se pide en cada ruta.
// businessId sale SIEMPRE del token (assertMemberContext), nunca de la URL.
@Controller('reservas')
export class ReservasPanelController {
  constructor(
    private readonly catalogo: ReservasCatalogoService,
    private readonly disponibilidad: DisponibilidadService,
    private readonly reservas: ReservasService,
    private readonly calendariosExternos: ReservasCalendariosService,
    private readonly alcance: ReservasAlcanceService,
    private readonly avanzado: ReservasAvanzadoService,
    private readonly movimientos: ReservasMovimientosService,
    private readonly puntos: ReservasPuntosService,
    private readonly arreglos: ReservasTurnosPanelService,
  ) {}

  /** Una reserva para el panel, con lo que esa cuenta puede ver de ella. */
  private ver(m: MemberContext, r: Reserva, a: AlcanceTurnos | null) {
    const dto = reservaDto(r, { panel: true });
    return a ? recortarReserva(m.businessId, dto, a) : dto;
  }

  // ─── Reglas ───────────────────────────────────────────────────────────────

  @Get('config')
  @RequirePermission('reservas.view')
  async config(@CurrentBusiness() ctx: AuthContext, @Query() q: ModuloQueryDto) {
    const m = assertMemberContext(ctx);
    const [c, a] = await Promise.all([this.catalogo.config(m.businessId, q.modulo), this.alcance.de(m, q.modulo)]);
    if (!c) return null;
    return a ? { ...configDto(c), datos: recortarDatos(m.businessId, c.datos, a) } : configDto(c);
  }

  @Put('config')
  @RequirePermission('reservas.config')
  async guardarConfig(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpsertConfigDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, dto.modulo);
    const c = await this.catalogo.guardarConfig(m.businessId, m.memberId, await this.alcance.cambioDeConfig(m, a, dto));
    return a ? { ...configDto(c), datos: recortarDatos(m.businessId, c.datos, a) } : configDto(c);
  }

  // ─── Gastos y adelantos (Ganancias de Turnos) ─────────────────────────────
  // Con `reservas.view` alcanza: cada uno anota sus propios gastos. Lo del negocio lo cuida el servicio, por rol.

  @Get('movimientos')
  @RequirePermission('reservas.view')
  async listarMovimientos(@CurrentBusiness() ctx: AuthContext, @Query() q: ListarMovimientosQueryDto) {
    return this.movimientos.listar(assertMemberContext(ctx), q.modulo, q.desde, q.hasta);
  }

  @Post('movimientos')
  @RequirePermission('reservas.view')
  async crearMovimiento(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearMovimientoDto) {
    return this.movimientos.crear(assertMemberContext(ctx), dto);
  }

  @Delete('movimientos/:id')
  @RequirePermission('reservas.view')
  async borrarMovimiento(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Query() q: ModuloQueryDto) {
    return this.movimientos.borrar(assertMemberContext(ctx), q.modulo, id);
  }

  // ─── Recursos y servicios ─────────────────────────────────────────────────

  @Get('recursos')
  @RequirePermission('reservas.view')
  async recursos(@CurrentBusiness() ctx: AuthContext, @Query() q: ListarCatalogoQueryDto) {
    const m = assertMemberContext(ctx);
    return (await this.catalogo.recursos(m.businessId, q.modulo, q.inactivos === 'true')).map(recursoDto);
  }

  @Post('recursos')
  @RequirePermission('reservas.config')
  async crearRecurso(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpsertRecursoDto) {
    const m = assertMemberContext(ctx);
    this.alcance.exigeAlguno(await this.alcance.de(m, dto.modulo), 'equipo.editar', 'config.editar');
    return recursoDto(await this.catalogo.crearRecurso(m.businessId, m.memberId, dto));
  }

  @Put('recursos/:id')
  @RequirePermission('reservas.config')
  async editarRecurso(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: UpsertRecursoDto) {
    const m = assertMemberContext(ctx);
    this.alcance.exigeAlguno(await this.alcance.de(m, dto.modulo), 'equipo.editar', 'config.editar');
    return recursoDto(await this.catalogo.editarRecurso(m.businessId, m.memberId, id, dto));
  }

  @Delete('recursos/:id')
  @RequirePermission('reservas.config')
  async borrarRecurso(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    if (!this.alcance.completo(m)) this.alcance.exigeAlguno(await this.alcance.de(m, (await this.catalogo.recurso(m.businessId, id)).modulo), 'equipo.editar', 'config.editar');
    return this.catalogo.borrarRecurso(m.businessId, m.memberId, id);
  }

  @Get('servicios')
  @RequirePermission('reservas.view')
  async servicios(@CurrentBusiness() ctx: AuthContext, @Query() q: ListarCatalogoQueryDto) {
    const m = assertMemberContext(ctx);
    return (await this.catalogo.servicios(m.businessId, q.modulo, q.inactivos === 'true')).map(servicioDto);
  }

  @Post('servicios')
  @RequirePermission('reservas.config')
  async crearServicio(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpsertServicioDto) {
    const m = assertMemberContext(ctx);
    this.alcance.exige(await this.alcance.de(m, dto.modulo), 'servicios.editar');
    return servicioDto(await this.catalogo.crearServicio(m.businessId, m.memberId, dto));
  }

  @Put('servicios/:id')
  @RequirePermission('reservas.config')
  async editarServicio(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: UpsertServicioDto) {
    const m = assertMemberContext(ctx);
    this.alcance.exige(await this.alcance.de(m, dto.modulo), 'servicios.editar');
    return servicioDto(await this.catalogo.editarServicio(m.businessId, m.memberId, id, dto));
  }

  @Delete('servicios/:id')
  @RequirePermission('reservas.config')
  async borrarServicio(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    if (!this.alcance.completo(m)) this.alcance.exige(await this.alcance.de(m, (await this.catalogo.servicio(m.businessId, id)).modulo), 'servicios.editar');
    return this.catalogo.borrarServicio(m.businessId, m.memberId, id);
  }

  // ─── Bloqueos ─────────────────────────────────────────────────────────────

  @Get('bloqueos')
  @RequirePermission('reservas.view')
  bloqueos(@CurrentBusiness() ctx: AuthContext, @Query() q: ListarBloqueosQueryDto) {
    const m = assertMemberContext(ctx);
    return this.catalogo.bloqueos(m.businessId, q.modulo, q.desde, q.hasta);
  }

  // Cerrar un día o una semana es del día a día: lo hace quien gestiona las reservas (un encargado),
  // no solo quien configura el negocio.
  @Post('bloqueos')
  @RequirePermission('reservas.manage')
  async crearBloqueo(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearBloqueoDto) {
    const m = assertMemberContext(ctx);
    this.alcance.exigeBloquear(await this.alcance.de(m, dto.modulo), dto.recursoId ?? null);
    return this.catalogo.crearBloqueo(m.businessId, m.memberId, dto);
  }

  @Delete('bloqueos/:id')
  @RequirePermission('reservas.manage')
  async borrarBloqueo(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    if (!this.alcance.completo(m)) {
      const b = await this.catalogo.bloqueoOFalla(m.businessId, id);
      this.alcance.exigeBloquear(await this.alcance.de(m, b.modulo), b.recursoId);
    }
    return this.catalogo.borrarBloqueo(m.businessId, m.memberId, id);
  }

  // ─── Calendarios externos (Airbnb) ────────────────────────────────────────

  @Get('calendarios')
  @RequirePermission('reservas.view')
  calendarios(@CurrentBusiness() ctx: AuthContext, @Query() q: ModuloQueryDto) {
    const m = assertMemberContext(ctx);
    return this.calendariosExternos.listar(m.businessId, q.modulo);
  }

  /** Conecta el calendario y lo baja en el momento: la respuesta ya trae si el enlace sirvió. */
  @Post('calendarios')
  @RequirePermission('reservas.config')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async conectarCalendario(@CurrentBusiness() ctx: AuthContext, @Body() dto: ConectarCalendarioDto) {
    const m = assertMemberContext(ctx);
    this.alcance.exige(await this.alcance.de(m, dto.modulo), 'config.editar');
    return this.calendariosExternos.conectar(m.businessId, m.memberId, { modulo: dto.modulo, recursoId: dto.recursoId, nombre: dto.nombre ?? 'Airbnb', url: dto.url });
  }

  @Delete('calendarios/:id')
  @RequirePermission('reservas.config')
  desconectarCalendario(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    return this.calendariosExternos.desconectar(m.businessId, m.memberId, id);
  }

  /** "Sincronizar ahora". Con tope: cada pedido le pega a Airbnb. */
  @Post('calendarios/:id/sincronizar')
  @RequirePermission('reservas.manage')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  sincronizarCalendario(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    return this.calendariosExternos.sincronizar(m.businessId, id);
  }

  // ─── Disponibilidad ───────────────────────────────────────────────────────

  @Get('disponibilidad')
  @RequirePermission('reservas.view')
  disponibilidadDelDia(@CurrentBusiness() ctx: AuthContext, @Query() q: DisponibilidadQueryDto) {
    const m = assertMemberContext(ctx);
    return this.disponibilidad.delDia(m.businessId, q, 'panel');
  }

  @Get('disponibilidad/rango')
  @RequirePermission('reservas.view')
  disponibilidadRango(@CurrentBusiness() ctx: AuthContext, @Query() q: DisponibilidadRangoQueryDto) {
    const m = assertMemberContext(ctx);
    return this.disponibilidad.rango(m.businessId, q, 'panel');
  }

  @Get('disponibilidad/noches')
  @RequirePermission('reservas.view')
  disponibilidadNoches(@CurrentBusiness() ctx: AuthContext, @Query() q: DisponibilidadRangoQueryDto) {
    const m = assertMemberContext(ctx);
    return this.disponibilidad.noches(m.businessId, q);
  }

  // ─── Reservas ─────────────────────────────────────────────────────────────

  @Get('resumen')
  @RequirePermission('reservas.view')
  async resumen(@CurrentBusiness() ctx: AuthContext, @Query() q: ResumenQueryDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, q.modulo);
    // Las mismas agendas que la lista: el panel compara las dos para saber si quedó vieja.
    const ve = a ? (recursoId: string) => llega(veTurnos(a), a, recursoId) : undefined;
    return this.reservas.resumen(m.businessId, q.modulo, q.desde, q.hasta, ve);
  }

  /** Quienes reservaron, con todo su historial (Clientes del panel de Turnos). Antes de `:id`: si no, "clientes" sería un id. */
  @Get('clientes')
  @RequirePermission('reservas.view')
  async clientes(@CurrentBusiness() ctx: AuthContext, @Query() q: ModuloQueryDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, q.modulo);
    if (!a) return this.reservas.clientes(m.businessId, q.modulo);
    const de = this.agendaDeClientes(a);
    if (de === null) return [];
    const contacto = a.permisos['clientes.contacto'] !== 'no';
    return (await this.reservas.clientes(m.businessId, q.modulo, de)).map((c) => ({
      ...c,
      clave: clavesTapadas(a) ? taparClave(m.businessId, c.clave) : c.clave,
      telefono: contacto ? c.telefono : taparTelefono(c.telefono),
      email: contacto ? c.email : null,
      gastado: a.permisos['reportes.ver'] === 'no' ? 0 : c.gastado,
    }));
  }

  /** Clientes de Turnos: los agrega, corrige y junta quien los ve a todos con su contacto y maneja la agenda. */
  private async manejaClientes(m: MemberContext): Promise<void> {
    const a = await this.alcance.de(m, 'TURNOS');
    if (a && a.permisos['clientes.ver'] !== 'todo') throw new ForbiddenException('Tu rol no puede cambiar los clientes.');
    this.alcance.exigeTodos(a, 'clientes.contacto', 'agenda.editar');
  }

  @Post('clientes')
  @RequirePermission('reservas.manage')
  async crearCliente(@CurrentBusiness() ctx: AuthContext, @Body() dto: ClienteDto) {
    const m = assertMemberContext(ctx);
    // Con ver clientes y dar turnos alcanza: es lo mismo que cargar a alguien nuevo al darle un turno.
    this.alcance.exigeTodos(await this.alcance.de(m, 'TURNOS'), 'clientes.ver', 'agenda.editar');
    return this.arreglos.crearCliente(m.businessId, m.memberId, dto);
  }

  @Put('clientes')
  @RequirePermission('reservas.manage')
  async editarCliente(@CurrentBusiness() ctx: AuthContext, @Body() dto: EditarClienteDto) {
    const m = assertMemberContext(ctx);
    await this.manejaClientes(m);
    return this.arreglos.editarCliente(m.businessId, m.memberId, dto.clave, dto);
  }

  @Put('clientes/unidos')
  @RequirePermission('reservas.manage')
  async unirClientes(@CurrentBusiness() ctx: AuthContext, @Body() dto: UnirClientesDto) {
    const m = assertMemberContext(ctx);
    await this.manejaClientes(m);
    return this.arreglos.unir(m.businessId, m.memberId, dto);
  }

  /**
   * El Avanzado de Turnos: la tarjeta de fidelidad de cada cliente (por la clave de Clientes cuando hay ficha) y a
   * quiénes les toca volver. Solo para quien ve todo el negocio: con alcance (un empleado), nada.
   */
  @Get('avanzado/tarjetas')
  @RequirePermission('reservas.view')
  async tarjetas(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    if (await this.alcance.de(m, 'TURNOS')) return {};
    return this.avanzado.tarjetas(m.businessId);
  }

  @Get('avanzado/volver')
  @RequirePermission('reservas.view')
  async paraVolver(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    if (await this.alcance.de(m, 'TURNOS')) return [];
    return this.avanzado.paraVolver(m.businessId);
  }

  // ─── Puntos y premios (Avanzado → Tarjeta de fidelidad) ───────────────────
  // Entrega un premio quien maneja la agenda y ve a esa persona: suele ser quien la atendió. Sumar o restar a mano es
  // regalar plata del negocio: el dueño, los administradores y quien puede cambiar la configuración.

  /** Los puntos de alguien de Clientes; `null` si el negocio no los usa o la persona no tiene ficha. */
  @Get('puntos')
  @RequirePermission('reservas.view')
  async puntosDe(@CurrentBusiness() ctx: AuthContext, @Query() q: PuntosQueryDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    if (a) await this.alcance.exigePersona(m, a, await this.puntos.fichas(m.businessId, q.clave));
    const p = await this.puntos.de(m.businessId, q.clave);
    return p && { ...p, puedeCanjear: !a || a.permisos['agenda.editar'] !== 'no', puedeAjustar: !a || a.permisos['config.editar'] !== 'no' };
  }

  @Post('puntos/canje')
  @RequirePermission('reservas.manage')
  async canjearPuntos(@CurrentBusiness() ctx: AuthContext, @Body() dto: CanjearPuntosDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'agenda.editar');
    if (a) await this.alcance.exigePersona(m, a, await this.puntos.fichas(m.businessId, dto.clave));
    return this.puntos.canjear(m.businessId, m.memberId, dto);
  }

  @Post('puntos/ajuste')
  @RequirePermission('reservas.manage')
  async ajustarPuntos(@CurrentBusiness() ctx: AuthContext, @Body() dto: AjustarPuntosDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'config.editar');
    if (a) await this.alcance.exigePersona(m, a, await this.puntos.fichas(m.businessId, dto.clave));
    return this.puntos.ajustar(m.businessId, m.memberId, dto);
  }

  /** Lo que reservó una persona, de lo más nuevo a lo más viejo (la ficha de un cliente). */
  @Get('clientes/historial')
  @RequirePermission('reservas.view')
  async historialDeCliente(@CurrentBusiness() ctx: AuthContext, @Query() q: HistorialClienteQueryDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, q.modulo);
    if (!a) return (await this.reservas.historialDeCliente(m.businessId, q.modulo, q.clave)).map((x) => this.ver(m, x, null));
    const de = this.agendaDeClientes(a);
    if (de === null) return [];
    let clave: string | undefined = q.clave;
    // Con las claves tapadas no se pregunta por un teléfono o un email: solo por la clave que se le dio.
    if (clavesTapadas(a) && taparClave(m.businessId, clave) !== clave) return [];
    if (clave.startsWith(PREFIJO_OCULTA)) clave = (await this.reservas.clientes(m.businessId, q.modulo, de)).find((c) => taparClave(m.businessId, c.clave) === q.clave)?.clave;
    return clave ? (await this.reservas.historialDeCliente(m.businessId, q.modulo, clave, de)).map((x) => this.ver(m, x, a)) : [];
  }

  /** De qué agenda son los clientes que ve: la suya, todas (undefined) o ninguna (null). */
  private agendaDeClientes(a: AlcanceTurnos): string | undefined | null {
    return a.permisos['clientes.ver'] === 'todo' ? undefined : a.permisos['clientes.ver'] === 'propio' ? a.recursoId : null;
  }

  @Get('espera')
  @RequirePermission('reservas.view')
  async espera(@CurrentBusiness() ctx: AuthContext, @Query() q: ListarEsperaQueryDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, q.modulo);
    const filas = (await this.reservas.listarEspera(m.businessId, q.modulo, q.recursoId, q.fecha)).map(esperaDto);
    return a ? filas.filter((e) => llega(a.permisos['agenda.ver'], a, e.recursoId)).map((e) => recortarReserva(m.businessId, e, a)) : filas;
  }

  /** El negocio anota a alguien en la lista de espera de un horario lleno (en el panel, hasta que empieza). */
  @Post('espera')
  @RequirePermission('reservas.manage')
  async anotarEnEspera(@CurrentBusiness() ctx: AuthContext, @Body() dto: AnotarseEnEsperaDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, dto.modulo);
    this.alcance.exige(a, 'agenda.editar', dto.recursoId);
    const { espera } = await this.reservas.anotarseEnEspera(m.businessId, dto, undefined, new Date(), { modo: 'panel', memberId: m.memberId });
    const { posicion } = await this.reservas.posicionEnEspera(m.businessId, espera.tokenAcceso);
    return { ...(a ? recortarReserva(m.businessId, esperaDto(espera), a) : esperaDto(espera)), posicion };
  }

  /** "Darle el lugar": la persona pasa de la lista a una reserva confirmada, si entra. */
  @Post('espera/:id/lugar')
  @RequirePermission('reservas.manage')
  async darLugar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enEspera(m, id);
    return this.ver(m, await this.reservas.darLugarDesdeEspera(m.businessId, id, m.memberId), a);
  }

  @Delete('espera/:id')
  @RequirePermission('reservas.manage')
  async quitarDeEspera(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    await this.alcance.enEspera(m, id);
    return this.reservas.salirDeEspera(m.businessId, { id }, m.memberId);
  }

  private pagina<T extends { data: Reserva[] }>(m: MemberContext, r: T, a: AlcanceTurnos | null) {
    return { ...r, data: r.data.map((x) => this.ver(m, x, a)) };
  }

  @Get()
  @RequirePermission('reservas.view')
  async listar(@CurrentBusiness() ctx: AuthContext, @Query() q: ListarReservasQueryDto) {
    const m = assertMemberContext(ctx);
    if (this.alcance.completo(m)) return this.pagina(m, await this.reservas.listar(m.businessId, q), null);
    // Sin decir el módulo no se sabe con qué rol mirar los turnos: van los de los otros.
    if (!q.modulo) return this.pagina(m, await this.reservas.listar(m.businessId, { ...q, menosModulo: 'TURNOS' }), null);
    const a = await this.alcance.de(m, q.modulo);
    if (!a) return this.pagina(m, await this.reservas.listar(m.businessId, q), null);
    const ve = veTurnos(a);
    if (ve === 'no' || (ve === 'propio' && (!a.recursoId || (q.recursoId && q.recursoId !== a.recursoId)))) return { data: [], total: 0, page: q.page ?? 1, limit: q.limit ?? 50 };
    const buscaPor = veQuien(a) !== ve ? 'codigo' as const : a.permisos['clientes.ver'] !== 'todo' || a.permisos['clientes.contacto'] === 'no' ? 'nombre' as const : 'todo' as const;
    return this.pagina(m, await this.reservas.listar(m.businessId, { ...q, ...(ve === 'propio' ? { recursoId: a.recursoId! } : {}), buscaPor }), a);
  }

  @Get(':id')
  @RequirePermission('reservas.view')
  async detalle(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id);
    const r = await this.reservas.porIdOFalla(m.businessId, id);
    const historial = await this.reservas.historial(m.businessId, id);
    return { ...this.ver(m, r, a), historial };
  }

  @Post()
  @RequirePermission('reservas.manage')
  async crear(@CurrentBusiness() ctx: AuthContext, @Body() dto: CrearReservaPanelDto) {
    const m = assertMemberContext(ctx);
    // Un precio a mano es tocar la plata: lo mismo que configurar precios.
    if (dto.precio !== undefined && m.roleName !== 'owner' && !m.permissions.includes('reservas.config')) {
      throw new ForbiddenException('Permiso requerido: reservas.config');
    }
    const a = await this.alcance.de(m, dto.modulo);
    this.alcance.exige(a, 'agenda.editar', dto.recursoId);
    if (dto.precio !== undefined) this.alcance.exige(a, 'servicios.editar');
    // `datos.gimnasio` (con qué se pagó un lugar) lo escribe solo GimnasioService, con sus cuentas: por esta ruta no entra.
    const r = await this.reservas.crear(m.businessId, { ...dto, datos: sinClavesDeModulo(dto.datos) }, {
      estado: dto.estado ?? 'CONFIRMADA', origen: 'PANEL', actor: 'NEGOCIO', memberId: m.memberId,
      cliente: dto.cliente, clienteId: dto.clienteId, clave: dto.clave, notas: dto.notas, notaInterna: dto.notaInterna,
      fueraDeHorario: dto.fueraDeHorario, precioManual: dto.precio,
    });
    return this.ver(m, r, a);
  }

  @Post(':id/confirmar')
  @RequirePermission('reservas.manage')
  async confirmar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: CambioDeEstadoDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    return this.ver(m, await this.reservas.transicionPanel(m.businessId, id, m.memberId, 'CONFIRMADA', dto), a);
  }

  @Post(':id/completar')
  @RequirePermission('reservas.manage')
  async completar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: CambioDeEstadoDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    return this.ver(m, await this.reservas.transicionPanel(m.businessId, id, m.memberId, 'COMPLETADA', dto), a);
  }

  @Post(':id/ausente')
  @RequirePermission('reservas.manage')
  async ausente(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: CambioDeEstadoDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    return this.ver(m, await this.reservas.transicionPanel(m.businessId, id, m.memberId, 'AUSENTE', dto), a);
  }

  @Post(':id/cancelar')
  @RequirePermission('reservas.manage')
  async cancelar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: CancelarDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    const r = await this.reservas.cancelar(m.businessId, { id }, { actor: 'NEGOCIO', memberId: m.memberId, motivo: dto.motivo, mantenerSena: dto.mantenerSena, version: dto.version });
    return { ...this.ver(m, r.reserva, a), sena: r.sena, promovida: r.promovida ? this.ver(m, r.promovida, a) : null };
  }

  @Post(':id/reprogramar')
  @RequirePermission('reservas.manage')
  async reprogramar(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: ReprogramarDto) {
    const m = assertMemberContext(ctx);
    // Un precio a mano, lo mismo que al crear.
    if (dto.precio !== undefined && m.roleName !== 'owner' && !m.permissions.includes('reservas.config')) {
      throw new ForbiddenException('Permiso requerido: reservas.config');
    }
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    if (dto.precio !== undefined) this.alcance.exige(a, 'servicios.editar');
    if (dto.recursoId) this.alcance.exige(a, 'agenda.editar', dto.recursoId);
    return this.ver(m, await this.reservas.reprogramar(m.businessId, { id }, dto, { actor: 'NEGOCIO', memberId: m.memberId }), a);
  }

  @Post(':id/servicio')
  @RequirePermission('reservas.manage')
  async servicioDelTurno(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: CambiarServicioDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    return this.ver(m, await this.reservas.cambiarServicio(m.businessId, id, dto, m.memberId), a);
  }

  @Post(':id/pago')
  @RequirePermission('reservas.manage')
  async pago(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: RegistrarPagoDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'caja.cobrar');
    return this.ver(m, await this.reservas.registrarPago(m.businessId, id, m.memberId, dto), a);
  }

  /** Un cobro cargado por error. */
  @Post(':id/pago/anular')
  @RequirePermission('reservas.manage')
  async anularPago(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: AnularPagoDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'caja.cobrar');
    return this.ver(m, await this.arreglos.anularPago(m.businessId, id, dto.pagoId, m.memberId), a);
  }

  /** Turnos: un descuento o un recargo para este turno. Tocar la plata pide lo mismo que cambiar los precios. */
  @Post(':id/precio')
  @RequirePermission('reservas.manage')
  async precio(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: PrecioDelTurnoDto) {
    const m = assertMemberContext(ctx);
    if (m.roleName !== 'owner' && !m.permissions.includes('reservas.config')) throw new ForbiddenException('Permiso requerido: reservas.config');
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    this.alcance.exige(a, 'servicios.editar');
    return this.ver(m, await this.arreglos.precio(m.businessId, id, dto.precio, m.memberId), a);
  }

  /** Turnos: deshacer un «Atendido» o un «Ausente». */
  @Post(':id/reabrir')
  @RequirePermission('reservas.manage')
  async reabrir(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    return this.ver(m, await this.arreglos.reabrir(m.businessId, id, m.memberId), a);
  }

  /** El enlace personal del turno, para que el negocio se lo mande a quien lo perdió. Quien lo tiene puede cancelarlo: solo para quien maneja la agenda y ve el contacto. */
  @Get(':id/enlace')
  @RequirePermission('reservas.manage')
  async enlace(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    this.alcance.exigeTodos(a, 'clientes.contacto');
    const r = await this.reservas.porIdOFalla(m.businessId, id);
    return { ruta: `${RUTA_MI_RESERVA[r.modulo]}/${r.tokenAcceso}` };
  }

  @Patch(':id/nota')
  @RequirePermission('reservas.manage')
  async nota(@CurrentBusiness() ctx: AuthContext, @Param('id') id: string, @Body() dto: NotaInternaDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.enReserva(m, id, 'agenda.editar');
    return this.ver(m, await this.reservas.nota(m.businessId, id, m.memberId, dto.notaInterna || null), a);
  }
}
