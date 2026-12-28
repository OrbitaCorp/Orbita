import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AlquilerRegistro, Prisma, Reserva } from '@prisma/client';
import { isDeepStrictEqual } from 'node:util';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { datosAlojamiento, ReservasCatalogoService } from '../reservas/reservas-catalogo.service';
import { tomarRecurso, TRANSACCION_CON_CANDADO } from '../reservas/candado';
import { diasEntre, fechaYMinutos, instante, sumarDias } from '../reservas/dominio/tiempo';
import {
  claveDe, contratosSePisan, equiposLibres, ESTADOS, estadoValido, faltaUbicacion, guiaParaElHuesped, normalizarDatos, ocupaElContrato, VUELVEN_SIEMPRE, yaHay,
  type Datos, type GuiaPublica, type TipoRegistro, type UsoDeEquipo,
} from './dominio/registros';
import { registroDto, type RegistroDto, type VisitaDto } from './registros.types';

// Lo que anotan los módulos de cada subrubro (dominio/registros.ts dice la forma de cada tipo). Reglas:
//
// - Todo filtra por negocio, y la reserva y la unidad de un registro tienen que ser de ESE negocio y de Alquileres.
// - Cambiar es un compare-and-set sobre `version`: guardar sobre algo que otro ya cambió es 409, nunca lo pisa.
// - Los que hay uno solo por reserva o por unidad los cuida la base (única por negocio, tipo y clave): dos personas
//   que abren la hoja a la vez no crean dos.
// - Los equipos y los contratos se guardan con un candado por negocio: dos pedidos a la vez del último equipo, o dos
//   contratos de la misma unidad, entran de a uno.
// - Un contrato de un alojamiento ocupa sus fechas: deja un bloqueo con SU MISMO id, en la misma transacción. Así el
//   calendario, el sitio y lo que se exporta a Airbnb lo respetan sin saber qué es un contrato.
// - Un turno fijo no se crea ni se mueve por acá: tiene reservas atrás (alquileres-series.service.ts).
// - En auditoría queda qué se tocó, sin nombres, documentos ni montos.

type Db = Prisma.TransactionClient | PrismaService;

export interface NuevoRegistro { tipo: TipoRegistro; estado?: string; recursoId?: string | null; reservaId?: string | null; fecha?: string | null; datos: unknown }
export interface CambioRegistro { version: number; estado?: string; fecha?: string | null; datos?: unknown }

/** Cuánto para atrás vuelve lo que tiene fecha. */
export const DIAS_DE_HISTORIA = 190;
const YA_CAMBIO = 'Alguien lo cambió mientras lo mirabas. Recargá la página y probá de nuevo.';
const esRepetido = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
/** Las reservas que ya no ocupan lugar. */
const CAIDAS: Prisma.ReservaWhereInput['estado'] = { in: ['CANCELADA', 'VENCIDA'] };

@Injectable()
export class AlquileresRegistrosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: ReservasCatalogoService,
    // Opcional solo para los tests unitarios; Nest lo inyecta siempre.
    private readonly audit?: AuditService,
  ) {}

  /**
   * Lo que el panel necesita para trabajar: todo lo que sigue abierto o sin cobrar, los contratos, los packs y los
   * huéspedes, lo que no tiene fecha, y lo fechado desde `desde`. No hay tope de cantidad: nunca falta algo sin que se
   * note. Lo único que no viene es lo ya cerrado de antes de `desde`, y por eso `desde` va en la respuesta.
   */
  async listar(businessId: string, ahora = new Date()): Promise<{ data: RegistroDto[]; desde: string }> {
    const desde = sumarDias(fechaYMinutos(ahora).fecha, -DIAS_DE_HISTORIA);
    const filas = await this.prisma.alquilerRegistro.findMany({
      where: {
        businessId,
        OR: [
          { fecha: { gte: desde } },
          { fecha: null },
          ...Object.entries(VUELVEN_SIEMPRE).map(([tipo, estados]) => ({ tipo, estado: { in: estados } })),
          { datos: { path: ['pagado'], equals: false } },
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return { data: filas.map(registroDto), desde };
  }

  async crear(businessId: string, memberId: string, r: NuevoRegistro): Promise<RegistroDto> {
    if (r.tipo === 'serie') throw new BadRequestException('Un turno fijo se crea desde Turnos fijos: reserva cada semana.');
    const estado = this.estado(r.tipo, r.estado ?? ESTADOS[r.tipo][0]);
    const datos = this.datos(r.tipo, r.datos);
    const donde = { reservaId: r.reservaId ?? null, recursoId: r.recursoId ?? null, fecha: r.fecha ?? null };
    this.ubicado(r.tipo, donde);
    if (donde.recursoId) await this.unidad(businessId, donde.recursoId);
    const reserva = donde.reservaId ? await this.reservaPropia(this.prisma, businessId, donde.reservaId) : null;
    if (r.tipo === 'uso' && reserva && ['CANCELADA', 'VENCIDA'].includes(reserva.estado)) throw new BadRequestException('Esa reserva está cancelada: no se le anotan equipos.');

    const guardar = (db: Db) => db.alquilerRegistro.create({
      data: { businessId, tipo: r.tipo, estado, ...donde, clave: claveDe(r.tipo, donde, datos), datos: datos as Prisma.InputJsonValue, creadoPorMemberId: memberId },
    });
    const creado = await this.sinRepetir(r.tipo, () => {
      if (r.tipo === 'uso' && estado !== 'devuelto') {
        return this.conCandado('equipos', businessId, async (tx) => {
          await this.queAlcance(tx, businessId, datos, donde.reservaId as string);
          return guardar(tx);
        });
      }
      if (r.tipo === 'contrato' && estado === 'vigente') {
        return this.conCandado('contratos', businessId, async (tx) => {
          await this.queEsteLibre(tx, businessId, donde.recursoId, datos);
          const c = await guardar(tx);
          await this.ocupar(tx, businessId, memberId, c, true);
          return c;
        });
      }
      return guardar(this.prisma);
    });
    await this.audit?.registrar({ businessId, memberId, entityType: 'alquiler_registro', entityId: creado.id, action: 'CREATE', changes: [{ field: 'tipo', before: null, after: creado.tipo }, { field: 'estado', before: null, after: creado.estado }] });
    return registroDto(creado);
  }

  async cambiar(businessId: string, memberId: string, id: string, c: CambioRegistro): Promise<RegistroDto> {
    const antes = await this.registro(this.prisma, businessId, id);
    if (antes.version !== c.version) throw new ConflictException(YA_CAMBIO);
    const tipo = antes.tipo as TipoRegistro;
    const estado = c.estado === undefined ? antes.estado : this.estado(tipo, c.estado);
    const datos = c.datos === undefined || c.datos === null ? (antes.datos as Datos) : this.datos(tipo, c.datos);
    const donde = { reservaId: antes.reservaId, recursoId: antes.recursoId, fecha: c.fecha === undefined ? antes.fecha : c.fecha };
    // Lo que dejó de estar (una unidad borrada) no impide cerrar lo ya anotado: solo se mira la fecha si la cambian.
    if (c.fecha !== undefined) this.ubicado(tipo, donde);
    if (tipo === 'serie') this.soloContacto(antes, estado, donde.fecha, datos);

    const guardar = async (db: Db) => {
      const { count } = await db.alquilerRegistro.updateMany({
        where: { id, businessId, version: c.version },
        data: { estado, fecha: donde.fecha, clave: c.fecha === undefined && tipo !== 'ficha' ? antes.clave : claveDe(tipo, donde, datos), datos: datos as Prisma.InputJsonValue, version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictException(YA_CAMBIO);
      return this.registro(db, businessId, id);
    };
    const final = await this.sinRepetir(tipo, () => {
      if (tipo === 'uso' && estado !== 'devuelto' && this.pideMas(antes, datos)) {
        return this.conCandado('equipos', businessId, async (tx) => {
          await this.queAlcance(tx, businessId, datos, antes.reservaId as string, id);
          return guardar(tx);
        });
      }
      // Solo si cambian las fechas o vuelve a estar vigente: anotar un pago no tiene por qué fallar por otro contrato.
      if (tipo === 'contrato' && estado === 'vigente' && (antes.estado !== 'vigente' || ['inicio', 'fin', 'terminadoEl'].some((k) => (antes.datos as Datos)[k] !== datos[k]))) {
        return this.conCandado('contratos', businessId, async (tx) => {
          await this.queEsteLibre(tx, businessId, antes.recursoId, datos, id);
          const c = await guardar(tx);
          await this.ocupar(tx, businessId, memberId, c, true);
          return c;
        });
      }
      // Terminarlo o cambiar de quién es nunca se frena, pero el calendario tiene que decir lo mismo.
      if (tipo === 'contrato' && (estado !== antes.estado || ['terminadoEl', 'inquilino'].some((k) => (antes.datos as Datos)[k] !== datos[k]))) {
        return this.conCandado('contratos', businessId, async (tx) => {
          const c = await guardar(tx);
          await this.ocupar(tx, businessId, memberId, c, false);
          return c;
        });
      }
      return guardar(this.prisma);
    });
    const tocados = [...new Set([...Object.keys(antes.datos as Datos), ...Object.keys(datos)])].filter((k) => !isDeepStrictEqual((antes.datos as Datos)[k], datos[k]));
    await this.audit?.registrar({
      businessId, memberId, entityType: 'alquiler_registro', entityId: id, action: 'UPDATE',
      changes: [
        { field: 'tipo', before: tipo, after: tipo },
        ...(estado !== antes.estado ? [{ field: 'estado', before: antes.estado, after: estado }] : []),
        ...(donde.fecha !== antes.fecha ? [{ field: 'fecha', before: antes.fecha, after: donde.fecha }] : []),
        // Qué campos, nunca qué decían: hay nombres, documentos y la clave del wifi.
        ...(tocados.length ? [{ field: 'datos', before: null, after: tocados.join(', ') }] : []),
      ],
    });
    return registroDto(final);
  }

  /** Un producto o un equipo borrado no toca lo anotado: el cargo guarda su propio concepto y precio. */
  async borrar(businessId: string, memberId: string, id: string): Promise<{ ok: true }> {
    const r = await this.registro(this.prisma, businessId, id);
    if (r.tipo === 'serie' && r.estado === 'activa') throw new BadRequestException('Primero terminá el turno fijo: así se cancelan las reservas que quedaron por delante.');
    if (r.tipo === 'equipo') {
      await this.conCandado('equipos', businessId, async (tx) => {
        const afuera = await tx.alquilerRegistro.count({
          where: { businessId, tipo: 'uso', estado: 'pedido', datos: { path: ['equipoId'], equals: id }, reserva: { isNot: { estado: CAIDAS } } },
        });
        if (afuera > 0) throw new BadRequestException(`Está anotado en ${afuera} ${afuera === 1 ? 'reserva' : 'reservas'} y todavía no se devolvió. Marcalo como devuelto y después borralo.`);
        await tx.alquilerRegistro.deleteMany({ where: { id, businessId } });
      });
    } else if (r.tipo === 'contrato') {
      await this.conCandado('contratos', businessId, async (tx) => {
        await tx.reservaBloqueo.deleteMany({ where: { id, businessId } });
        await tx.alquilerRegistro.deleteMany({ where: { id, businessId } });
      });
    } else {
      await this.prisma.alquilerRegistro.deleteMany({ where: { id, businessId } });
    }
    await this.audit?.registrar({ businessId, memberId, entityType: 'alquiler_registro', entityId: id, action: 'DELETE', changes: [{ field: 'tipo', before: r.tipo, after: null }, { field: 'estado', before: r.estado, after: null }] });
    return { ok: true };
  }

  /**
   * Quién vino y quién faltó en los últimos dos años, para Fidelidad y Faltas: el panel carga solo seis meses de
   * reservas y un huésped vuelve una vez por año. Va lo justo para contar, sin plata ni notas.
   */
  async visitas(businessId: string, ahora = new Date()): Promise<{ data: VisitaDto[] }> {
    const filas = await this.prisma.reserva.findMany({
      where: {
        businessId, modulo: 'ALQUILERES', inicio: { gte: new Date(ahora.getTime() - 731 * 86_400_000) },
        OR: [{ estado: { in: ['COMPLETADA', 'AUSENTE'] } }, { estado: 'CONFIRMADA', fin: { lte: ahora } }],
      },
      select: { id: true, estado: true, fecha: true, inicio: true, fin: true, clienteId: true, clienteNombre: true, clienteTelefono: true, clienteEmail: true },
      orderBy: { inicio: 'desc' },
      take: 20_000,
    });
    return {
      data: filas.map((r) => ({
        id: r.id, falto: r.estado === 'AUSENTE', fecha: r.fecha, noches: Math.max(0, diasEntre(r.fecha, fechaYMinutos(r.fin).fecha)),
        clienteId: r.clienteId, clienteNombre: r.clienteNombre, clienteTelefono: r.clienteTelefono, clienteEmail: r.clienteEmail,
      })),
    };
  }

  /**
   * La guía de la unidad de una reserva, para quien tiene su enlace personal. Solo con la reserva confirmada: una
   * pendiente de seña todavía no es de nadie y una cancelada ya no lo es.
   */
  async guiaDelHuesped(businessId: string, r: Pick<Reserva, 'modulo' | 'estado' | 'recursoId' | 'inicio' | 'fin' | 'pagado' | 'precio'>, ahora = new Date()): Promise<GuiaPublica | null> {
    if (r.modulo !== 'ALQUILERES' || r.estado !== 'CONFIRMADA') return null;
    const guia = await this.prisma.alquilerRegistro.findFirst({ where: { businessId, tipo: 'guia', recursoId: r.recursoId }, select: { datos: true } });
    if (!guia) return null;
    return guiaParaElHuesped(guia.datos, { inicio: r.inicio, pagado: Number(r.pagado), precio: Number(r.precio), diaSalida: fechaYMinutos(r.fin).fecha }, ahora, fechaYMinutos(ahora).fecha);
  }

  // ─── Lo de adentro ────────────────────────────────────────────────────────

  private estado(tipo: TipoRegistro, estado: string): string {
    if (!estadoValido(tipo, estado)) throw new BadRequestException('Ese estado no existe para esto.');
    return estado;
  }

  private datos(tipo: TipoRegistro, datos: unknown): Datos {
    const r = normalizarDatos(tipo, datos);
    if (!r.ok) throw new BadRequestException(r.motivo);
    return r.valor;
  }

  private ubicado(tipo: TipoRegistro, donde: { reservaId: string | null; recursoId: string | null; fecha: string | null }): void {
    const falta = faltaUbicacion(tipo, donde);
    if (falta) throw new BadRequestException(falta);
  }

  private async registro(db: Db, businessId: string, id: string): Promise<AlquilerRegistro> {
    const r = await db.alquilerRegistro.findFirst({ where: { id, businessId } });
    if (!r) throw new NotFoundException('Eso ya no está: puede que lo hayan borrado. Recargá la página.');
    return r;
  }

  /** La unidad tiene que ser de este negocio (el catálogo da 404 si no) y de Alquileres. */
  private async unidad(businessId: string, recursoId: string): Promise<void> {
    const r = await this.catalogo.recurso(businessId, recursoId);
    if (r.modulo !== 'ALQUILERES') throw new BadRequestException('Esa unidad no es de Alquileres.');
  }

  private async reservaPropia(db: Db, businessId: string, id: string) {
    const r = await db.reserva.findFirst({ where: { id, businessId, modulo: 'ALQUILERES' }, select: { id: true, estado: true, inicio: true, fin: true } });
    if (!r) throw new NotFoundException('Esa reserva no existe.');
    return r;
  }

  /** Lo que la base rechaza por repetido, dicho para mostrar. */
  private async sinRepetir<T>(tipo: TipoRegistro, hacer: () => Promise<T>): Promise<T> {
    try {
      return await hacer();
    } catch (e) {
      if (esRepetido(e)) throw new ConflictException(yaHay(tipo));
      throw e;
    }
  }

  /**
   * Un turno fijo tiene reservas ya creadas: cambiarle el día o la hora acá lo dejaría diciendo una cosa y la agenda
   * otra, y el precio pide otro permiso. Por acá se corrige solo de quién es.
   */
  private soloContacto(antes: AlquilerRegistro, estado: string, fecha: string | null, datos: Datos): void {
    const viejo = antes.datos as Datos;
    if (!isDeepStrictEqual(viejo.turnos, datos.turnos)) throw new BadRequestException('Los turnos de un turno fijo los arma el sistema: cancelá o mové la reserva de esa fecha.');
    const otro = [...new Set([...Object.keys(viejo), ...Object.keys(datos)])].some((k) => !['clienteNombre', 'telefono'].includes(k) && !isDeepStrictEqual(viejo[k], datos[k]));
    if (otro || estado !== antes.estado || fecha !== antes.fecha) throw new BadRequestException('Para cambiar el día, la hora, el precio o hasta cuándo va, terminá este turno fijo y armá otro.');
  }

  // ─── Equipos y contratos ──────────────────────────────────────────────────────────────

  /**
   * Una transacción con un candado de este negocio (el de los equipos o el de los contratos): dos pedidos a la vez
   * entran de a uno, y el segundo ya ve lo que anotó el primero. Se suelta solo al terminar la transacción.
   */
  private conCandado<T>(que: 'equipos' | 'contratos', businessId: string, hacer: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`alquileres-${que}:${businessId}`}))`;
      return hacer(tx);
    }, TRANSACCION_CON_CANDADO);
  }

  /** Si el cambio ocupa equipos que antes no ocupaba. Marcar uno roto o pedir menos no se frena nunca: es lo que pasó. */
  private pideMas(antes: AlquilerRegistro, datos: Datos): boolean {
    const viejo = antes.datos as Datos;
    return antes.estado === 'devuelto' || viejo.equipoId !== datos.equipoId || Number(datos.cantidad) > Number(viejo.cantidad);
  }

  /** 400 si la unidad ya tiene un contrato vigente en esas fechas. Con el candado puesto. */
  private async queEsteLibre(tx: Prisma.TransactionClient, businessId: string, recursoId: string | null, datos: Datos, salvo?: string): Promise<void> {
    if (!recursoId) return; // La unidad se borró: no hay con qué pisarse.
    const vigentes = await tx.alquilerRegistro.findMany({ where: { businessId, tipo: 'contrato', estado: 'vigente', recursoId, ...(salvo ? { id: { not: salvo } } : {}) } });
    const otro = vigentes.map((v) => v.datos as Datos).find((v) => contratosSePisan(v, datos));
    if (otro) throw new BadRequestException(`Esa unidad ya tiene un contrato vigente en esas fechas, con ${String(otro.inquilino)}. Terminá ese contrato o cambiá las fechas.`);
  }

  /**
   * Deja en el calendario lo que ocupa el contrato, si es de un alojamiento. Con `revisar`, 400 si en esas fechas ya hay
   * una reserva (de acá o de Airbnb): el candado del recurso es el mismo que toma una reserva nueva, así que entre
   * mirar y ocupar no se cuela ninguna.
   */
  private async ocupar(tx: Prisma.TransactionClient, businessId: string, memberId: string, c: AlquilerRegistro, revisar: boolean, ahora = new Date()): Promise<void> {
    if (!c.recursoId) return;
    const recurso = await tx.reservaRecurso.findFirst({ where: { id: c.recursoId, businessId, tipo: 'ALOJAMIENTO', eliminadoEn: null }, select: { id: true, datos: true } });
    if (!recurso) return;
    await tomarRecurso(tx, businessId, recurso.id);
    const datos = c.datos as Datos;
    const rango = ocupaElContrato(datos, fechaYMinutos(ahora).fecha);
    if (!rango) { await tx.reservaBloqueo.deleteMany({ where: { id: c.id, businessId } }); return; }
    const { checkIn, checkOut } = datosAlojamiento(recurso.datos);
    const inicio = instante(rango.desde, checkIn);
    const fin = instante(rango.hasta, checkOut);
    if (revisar && fin > ahora) {
      const desde = inicio > ahora ? inicio : ahora;
      const r = await tx.reserva.findFirst({
        where: { businessId, recursoId: recurso.id, inicio: { lt: fin }, fin: { gt: desde }, OR: [{ estado: { in: ['PENDIENTE', 'CONFIRMADA'] } }, { estado: 'RETENIDA', retenidaHasta: { gte: ahora } }] },
        select: { clienteNombre: true, fecha: true }, orderBy: { inicio: 'asc' },
      });
      if (r) throw new BadRequestException(`En esas fechas ya hay una reserva${r.clienteNombre ? ` de ${r.clienteNombre}` : ''}, desde el ${r.fecha.split('-').reverse().join('/')}. Movela o cancelala, o elegí otras fechas.`);
      const afuera = await tx.reservaBloqueo.findFirst({ where: { businessId, recursoId: recurso.id, origen: 'ICAL', externoTipo: 'RESERVADO', inicio: { lt: fin }, fin: { gt: desde } }, select: { inicio: true } });
      if (afuera) throw new BadRequestException(`En esas fechas ya hay una reserva de Airbnb, desde el ${fechaYMinutos(afuera.inicio).fecha.split('-').reverse().join('/')}. Elegí otras fechas.`);
    }
    const motivo = `Por mes: ${String(datos.inquilino)}`.slice(0, 200);
    await tx.reservaBloqueo.upsert({
      where: { id: c.id },
      create: { id: c.id, businessId, modulo: 'ALQUILERES', recursoId: recurso.id, inicio, fin, motivo, creadoPorMemberId: memberId },
      update: { inicio, fin, motivo },
    });
  }

  /** 400 si a esa hora no quedan tantos. Se llama con el candado puesto y todo se lee adentro. */
  private async queAlcance(tx: Prisma.TransactionClient, businessId: string, datos: Datos, reservaId: string, salvo?: string): Promise<void> {
    const equipoId = datos.equipoId as string;
    const equipo = await tx.alquilerRegistro.findFirst({ where: { id: equipoId, businessId, tipo: 'equipo' } });
    if (!equipo) throw new NotFoundException('Ese equipo ya no está. Recargá la página.');
    const reserva = await this.reservaPropia(tx, businessId, reservaId);
    const usos = await tx.alquilerRegistro.findMany({
      where: { businessId, tipo: 'uso', estado: { not: 'devuelto' }, datos: { path: ['equipoId'], equals: equipoId } },
      include: { reserva: { select: { id: true, estado: true, inicio: true, fin: true } } },
    });
    const e = equipo.datos as Datos;
    const libres = equiposLibres(Number(e.cantidad), usos.map((u): UsoDeEquipo => ({ id: u.id, estado: u.estado, cantidad: Number((u.datos as Datos).cantidad), reserva: u.reserva })), reserva, salvo);
    if (Number(datos.cantidad) > libres) {
      throw new BadRequestException(libres === 0 ? `No queda ${String(e.nombre)} para ese horario.` : `De ${String(e.nombre)} ${libres === 1 ? 'queda 1' : `quedan ${libres}`} para ese horario.`);
    }
  }
}
