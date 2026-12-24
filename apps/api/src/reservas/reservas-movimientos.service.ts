import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { ReservaModulo, ReservaMovimiento } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { alcanceDe, personasDelEquipo, type AlcanceTurnos } from './dominio/alcance-turnos';
import { diasEntre, esFecha, fechaYMinutos } from './dominio/tiempo';
import type { CrearMovimientoDto } from './dto/movimientos.dto';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { TurnosAvisosService } from './turnos-avisos.service';

// Gastos y adelantos de Turnos (pantalla Ganancias). Tres clases y quién ve cada una:
//
//   GASTO_NEGOCIO  insumos, alquiler, servicios. Lo ve quien ve las ganancias de todos y lo anota quien liquida.
//   ADELANTO       lo que se le dio a alguien a cuenta. Lo ve quien ve las ganancias de todos y esa persona; lo anota
//                  quien liquida. Se descuenta de su próxima liquidación (la cuenta la hace el panel).
//   GASTO_PROPIO   lo que gasta cada uno de su bolsillo, para saber cuánto le queda limpio. Lo ve y lo anota SOLO esa
//                  persona: ni el dueño. Es su plata, no la del negocio.

export interface MovimientoDto { id: string; tipo: ReservaMovimiento['tipo']; personaId: string | null; fecha: string; concepto: string; monto: number }

const MAX_DIAS = 400;
const MAX_FILAS = 1_000;

@Injectable()
export class ReservasMovimientosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: ReservasCatalogoService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly turnos?: TurnosAvisosService,
  ) {}

  /** Quién pide: su ficha en el equipo (si tiene) y si ve o maneja la plata de todos. */
  private async quien(m: MemberContext, modulo: ReservaModulo): Promise<{ personaId: string | null; veTodo: boolean; vePropio: boolean; liquida: boolean; datos: unknown }> {
    const [config, cuenta] = await Promise.all([
      this.catalogo.configOFalla(m.businessId, modulo),
      this.prisma.member.findFirst({ where: { id: m.memberId, businessId: m.businessId }, select: { email: true } }),
    ]);
    const a: AlcanceTurnos = alcanceDe(config.datos, { memberId: m.memberId, email: cuenta?.email });
    const completo = m.roleName === 'owner' || m.roleName === 'admin';
    const ganancias = a.permisos['ganancias.ver'];
    return {
      personaId: a.personaId,
      veTodo: completo || ganancias === 'todo',
      vePropio: completo || ganancias !== 'no',
      liquida: completo || a.permisos['ganancias.liquidar'] !== 'no',
      datos: config.datos,
    };
  }

  async listar(m: MemberContext, modulo: ReservaModulo, desde: string, hasta: string): Promise<MovimientoDto[]> {
    if (!esFecha(desde) || !esFecha(hasta) || hasta < desde) throw new BadRequestException('Revisá las fechas.');
    if (diasEntre(desde, hasta) > MAX_DIAS) throw new BadRequestException(`Pedí hasta ${MAX_DIAS} días por vez.`);
    const q = await this.quien(m, modulo);
    if (!q.vePropio) return [];
    const suyo = q.personaId ? [{ tipo: 'GASTO_PROPIO' as const, personaId: q.personaId }] : [];
    const OR = q.veTodo
      ? [{ tipo: { in: ['GASTO_NEGOCIO' as const, 'ADELANTO' as const] } }, ...suyo]
      : q.personaId ? [...suyo, { tipo: 'ADELANTO' as const, personaId: q.personaId }] : [];
    if (!OR.length) return [];
    const filas = await this.prisma.reservaMovimiento.findMany({
      where: { businessId: m.businessId, modulo, fecha: { gte: desde, lte: hasta }, OR },
      orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
      take: MAX_FILAS,
    });
    return filas.map(movimientoDto);
  }

  async crear(m: MemberContext, dto: CrearMovimientoDto, ahora = new Date()): Promise<MovimientoDto> {
    if (!esFecha(dto.fecha)) throw new BadRequestException('Esa fecha no existe.');
    if (dto.fecha > fechaYMinutos(ahora).fecha) throw new BadRequestException('La fecha no puede ser de un día que todavía no llegó.');
    if (diasEntre(dto.fecha, fechaYMinutos(ahora).fecha) > MAX_DIAS) throw new BadRequestException('Esa fecha es de hace demasiado tiempo.');
    const q = await this.quien(m, dto.modulo);
    let personaId: string | null = null;
    if (dto.tipo === 'GASTO_PROPIO') {
      if (!q.vePropio || !q.personaId) throw new ForbiddenException('Para anotar tus gastos tenés que estar en el equipo del negocio.');
      personaId = q.personaId;
    } else {
      if (!q.liquida) throw new ForbiddenException('Tu rol no te deja anotar los gastos del negocio ni los adelantos.');
      if (dto.tipo === 'ADELANTO') {
        const persona = personasDelEquipo(q.datos).find((p) => p.id === dto.personaId);
        if (!persona) throw new BadRequestException('Elegí a quién le diste el adelanto.');
        personaId = persona.id;
      }
    }
    const creado = await this.prisma.reservaMovimiento.create({
      data: { businessId: m.businessId, modulo: dto.modulo, tipo: dto.tipo, personaId, fecha: dto.fecha, concepto: dto.concepto, monto: dto.monto, creadoPorMemberId: m.memberId },
    });
    // Un gasto propio es privado: no va a la auditoría del negocio, que la lee el dueño.
    if (dto.tipo !== 'GASTO_PROPIO') {
      await this.audit?.registrar({
        businessId: m.businessId, memberId: m.memberId, entityType: 'reserva_movimiento', entityId: creado.id, action: 'CREATE',
        changes: [{ field: 'monto', before: null, after: dto.monto }, { field: 'concepto', before: null, after: dto.concepto }],
      });
    }
    if (dto.tipo === 'ADELANTO' && personaId) await this.turnos?.adelanto(m.businessId, personaId, dto.monto, dto.fecha, m.memberId);
    return movimientoDto(creado);
  }

  async borrar(m: MemberContext, modulo: ReservaModulo, id: string): Promise<{ ok: true }> {
    const q = await this.quien(m, modulo);
    const fila = await this.prisma.reservaMovimiento.findFirst({ where: { id, businessId: m.businessId, modulo } });
    const suyo = fila?.tipo === 'GASTO_PROPIO' && !!q.personaId && fila.personaId === q.personaId;
    // Un gasto propio de otra persona no se le dice a nadie que existe.
    if (!fila || (fila.tipo === 'GASTO_PROPIO' ? !suyo : !q.vePropio)) throw new NotFoundException('Ese movimiento no existe.');
    if (!suyo && !q.liquida) throw new ForbiddenException('Tu rol no te deja borrar los gastos del negocio ni los adelantos.');
    await this.prisma.reservaMovimiento.deleteMany({ where: { id, businessId: m.businessId } });
    if (!suyo) {
      await this.audit?.registrar({
        businessId: m.businessId, memberId: m.memberId, entityType: 'reserva_movimiento', entityId: id, action: 'DELETE',
        changes: [{ field: 'monto', before: Number(fila.monto), after: null }, { field: 'concepto', before: fila.concepto, after: null }],
      });
    }
    return { ok: true };
  }
}

export function movimientoDto(f: ReservaMovimiento): MovimientoDto {
  return { id: f.id, tipo: f.tipo, personaId: f.personaId, fecha: f.fecha, concepto: f.concepto, monto: Number(f.monto) };
}
