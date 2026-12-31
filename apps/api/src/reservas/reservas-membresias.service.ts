import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma, type TurnosMembresia, type TurnosMembresiaPago } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { describeError } from '../common/utils/describe-error.util';
import { escaparHtml } from '../common/utils/html';
import { fmtPesos } from '../common/utils/pesos';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { tieneAvanzadoDeTurnos } from '../subscriptions/limites-turnos';
import { TRANSACCION_CON_CANDADO } from './candado';
import { esCanje } from './dominio/avanzado-turnos';
import {
  alRetomar, aplicarCobertura, cobertura, conPago, contarUsos, leerPlan, marcaDe, membresiasDe, situacionDe, usoDelMes,
  type ConfigMembresias, type Marca, type PlanMembresia, type Situacion, type TurnoAMirar, type UsoDelMes,
} from './dominio/membresias-turnos';
import { fichasDeLaPersona } from './dominio/puntos-turnos';
import { partesDe } from './dominio/servicios-juntos';
import { esFecha, fechaYMinutos, sumarDias } from './dominio/tiempo';

// Membresías por mes de Turnos (dominio/membresias-turnos.ts dice qué es cada cosa).
//
// - El pago lo anota el negocio: Mercado Pago es una forma más, nunca una condición (turnos-mostrador.service.ts la usa
//   si el negocio lo tiene conectado). Un pago mal anotado se deshace: guarda cómo estaba la membresía antes.
// - Todo lo que cambia una membresía toma primero la ficha de la persona (SELECT … FOR UPDATE) y cada pago lleva una
//   clave única: dos clics son un solo pago.
// - Cuando cambia lo que cubre (un pago, una pausa, una baja, un turno que se mueve) se revisan los turnos que la
//   persona ya tiene dados y no pagó: los que ahora entran pasan a estar incluidos y los que dejan de entrar vuelven a
//   su precio.
// - Todo es del Avanzado: sin él, o con las membresías apagadas, no cubre nada, pero no se borra.

export const MEDIOS = ['efectivo', 'transferencia', 'mercadopago', 'tarjeta', 'otro'] as const;
export type Medio = (typeof MEDIOS)[number];

export interface PagoMembresiaDto { id: string; fecha: string; monto: number; medio: string; nota: string | null; meses: number; plan: string; desde: string; hasta: string; /** Solo el último se puede deshacer. */ ultimo: boolean }

export interface MembresiaDto {
  id: string;
  clienteId: string;
  cliente: { nombre: string; telefono: string | null; email: string | null };
  plan: PlanMembresia;
  situacion: Situacion;
  /** Desde cuándo corre y el último día pago, AAAA-MM-DD. */
  desde: string | null;
  hasta: string | null;
  pausadaEl: string | null;
  uso: { hasta: string; renglones: UsoDelMes[] } | null;
  ultimoPago: { fecha: string; monto: number; medio: string } | null;
}

/** La membresía vista por su dueño (Mi turno, el mostrador): sin sus datos ni los pagos. */
export interface MiMembresia { plan: string; planId: string; precio: number; beneficios: string; descuento: number; situacion: Situacion; hasta: string | null; uso: MembresiaDto['uso'] }

export type PlanPublico = Omit<PlanMembresia, 'activo'>;

type Tx = Prisma.TransactionClient;
const PERSONA = { select: { firstName: true, lastName: true, phone: true, email: true } } as const;
type ConCliente = TurnosMembresia & { cliente: { firstName: string; lastName: string | null; phone: string | null; email: string | null } };
/** Lo que se guarda de antes de un pago, para poder deshacerlo. */
interface Antes { desde: string | null; meses: number; hasta: string | null; tanda: number; planId: string; plan: unknown }

const MAX_MEMBRESIAS = 1_000;
const MAX_AVISOS = 2_000;
const diaMes = (f: string) => `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;
const json = (x: unknown) => x as Prisma.InputJsonValue;

@Injectable()
export class ReservasMembresiasService {
  private readonly logger = new Logger(ReservasMembresiasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /** La configuración, con las membresías apagadas si el negocio no tiene el Avanzado, y los `datos` de donde salió. */
  async config(businessId: string, datosConfig?: unknown): Promise<{ c: ConfigMembresias; datos: unknown }> {
    const datos = datosConfig === undefined
      ? (await this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } }, select: { datos: true } }))?.datos ?? null
      : datosConfig;
    const c = membresiasDe(datos);
    return { c: c.activa && !(await tieneAvanzadoDeTurnos(this.prisma, businessId)) ? { ...c, activa: false } : c, datos };
  }

  /** Los planes que se ofrecen en el sitio. null si no usa membresías o eligió no mostrarlas. */
  async publicas(businessId: string, datosConfig?: unknown): Promise<PlanPublico[] | null> {
    const { c } = await this.config(businessId, datosConfig);
    const planes = c.activa && c.enElSitio ? c.planes.filter((p) => p.activo) : [];
    return planes.length ? planes.map(({ activo: _a, ...p }) => p) : null;
  }

  private async configOFalla(businessId: string) {
    const x = await this.config(businessId);
    if (!x.c.activa) throw new BadRequestException('Las membresías están apagadas. Se prenden en Avanzado → Membresías.');
    return x;
  }

  /** Lo que usaron esas membresías, de sus turnos. `salvo`: los turnos que se están mirando. */
  private async marcas(businessId: string, ids: string[], salvo?: ReadonlySet<string>): Promise<Map<string, Marca[]>> {
    const por = new Map<string, Marca[]>();
    if (!ids.length) return por;
    const filas = await this.prisma.$queryRaw<{ id: string; marca: unknown }[]>`
      SELECT "id", "datos"->'membresia' AS "marca" FROM "reservas"
      WHERE "business_id" = ${businessId} AND "modulo" = 'TURNOS' AND "estado" NOT IN ('CANCELADA', 'VENCIDA')
        AND "datos"->'membresia'->>'renglon' IS NOT NULL AND "datos"->'membresia'->>'id' IN (${Prisma.join(ids)})`;
    for (const f of filas) {
      const m = salvo?.has(f.id) ? null : marcaDe({ membresia: f.marca });
      if (m) por.set(m.id, [...(por.get(m.id) ?? []), m]);
    }
    return por;
  }

  private viva(db: Pick<Tx, 'turnosMembresia'>, businessId: string, fichas: string[]): Promise<TurnosMembresia | null> {
    return fichas.length ? db.turnosMembresia.findFirst({ where: { businessId, clienteId: { in: fichas }, estado: { not: 'CANCELADA' } }, orderBy: { createdAt: 'desc' } }) : Promise.resolve(null);
  }

  // ─── Un turno ──────────────────────────────────────────────────────────────

  /**
   * Lo que cambia un turno por la membresía de la persona: precio, seña y la marca que queda en el turno. null si no
   * tiene, si no lo cubre o si el negocio no las usa. (Dos reservas en el mismo instante podrían usar las dos la última
   * vez del mes: el negocio lo ve en la ficha, y no vale frenar la agenda por eso.)
   */
  async paraTurno(businessId: string, datosConfig: unknown, x: { clienteId: string; turno: TurnoAMirar; precio: number; sena: number; salvo?: string }): Promise<{ precio: number; sena: number; marca: Marca; nota: string } | null> {
    if (x.precio <= 0 || !membresiasDe(datosConfig).activa) return null;
    const { c } = await this.config(businessId, datosConfig);
    if (!c.activa) return null;
    const m = await this.viva(this.prisma, businessId, fichasDeLaPersona(datosConfig, x.clienteId));
    const plan = m && leerPlan(m.plan);
    if (!m || !plan) return null;
    const usos = contarUsos((await this.marcas(businessId, [m.id], x.salvo ? new Set([x.salvo]) : undefined)).get(m.id) ?? []);
    const cob = cobertura(m, plan, x.turno, usos, c.gracia);
    if (!cob) return null;
    const nota = cob.tipo === 'descuento' ? `Con ${cob.pct}% de descuento por la membresía ${plan.nombre}.`
      : `Incluido en la membresía ${plan.nombre}${cob.quedan === null ? '' : cob.quedan === 0 ? ': es el último de este mes' : `: le ${cob.quedan === 1 ? 'queda' : 'quedan'} ${cob.quedan} este mes`}.`;
    return { ...aplicarCobertura(cob, m.id, x, c.comision), nota };
  }

  /**
   * Vuelve a mirar los turnos que la persona tiene dados y sin pagar. Lo llaman los cambios de la membresía y, con
   * `soloId`, el turno que se movió. No tira: el turno ya se movió o el pago ya se anotó.
   */
  async revisarTurnos(businessId: string, clienteId: string, soloId?: string, ahora = new Date()): Promise<void> {
    try {
      const { c, datos } = await this.config(businessId);
      const fichas = fichasDeLaPersona(datos, clienteId);
      const m = c.activa ? await this.viva(this.prisma, businessId, fichas) : null;
      const plan = m && leerPlan(m.plan);
      const turnos = await this.prisma.reserva.findMany({
        where: { businessId, modulo: 'TURNOS', clienteId: { in: fichas }, estado: { in: ['PENDIENTE', 'CONFIRMADA'] }, inicio: { gt: ahora }, pagado: 0, ...(soloId ? { id: soloId } : {}) },
        orderBy: { inicio: 'asc' }, take: 100,
      });
      if (!turnos.length) return;
      const propios = new Set(turnos.map((r) => r.id));
      // Lo usado en los turnos que no se revisan; los que se revisan se van sumando a medida que entran, en orden.
      const usadas: Marca[] = m ? (await this.marcas(businessId, [m.id], propios)).get(m.id) ?? [] : [];
      for (const r of turnos) {
        const antes = marcaDe(r.datos);
        // Con varios servicios juntos, la membresía cubrió solo el principal: queda como se dio.
        if (partesDe(r.servicio)) { if (antes?.renglon) usadas.push(antes); continue; }
        const lista = { precio: antes?.precioLista ?? Number(r.precio), sena: antes?.senaLista ?? Number(r.sena) };
        // Un canje de la tarjeta o un precio puesto a mano no se tocan.
        if (!antes && (esCanje(r.datos) || lista.precio <= 0 || lista.precio !== Number((r.servicio as { precio?: unknown } | null)?.precio))) continue;
        const cob = m && plan ? cobertura(m, plan, { fecha: r.fecha, minutos: fechaYMinutos(r.inicio).minutos, servicioId: r.servicioId, recursoId: r.recursoId }, contarUsos(usadas), c.gracia) : null;
        const queda = cob && m ? aplicarCobertura(cob, m.id, lista, c.comision) : { ...lista, marca: null };
        if (queda.marca?.renglon) usadas.push(queda.marca);
        if (JSON.stringify(queda.marca) === JSON.stringify(antes)) continue;
        const { membresia: _m, ...resto } = (r.datos as Record<string, unknown> | null) ?? {};
        await this.prisma.reserva.updateMany({
          where: { id: r.id, businessId, version: r.version, pagado: 0 },
          data: { precio: queda.precio, sena: queda.sena, datos: json(queda.marca ? { ...resto, membresia: queda.marca } : resto), version: { increment: 1 } },
        });
      }
    } catch (e) {
      this.logger.warn(`No se revisaron los turnos por la membresía (negocio ${businessId}, ficha ${clienteId}): ${describeError(e)}`);
    }
  }

  // ─── Ver ───────────────────────────────────────────────────────────────────

  private armar(c: ConfigMembresias, m: ConCliente, marcas: Marca[], pago: TurnosMembresiaPago | undefined, hoy: string): MembresiaDto | null {
    const plan = leerPlan(m.plan);
    if (!plan) return null;
    return {
      id: m.id, clienteId: m.clienteId,
      cliente: { nombre: [m.cliente.firstName, m.cliente.lastName].filter(Boolean).join(' '), telefono: m.cliente.phone, email: m.cliente.email },
      plan, situacion: situacionDe(m, hoy, c), desde: m.desde, hasta: m.hasta, pausadaEl: m.pausadaEl,
      uso: usoDelMes(m, plan, contarUsos(marcas), hoy, c.gracia),
      ultimoPago: pago ? { fecha: pago.fecha, monto: Number(pago.monto), medio: pago.medio } : null,
    };
  }

  /** Todas las que no se dieron de baja, la que vence antes primero. */
  async listar(businessId: string, ahora = new Date()): Promise<MembresiaDto[]> {
    const { c } = await this.config(businessId);
    if (!c.activa) return [];
    const filas = await this.prisma.turnosMembresia.findMany({
      where: { businessId, estado: { not: 'CANCELADA' } }, orderBy: [{ hasta: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }], take: MAX_MEMBRESIAS,
      include: { cliente: PERSONA, pagos: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    const marcas = await this.marcas(businessId, filas.map((m) => m.id));
    const hoy = fechaYMinutos(ahora).fecha;
    return filas.flatMap((m) => this.armar(c, m, marcas.get(m.id) ?? [], m.pagos[0], hoy) ?? []);
  }

  /** La de alguien, para su ficha del panel: la membresía y sus pagos. null si el negocio no las usa o no tiene ficha. */
  async de(businessId: string, clave: string, ahora = new Date()): Promise<{ membresia: MembresiaDto | null; pagos: PagoMembresiaDto[] } | null> {
    const { c, datos } = await this.config(businessId);
    const fichas = c.activa ? fichasDeLaPersona(datos, clave) : [];
    if (!fichas.length) return null;
    const filas = await this.prisma.turnosMembresia.findMany({ where: { businessId, clienteId: { in: fichas } }, orderBy: { createdAt: 'desc' }, take: 10, include: { cliente: PERSONA, pagos: { orderBy: { createdAt: 'desc' }, take: 60 } } });
    const viva = filas.find((m) => m.estado !== 'CANCELADA');
    const marcas = viva ? (await this.marcas(businessId, [viva.id])).get(viva.id) ?? [] : [];
    const ultimo = viva?.pagos[0]?.id;
    return {
      membresia: viva ? this.armar(c, viva, marcas, viva.pagos[0], fechaYMinutos(ahora).fecha) : null,
      pagos: filas.flatMap((m) => m.pagos).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((p) => ({ id: p.id, fecha: p.fecha, monto: Number(p.monto), medio: p.medio, nota: p.nota, meses: p.meses, plan: p.planNombre, desde: p.desde, hasta: p.hasta, ultimo: p.id === ultimo })),
    };
  }

  /** La de la persona, para que la vea ella (Mi turno y el mostrador). null si no tiene o el negocio no las usa. */
  async mia(businessId: string, clienteId: string | null, ahora = new Date()): Promise<MiMembresia | null> {
    const r = clienteId ? await this.de(businessId, clienteId, ahora) : null;
    const m = r?.membresia;
    return m ? { plan: m.plan.nombre, planId: m.plan.id, precio: m.plan.precio, beneficios: m.plan.beneficios, descuento: m.plan.descuento, situacion: m.situacion, hasta: m.hasta, uso: m.uso } : null;
  }

  /** Lo que entró por membresías entre dos fechas, según el día en que pagaron (Ganancias). */
  async ingresos(businessId: string, desde: string, hasta: string): Promise<{ total: number; pagos: { id: string; fecha: string; monto: number; medio: string; plan: string; cliente: string }[] }> {
    if (!esFecha(desde) || !esFecha(hasta) || hasta < desde) throw new BadRequestException('Revisá las fechas.');
    const filas = await this.prisma.turnosMembresiaPago.findMany({
      where: { businessId, fecha: { gte: desde, lte: hasta } }, orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: 2_000,
      include: { membresia: { select: { cliente: PERSONA } } },
    });
    return {
      total: Math.round(filas.reduce((s, p) => s + Number(p.monto), 0) * 100) / 100,
      pagos: filas.map((p) => ({ id: p.id, fecha: p.fecha, monto: Number(p.monto), medio: p.medio, plan: p.planNombre, cliente: [p.membresia.cliente.firstName, p.membresia.cliente.lastName].filter(Boolean).join(' ') })),
    };
  }

  // ─── Cambiar ───────────────────────────────────────────────────────────────

  private async tomar(tx: Tx, businessId: string, fichas: string[]): Promise<string[]> {
    if (!fichas.length) return [];
    const filas = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "customers" WHERE "business_id" = ${businessId} AND "id" IN (${Prisma.join(fichas)}) ORDER BY "id" FOR UPDATE`;
    const hay = new Set(filas.map((x) => x.id));
    return fichas.filter((id) => hay.has(id));
  }

  private planOFalla(c: ConfigMembresias, planId: string, actual?: string): PlanMembresia {
    const plan = c.planes.find((p) => p.id === planId);
    if (!plan || (!plan.activo && plan.id !== actual)) throw new BadRequestException('Ese plan ya no se ofrece. Elegí otro.');
    return plan;
  }

  /** La persona queda con el plan, sin pago todavía: no cubre nada hasta que se anote el primero. */
  async alta(businessId: string, memberId: string | null, x: { clienteId: string; planId: string }): Promise<string> {
    const { c, datos } = await this.configOFalla(businessId);
    const plan = this.planOFalla(c, x.planId);
    const id = await this.prisma.$transaction(async (tx) => {
      const [ficha, ...unidas] = await this.tomar(tx, businessId, fichasDeLaPersona(datos, x.clienteId));
      if (!ficha) throw new NotFoundException('Esa persona no tiene ficha.');
      if (await this.viva(tx, businessId, [ficha, ...unidas])) throw new ConflictException('Ya tiene una membresía.');
      return (await tx.turnosMembresia.create({ data: { businessId, clienteId: ficha, planId: plan.id, plan: json(plan), creadaPorMemberId: memberId } })).id;
    }, TRANSACCION_CON_CANDADO);
    await this.audit?.registrar({ businessId, memberId, entityType: 'turnos_membresia', entityId: id, action: 'CREATE', changes: [{ field: 'plan', before: null, after: plan.nombre }] });
    return id;
  }

  /**
   * Anota un pago: si la persona no tenía membresía, se la da. Lo usan el panel (con el medio que haya sido) y el aviso
   * de Mercado Pago. Devuelve la membresía y si se anotó ahora (false: ya estaba, el mismo intento otra vez).
   */
  async pagar(
    businessId: string, memberId: string | null,
    x: { clienteId: string; planId: string; meses: number; monto: number; medio: Medio; fecha?: string; nota?: string; clave: string; mpPaymentId?: string },
    ahora = new Date(),
  ): Promise<{ membresiaId: string; nuevo: boolean; hasta: string }> {
    const { c, datos } = await this.configOFalla(businessId);
    const hoy = fechaYMinutos(ahora).fecha;
    const fecha = x.fecha ?? hoy;
    if (!esFecha(fecha)) throw new BadRequestException('Esa fecha no existe.');
    if (fecha > hoy) throw new BadRequestException('La fecha del pago no puede ser de un día que todavía no llegó.');
    if (fecha < sumarDias(hoy, -366)) throw new BadRequestException('Esa fecha es de hace más de un año.');
    const r = await this.prisma.$transaction(async (tx) => {
      const [ficha, ...unidas] = await this.tomar(tx, businessId, fichasDeLaPersona(datos, x.clienteId));
      if (!ficha) throw new NotFoundException('Esa persona no tiene ficha.');
      const ya = await tx.turnosMembresiaPago.findUnique({ where: { businessId_clave: { businessId, clave: x.clave } } });
      if (ya) return { membresiaId: ya.membresiaId, nuevo: false, hasta: ya.hasta, plan: ya.planNombre, clienteId: ficha };
      const actual = await this.viva(tx, businessId, [ficha, ...unidas]);
      if (actual?.estado === 'PAUSADA') throw new ConflictException('Está en pausa: retomala antes de anotar el pago.');
      const plan = this.planOFalla(c, x.planId, actual?.planId);
      const m = actual ?? (await tx.turnosMembresia.create({ data: { businessId, clienteId: ficha, planId: plan.id, plan: json(plan), creadaPorMemberId: memberId } }));
      const { cubreDesde, ...queda } = conPago(m, { fecha, meses: x.meses, cambiaDePlan: !!m.hasta && m.planId !== plan.id }, c.gracia);
      const antes: Antes = { desde: m.desde, meses: m.meses, hasta: m.hasta, tanda: m.tanda, planId: m.planId, plan: m.plan };
      await tx.turnosMembresia.update({ where: { id: m.id }, data: { ...queda, planId: plan.id, plan: json(plan) } });
      await tx.turnosMembresiaPago.create({
        data: {
          businessId, membresiaId: m.id, fecha, monto: x.monto, medio: x.medio, nota: x.nota ?? null, meses: x.meses, planNombre: plan.nombre,
          desde: cubreDesde, hasta: queda.hasta, antes: json(antes), mpPaymentId: x.mpPaymentId ?? null, clave: x.clave, registradoPorMemberId: memberId, createdAt: ahora,
        },
      });
      return { membresiaId: m.id, nuevo: true, hasta: queda.hasta, plan: plan.nombre, clienteId: ficha };
    }, TRANSACCION_CON_CANDADO);
    if (r.nuevo) {
      await this.audit?.registrar({
        businessId, memberId, entityType: 'turnos_membresia', entityId: r.membresiaId, action: 'UPDATE',
        changes: [{ field: 'pago', before: null, after: `${x.monto} (${x.medio})` }, { field: 'hasta', before: null, after: r.hasta }],
      });
      await this.revisarTurnos(businessId, r.clienteId, undefined, ahora);
      await this.comprobante(businessId, r.clienteId, { plan: r.plan, monto: x.monto, hasta: r.hasta });
    }
    return { membresiaId: r.membresiaId, nuevo: r.nuevo, hasta: r.hasta };
  }

  private async conCandado(businessId: string, id: string, hacer: (tx: Tx, m: TurnosMembresia) => Promise<void>): Promise<TurnosMembresia> {
    const m = await this.prisma.$transaction(async (tx) => {
      const vista = await tx.turnosMembresia.findFirst({ where: { id, businessId }, select: { clienteId: true } });
      if (!vista) throw new NotFoundException('Esa membresía no existe.');
      await this.tomar(tx, businessId, [vista.clienteId]);
      const actual = await tx.turnosMembresia.findFirstOrThrow({ where: { id, businessId } });
      await hacer(tx, actual);
      return actual;
    }, TRANSACCION_CON_CANDADO);
    await this.revisarTurnos(businessId, m.clienteId);
    return m;
  }

  /** Pausar, retomar o dar de baja. */
  async cambiar(businessId: string, memberId: string, id: string, accion: 'pausar' | 'retomar' | 'baja', ahora = new Date()): Promise<TurnosMembresia> {
    const hoy = fechaYMinutos(ahora).fecha;
    let despues = '';
    const m = await this.conCandado(businessId, id, async (tx, a) => {
      if (a.estado === 'CANCELADA') throw new ConflictException('Esa membresía ya está dada de baja.');
      if (accion === 'pausar') {
        if (a.estado !== 'ACTIVA' || !a.hasta || a.hasta < hoy) throw new ConflictException('Solo se puede pausar una membresía al día.');
        await tx.turnosMembresia.update({ where: { id }, data: { estado: 'PAUSADA', pausadaEl: hoy } });
      } else if (accion === 'retomar') {
        if (a.estado !== 'PAUSADA') throw new ConflictException('Esa membresía no está en pausa.');
        const corrida = a.desde && a.hasta && a.pausadaEl ? alRetomar({ desde: a.desde, hasta: a.hasta }, a.pausadaEl, hoy) : {};
        await tx.turnosMembresia.update({ where: { id }, data: { estado: 'ACTIVA', pausadaEl: null, ...corrida } });
      } else {
        await tx.turnosMembresia.update({ where: { id }, data: { estado: 'CANCELADA', pausadaEl: null } });
      }
      despues = accion === 'pausar' ? 'PAUSADA' : accion === 'retomar' ? 'ACTIVA' : 'CANCELADA';
    });
    await this.audit?.registrar({ businessId, memberId, entityType: 'turnos_membresia', entityId: id, action: 'UPDATE', changes: [{ field: 'estado', before: m.estado, after: despues }] });
    return m;
  }

  /** Deshace el último pago: la membresía queda como estaba antes de anotarlo. */
  async deshacerPago(businessId: string, memberId: string, id: string, pagoId: string): Promise<TurnosMembresia> {
    let monto = 0;
    const m = await this.conCandado(businessId, id, async (tx, a) => {
      const ultimo = await tx.turnosMembresiaPago.findFirst({ where: { businessId, membresiaId: id }, orderBy: { createdAt: 'desc' } });
      if (!ultimo || ultimo.id !== pagoId) throw new ConflictException('Solo se puede deshacer el último pago. Volvé a abrir la ficha.');
      if (ultimo.mpPaymentId) throw new ConflictException('Ese pago entró por Mercado Pago: se devuelve desde Mercado Pago.');
      if (a.estado !== 'ACTIVA') throw new ConflictException('Para deshacer el pago, la membresía no puede estar en pausa ni dada de baja.');
      const antes = ultimo.antes as unknown as Antes;
      await tx.turnosMembresia.update({ where: { id }, data: { desde: antes.desde, meses: antes.meses, hasta: antes.hasta, tanda: antes.tanda, planId: antes.planId, plan: json(antes.plan) } });
      await tx.turnosMembresiaPago.delete({ where: { id: ultimo.id } });
      monto = Number(ultimo.monto);
    });
    await this.audit?.registrar({ businessId, memberId, entityType: 'turnos_membresia', entityId: id, action: 'UPDATE', changes: [{ field: 'pago', before: monto, after: null }] });
    return m;
  }

  // ─── Los correos ───────────────────────────────────────────────────────────

  private async escribir(businessId: string, clienteId: string, asunto: (n: string) => string, cuerpo: (nombre: string, negocio: string) => string, boton: string): Promise<boolean> {
    const [p, n] = await Promise.all([
      this.prisma.customer.findFirst({ where: { id: clienteId, businessId, deletedAt: null }, select: { firstName: true, email: true } }),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true, isDemo: true } }),
    ]);
    if (!p?.email || !n || n.isDemo) return false;
    try {
      await this.mail.sendCustomEmail(p.email, asunto(n.name),
        `${cuerpo(escaparHtml(p.firstName), escaparHtml(n.name))}<p><a href="https://${escaparHtml(n.subdomain)}.orbita.site/mostrador?ver=membresia">${boton}</a></p>`, { businessId, customerId: clienteId });
      return true;
    } catch (e) {
      this.logger.warn(`No salió el correo de la membresía (negocio ${businessId}): ${describeError(e)}`);
      return false;
    }
  }

  private comprobante = (businessId: string, clienteId: string, x: { plan: string; monto: number; hasta: string }) =>
    this.escribir(businessId, clienteId, (n) => `Tu membresía en ${n} está al día`,
      (p, n) => `<p>Hola ${p}, <strong>${n}</strong> anotó tu pago de <strong>${fmtPesos(x.monto)}</strong> por la membresía ${escaparHtml(x.plan)}.</p><p>Te vale hasta el <strong>${diaMes(x.hasta)}</strong>.</p>`, 'Ver mi membresía');

  /** Un correo unos días antes de que venza y otro cuando venció. Se llama una vez por día. Sin email no hay aviso. */
  async avisarVencimientos(ahora = new Date()): Promise<{ enviados: number }> {
    const hoy = fechaYMinutos(ahora).fecha;
    const filas = await this.prisma.turnosMembresia.findMany({
      // Las que vencen dentro del aviso más largo que se puede elegir, y las que vencieron hace menos de una semana.
      where: { estado: 'ACTIVA', hasta: { gte: sumarDias(hoy, -7), lte: sumarDias(hoy, 15) }, business: { isActive: true, deletedAt: null, isDemo: false } },
      orderBy: { businessId: 'asc' }, take: MAX_AVISOS,
    });
    const configs = new Map<string, ConfigMembresias>();
    let enviados = 0;
    for (const m of filas) {
      try {
        const c = configs.get(m.businessId) ?? (await this.config(m.businessId)).c;
        configs.set(m.businessId, c);
        const plan = leerPlan(m.plan);
        if (!c.activa || !plan || !m.hasta) continue;
        const vencida = m.hasta < hoy;
        if (vencida ? m.avisoVencida === m.hasta : m.avisoPrevio === m.hasta || m.hasta > sumarDias(hoy, c.avisoDias)) continue;
        // Primero la marca: si el correo falla no se repite todos los días.
        await this.prisma.turnosMembresia.updateMany({ where: { id: m.id, businessId: m.businessId }, data: vencida ? { avisoVencida: m.hasta } : { avisoPrevio: m.hasta } });
        const pago = c.comoPagar ? `<p>Cómo pagar: ${escaparHtml(c.comoPagar)}</p>` : '';
        const salio = await this.escribir(m.businessId, m.clienteId,
          (n) => (vencida ? `Tu membresía en ${n} venció` : `Tu membresía en ${n} vence el ${diaMes(m.hasta!)}`),
          (p, n) => `<p>Hola ${p}, tu membresía ${escaparHtml(plan.nombre)} en <strong>${n}</strong> ${vencida ? 'venció' : 'vence'} el <strong>${diaMes(m.hasta!)}</strong>. Renovarla sale ${fmtPesos(plan.precio)}.</p>${pago}`, 'Renovarla');
        if (salio) enviados++;
      } catch (e) {
        this.logger.warn(`El aviso de la membresía ${m.id} no salió: ${describeError(e)}`);
      }
    }
    return { enviados };
  }
}
