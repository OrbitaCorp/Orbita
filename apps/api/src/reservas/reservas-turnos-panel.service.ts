import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Reserva } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { tomarRecurso, TRANSACCION_CON_CANDADO } from './candado';
import { ETIQUETA } from './dominio/estados';
import { esIncluida } from './dominio/membresias-turnos';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { ReservasPuntosService } from './reservas-puntos.service';
import { CLAVE_CLIENTE, ReservasService } from './reservas.service';
import type { ClienteDeReservasDto } from './reservas.types';

// Turnos, desde el panel: arreglar lo que se cargó mal. Deshacer un «Atendido» o un «Ausente», sacar un cobro
// equivocado, y agregar, corregir o juntar las fichas de Clientes.

/** Un id de ficha. Las otras claves de Clientes (`tel:…`, `mail:…`, `reserva:…`) son de quien todavía no tiene. */
const ES_FICHA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

export interface DatosDeFicha { nombre: string; telefono?: string; email?: string }
type Unidos = Record<string, { a: string; nombre: string; telefono: string | null }>;

@Injectable()
export class ReservasTurnosPanelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reservas: ReservasService,
    private readonly catalogo: ReservasCatalogoService,
    private readonly puntos: ReservasPuntosService,
    private readonly audit: AuditService,
  ) {}

  private async turno(businessId: string, id: string): Promise<Reserva> {
    const r = await this.reservas.porIdOFalla(businessId, id);
    if (r.modulo !== 'TURNOS') throw new BadRequestException('Esto es solo para un turno.');
    return r;
  }

  /** Con una factura viva el turno no se toca: primero se anula, así lo facturado y lo cobrado siguen diciendo lo mismo. */
  private async sinFactura(businessId: string, reservaId: string): Promise<void> {
    const viva = await this.prisma.arcaComprobante.findFirst({
      where: { businessId, reservaId, estado: { not: 'RECHAZADA' }, anulada: false, asociadoId: null }, select: { id: true },
    });
    if (viva) throw new ConflictException('Ese turno ya está facturado. Anulá la factura primero.');
  }

  // ─── Deshacer ──────────────────────────────────────────────────────────────

  /**
   * Un turno marcado «Atendido» o «Ausente» por error vuelve a estar confirmado. Los puntos que había sumado se sacan
   * (al atenderlo de nuevo se suman otra vez). Si en el lugar de una ausencia entró otra persona, no vuelve.
   */
  async reabrir(businessId: string, id: string, memberId: string): Promise<Reserva> {
    const r = await this.turno(businessId, id);
    if (r.estado === 'CONFIRMADA') return r;
    if (r.estado !== 'COMPLETADA' && r.estado !== 'AUSENTE') throw new ConflictException(`El turno está ${ETIQUETA[r.estado]}: no hay nada que deshacer.`);
    await this.sinFactura(businessId, id);
    await this.prisma.$transaction(async (tx) => {
      await tomarRecurso(tx, businessId, r.recursoId);
      const otra = await tx.reserva.findFirst({
        where: { businessId, recursoId: r.recursoId, id: { not: id }, estado: { in: ['PENDIENTE', 'CONFIRMADA', 'RETENIDA'] }, inicio: { lt: r.fin }, fin: { gt: r.inicio } }, select: { id: true },
      });
      if (otra) throw new ConflictException('En ese horario ya hay otro turno.');
      const { count } = await tx.reserva.updateMany({
        where: { id, businessId, estado: r.estado, version: r.version }, data: { estado: 'CONFIRMADA', completadaEn: null, version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictException('El turno cambió mientras lo mirabas. Volvé a cargarlo.');
      await tx.reservaHistorial.create({ data: { businessId, reservaId: id, de: r.estado, a: 'CONFIRMADA', quien: 'NEGOCIO', memberId, motivo: 'Se deshizo.' } });
    }, TRANSACCION_CON_CANDADO);
    if (r.estado === 'COMPLETADA') await this.puntos.quitarDelTurno(r);
    await this.audit.registrar({ businessId, memberId, entityType: 'reserva', entityId: id, action: 'UPDATE', changes: [{ field: 'estado', before: r.estado, after: 'CONFIRMADA' }] });
    return this.reservas.porIdOFalla(businessId, id);
  }

  // ─── Corregir un cobro ─────────────────────────────────────────────────────

  /** Saca un cobro que cargó el negocio. Lo que entró por Mercado Pago no se saca de acá: esa plata existe. */
  async anularPago(businessId: string, id: string, pagoId: string, memberId: string): Promise<Reserva> {
    const r = await this.turno(businessId, id);
    if (r.estado === 'CANCELADA' || r.estado === 'VENCIDA') throw new BadRequestException(`El turno está ${ETIQUETA[r.estado]}: sus cobros no se cambian.`);
    await this.sinFactura(businessId, id);
    const pasos = await this.prisma.reservaHistorial.findMany({ where: { businessId, reservaId: id }, orderBy: { createdAt: 'asc' } });
    const anulados = new Set(pasos.map((p) => obj(p.datos).anula).filter(Boolean));
    const cobros = pasos.filter((p) => p.quien === 'NEGOCIO' && typeof obj(p.datos).monto === 'number' && typeof obj(p.datos).metodo === 'string' && !obj(p.datos).anula);
    const cobro = cobros.find((p) => p.id === pagoId);
    if (!cobro) throw new NotFoundException('Ese cobro no existe o no lo cargó el negocio.');
    if (anulados.has(pagoId)) return r;
    const { monto, metodo } = obj(cobro.datos) as { monto: number; metodo: string };
    const pagado = Math.max(0, Math.round((Number(r.pagado) - monto) * 100) / 100);
    const queda = pasos.filter((p) => p.id !== pagoId && !anulados.has(p.id) && typeof obj(p.datos).metodo === 'string' && !obj(p.datos).anula).at(-1);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.reserva.updateMany({ where: { id, businessId, pagado: r.pagado }, data: { pagado, pagoMetodo: queda ? String(obj(queda.datos).metodo) : null } });
      if (count === 0) throw new ConflictException('Alguien registró un cobro al mismo tiempo. Volvé a cargar el turno.');
      await tx.reservaHistorial.create({
        data: { businessId, reservaId: id, de: r.estado, a: r.estado, quien: 'NEGOCIO', memberId, motivo: `Cobro anulado: ${monto} (${metodo}).`, datos: { anula: pagoId, monto } },
      });
    });
    await this.audit.registrar({ businessId, memberId, entityType: 'reserva', entityId: id, action: 'UPDATE', changes: [{ field: 'pagado', before: Number(r.pagado), after: pagado }] });
    return this.reservas.porIdOFalla(businessId, id);
  }

  /** Un descuento o un recargo para este turno, también después de atenderlo. No puede quedar en menos de lo que ya se cobró. */
  async precio(businessId: string, id: string, precio: number, memberId: string): Promise<Reserva> {
    const r = await this.turno(businessId, id);
    if (!['PENDIENTE', 'CONFIRMADA', 'COMPLETADA'].includes(r.estado)) throw new BadRequestException(`El turno está ${ETIQUETA[r.estado]}: su precio no se cambia.`);
    if (esIncluida(r.datos)) throw new BadRequestException('Este turno sale de su membresía: no tiene precio aparte.');
    if (precio === Number(r.precio)) return r;
    if (Number(r.pagado) > precio + 0.009) throw new BadRequestException(`Ya pagó ${Number(r.pagado)}: el precio no puede ser menor. Si lo cobraste mal, anulá ese cobro primero.`);
    await this.sinFactura(businessId, id);
    const { count } = await this.prisma.reserva.updateMany({
      where: { id, businessId, pagado: r.pagado, precio: r.precio }, data: { precio, sena: Math.min(Number(r.sena), precio), version: { increment: 1 } },
    });
    if (count === 0) throw new ConflictException('El turno cambió mientras lo mirabas. Volvé a cargarlo.');
    await this.prisma.reservaHistorial.create({
      data: { businessId, reservaId: id, de: r.estado, a: r.estado, quien: 'NEGOCIO', memberId, motivo: 'Cambio de precio.', datos: { antes: { precio: Number(r.precio) }, despues: { precio } } },
    });
    await this.audit.registrar({ businessId, memberId, entityType: 'reserva', entityId: id, action: 'UPDATE', changes: [{ field: 'precio', before: Number(r.precio), after: precio }] });
    return this.reservas.porIdOFalla(businessId, id);
  }

  // ─── Clientes ──────────────────────────────────────────────────────────────

  /** Alguien nuevo en Clientes, sin turno todavía. */
  async crearCliente(businessId: string, memberId: string, d: DatosDeFicha): Promise<ClienteDeReservasDto> {
    const ya = await this.reservas.buscarFicha(businessId, d);
    if (ya) {
      const f = await this.prisma.customer.findFirst({ where: { id: ya, businessId }, select: { firstName: true, lastName: true } });
      throw new ConflictException(`Ya está en tu lista: ${[f?.firstName, f?.lastName].filter(Boolean).join(' ')}.`);
    }
    const f = await this.prisma.customer.create({ data: { businessId, ...this.comoFicha(d) } });
    await this.audit.registrar({ businessId, memberId, entityType: 'customer', entityId: f.id, action: 'CREATE', changes: [{ field: 'nombre', before: null, after: d.nombre }] });
    return { clave: f.id, nombre: d.nombre, telefono: f.phone, email: f.email, visitas: 0, ausencias: 0, ultimaVisita: null, gastado: 0 };
  }

  /**
   * Corrige el nombre, el teléfono o el email de alguien, también en sus turnos. Quien no tenía ficha (reservó sin
   * cuenta) la estrena: vuelve su clave, que puede ser otra.
   */
  async editarCliente(businessId: string, memberId: string, clave: string, d: DatosDeFicha): Promise<{ clave: string }> {
    const datos = this.comoFicha(d);
    let fichaId: string;
    let deSusTurnos: Prisma.ReservaWhereInput;
    if (ES_FICHA.test(clave)) {
      const f = await this.prisma.customer.findFirst({ where: { id: clave, businessId, deletedAt: null } });
      if (!f) throw new NotFoundException('Esa persona no existe.');
      const cambiaEmail = (f.email ?? '').toLowerCase() !== (datos.email ?? '');
      // Con cuenta en el sitio, ese email es con lo que entra: lo cambia la persona.
      if (cambiaEmail && (f.passwordHash || f.googleId)) throw new BadRequestException('Tiene cuenta en tu sitio con ese email: lo cambia desde su cuenta.');
      if (cambiaEmail && datos.email) await this.emailLibre(businessId, datos.email, clave);
      await this.prisma.customer.updateMany({ where: { id: clave, businessId }, data: { ...datos, ...(cambiaEmail ? { emailVerified: false, emailProvenAt: null } : {}) } });
      fichaId = clave;
      deSusTurnos = { clienteId: clave };
    } else {
      const ids = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "reservas" WHERE "business_id" = ${businessId} AND "modulo" = 'TURNOS'::"ReservaModulo" AND "estado" <> 'VENCIDA' AND ${CLAVE_CLIENTE} = ${clave}`;
      if (!ids.length) throw new NotFoundException('Esa persona no existe.');
      fichaId = (await this.reservas.buscarFicha(businessId, d)) ?? (await this.prisma.customer.create({ data: { businessId, ...datos } })).id;
      deSusTurnos = { id: { in: ids.map((x) => x.id) } };
    }
    await this.prisma.reserva.updateMany({
      where: { businessId, modulo: 'TURNOS', ...deSusTurnos },
      data: { clienteId: fichaId, clienteNombre: d.nombre, clienteTelefono: datos.phone, clienteEmail: datos.email },
    });
    // Si esa clave estaba unida a otra ficha (o al revés), la unión sigue con la nueva.
    if (fichaId !== clave) {
      await this.cambiarUnidos(businessId, memberId, (u) => Object.fromEntries(
        Object.entries(u).map(([k, v]) => [k === clave ? fichaId : k, v.a === clave ? { ...v, a: fichaId } : v] as const).filter(([k, v]) => k !== v.a),
      ), true);
    }
    await this.audit.registrar({ businessId, memberId, entityType: 'customer', entityId: fichaId, action: 'UPDATE', changes: [{ field: 'nombre', before: null, after: d.nombre }] });
    return { clave: fichaId };
  }

  /** Junta dos fichas de la misma persona (`a` es la que queda) o, sin `a`, las vuelve a separar. */
  async unir(businessId: string, memberId: string, d: { clave: string; a?: string; nombre?: string; telefono?: string }): Promise<{ unidos: Unidos }> {
    return this.cambiarUnidos(businessId, memberId, (u) => {
      const resto = { ...u };
      delete resto[d.clave];
      if (!d.a) return resto;
      // Unir A con B cuando B ya estaba dentro de A daría una vuelta.
      let k = d.a;
      for (let i = 0; i < 20 && u[k]; i++) k = u[k].a;
      if (k === d.clave || d.a === d.clave) throw new BadRequestException('Esas fichas ya están unidas.');
      return { ...u, [d.clave]: { a: d.a, nombre: d.nombre ?? '', telefono: d.telefono ?? null } };
    });
  }

  private async cambiarUnidos(businessId: string, memberId: string, cambiar: (u: Unidos) => Unidos, soloSiHay = false): Promise<{ unidos: Unidos }> {
    const config = await this.catalogo.configOFalla(businessId, 'TURNOS');
    const datos = obj(config.datos);
    const turnos = obj(datos.turnos);
    const antes = obj(turnos.unidos) as Unidos;
    if (soloSiHay && !Object.keys(antes).length) return { unidos: antes };
    const unidos = cambiar(antes);
    await this.catalogo.guardarConfig(businessId, memberId, { modulo: 'TURNOS', datos: { ...datos, turnos: { ...turnos, unidos } } });
    return { unidos };
  }

  private async emailLibre(businessId: string, email: string, salvo: string): Promise<void> {
    const otra = await this.prisma.customer.findFirst({ where: { businessId, email: { equals: email, mode: 'insensitive' }, id: { not: salvo } }, select: { firstName: true, lastName: true } });
    if (otra) throw new ConflictException(`Ese email ya es de ${[otra.firstName, otra.lastName].filter(Boolean).join(' ')}. Si es la misma persona, uní las fichas.`);
  }

  private comoFicha(d: DatosDeFicha): { firstName: string; lastName: string | null; phone: string | null; email: string | null } {
    const [firstName, ...resto] = d.nombre.trim().split(/\s+/);
    return { firstName, lastName: resto.join(' ') || null, phone: d.telefono?.trim() || null, email: d.email?.trim().toLowerCase() || null };
  }
}
