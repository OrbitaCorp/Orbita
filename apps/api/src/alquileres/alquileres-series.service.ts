import { BadRequestException, ConflictException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AlquilerRegistro, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { describeError } from '../common/utils/describe-error.util';
import { ReservasCatalogoService } from '../reservas/reservas-catalogo.service';
import { ReservasService } from '../reservas/reservas.service';
import { claveDeSerie, SEGUIDOS_DE_UN_TURNO_FIJO } from '../reservas/dominio/turnos-fijos';
import { diasEntre, fechaYMinutos, instante, sumarDias } from '../reservas/dominio/tiempo';
import { fechasDeSerie, normalizarDatos, type DatosSerie, type TurnoDeSerie } from './dominio/registros';
import { DIAS_DE_HISTORIA } from './alquileres-registros.service';
import { registroDto, type RegistroDto } from './registros.types';

// Turnos fijos: "los martes a las 21, la cancha 2, Los Nísperos". Es un registro `serie` y una reserva común del motor
// por semana, siempre con ocho semanas por delante. Reglas:
//
// - Cada fecha la crea ReservasService.crear: el lugar, el horario y los bloqueos los cuida el motor, no esto.
// - La clave de idempotencia es la serie y la fecha: por más que se repita (un reintento, dos corridas a la vez), una
//   fecha tiene UNA reserva. Si el dueño la canceló, la clave devuelve esa misma cancelada: no se vuelve a crear.
// - Una fecha que no se puede (tomada, cerrada, bloqueada) queda anotada con el motivo y las demás siguen. Un error
//   que no es una regla (la base) sí corta: seguir a ciegas dejaría la serie a medias sin que nadie lo sepa.
// - No sale un correo por fecha: el motor le escribe al email de la reserva, y acá va solo el teléfono.

/** Cuántas series se revisan por corrida: cada cinco minutos alcanza para miles por día. */
const POR_CORRIDA = 20;
const INTENTOS = 3;
const NOTA = 'Turno fijo';
/** Hasta cuándo se puede poner que empieza. */
const DIAS_PARA_EMPEZAR = 366;

export interface NuevaSerie { recursoId: string; clienteNombre: string; telefono?: string; dia: number; inicio: number; fin: number; desde: string; hasta?: string | null; precio?: number | null }

/** Lo que el motor dice que no se puede ese día. Un 404 (la cancha no está) no es de una fecha: es de toda la serie. */
const esRegla = (e: unknown): e is HttpException => e instanceof ConflictException || e instanceof BadRequestException;
/** A un negocio dado de baja no se le siguen creando reservas. */
const DE_UN_NEGOCIO_ACTIVO = { business: { isActive: true } };
const datosDe = (r: AlquilerRegistro) => r.datos as unknown as DatosSerie;
const aJson = (d: DatosSerie) => d as unknown as Prisma.InputJsonValue;

@Injectable()
export class AlquileresSeriesService {
  private readonly logger = new Logger(AlquileresSeriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: ReservasCatalogoService,
    private readonly reservas: ReservasService,
    // Opcional solo para los tests unitarios; Nest lo inyecta siempre.
    private readonly audit?: AuditService,
  ) {}

  async crear(businessId: string, memberId: string, s: NuevaSerie, ahora = new Date()): Promise<RegistroDto> {
    const { recursoId, ...resto } = s;
    const leido = normalizarDatos('serie', { ...resto, turnos: [] });
    if (!leido.ok) throw new BadRequestException(leido.motivo);
    const datos = leido.valor as unknown as DatosSerie;
    const recurso = await this.catalogo.recurso(businessId, recursoId);
    if (recurso.modulo !== 'ALQUILERES' || recurso.tipo !== 'CANCHA') throw new BadRequestException('Los turnos fijos son para lo que se alquila por hora.');
    const { fecha: hoy } = fechaYMinutos(ahora);
    if (datos.hasta && datos.hasta < datos.desde) throw new BadRequestException('La fecha en que termina tiene que ser después de la que empieza.');
    if (diasEntre(hoy, datos.desde) > DIAS_PARA_EMPEZAR) throw new BadRequestException('Puede empezar hasta un año más adelante.');
    const fechas = this.fechasQueFaltan(datos, ahora);
    if (fechas.length === 0) throw new BadRequestException('Entre esas fechas no cae ningún turno. Revisá el día y hasta cuándo va.');

    // La serie se guarda antes que sus reservas: si el servidor se cae en el medio, el dueño la ve y la puede terminar,
    // y la corrida de cada día completa lo que falte. Al revés quedarían reservas sueltas que nadie sabe de dónde salen.
    const id = randomUUID();
    const serie = await this.prisma.alquilerRegistro.create({ data: { id, businessId, tipo: 'serie', estado: 'activa', recursoId, datos: aJson(datos), creadoPorMemberId: memberId } });
    const turnos: TurnoDeSerie[] = [];
    try {
      await this.reservar(serie, fechas, turnos, memberId, ahora);
    } catch (e) {
      await this.deshacer(businessId, id, memberId, turnos, ahora);
      throw e;
    }
    if (!turnos.some((t) => t.reservaId)) {
      await this.prisma.alquilerRegistro.deleteMany({ where: { id, businessId } });
      throw new BadRequestException(`No se pudo reservar ninguna fecha. ${turnos[0].motivo ?? ''}`.trim());
    }
    const final = await this.guardarTurnos(businessId, id, turnos, ahora);
    if (!final) throw new ConflictException('El turno fijo se terminó mientras se creaba. Recargá la página.');
    await this.audit?.registrar({ businessId, memberId, entityType: 'alquiler_registro', entityId: id, action: 'CREATE', changes: [{ field: 'tipo', before: null, after: 'serie' }, { field: 'turnos', before: null, after: `${turnos.filter((t) => t.reservaId).length} de ${turnos.length}` }] });
    return registroDto(final);
  }

  /**
   * Cancela lo que quedaba por delante sin ningún pago y la da por terminada. Lo pagado queda: devolver o no lo decide
   * el dueño, reserva por reserva. Repetirlo no rompe nada, y si algo falla a la mitad la serie sigue activa y se
   * puede volver a tocar "Terminar".
   */
  async terminar(businessId: string, memberId: string, id: string, ahora = new Date()): Promise<RegistroDto> {
    const { fecha: hoy } = fechaYMinutos(ahora);
    for (let intento = 1; ; intento++) {
      const serie = await this.serie(businessId, id);
      await this.cancelarLoQueSigue(businessId, id, memberId, ahora);
      if (serie.estado === 'terminada') return registroDto(serie);
      const d = datosDe(serie);
      // Si en el medio la corrida automática le sumó una semana, la versión cambió: se vuelve a cancelar y a probar.
      const { count } = await this.prisma.alquilerRegistro.updateMany({
        where: { id, businessId, version: serie.version },
        data: { estado: 'terminada', datos: aJson({ ...d, hasta: d.hasta && d.hasta < hoy ? d.hasta : hoy }), version: { increment: 1 } },
      });
      if (count === 1) break;
      if (intento >= INTENTOS) throw new ConflictException('Alguien está cambiando ese turno fijo. Probá de nuevo en un momento.');
    }
    await this.audit?.registrar({ businessId, memberId, entityType: 'alquiler_registro', entityId: id, action: 'UPDATE', changes: [{ field: 'tipo', before: 'serie', after: 'serie' }, { field: 'estado', before: 'activa', after: 'terminada' }] });
    return registroDto(await this.serie(businessId, id));
  }

  /**
   * La corrida automática (internal-cron, cada 5 minutos): a cada serie activa que hoy no se revisó le crea las semanas
   * que faltan para tener ocho por delante. Recorre todos los negocios, por eso está en EXCEPCIONES de
   * aislamiento-consultas.unit-spec.ts. La que falla no frena a las demás y se vuelve a probar mañana: hay siete
   * semanas de margen.
   */
  async extenderPendientes(ahora = new Date()): Promise<{ revisadas: number; creadas: number; fallidas: number }> {
    const inicioDeHoy = instante(fechaYMinutos(ahora).fecha, 0);
    const pendientes = await this.prisma.alquilerRegistro.findMany({
      where: { tipo: 'serie', estado: 'activa', updatedAt: { lt: inicioDeHoy }, ...DE_UN_NEGOCIO_ACTIVO },
      orderBy: { updatedAt: 'asc' },
      take: POR_CORRIDA,
    });
    let creadas = 0;
    let fallidas = 0;
    for (const p of pendientes) {
      try {
        // Se reclama antes de empezar: dos corridas a la vez no la revisan las dos, y una que falla no traba la cola.
        // La versión no sube: para quien la está mirando en el panel no cambió nada.
        const { count } = await this.prisma.alquilerRegistro.updateMany({ where: { id: p.id, businessId: p.businessId, version: p.version, estado: 'activa', updatedAt: { lt: inicioDeHoy } }, data: { updatedAt: ahora } });
        if (count === 1) creadas += await this.extender(p, ahora);
      } catch (e) {
        fallidas++;
        this.logger.warn(`Turno fijo ${p.id}: no se pudieron crear las semanas que faltan — ${describeError(e)}`);
      }
    }
    if (creadas || fallidas) this.logger.log(`Turnos fijos: ${pendientes.length} revisados, ${creadas} reservas nuevas, ${fallidas} con error`);
    return { revisadas: pendientes.length, creadas, fallidas };
  }

  private async extender(serie: AlquilerRegistro, ahora: Date): Promise<number> {
    const { businessId, id } = serie;
    const d = datosDe(serie);
    // Llegó a la fecha en que terminaba: queda terminada sola, sin tocar ninguna reserva.
    if (d.hasta && d.hasta < fechaYMinutos(ahora).fecha) {
      await this.prisma.alquilerRegistro.updateMany({ where: { id, businessId, version: serie.version }, data: { estado: 'terminada', version: { increment: 1 } } });
      return 0;
    }
    const fechas = this.fechasQueFaltan(d, ahora);
    if (fechas.length === 0) return 0;
    const turnos: TurnoDeSerie[] = [];
    try {
      await this.reservar(serie, fechas, turnos, undefined, ahora);
    } finally {
      // También si se cortó a la mitad: lo que se llegó a crear queda anotado.
      if (turnos.length && !(await this.guardarTurnos(businessId, id, turnos, ahora))) {
        // La terminaron o la borraron mientras se creaban: esas reservas no van.
        await this.cancelarLoQueSigue(businessId, id, undefined, ahora);
        turnos.length = 0;
      }
    }
    return turnos.filter((t) => t.reservaId).length;
  }

  // ─── Lo de adentro ────────────────────────────────────────────────────────

  private async serie(businessId: string, id: string): Promise<AlquilerRegistro> {
    const r = await this.prisma.alquilerRegistro.findFirst({ where: { id, businessId, tipo: 'serie' } });
    if (!r) throw new NotFoundException('Ese turno fijo no existe.');
    return r;
  }

  /** Las de las próximas ocho semanas que todavía no se probaron. Las de hoy cuya hora ya pasó no van. */
  private fechasQueFaltan(d: DatosSerie, ahora: Date): string[] {
    const ya = new Set(d.turnos.map((t) => t.fecha));
    return fechasDeSerie(d, fechaYMinutos(ahora).fecha).filter((f) => !ya.has(f) && instante(f, d.inicio) > ahora);
  }

  /** Crea la reserva de cada fecha y va anotando en `turnos` cómo salió. Corta con el error si no es una regla del motor. */
  private async reservar(serie: AlquilerRegistro, fechas: string[], turnos: TurnoDeSerie[], memberId: string | undefined, ahora: Date): Promise<void> {
    const d = datosDe(serie);
    if (!serie.recursoId) throw new NotFoundException('La cancha de ese turno fijo ya no está.');
    for (const fecha of fechas) {
      try {
        const r = await this.reservas.crear(
          serie.businessId,
          { modulo: 'ALQUILERES', recursoId: serie.recursoId, fecha, inicioMinutos: d.inicio, duracionMinutos: d.fin - d.inicio, datos: { serieId: serie.id } },
          {
            estado: 'CONFIRMADA', origen: 'PANEL', actor: memberId ? 'NEGOCIO' : 'SISTEMA', memberId, clave: `${claveDeSerie(serie.id)}${fecha}`,
            cliente: { nombre: d.clienteNombre, telefono: d.telefono || undefined }, notaInterna: NOTA, precioManual: d.precio, seguidos: SEGUIDOS_DE_UN_TURNO_FIJO,
          },
          ahora,
        );
        turnos.push({ fecha, reservaId: r.id });
      } catch (e) {
        if (!esRegla(e)) throw e;
        turnos.push({ fecha, motivo: e.message.slice(0, 300) });
      }
    }
  }

  /**
   * Suma turnos a lo guardado, con compare-and-set. Si en el medio alguien corrigió el teléfono, se vuelve a leer y se
   * suma sobre eso. Devuelve null si la serie ya no está activa. Los de hace más de 190 días se sacan: la reserva
   * sigue en la agenda, y si no la lista crecería para siempre.
   */
  private async guardarTurnos(businessId: string, id: string, nuevos: TurnoDeSerie[], ahora: Date): Promise<AlquilerRegistro | null> {
    const desde = sumarDias(fechaYMinutos(ahora).fecha, -DIAS_DE_HISTORIA);
    for (let intento = 1; intento <= INTENTOS; intento++) {
      const actual = await this.prisma.alquilerRegistro.findFirst({ where: { id, businessId } });
      if (!actual || actual.estado !== 'activa') return null;
      const d = datosDe(actual);
      const porFecha = new Map([...d.turnos, ...nuevos].map((t) => [t.fecha, t]));
      const turnos = [...porFecha.values()].filter((t) => t.fecha >= desde).sort((a, b) => a.fecha.localeCompare(b.fecha));
      const { count } = await this.prisma.alquilerRegistro.updateMany({ where: { id, businessId, version: actual.version }, data: { datos: aJson({ ...d, turnos }), version: { increment: 1 } } });
      if (count === 1) return this.serie(businessId, id);
    }
    throw new ConflictException('Alguien está cambiando ese turno fijo. Recargá la página.');
  }

  /**
   * Cancela las reservas de la serie que todavía no empezaron y no tienen ningún pago. Se buscan por su clave y no por
   * `turnos`: así entra también una que se creó y no llegó a anotarse.
   */
  private async cancelarLoQueSigue(businessId: string, id: string, memberId: string | undefined, ahora: Date): Promise<void> {
    const quedan = await this.prisma.reserva.findMany({
      where: { businessId, claveIdempotencia: { startsWith: claveDeSerie(id) }, inicio: { gt: ahora }, estado: { in: ['PENDIENTE', 'CONFIRMADA'] }, pagado: 0 },
      select: { id: true },
      orderBy: { inicio: 'asc' },
    });
    for (const r of quedan) {
      try {
        await this.reservas.cancelar(businessId, { id: r.id }, { actor: memberId ? 'NEGOCIO' : 'SISTEMA', memberId, motivo: 'Terminó el turno fijo.', soloSinPagos: true }, ahora);
      } catch (e) {
        // 409: justo la pagaron o cambió de estado. Esa queda como está.
        if (!(e instanceof ConflictException)) throw e;
      }
    }
  }

  /**
   * Se cortó a la mitad por algo que no es una regla. Quien la creó va a ver un error y a probar de nuevo, así que lo
   * que llegó a reservarse se cancela y la serie se borra. Si ni eso se puede (la base está caída), la serie queda con
   * lo que tiene y se termina desde el panel.
   */
  private async deshacer(businessId: string, id: string, memberId: string, turnos: TurnoDeSerie[], ahora: Date): Promise<void> {
    try {
      await this.cancelarLoQueSigue(businessId, id, memberId, ahora);
      await this.prisma.alquilerRegistro.deleteMany({ where: { id, businessId } });
    } catch (e) {
      this.logger.error(`Turno fijo ${id}: se cortó al crearlo y no se pudo deshacer — ${describeError(e)}`);
      await this.guardarTurnos(businessId, id, turnos, ahora).catch(() => undefined);
    }
  }
}
