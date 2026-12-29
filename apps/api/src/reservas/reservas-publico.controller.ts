import { Body, Controller, Delete, ForbiddenException, Get, Header, Headers, NotFoundException, Optional, Param, Post, Query, UnprocessableEntityException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { OptionalAuth } from '../common/decorators/optional-auth.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { assertCustomerContext } from '../common/utils/assert-customer-context';
import { IpDelCliente } from '../common/decorators/ip-del-cliente.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { PrismaService } from '../prisma/prisma.service';
import { StorefrontService } from '../storefront/storefront.service';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { DisponibilidadService } from './disponibilidad.service';
import { ReservasService } from './reservas.service';
import { ReservasCalendariosService } from './calendarios/reservas-calendarios.service';
import { RetencionesPorIp } from './retenciones-por-ip';
import { esToken } from './dominio/codigos';
import { ReservasSenaService } from './reservas-sena.service';
import { ReservasAvanzadoService } from './reservas-avanzado.service';
import { ReservasPuntosService } from './reservas-puntos.service';
import { ReservasMembresiasService } from './reservas-membresias.service';
import { TurnosMostradorService } from './turnos-mostrador.service';
import { ReservasAvisosService } from './reservas-avisos.service';
import { marcaDe } from './dominio/membresias-turnos';
import { tieneAvanzadoDeTurnos } from '../subscriptions/limites-turnos';
import { MisReservasQueryDto, ModuloQueryDto } from './dto/comunes.dto';
import {
  AnotarseEnEsperaDto, CambiarMiServicioDto, CancelarDto, ConfirmarRetenidaDto, ConfirmarSenaDto, DisponibilidadQueryDto, DisponibilidadRangoQueryDto, ReprogramarDto, ReservarDto, RetenerDto,
} from './dto/reservas.dto';
import { configPublicaDto, recursoDto, reservaDto, servicioDto } from './reservas.types';

// El sitio de un negocio (<slug>.orbita.site): ver qué se puede reservar,
// retener un lugar, confirmarlo, y después ver, cancelar o reprogramar la
// propia reserva con el token del enlace personal. Sin login; con sesión de
// cliente (@OptionalAuth) la reserva queda vinculada a su cuenta.
//
// - Las lecturas y las reservas nuevas piden el sitio abierto (publicado y
//   sin pausar), como el catálogo de Tienda.
// - "Mi reserva" (ver, cancelar, reprogramar) funciona aunque el negocio esté
//   pausado: quien ya reservó tiene que poder manejar lo suyo.
// - El token es el secreto: nada se busca por código ni por teléfono.
@Controller('storefront/:slug/reservas')
export class ReservasPublicoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storefront: StorefrontService,
    private readonly catalogo: ReservasCatalogoService,
    private readonly disponibilidad: DisponibilidadService,
    private readonly reservas: ReservasService,
    private readonly calendarios: ReservasCalendariosService,
    private readonly sena: ReservasSenaService,
    private readonly retenciones: RetencionesPorIp,
    // La tarjeta de fidelidad en "Mi turno". Opcional para los tests que arman el controller a mano.
    @Optional() private readonly avanzado?: ReservasAvanzadoService,
    @Optional() private readonly puntos?: ReservasPuntosService,
    @Optional() private readonly membresias?: ReservasMembresiasService,
    @Optional() private readonly mostrador?: TurnosMostradorService,
    // Dónde es el turno: lo mismo que dicen los correos.
    @Optional() private readonly avisos?: ReservasAvisosService,
  ) {}

  /** El negocio del slug, si existe y está publicado y sin pausar. */
  private async negocioAbierto(slug: string): Promise<string> {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { isActive: true, isPaused: true } });
    if (!b?.isActive) throw new NotFoundException('Negocio no encontrado');
    if (b.isPaused) throw new UnprocessableEntityException('Este negocio está pausado temporalmente: no se pueden hacer reservas ahora.');
    return businessId;
  }

  /** El cliente logueado en ESTE negocio, si hay; un token de otra tienda se ignora. */
  private clienteDe(ctx: AuthContext | undefined, businessId: string): string | undefined {
    return ctx?.type === 'customer' && ctx.businessId === businessId && !ctx.readOnly ? ctx.customerId : undefined;
  }

  private token(t: string): string {
    if (!esToken(t)) throw new NotFoundException('Esa reserva no existe.');
    return t;
  }

  // ─── Qué hay ──────────────────────────────────────────────────────────────

  @Get('config')
  @Public()
  async config(@Param('slug') slug: string, @Query() q: ModuloQueryDto) {
    const businessId = await this.negocioAbierto(slug);
    const c = await this.catalogo.configOFalla(businessId, q.modulo);
    if (!c.activo) throw new NotFoundException('Las reservas online están pausadas por el momento.');
    const dto = configPublicaDto(c);
    // El catálogo es del Avanzado de Turnos: sin él no se muestra (queda guardado por si lo contrata).
    if (c.modulo === 'TURNOS' && dto.publico?.catalogo && !(await tieneAvanzadoDeTurnos(this.prisma, businessId))) {
      const { catalogo: _c, ...publico } = dto.publico;
      dto.publico = publico;
    }
    // senaOnline, ya resuelto: solo si además tiene Mercado Pago conectado.
    // Los planes de membresía que se ofrecen (Avanzado de Turnos): la portada los muestra.
    const membresias = c.modulo === 'TURNOS' ? ((await this.membresias?.publicas(businessId, c.datos)) ?? null) : null;
    return { ...dto, membresias, senaOnline: c.senaOnline && (await this.sena.cobraOnline(businessId, c.modulo)) };
  }

  @Get('recursos')
  @Public()
  async recursos(@Param('slug') slug: string, @Query() q: ModuloQueryDto) {
    const businessId = await this.negocioAbierto(slug);
    await this.catalogo.configOFalla(businessId, q.modulo);
    return (await this.catalogo.recursos(businessId, q.modulo)).map((r) => {
      const { memberId: _m, ...publico } = recursoDto(r);
      return publico;
    });
  }

  @Get('servicios')
  @Public()
  async servicios(@Param('slug') slug: string, @Query() q: ModuloQueryDto) {
    const businessId = await this.negocioAbierto(slug);
    await this.catalogo.configOFalla(businessId, q.modulo);
    return (await this.catalogo.servicios(businessId, q.modulo)).filter((s) => s.reservableOnline).map(servicioDto);
  }

  @Get('disponibilidad')
  @Public()
  async disponibilidadDelDia(@Param('slug') slug: string, @Query() q: DisponibilidadQueryDto) {
    const businessId = await this.negocioAbierto(slug);
    const { salvo: _s, mi, ...resto } = q;
    return this.disponibilidad.delDia(businessId, { ...resto, salvo: await this.suTurno(businessId, mi) }, 'publico');
  }

  @Get('disponibilidad/rango')
  @Public()
  async disponibilidadRango(@Param('slug') slug: string, @Query() q: DisponibilidadRangoQueryDto) {
    const businessId = await this.negocioAbierto(slug);
    const { mi, ...resto } = q;
    return this.disponibilidad.rango(businessId, { ...resto, salvo: await this.suTurno(businessId, mi) }, 'publico');
  }

  /** El id del turno que la persona está cambiando, solo con su enlace personal: nadie prueba con el id de otro. */
  private async suTurno(businessId: string, token: string | undefined): Promise<string | undefined> {
    return token ? (await this.reservas.porTokenOFalla(businessId, this.token(token))).id : undefined;
  }

  @Get('disponibilidad/noches')
  @Public()
  async disponibilidadNoches(@Param('slug') slug: string, @Query() q: DisponibilidadRangoQueryDto) {
    const businessId = await this.negocioAbierto(slug);
    return this.disponibilidad.noches(businessId, q);
  }

  /**
   * El calendario .ics de una propiedad, para que Airbnb lo importe:
   * /storefront/<slug>/reservas/ical/<id del recurso>.ics (Airbnb exige que la
   * URL termine en .ics). Solo noches ocupadas, sin datos de nadie: lo mismo
   * que disponibilidad/noches. Responde aunque el negocio esté pausado: las
   * noches siguen tomadas.
   */
  @Get('ical/:archivo')
  @Public()
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async ical(@Param('slug') slug: string, @Param('archivo') archivo: string): Promise<string> {
    const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.ics$/i.exec(archivo);
    if (!m) throw new NotFoundException('Ese calendario no existe.');
    const businessId = await this.storefront.resolveBusinessId(slug);
    return this.calendarios.feed(businessId, m[1]);
  }

  // ─── Reservar ─────────────────────────────────────────────────────────────

  /**
   * Paso 1: tomar el lugar. Devuelve la reserva RETENIDA con su token y hasta cuándo vale. `ahora` es la hora del
   * servidor: el sitio mide con ella cuánto le queda al lugar guardado, aunque el reloj del celular esté corrido.
   * En Gimnasio, cada visitante tiene a lo sumo RetencionesPorIp.MAXIMO lugares guardados sin confirmar a la vez.
   */
  @Post('retener')
  @OptionalAuth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async retener(@Param('slug') slug: string, @CurrentBusiness() ctx: AuthContext | undefined, @IpDelCliente() ip: string | undefined, @Body() dto: RetenerDto) {
    const businessId = await this.negocioAbierto(slug);
    this.retenciones.verificar(dto.modulo, businessId, ip);
    const r = await this.reservas.retener(businessId, dto, dto.clave, dto.notas, this.clienteDe(ctx, businessId));
    if (r.estado === 'RETENIDA') this.retenciones.anotar(r.modulo, businessId, ip, r.tokenAcceso, r.retenidaHasta);
    return { ...reservaDto(r, { panel: false }), token: r.tokenAcceso, ahora: new Date().toISOString() };
  }

  /** Paso 2: confirmar la retenida con los datos de la persona. */
  @Post('mi/:token/confirmar')
  @OptionalAuth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async confirmar(@Param('slug') slug: string, @Param('token') token: string, @CurrentBusiness() ctx: AuthContext | undefined, @Body() dto: ConfirmarRetenidaDto) {
    const businessId = await this.negocioAbierto(slug);
    const r = await this.reservas.confirmarRetenida(businessId, this.token(token), dto.cliente, dto.notas, this.clienteDe(ctx, businessId));
    this.retenciones.olvidar(token);
    return { ...reservaDto(r, { panel: false }), token: r.tokenAcceso, ahora: new Date().toISOString() };
  }

  /** En un paso: reservar con los datos ya cargados (nace confirmada o pendiente según el negocio). */
  @Post('reservar')
  @OptionalAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async reservar(@Param('slug') slug: string, @CurrentBusiness() ctx: AuthContext | undefined, @Body() dto: ReservarDto) {
    const businessId = await this.negocioAbierto(slug);
    const r = await this.reservas.reservar(businessId, dto, dto.clave, dto.cliente, dto.notas, this.clienteDe(ctx, businessId));
    return { ...reservaDto(r, { panel: false }), token: r.tokenAcceso };
  }

  // ─── Mis turnos (con la sesión del cliente) ───────────────────────────────
  // Sin @Public() ni @OptionalAuth(): sin sesión es un 401, que es lo que hace
  // que el sitio renueve un acceso vencido en vez de seguir como anónimo.

  /** La cuenta de la sesión, si es un cliente de ESTE negocio. */
  private cuentaDe(ctx: AuthContext, businessId: string): string {
    const { customerId, businessId: suyo } = assertCustomerContext(ctx);
    if (suyo !== businessId) throw new ForbiddenException('Tu cuenta es de otro negocio.');
    return customerId;
  }

  /** Las reservas que el cliente guardó en su cuenta. Como "mi reserva", se ven aunque el negocio esté pausado. */
  @Get('mias')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async mias(@Param('slug') slug: string, @CurrentBusiness() ctx: AuthContext, @Query() q: MisReservasQueryDto) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    return this.reservas.misReservas(businessId, this.cuentaDe(ctx, businessId), q.modulo, q.pagina);
  }

  /** Guarda en la cuenta de la sesión la reserva de este enlace personal. */
  @Post('mi/:token/guardar')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async guardar(@Param('slug') slug: string, @Param('token') token: string, @CurrentBusiness() ctx: AuthContext) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    return this.reservas.guardarEnCuenta(businessId, this.token(token), this.cuentaDe(ctx, businessId));
  }

  // ─── Mi reserva ───────────────────────────────────────────────────────────

  @Get('mi/:token')
  @Public()
  async miReserva(@Param('slug') slug: string, @Param('token') token: string) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const r = await this.reservas.porTokenOFalla(businessId, this.token(token));
    const [config, recurso, negocio, donde] = await Promise.all([
      this.catalogo.configOFalla(businessId, r.modulo),
      this.prisma.reservaRecurso.findFirst({ where: { id: r.recursoId, businessId }, select: { id: true, nombre: true, tipo: true } }),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true } }),
      r.modulo === 'TURNOS' ? this.avisos?.donde(r) : null,
    ]);
    return {
      reserva: reservaDto(r, { panel: false }),
      politica: this.reservas.politica(r, config, new Date()),
      recurso,
      negocio: { nombre: negocio?.name ?? '' },
      // Turnos: la dirección del local, para llegar y para el calendario. null si es a domicilio o no la cargó.
      direccion: donde?.tipo === 'local' ? donde.direccion : null,
      // Si alguna cuenta la guardó (nunca cuál): el enlace lo abre cualquiera que lo tenga.
      guardada: !!r.cuentaId,
      // Si se puede pagar la seña online desde acá (y cuánto falta).
      senaOnline: ReservasSenaService.falta(r) > 0 && (r.estado === 'PENDIENTE' || r.estado === 'CONFIRMADA') && (await this.sena.cobraOnline(businessId, r.modulo)),
      // La tarjeta de fidelidad de la persona (Turnos, si el negocio la usa): solo cuántos sellos lleva y si este turno es el de premio.
      fidelidad: r.modulo === 'TURNOS' ? ((await this.avanzado?.tarjetaDeReserva(businessId, r)) ?? null) : null,
      // O sus puntos, si el negocio eligió puntos y premios: es una cosa o la otra.
      puntos: r.modulo === 'TURNOS' ? ((await this.puntos?.deReserva(businessId, r)) ?? null) : null,
      // Su membresía por mes, y si este turno está incluido.
      membresia: r.modulo === 'TURNOS' ? ((await this.membresias?.mia(businessId, r.clienteId)) ?? null) : null,
      conMembresia: this.conMembresia(r.datos),
      // Para dejar una reseña en Google: a todos los que se atendieron, sin preguntar antes si les gustó.
      resena: r.modulo === 'TURNOS' && r.estado === 'COMPLETADA' ? (await this.mostrador?.resena(businessId, config.datos)) || null : null,
    };
  }

  private conMembresia(datos: unknown): { incluido: boolean; descuento: number; precioLista: number } | null {
    const m = marcaDe(datos);
    return m ? { incluido: !!m.renglon, descuento: m.descuento ?? 0, precioLista: m.precioLista } : null;
  }

  /** El link de Mercado Pago para pagar lo que falta de la seña. Vuelve al enlace personal (/mi-turno/<token> en Turnos). */
  @Post('mi/:token/sena')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async pagarSena(@Param('slug') slug: string, @Param('token') token: string, @Headers('origin') origin?: string) {
    const businessId = await this.negocioAbierto(slug);
    const r = await this.reservas.porTokenOFalla(businessId, this.token(token));
    return this.sena.pagar(businessId, r, origin);
  }

  /** Al volver de Mercado Pago: acredita el pago sin esperar el aviso (MP decide si está aprobado). */
  @Post('mi/:token/sena/confirmar')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async confirmarSena(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: ConfirmarSenaDto) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const r = await this.reservas.porTokenOFalla(businessId, this.token(token));
    const acreditada = await this.sena.acreditar(businessId, r.id, dto.pago);
    const final = await this.reservas.porTokenOFalla(businessId, r.tokenAcceso);
    return { acreditada, reserva: reservaDto(final, { panel: false }) };
  }

  @Post('mi/:token/cancelar')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async cancelar(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: CancelarDto) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const r = await this.reservas.cancelar(businessId, { token: this.token(token) }, { actor: 'CLIENTE', motivo: dto.motivo, version: dto.version });
    this.retenciones.olvidar(token);
    return { ...reservaDto(r.reserva, { panel: false }), sena: r.sena };
  }

  /** Turnos: avisa que no va cuando ya pasó el plazo para cancelar. El negocio recupera el horario y la seña no vuelve. */
  @Post('mi/:token/no-voy')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async noVoy(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: CancelarDto) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const motivo = ['Avisó que no va, con el plazo para cancelar vencido.', dto.motivo].filter(Boolean).join(' ').slice(0, 300);
    const r = await this.reservas.cancelar(businessId, { token: this.token(token) }, { actor: 'CLIENTE', motivo, version: dto.version, aunqueTarde: true });
    return { ...reservaDto(r.reserva, { panel: false }), sena: r.sena };
  }

  @Post('mi/:token/reprogramar')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async reprogramar(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: ReprogramarDto) {
    const businessId = await this.negocioAbierto(slug);
    const { fueraDeHorario: _f, precio: _p, ...cambio } = dto;
    return reservaDto(await this.reservas.reprogramar(businessId, { token: this.token(token) }, cambio, { actor: 'CLIENTE' }), { panel: false });
  }

  /** Turnos: el mismo turno con otro servicio, a la misma hora. Cuenta como uno de sus cambios. */
  @Post('mi/:token/servicio')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async cambiarServicio(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: CambiarMiServicioDto) {
    const businessId = await this.negocioAbierto(slug);
    const r = await this.reservas.porTokenOFalla(businessId, this.token(token));
    return reservaDto(await this.reservas.cambiarServicio(businessId, r.id, dto, null), { panel: false });
  }

  // ─── Lista de espera ──────────────────────────────────────────────────────

  @Post('espera')
  @OptionalAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async anotarse(@Param('slug') slug: string, @CurrentBusiness() ctx: AuthContext | undefined, @Body() dto: AnotarseEnEsperaDto) {
    const businessId = await this.negocioAbierto(slug);
    const { espera: e, yaEstaba } = await this.reservas.anotarseEnEspera(businessId, dto, this.clienteDe(ctx, businessId));
    const { posicion } = await this.reservas.posicionEnEspera(businessId, e.tokenAcceso);
    // El enlace personal se entrega una sola vez, al anotarse. Si llegan el mail o el celular de
    // alguien que ya estaba en la lista (la misma persona de nuevo, o cualquiera que los conozca),
    // se contesta que ya está y en qué lugar, pero el enlace no se repite: con él se la saca de la
    // lista y, cuando toma el lugar, se llega a su reserva. El sitio guarda el que recibió la
    // primera vez; si lo perdió, el negocio la saca desde el panel.
    return { id: e.id, token: yaEstaba ? null : e.tokenAcceso, yaEstaba, estado: e.estado, posicion, inicio: e.inicio.toISOString(), fin: e.fin.toISOString() };
  }

  @Get('espera/:token')
  @Public()
  async miEspera(@Param('slug') slug: string, @Param('token') token: string) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    const { espera, posicion, reserva } = await this.reservas.posicionEnEspera(businessId, this.token(token));
    // Qué clase (u horario) se espera, como en "mi reserva": el enlace personal lo muestra aunque el negocio esté pausado.
    const recurso = await this.prisma.reservaRecurso.findFirst({ where: { id: espera.recursoId, businessId }, select: { id: true, nombre: true, tipo: true } });
    return {
      id: espera.id, estado: espera.estado, posicion, inicio: espera.inicio.toISOString(), fin: espera.fin.toISOString(),
      reserva: reserva ? { ...reservaDto(reserva, { panel: false }), token: reserva.tokenAcceso } : null,
      recurso,
    };
  }

  @Delete('espera/:token')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async salir(@Param('slug') slug: string, @Param('token') token: string) {
    const businessId = await this.storefront.resolveBusinessId(slug);
    return this.reservas.salirDeEspera(businessId, { token: this.token(token) });
  }
}
