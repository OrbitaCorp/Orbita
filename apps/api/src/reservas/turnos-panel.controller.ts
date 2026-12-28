import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import type { AuthContext, MemberContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { recortarReserva, taparEmail, taparTelefono, type AlcanceTurnos } from './dominio/alcance-turnos';
import { AltaMembresiaDto, AtendidoDto, ClaveQueryDto, EntreFechasDto, PagarMembresiaDto } from './dto/mostrador.dto';
import { ReservasAlcanceService } from './reservas-alcance.service';
import { ReservasMembresiasService } from './reservas-membresias.service';
import { reservaDto } from './reservas.types';
import { TurnosMostradorService } from './turnos-mostrador.service';

// Lo del Avanzado de Turnos que tiene sus propias tablas: las membresías con sus pagos y los pedidos del mostrador.
// Como en ReservasPanelController, cada cuenta del equipo alcanza lo que dice su rol:
// - ver quién tiene membresía: quien ve a esa persona en Clientes.
// - anotar un pago: quien registra cobros.
// - pausar, dar de baja o deshacer un pago: el dueño, los administradores y quien puede cambiar la configuración.
// - los pedidos del mostrador: quien maneja una agenda.
@Controller('turnos')
export class TurnosPanelController {
  constructor(
    private readonly alcance: ReservasAlcanceService,
    private readonly membresias: ReservasMembresiasService,
    private readonly mostrador: TurnosMostradorService,
  ) {}

  private async persona(m: MemberContext, a: AlcanceTurnos | null, clave: string) {
    if (a) await this.alcance.exigePersona(m, a, await this.mostrador.fichas(m.businessId, clave));
  }

  private async deLaPersona(m: MemberContext, a: AlcanceTurnos | null, clave: string) {
    const r = await this.membresias.de(m.businessId, clave);
    if (!r) return null;
    if (r.membresia && a && a.permisos['clientes.contacto'] === 'no') {
      r.membresia.cliente = { ...r.membresia.cliente, telefono: taparTelefono(r.membresia.cliente.telefono), email: taparEmail(r.membresia.cliente.email) };
    }
    return { ...r, puedeCobrar: !a || a.permisos['caja.cobrar'] !== 'no', puedeCambiar: !a || a.permisos['config.editar'] !== 'no' };
  }

  // ─── Membresías ───────────────────────────────────────────────────────────

  @Get('membresias')
  @RequirePermission('reservas.view')
  async lista(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    // Quien ve solo a los suyos la ve en la ficha de cada uno.
    if (a && a.permisos['clientes.ver'] !== 'todo') return [];
    const lista = await this.membresias.listar(m.businessId);
    return a && a.permisos['clientes.contacto'] === 'no' ? lista.map((x) => ({ ...x, cliente: { ...x.cliente, telefono: taparTelefono(x.cliente.telefono), email: taparEmail(x.cliente.email) } })) : lista;
  }

  @Get('membresias/de')
  @RequirePermission('reservas.view')
  async de(@CurrentBusiness() ctx: AuthContext, @Query() q: ClaveQueryDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    await this.persona(m, a, q.clave);
    return this.deLaPersona(m, a, q.clave);
  }

  @Get('membresias/ingresos')
  @RequirePermission('reservas.view')
  async ingresos(@CurrentBusiness() ctx: AuthContext, @Query() q: EntreFechasDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    if (a && a.permisos['ganancias.ver'] !== 'todo') return { total: 0, pagos: [] };
    return this.membresias.ingresos(m.businessId, q.desde, q.hasta);
  }

  /** Le da la membresía sin anotar un pago todavía. */
  @Post('membresias')
  @RequirePermission('reservas.manage')
  async alta(@CurrentBusiness() ctx: AuthContext, @Body() dto: AltaMembresiaDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'caja.cobrar');
    await this.persona(m, a, dto.clave);
    await this.membresias.alta(m.businessId, m.memberId, { clienteId: dto.clave, planId: dto.planId });
    return this.deLaPersona(m, a, dto.clave);
  }

  /** Anota un pago, con el medio que haya sido. Si no tenía membresía, se la da. */
  @Post('membresias/pago')
  @RequirePermission('reservas.manage')
  async pago(@CurrentBusiness() ctx: AuthContext, @Body() dto: PagarMembresiaDto) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'caja.cobrar');
    const pedido = dto.pedidoId ? await this.mostrador.clienteDelPedido(m.businessId, dto.pedidoId) : null;
    const clienteId = pedido?.clienteId ?? dto.clave ?? '';
    // Quien vino a pagar está enfrente: el pedido alcanza aunque no sea un cliente suyo.
    if (!pedido) await this.persona(m, a, clienteId);
    await this.membresias.pagar(m.businessId, m.memberId, {
      clienteId, planId: dto.planId, meses: dto.meses, monto: dto.monto, medio: dto.medio, fecha: dto.fecha, nota: dto.nota,
      clave: pedido?.pagoMp ? `mp:${pedido.pagoMp.id}` : `panel:${dto.intento}`, mpPaymentId: pedido?.pagoMp?.id,
    });
    if (dto.pedidoId) await this.mostrador.membresiaPagada(m.businessId, m.memberId, dto.pedidoId, clienteId);
    return this.deLaPersona(m, a, clienteId);
  }

  @Post('membresias/:id/pausar')
  @RequirePermission('reservas.manage')
  pausar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cambiar(ctx, id, 'pausar');
  }

  @Post('membresias/:id/retomar')
  @RequirePermission('reservas.manage')
  retomar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cambiar(ctx, id, 'retomar');
  }

  @Post('membresias/:id/baja')
  @RequirePermission('reservas.manage')
  baja(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.cambiar(ctx, id, 'baja');
  }

  private async cambiar(ctx: AuthContext, id: string, accion: 'pausar' | 'retomar' | 'baja') {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'config.editar');
    return this.deLaPersona(m, a, (await this.membresias.cambiar(m.businessId, m.memberId, id, accion)).clienteId);
  }

  @Post('membresias/:id/pagos/:pagoId/deshacer')
  @RequirePermission('reservas.manage')
  async deshacer(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Param('pagoId', ParseUUIDPipe) pagoId: string) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'config.editar');
    return this.deLaPersona(m, a, (await this.membresias.deshacerPago(m.businessId, m.memberId, id, pagoId)).clienteId);
  }

  // ─── El mostrador ─────────────────────────────────────────────────────────

  /** Lo que alguien pidió con el QR o en el sitio y espera una respuesta. */
  @Get('mostrador/pedidos')
  @RequirePermission('reservas.view')
  async pedidos(@CurrentBusiness() ctx: AuthContext) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    if (a && a.permisos['agenda.editar'] === 'no') return [];
    const lista = (await this.mostrador.pendientes(m.businessId)).filter((p) => p.tipo !== 'MEMBRESIA' || !a || a.permisos['caja.cobrar'] !== 'no');
    if (!a || a.permisos['clientes.contacto'] !== 'no') return lista;
    return lista.map((p) => ({ ...p, telefono: taparTelefono(p.telefono), email: taparEmail(p.email), cliente: p.cliente && { ...p.cliente, telefono: taparTelefono(p.cliente.telefono) } }));
  }

  private async paraResolver(ctx: AuthContext, recursoId?: string) {
    const m = assertMemberContext(ctx);
    const a = await this.alcance.de(m, 'TURNOS');
    this.alcance.exige(a, 'agenda.editar', recursoId);
    return { m, a };
  }

  @Post('mostrador/pedidos/:id/aceptar')
  @RequirePermission('reservas.manage')
  async aceptar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const { m } = await this.paraResolver(ctx);
    await this.mostrador.aceptar(m.businessId, m.memberId, id);
    return { ok: true };
  }

  @Post('mostrador/pedidos/:id/rechazar')
  @RequirePermission('reservas.manage')
  async rechazar(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const { m } = await this.paraResolver(ctx);
    await this.mostrador.rechazar(m.businessId, m.memberId, id);
    return { ok: true };
  }

  /** Vino sin turno y ya se lo atendió: queda anotado en la agenda. */
  @Post('mostrador/pedidos/:id/atendido')
  @RequirePermission('reservas.manage')
  async atendido(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AtendidoDto) {
    const { m, a } = await this.paraResolver(ctx, dto.recursoId);
    const r = reservaDto(await this.mostrador.atendido(m.businessId, m.memberId, id, dto), { panel: true });
    return a ? recortarReserva(m.businessId, r, a) : r;
  }
}
