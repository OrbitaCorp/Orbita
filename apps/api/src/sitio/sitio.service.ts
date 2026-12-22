import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformAdminLogService } from '../platform/platform-admin-log.service';
import { DocumentoInvalido, revisarConfig, revisarTematica, type ConfigDelSitio } from './documento';
import { errorDeVentana, programacionVigente, proximoCambio } from './vigencia';
import { DescartarBorradorDto, GuardarSitioDto, PlantillaSitioDto, ProgramacionSitioDto } from './sitio.dto';

// El sitio web de Órbita (super admin → Sitio web). Ver README.md de esta
// carpeta para el modelo completo; lo esencial:
//
// - Una fila (`sitio_publicacion`, id "orbita") guarda lo publicado y el
//   borrador. Cada escritura sube `version`, y quien guarda manda la versión que
//   tenía abierta: si no coincide, 409 y no se pisa nada (candado optimista).
// - Publicar deja además una copia entera en `sitio_versiones` (el historial,
//   para volver atrás) y borra el borrador.
// - Las programaciones reemplazan la temática mientras están vigentes. Lo
//   resuelve `publico()`, que es lo único que lee la landing.

const ID = 'orbita';
// Publicaciones que se conservan en el historial. Las anteriores se borran al
// publicar: nadie vuelve cincuenta versiones atrás, y cada una pesa unos KB.
export const HISTORIAL_MAX = 50;
export const PLANTILLAS_MAX = 60;
export const PROGRAMACIONES_MAX = 120;
// Cuánto vive en memoria la respuesta pública. La landing la pide en cada visita
// (y Vercel al regenerar la portada): con esto son, como mucho, dos consultas
// cada quince segundos por instancia. Quien publica lo ve al instante en SU
// instancia; en las demás, en menos de quince segundos.
const CACHE_MS = 15_000;

const CONFLICTO = 'Otra persona guardó cambios en el sitio mientras editabas. Recargá la página para ver lo último antes de volver a guardar.';

type Tx = Prisma.TransactionClient | PrismaService;

export interface SitioPublico {
  /** null = nunca se publicó nada y no hay nada programado: el sitio va tal como viene en el código. */
  config: { contenido: Prisma.JsonValue; tematica: Prisma.JsonValue } | null;
  /** Cambia cada vez que cambia lo que se ve. La web la usa para saber si lo que tiene quedó viejo. */
  revision: string;
}

@Injectable()
export class SitioService {
  private cache: { valor: SitioPublico; vence: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    // Opcional y último, como en el resto de los services: los specs construyen sin él.
    private readonly registro?: PlatformAdminLogService,
  ) {}

  // ── Lo que lee la landing ─────────────────────────────────────────────────

  async publico(ahora: Date = new Date()): Promise<SitioPublico> {
    if (this.cache && this.cache.vence > ahora.getTime()) return this.cache.valor;

    const [fila, programaciones] = await Promise.all([
      this.prisma.sitioPublicacion.findUnique({ where: { id: ID }, select: { publicado: true, publicadoAt: true } }),
      this.prisma.sitioProgramacion.findMany({ where: { activa: true, hasta: { gt: ahora } }, orderBy: { desde: 'asc' }, take: PROGRAMACIONES_MAX }),
    ]);
    const vigente = programacionVigente(programaciones, ahora);
    const publicado = (fila?.publicado ?? null) as ConfigDelSitio | null;

    const valor: SitioPublico = {
      config:
        !publicado && !vigente
          ? null
          : { contenido: publicado?.contenido ?? {}, tematica: vigente ? vigente.tematica : (publicado?.tematica ?? {}) },
      revision: `${fila?.publicadoAt?.getTime() ?? 0}.${vigente ? `${vigente.id}.${vigente.updatedAt.getTime()}` : 'base'}`,
    };

    // Nunca más allá del próximo cambio programado: si la Navidad termina en
    // cuatro segundos, la respuesta se guarda cuatro segundos.
    const cambio = proximoCambio(programaciones, ahora)?.getTime() ?? Infinity;
    this.cache = { valor, vence: Math.min(ahora.getTime() + CACHE_MS, cambio) };
    return valor;
  }

  // ── Estado para el editor ─────────────────────────────────────────────────

  async estado(ahora: Date = new Date()) {
    const [fila, programaciones] = await Promise.all([
      this.prisma.sitioPublicacion.findUnique({ where: { id: ID } }),
      this.prisma.sitioProgramacion.findMany({ where: { activa: true, hasta: { gt: ahora } }, orderBy: { desde: 'asc' }, take: PROGRAMACIONES_MAX }),
    ]);
    const vigente = programacionVigente(programaciones, ahora);
    return {
      version: fila?.version ?? 0,
      publicado: fila?.publicado ?? null,
      publicadoAt: fila?.publicadoAt?.toISOString() ?? null,
      publicadoPor: fila?.publicadoPor ?? null,
      borrador: fila?.borrador ?? null,
      borradorAt: fila?.borradorAt?.toISOString() ?? null,
      borradorPor: fila?.borradorPor ?? null,
      // Mientras haya una vigente, la temática publicada NO es la que se ve.
      programacionVigente: vigente ? { id: vigente.id, nombre: vigente.nombre, hasta: vigente.hasta.toISOString() } : null,
    };
  }

  // ── Borrador y publicación ────────────────────────────────────────────────

  async guardarBorrador(adminId: string, dto: GuardarSitioDto) {
    const config = this.config(dto.config);
    const autor = await this.nombreDe(adminId);
    const version = await this.escribir(this.prisma, dto.version, {
      borrador: config,
      borradorAt: new Date(),
      borradorPorId: adminId,
      borradorPor: autor,
    });
    await this.registro?.sitio({ adminId, accion: 'borrador_guardado', objetivo: 'sitio', id: ID, detalle: { version } });
    return this.estado();
  }

  async descartarBorrador(adminId: string, dto: DescartarBorradorDto) {
    const fila = await this.prisma.sitioPublicacion.findUnique({ where: { id: ID }, select: { borrador: true } });
    // Sin fila o sin borrador no hay nada que descartar: no es un error.
    if (!fila || fila.borrador === null) return this.estado();
    await this.escribir(this.prisma, dto.version, { borrador: Prisma.DbNull, borradorAt: null, borradorPorId: null, borradorPor: null });
    await this.registro?.sitio({ adminId, accion: 'borrador_descartado', objetivo: 'sitio', id: ID });
    return this.estado();
  }

  async publicar(adminId: string, dto: GuardarSitioDto) {
    const config = this.config(dto.config);
    const autor = await this.nombreDe(adminId);
    const nota = dto.nota?.trim() || null;

    const numero = await this.prisma.$transaction(async (tx) => {
      // Primero el candado: si otra persona publicó en el medio, se corta acá y
      // no queda una versión huérfana en el historial.
      await this.escribir(tx, dto.version, {
        publicado: config,
        publicadoAt: new Date(),
        publicadoPorId: adminId,
        publicadoPor: autor,
        borrador: Prisma.DbNull,
        borradorAt: null,
        borradorPorId: null,
        borradorPor: null,
      });
      const ultimo = await tx.sitioVersion.aggregate({ _max: { numero: true } });
      const siguiente = (ultimo._max.numero ?? 0) + 1;
      await tx.sitioVersion.create({ data: { numero: siguiente, config, nota, autorId: adminId, autor } });
      const viejas = await tx.sitioVersion.findMany({ orderBy: { numero: 'desc' }, skip: HISTORIAL_MAX, select: { id: true } });
      if (viejas.length > 0) await tx.sitioVersion.deleteMany({ where: { id: { in: viejas.map((v) => v.id) } } });
      return siguiente;
    });

    this.cache = null;
    await this.registro?.sitio({ adminId, accion: 'publicado', objetivo: 'sitio', id: ID, detalle: { numero, nota: nota ?? undefined } });
    return this.estado();
  }

  // ── Historial ─────────────────────────────────────────────────────────────

  async versiones() {
    const filas = await this.prisma.sitioVersion.findMany({
      orderBy: { numero: 'desc' },
      take: HISTORIAL_MAX,
      select: { id: true, numero: true, nota: true, autor: true, createdAt: true },
    });
    return filas.map((v) => ({ ...v, createdAt: v.createdAt.toISOString() }));
  }

  async version(id: string) {
    const v = await this.prisma.sitioVersion.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Esa versión ya no está en el historial');
    return { id: v.id, numero: v.numero, nota: v.nota, autor: v.autor, createdAt: v.createdAt.toISOString(), config: v.config };
  }

  // ── Plantillas (temáticas guardadas) ──────────────────────────────────────

  async plantillas() {
    const filas = await this.prisma.sitioPlantilla.findMany({ orderBy: { updatedAt: 'desc' }, take: PLANTILLAS_MAX });
    return filas.map((p) => this.plantillaHaciaAfuera(p));
  }

  async crearPlantilla(adminId: string, dto: PlantillaSitioDto) {
    const tematica = this.tematica(dto.tematica);
    if ((await this.prisma.sitioPlantilla.count()) >= PLANTILLAS_MAX) {
      throw new BadRequestException(`Ya hay ${PLANTILLAS_MAX} plantillas guardadas. Borrá alguna que no uses antes de sumar otra.`);
    }
    const autor = await this.nombreDe(adminId);
    const creada = await this.prisma.sitioPlantilla.create({
      data: { nombre: dto.nombre.trim(), descripcion: dto.descripcion?.trim() || null, tematica, autorId: adminId, autor },
    });
    await this.registro?.sitio({ adminId, accion: 'plantilla_creada', objetivo: 'sitio_plantilla', id: creada.id, detalle: { nombre: creada.nombre } });
    return this.plantillaHaciaAfuera(creada);
  }

  async editarPlantilla(adminId: string, id: string, dto: PlantillaSitioDto) {
    const tematica = this.tematica(dto.tematica);
    await this.plantillaQueExiste(id);
    const editada = await this.prisma.sitioPlantilla.update({
      where: { id },
      data: { nombre: dto.nombre.trim(), descripcion: dto.descripcion?.trim() || null, tematica },
    });
    await this.registro?.sitio({ adminId, accion: 'plantilla_editada', objetivo: 'sitio_plantilla', id, detalle: { nombre: editada.nombre } });
    return this.plantillaHaciaAfuera(editada);
  }

  async borrarPlantilla(adminId: string, id: string) {
    const p = await this.plantillaQueExiste(id);
    await this.prisma.sitioPlantilla.delete({ where: { id } });
    await this.registro?.sitio({ adminId, accion: 'plantilla_borrada', objetivo: 'sitio_plantilla', id, detalle: { nombre: p.nombre } });
    return { ok: true };
  }

  // ── Programaciones ────────────────────────────────────────────────────────

  async programaciones(ahora: Date = new Date()) {
    const filas = await this.prisma.sitioProgramacion.findMany({ orderBy: { desde: 'desc' }, take: PROGRAMACIONES_MAX });
    const vigente = programacionVigente(filas, ahora);
    return filas.map((p) => this.programacionHaciaAfuera(p, ahora, vigente?.id ?? null));
  }

  async crearProgramacion(adminId: string, dto: ProgramacionSitioDto, ahora: Date = new Date()) {
    const tematica = this.tematica(dto.tematica);
    const { desde, hasta } = this.ventana(dto, ahora, true);
    if ((await this.prisma.sitioProgramacion.count()) >= PROGRAMACIONES_MAX) {
      throw new BadRequestException(`Ya hay ${PROGRAMACIONES_MAX} programaciones. Borrá las que ya terminaron antes de sumar otra.`);
    }
    const autor = await this.nombreDe(adminId);
    const creada = await this.prisma.sitioProgramacion.create({
      data: { nombre: dto.nombre.trim(), tematica, desde, hasta, activa: dto.activa ?? true, autorId: adminId, autor },
    });
    this.cache = null;
    await this.registro?.sitio({
      adminId, accion: 'programacion_creada', objetivo: 'sitio_programacion', id: creada.id,
      detalle: { nombre: creada.nombre, desde: desde.toISOString(), hasta: hasta.toISOString(), activa: creada.activa },
    });
    return this.programacionHaciaAfuera(creada, ahora, null);
  }

  async editarProgramacion(adminId: string, id: string, dto: ProgramacionSitioDto, ahora: Date = new Date()) {
    const tematica = this.tematica(dto.tematica);
    const actual = await this.prisma.sitioProgramacion.findUnique({ where: { id } });
    if (!actual) throw new NotFoundException('Esa programación ya no existe');
    // "Ya pasó" solo se exige si movieron el final: apagar o renombrar una que
    // ya terminó tiene que poder hacerse.
    const movioElFinal = new Date(dto.hasta).getTime() !== actual.hasta.getTime();
    const { desde, hasta } = this.ventana(dto, ahora, movioElFinal);
    const editada = await this.prisma.sitioProgramacion.update({
      where: { id },
      data: { nombre: dto.nombre.trim(), tematica, desde, hasta, activa: dto.activa ?? actual.activa },
    });
    this.cache = null;
    await this.registro?.sitio({
      adminId, accion: 'programacion_editada', objetivo: 'sitio_programacion', id,
      detalle: { nombre: editada.nombre, desde: desde.toISOString(), hasta: hasta.toISOString(), activa: editada.activa },
    });
    return this.programacionHaciaAfuera(editada, ahora, null);
  }

  async borrarProgramacion(adminId: string, id: string) {
    const p = await this.prisma.sitioProgramacion.findUnique({ where: { id }, select: { nombre: true } });
    if (!p) throw new NotFoundException('Esa programación ya no existe');
    await this.prisma.sitioProgramacion.delete({ where: { id } });
    this.cache = null;
    await this.registro?.sitio({ adminId, accion: 'programacion_borrada', objetivo: 'sitio_programacion', id, detalle: { nombre: p.nombre } });
    return { ok: true };
  }

  // ── Internos ──────────────────────────────────────────────────────────────

  // Única escritura de la fila del sitio: exige la versión esperada y la sube.
  // La primera escritura de todas crea la fila; si dos personas llegan a la vez,
  // la clave primaria deja pasar a una sola.
  private async escribir(tx: Tx, versionEsperada: number, data: Prisma.SitioPublicacionUpdateManyMutationInput): Promise<number> {
    if (versionEsperada === 0) {
      const existe = await tx.sitioPublicacion.findUnique({ where: { id: ID }, select: { version: true } });
      if (!existe) {
        try {
          await tx.sitioPublicacion.create({ data: { ...(data as Prisma.SitioPublicacionCreateInput), id: ID, version: 1 } });
          return 1;
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException(CONFLICTO);
          throw e;
        }
      }
    }
    const r = await tx.sitioPublicacion.updateMany({ where: { id: ID, version: versionEsperada }, data: { ...data, version: { increment: 1 } } });
    if (r.count !== 1) throw new ConflictException(CONFLICTO);
    return versionEsperada + 1;
  }

  private config(valor: unknown): ConfigDelSitio {
    try {
      return revisarConfig(valor);
    } catch (e) {
      if (e instanceof DocumentoInvalido) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private tematica(valor: unknown): Prisma.InputJsonObject {
    try {
      return revisarTematica(valor);
    } catch (e) {
      if (e instanceof DocumentoInvalido) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private ventana(dto: ProgramacionSitioDto, ahora: Date, exigirFutura: boolean): { desde: Date; hasta: Date } {
    const desde = new Date(dto.desde);
    const hasta = new Date(dto.hasta);
    // Con `exigirFutura` en false se compara contra el comienzo de los tiempos:
    // valen las demás reglas (orden y duración) pero no la de "ya pasó".
    const error = errorDeVentana(desde, hasta, exigirFutura ? ahora : new Date(0));
    if (error) throw new BadRequestException(error);
    return { desde, hasta };
  }

  private async plantillaQueExiste(id: string) {
    const p = await this.prisma.sitioPlantilla.findUnique({ where: { id }, select: { id: true, nombre: true } });
    if (!p) throw new NotFoundException('Esa plantilla ya no existe');
    return p;
  }

  // El nombre queda copiado en cada fila: el historial tiene que seguir diciendo
  // quién publicó aunque a esa persona después se la dé de baja.
  private async nombreDe(adminId: string): Promise<string> {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId }, select: { name: true } });
    return (admin?.name ?? 'Equipo de Órbita').slice(0, 120);
  }

  private plantillaHaciaAfuera(p: { id: string; nombre: string; descripcion: string | null; tematica: Prisma.JsonValue; autor: string; createdAt: Date; updatedAt: Date }) {
    return {
      id: p.id, nombre: p.nombre, descripcion: p.descripcion, tematica: p.tematica, autor: p.autor,
      createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(),
    };
  }

  private programacionHaciaAfuera(
    p: { id: string; nombre: string; tematica: Prisma.JsonValue; desde: Date; hasta: Date; activa: boolean; autor: string; createdAt: Date; updatedAt: Date },
    ahora: Date,
    vigenteId: string | null,
  ) {
    const t = ahora.getTime();
    // "tapada": le tocaría verse pero otra que empezó después la pisa.
    const estado = !p.activa ? 'apagada'
      : p.hasta.getTime() <= t ? 'terminada'
        : p.desde.getTime() > t ? 'programada'
          : vigenteId !== null && vigenteId !== p.id ? 'tapada' : 'en_curso';
    return {
      id: p.id, nombre: p.nombre, tematica: p.tematica, desde: p.desde.toISOString(), hasta: p.hasta.toISOString(),
      activa: p.activa, autor: p.autor, estado, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(),
    };
  }
}
