import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ReservaModulo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { alcanceDe, cambiaDatos, CambioSinPermiso, llega, unirDatos, veQuien, veTurnos, type AlcanceTurnos, type PermisoTurnos } from './dominio/alcance-turnos';
import type { UpsertConfigDto } from './dto/catalogo.dto';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { ReservasService } from './reservas.service';

/** Lo que se le dice a quien no puede, por permiso. */
const NO_PUEDE: Partial<Record<PermisoTurnos, string>> = {
  'agenda.editar': 'Tu rol no te deja cambiar esa agenda.',
  'caja.cobrar': 'Tu rol no te deja registrar cobros.',
  'clientes.ver': 'Tu rol no te deja ver los clientes.',
  'servicios.editar': 'Tu rol no te deja cambiar servicios ni precios.',
  'equipo.editar': 'Tu rol no te deja cambiar el equipo.',
  'config.editar': 'Tu rol no te deja cambiar la configuración.',
};

// Qué alcanza en Turnos la cuenta que pide, según su ficha del equipo
// (dominio/alcance-turnos.ts tiene las reglas). `null` es sin límite: el dueño y
// los administradores, y todo lo que no es Turnos (Alquileres y Gimnasio
// siguen con los tres permisos de reservas y nada más).
@Injectable()
export class ReservasAlcanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: ReservasCatalogoService,
    private readonly reservas: ReservasService,
  ) {}

  completo(m: MemberContext): boolean {
    return m.roleName === 'owner' || m.roleName === 'admin';
  }

  async de(m: MemberContext, modulo: ReservaModulo): Promise<AlcanceTurnos | null> {
    if (modulo !== 'TURNOS' || this.completo(m)) return null;
    const [config, cuenta] = await Promise.all([
      this.catalogo.config(m.businessId, modulo),
      this.prisma.member.findFirst({ where: { id: m.memberId, businessId: m.businessId }, select: { email: true } }),
    ]);
    return alcanceDe(config?.datos, { memberId: m.memberId, email: cuenta?.email });
  }

  /** Corta con 403 si el rol no tiene el permiso (en esa agenda, si se dice cuál). */
  exige(a: AlcanceTurnos | null, permiso: PermisoTurnos, recursoId?: string | null): void {
    if (!a) return;
    const alcance = a.permisos[permiso];
    if (recursoId === undefined ? alcance === 'no' : !llega(alcance, a, recursoId)) throw new ForbiddenException(NO_PUEDE[permiso] ?? 'Tu rol no te deja hacer eso.');
  }

  /** Lo mismo con varios: hacen falta todos. */
  exigeTodos(a: AlcanceTurnos | null, ...permisos: PermisoTurnos[]): void {
    for (const p of permisos) this.exige(a, p);
  }

  /** Lo mismo con varios: alcanza con tener uno. */
  exigeAlguno(a: AlcanceTurnos | null, ...permisos: PermisoTurnos[]): void {
    if (a && permisos.every((p) => a.permisos[p] === 'no')) this.exige(a, permisos[0]);
  }

  /**
   * El alcance sobre una reserva, por su id: 404 si no la ve (no se le dice que existe) y 403 si la
   * ve pero no puede hacer eso con ella.
   */
  async enReserva(m: MemberContext, id: string, permiso?: PermisoTurnos): Promise<AlcanceTurnos | null> {
    if (this.completo(m)) return null;
    const r = await this.reservas.porIdOFalla(m.businessId, id);
    const a = await this.de(m, r.modulo);
    if (!a) return null;
    if (!llega(permiso ? veQuien(a) : veTurnos(a), a, r.recursoId)) throw new NotFoundException('Esa reserva no existe.');
    if (permiso) this.exige(a, permiso, r.recursoId);
    return a;
  }

  /**
   * Alguien de Clientes, por sus fichas (la suya y las unidas): 404 si esa cuenta no lo ve. Quien ve solo lo suyo
   * alcanza a quien tuvo un turno en su agenda.
   */
  async exigePersona(m: MemberContext, a: AlcanceTurnos | null, fichas: string[]): Promise<void> {
    if (!a) return;
    this.exige(a, 'clientes.ver');
    if (a.permisos['clientes.ver'] === 'todo') return;
    const suya = a.recursoId && fichas.length
      ? await this.prisma.reserva.findFirst({ where: { businessId: m.businessId, modulo: 'TURNOS', recursoId: a.recursoId, clienteId: { in: fichas }, estado: { not: 'VENCIDA' } }, select: { id: true } })
      : null;
    if (!suya) throw new NotFoundException('Esa persona no existe.');
  }

  /** Lo mismo con alguien de la lista de espera, para darle el lugar o sacarlo. */
  async enEspera(m: MemberContext, id: string): Promise<AlcanceTurnos | null> {
    if (this.completo(m)) return null;
    const e = await this.reservas.esperaOFalla(m.businessId, id);
    const a = await this.de(m, e.modulo);
    this.exige(a, 'agenda.editar', e.recursoId);
    return a;
  }

  /** Cerrar días: los del negocio, quien lo configura o maneja toda la agenda; los de una agenda, quien la maneja. */
  exigeBloquear(a: AlcanceTurnos | null, recursoId: string | null): void {
    if (a && a.permisos['config.editar'] === 'no') this.exige(a, 'agenda.editar', recursoId);
  }

  /** El cambio de la config que esa cuenta puede guardar: sus partes de `datos`, sobre lo último guardado. */
  async cambioDeConfig(m: MemberContext, a: AlcanceTurnos | null, dto: UpsertConfigDto): Promise<UpsertConfigDto> {
    if (!a) return dto;
    const { modulo, datos, ...reglas } = dto;
    if (Object.values(reglas).some((v) => v !== undefined) || !cambiaDatos(a)) this.exige(a, 'config.editar');
    if (datos === undefined) return dto;
    const config = await this.catalogo.config(m.businessId, modulo);
    try {
      return { ...dto, datos: unirDatos(config?.datos, datos, a) };
    } catch (e) {
      if (e instanceof CambioSinPermiso) throw new ForbiddenException(e.message);
      throw e;
    }
  }
}
