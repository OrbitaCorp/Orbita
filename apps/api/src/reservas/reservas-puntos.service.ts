import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma, type Reserva, type ReservaPuntos } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { describeError } from '../common/utils/describe-error.util';
import { escaparHtml } from '../common/utils/html';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { TRANSACCION_CON_CANDADO } from './candado';
import { esCanje, puntosSumados, usaPuntos, type Fidelidad } from './dominio/avanzado-turnos';
import { AVISO_DIAS, fichasDeLaPersona, paraAvisar, porVencer, puntosDelTurno, saldoDe, ultimoDia, venceEl, type Premio, type Saldo } from './dominio/puntos-turnos';
import { ReservasAvanzadoService } from './reservas-avanzado.service';

// Puntos y premios de Turnos (dominio/puntos-turnos.ts dice qué es cada cosa).
//
// - Todo lo que anota puntos de alguien toma primero su ficha (SELECT … FOR UPDATE): dos canjes a la vez entran de a
//   uno y el segundo ve lo que gastó el primero.
// - Cada renglón que puede repetirse lleva una clave única por negocio: marcar dos veces un turno o hacer dos clics en
//   Canjear deja uno solo.
// - Sumar nunca frena la agenda: si falla, el turno queda atendido igual y se anota en el log (el negocio puede
//   sumarlos a mano). Canjear y ajustar sí avisan.

export interface MovimientoPuntosDto {
  id: string;
  tipo: ReservaPuntos['tipo'] | 'VENCIMIENTO';
  /** Con signo. */
  puntos: number;
  concepto: string;
  /** Cuándo pasó. */
  en: string;
}

export interface PuntosDePersona {
  saldo: number;
  /** Los próximos en vencer y el último día que valen (AAAA-MM-DD). */
  porVencer: { puntos: number; hasta: string } | null;
  premios: Premio[];
  /** De lo más nuevo a lo más viejo. */
  movimientos: MovimientoPuntosDto[];
}

/** Los puntos vistos desde un turno (Mi turno del sitio). */
export interface PuntosDeReserva extends Omit<PuntosDePersona, 'movimientos'> {
  /** Lo que da este turno cuando se atienda, o lo que ya dio. */
  delTurno: number;
  sumados: boolean;
}

const MAX_MOVIMIENTOS = 60;
/** Cuántas personas se miran por corrida del aviso: las que queden, al otro día. */
const MAX_AVISOS = 2_000;

@Injectable()
export class ReservasPuntosService {
  private readonly logger = new Logger(ReservasPuntosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly avanzado: ReservasAvanzadoService,
    private readonly mail: MailService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /** La configuración si el negocio usa puntos ahora, con los `datos` de donde salió; null si no. */
  private async config(businessId: string): Promise<{ f: Fidelidad; datos: unknown } | null> {
    const { av, datos } = await this.avanzado.conDatos(businessId);
    return usaPuntos(av.fidelidad) ? { f: av.fidelidad, datos } : null;
  }

  /** Las fichas de la persona (la suya y las unidas), de lo que guardó el negocio. */
  async fichas(businessId: string, clave: string): Promise<string[]> {
    return fichasDeLaPersona((await this.avanzado.conDatos(businessId)).datos, clave);
  }

  private movimientosDe(db: Pick<Prisma.TransactionClient, 'reservaPuntos'>, businessId: string, fichas: string[]): Promise<ReservaPuntos[]> {
    return db.reservaPuntos.findMany({ where: { businessId, clienteId: { in: fichas } }, orderBy: { createdAt: 'asc' } });
  }

  /** Toma las fichas hasta que termina la transacción. Devuelve las que existen, la principal primero. */
  private async tomar(tx: Prisma.TransactionClient, businessId: string, fichas: string[]): Promise<string[]> {
    if (!fichas.length) return [];
    const filas = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "customers" WHERE "business_id" = ${businessId} AND "id" IN (${Prisma.join(fichas)}) ORDER BY "id" FOR UPDATE`;
    const hay = new Set(filas.map((x) => x.id));
    return fichas.filter((id) => hay.has(id));
  }

  // ─── Sumar ─────────────────────────────────────────────────────────────────

  /** Un turno pasó a atendido: suma lo de su servicio y, si es la primera vez de la persona, la bienvenida. No tira. */
  async sumarPorTurno(r: Reserva, memberId: string | null, ahora = new Date()): Promise<void> {
    try {
      if (r.modulo !== 'TURNOS' || !r.clienteId || esCanje(r.datos)) return;
      const c = await this.config(r.businessId);
      if (!c) return;
      const conf = c.f.puntos;
      const puntos = puntosDelTurno(conf, r);
      if (puntos <= 0 && conf.bienvenida <= 0) return;
      const venceEn = venceEl(ahora, conf.venceMeses);
      const comun = { businessId: r.businessId, venceEn, creadoPorMemberId: memberId, createdAt: ahora };
      const servicio = (r.servicio as { nombre?: unknown } | null)?.nombre;
      await this.prisma.$transaction(async (tx) => {
        const [ficha, ...unidas] = await this.tomar(tx, r.businessId, fichasDeLaPersona(c.datos, r.clienteId!));
        if (!ficha) return;
        if (conf.bienvenida > 0 && !(await tx.reservaPuntos.findFirst({ where: { businessId: r.businessId, clienteId: { in: [ficha, ...unidas] } }, select: { id: true } }))) {
          await tx.reservaPuntos.createMany({ data: [{ ...comun, clienteId: ficha, tipo: 'BIENVENIDA', puntos: conf.bienvenida, concepto: 'Puntos de bienvenida', clave: `bienvenida:${ficha}` }], skipDuplicates: true });
        }
        if (puntos <= 0) return;
        const { count } = await tx.reservaPuntos.createMany({
          data: [{ ...comun, clienteId: ficha, tipo: 'TURNO', puntos, concepto: (typeof servicio === 'string' && servicio ? servicio : 'Turno').slice(0, 120), reservaId: r.id, clave: `turno:${r.id}` }],
          skipDuplicates: true,
        });
        // La marca en el turno: Mi turno dice cuántos dio, y si el negocio vuelve a los sellos ese turno no cuenta otra vez.
        if (count) {
          const datos = { ...((r.datos as Record<string, unknown> | null) ?? {}), fidelidad: { puntos } };
          await tx.reserva.updateMany({ where: { id: r.id, businessId: r.businessId }, data: { datos: datos as Prisma.InputJsonValue } });
        }
      }, TRANSACCION_CON_CANDADO);
    } catch (e) {
      this.logger.warn(`No se sumaron los puntos del turno ${r.id} (negocio ${r.businessId}): ${describeError(e)}`);
    }
  }

  // ─── Ver ───────────────────────────────────────────────────────────────────

  /** Se deshizo un «Atendido»: lo que ese turno había sumado se saca. La bienvenida queda. No tira. */
  async quitarDelTurno(r: Reserva): Promise<void> {
    try {
      const { count } = await this.prisma.reservaPuntos.deleteMany({ where: { businessId: r.businessId, clave: `turno:${r.id}` } });
      if (!count) return;
      const { fidelidad: _puntos, ...datos } = (r.datos as Record<string, unknown> | null) ?? {};
      await this.prisma.reserva.updateMany({ where: { id: r.id, businessId: r.businessId }, data: { datos: Object.keys(datos).length ? (datos as Prisma.InputJsonValue) : Prisma.DbNull } });
    } catch (e) {
      this.logger.warn(`No se sacaron los puntos del turno ${r.id} (negocio ${r.businessId}): ${describeError(e)}`);
    }
  }

  /** Los puntos de una persona para su ficha del panel. null si el negocio no usa puntos o no tiene ficha donde sumarlos. */
  async de(businessId: string, clave: string, ahora = new Date()): Promise<PuntosDePersona | null> {
    const c = await this.config(businessId);
    const fichas = c ? fichasDeLaPersona(c.datos, clave) : [];
    if (!c || !fichas.length) return null;
    return this.armar(c.f, await this.movimientosDe(this.prisma, businessId, fichas), ahora);
  }

  private armar(f: Fidelidad, movs: ReservaPuntos[], ahora: Date): PuntosDePersona {
    const s = saldoDe(movs, ahora);
    return {
      ...resumen(f, s),
      movimientos: [
        ...movs.map((m): MovimientoPuntosDto => ({ id: m.id, tipo: m.tipo, puntos: m.puntos, concepto: m.concepto, en: m.createdAt.toISOString() })),
        ...s.vencidos.map((v, i): MovimientoPuntosDto => ({ id: `vencidos-${i}`, tipo: 'VENCIMIENTO', puntos: -v.puntos, concepto: 'Puntos vencidos', en: v.en.toISOString() })),
      ].sort((a, b) => b.en.localeCompare(a.en)).slice(0, MAX_MOVIMIENTOS),
    };
  }

  /** Los puntos de la persona de una reserva (Mi turno del sitio), o null si el negocio no los usa. */
  async deReserva(businessId: string, r: Pick<Reserva, 'clienteId' | 'servicioId' | 'servicio' | 'datos'>, ahora = new Date()): Promise<PuntosDeReserva | null> {
    if (!r.clienteId) return null;
    const c = await this.config(businessId);
    if (!c) return null;
    const movs = await this.movimientosDe(this.prisma, businessId, fichasDeLaPersona(c.datos, r.clienteId));
    const sumados = puntosSumados(r.datos);
    return { ...resumen(c.f, saldoDe(movs, ahora)), delTurno: sumados ?? (esCanje(r.datos) ? 0 : puntosDelTurno(c.f.puntos, r)), sumados: sumados !== null };
  }

  // ─── Canjear y ajustar ─────────────────────────────────────────────────────

  /** El negocio le entrega un premio: se descuentan los puntos. 409 si no le alcanzan. */
  async canjear(businessId: string, memberId: string, x: { clave: string; premioId: string; puntos: number; intento: string }, ahora = new Date()): Promise<PuntosDePersona> {
    const c = await this.configOFalla(businessId);
    const premio = c.f.puntos.premios.find((p) => p.id === x.premioId);
    if (!premio) throw new BadRequestException('Ese premio ya no está en la lista.');
    if (premio.puntos !== x.puntos) throw new ConflictException(`Ahora ese premio cuesta ${numero(premio.puntos)} puntos. Volvé a abrir la ficha.`);
    return this.anotar(businessId, memberId, c, x, { tipo: 'CANJE', puntos: -premio.puntos, concepto: premio.nombre, venceEn: null }, ahora);
  }

  /** Sumar o restar a mano, con el motivo. */
  async ajustar(businessId: string, memberId: string, x: { clave: string; puntos: number; motivo: string; intento: string }, ahora = new Date()): Promise<PuntosDePersona> {
    const c = await this.configOFalla(businessId);
    return this.anotar(businessId, memberId, c, x, { tipo: 'AJUSTE', puntos: x.puntos, concepto: x.motivo, venceEn: x.puntos > 0 ? venceEl(ahora, c.f.puntos.venceMeses) : null }, ahora);
  }

  private async configOFalla(businessId: string) {
    const c = await this.config(businessId);
    if (!c) throw new BadRequestException('Los puntos están apagados. Se prenden en Avanzado → Tarjeta de fidelidad.');
    return c;
  }

  private async anotar(
    businessId: string, memberId: string, c: { f: Fidelidad; datos: unknown }, x: { clave: string; intento: string },
    fila: Pick<ReservaPuntos, 'tipo' | 'puntos' | 'concepto' | 'venceEn'>, ahora: Date,
  ): Promise<PuntosDePersona> {
    const { movs, creado } = await this.prisma.$transaction(async (tx) => {
      const fichas = await this.tomar(tx, businessId, fichasDeLaPersona(c.datos, x.clave));
      if (!fichas.length) throw new NotFoundException('Esa persona todavía no tiene ficha: se crea con su primer turno, si dejó un teléfono o un email.');
      const antes = await this.movimientosDe(tx, businessId, fichas);
      const clave = `panel:${x.intento}`;
      // El mismo intento otra vez (dos clics, o se cortó internet): ya está hecho.
      if (antes.some((m) => m.clave === clave)) return { movs: antes, creado: null };
      const { saldo } = saldoDe(antes, ahora);
      if (saldo + fila.puntos < 0) {
        throw new ConflictException(fila.tipo === 'CANJE' ? `No le alcanza: tiene ${numero(saldo)} puntos.` : `Tiene ${numero(saldo)} puntos: no se le pueden restar más.`);
      }
      const nuevo = await tx.reservaPuntos.create({ data: { ...fila, businessId, clienteId: fichas[0], clave, creadoPorMemberId: memberId, createdAt: ahora } });
      return { movs: [...antes, nuevo], creado: nuevo };
    }, TRANSACCION_CON_CANDADO);
    if (creado) {
      await this.audit?.registrar({
        businessId, memberId, entityType: 'reserva_puntos', entityId: creado.id, action: 'CREATE',
        changes: [{ field: 'puntos', before: null, after: creado.puntos }, { field: 'concepto', before: null, after: creado.concepto }],
      });
    }
    return this.armar(c.f, movs, ahora);
  }

  // ─── El aviso de vencimiento ───────────────────────────────────────────────

  /**
   * Un correo a quien tiene puntos por vencer en los próximos AVISO_DIAS. Se llama una vez por día. Sin email no hay
   * aviso (la persona igual lo ve en el link de su turno): por WhatsApp cada uno le costaría al negocio.
   */
  async avisarVencimientos(ahora = new Date()): Promise<{ enviados: number }> {
    const candidatos = await this.prisma.reservaPuntos.findMany({
      where: { puntos: { gt: 0 }, avisadoEn: null, venceEn: { gt: ahora, lte: new Date(ahora.getTime() + AVISO_DIAS * 86_400_000) }, business: { isActive: true, deletedAt: null, isDemo: false } },
      select: { businessId: true, clienteId: true }, distinct: ['businessId', 'clienteId'], orderBy: [{ businessId: 'asc' }, { clienteId: 'asc' }], take: MAX_AVISOS,
    });
    const porNegocio = new Map<string, string[]>();
    for (const x of candidatos) porNegocio.set(x.businessId, [...(porNegocio.get(x.businessId) ?? []), x.clienteId]);
    let enviados = 0;
    for (const [businessId, clientes] of porNegocio) {
      try {
        const c = await this.config(businessId);
        const negocio = c && (await this.avanzado.negocio(businessId));
        if (!c || !negocio) continue;
        const vistas = new Set<string>();
        for (const id of clientes) {
          const fichas = fichasDeLaPersona(c.datos, id);
          if (vistas.has(fichas[0])) continue;
          vistas.add(fichas[0]);
          if (await this.avisarA(businessId, negocio, fichas, ahora)) enviados++;
        }
      } catch (e) {
        this.logger.warn(`Los puntos por vencer del negocio ${businessId}: no se avisaron — ${describeError(e)}`);
      }
    }
    return { enviados };
  }

  private async avisarA(businessId: string, negocio: { nombre: string; subdominio: string }, fichas: string[], ahora: Date): Promise<boolean> {
    const movs = await this.movimientosDe(this.prisma, businessId, fichas);
    const s = saldoDe(movs, ahora);
    const lotes = paraAvisar(s, movs, ahora);
    if (!lotes.length) return false;
    const personas = await this.prisma.customer.findMany({ where: { businessId, id: { in: fichas }, deletedAt: null }, select: { id: true, firstName: true, email: true } });
    const persona = fichas.map((id) => personas.find((p) => p.id === id)).find((p) => p?.email);
    if (!persona?.email) return false;
    const n = lotes.reduce((t, l) => t + l.puntos, 0);
    const [, mes, dia] = ultimoDia(lotes[0].venceEn!).split('-').map(Number);
    const html =
      `<p>Hola ${escaparHtml(persona.firstName)}, tenés <strong>${numero(s.saldo)} puntos</strong> en <strong>${escaparHtml(negocio.nombre)}</strong>, y ${n === s.saldo ? '' : `${numero(n)} `}empiezan a vencer el <strong>${dia}/${mes}</strong>.</p>` +
      '<p>Usalos en tu próxima visita: pedí tu premio en el local.</p>' +
      `<p><a href="https://${escaparHtml(negocio.subdominio)}.orbita.site">Sacar un turno</a></p>`;
    try {
      await this.mail.sendCustomEmail(persona.email, `Tus puntos en ${negocio.nombre} están por vencer`, html, { businessId });
    } catch (e) {
      this.logger.warn(`No se pudo avisar los puntos por vencer (negocio ${businessId}): ${describeError(e)}`);
      return false;
    }
    await this.prisma.reservaPuntos.updateMany({ where: { businessId, id: { in: lotes.map((l) => l.id) } }, data: { avisadoEn: ahora } });
    return true;
  }
}

const numero = (n: number) => n.toLocaleString('es-AR');

function resumen(f: Fidelidad, s: Saldo): Pick<PuntosDePersona, 'saldo' | 'porVencer' | 'premios'> {
  const v = porVencer(s);
  return { saldo: s.saldo, porVencer: v && { puntos: v.puntos, hasta: ultimoDia(v.en) }, premios: [...f.puntos.premios].sort((a, b) => a.puntos - b.puntos) };
}
