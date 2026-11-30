import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReservasCatalogoService } from '../reservas/reservas-catalogo.service';
import { esFecha } from '../reservas/dominio/tiempo';
import { leerCsvDeAirbnb, totalesDe, type AjusteSuelto, type EstadiaLeida, type FilaDescartada, type Movimiento } from './dominio/csv-airbnb';

// Lo que un alojamiento cobró afuera de Órbita (hoy, por Airbnb), importado del
// archivo de ganancias que el dueño descarga. Reglas que no se negocian:
//
// - Una estadía de Airbnb NUNCA es una reserva del motor: sus noches llegan
//   como bloqueo del .ics y su plata y su huésped, por acá.
// - Importar es todo o nada: si el archivo no se entiende, o una propiedad no
//   es del negocio, no se guarda nada.
// - Una fila por negocio, canal y código de confirmación, que guarda sus
//   MOVIMIENTOS (las filas del archivo que la forman). Importar junta los
//   movimientos por su clave: el mismo archivo dos veces no duplica, y otro
//   archivo (otro período) suma lo que trae de nuevo sin pisar lo que estaba.
//   Airbnb da el historial por período, y una estadía puede estar repartida
//   en dos archivos (una cuota en cada uno, o un ajuste al año siguiente).
// - El servidor no recuerda nada entre la vista previa y la importación: lee
//   el texto las dos veces, y no confía en filas armadas por el navegador.
// - El texto del archivo no se guarda ni se escribe en ningún registro.
// - Todo filtra por negocio. Los recursos se miran por el catálogo del motor.
//
// Diseño: docs/superpowers/specs/2026-11-26-alquileres-estadisticas-y-csv-airbnb-design.md

export type CanalExterno = 'airbnb';
const AIRBNB: CanalExterno = 'airbnb';

export interface VistaPreviaDto {
  estadias: number;
  /** La primera entrada y la última salida de lo leído. */
  desde: string | null;
  hasta: string | null;
  totales: { moneda: string; neto: number; estadias: number }[];
  descartadas: FilaDescartada[];
  /** Filas que no son de una estadía (transferencias al banco, o ajustes de estadías que no están importadas): no se importan. */
  otrasFilas: number;
  /** Ajustes sueltos que se sumarían a estadías ya importadas. */
  ajustes: number;
  /** Cada aviso del archivo, con la propiedad que ya tiene unida si la tiene. */
  avisos: { nombre: string; estadias: number; recursoId: string | null }[];
}

export interface ImportadoDto { creadas: number; actualizadas: number; sinImportar: number }

export interface IngresoExternoDto {
  id: string;
  recursoId: string;
  canal: CanalExterno;
  codigo: string;
  entrada: string;
  salida: string;
  noches: number;
  huesped: string | null;
  montoBruto: number;
  comision: number;
  limpieza: number;
  montoNeto: number;
  moneda: string;
}

export interface IngresosDto {
  filas: IngresoExternoDto[];
  /** De todo lo importado del negocio, no solo del rango pedido. `avisos`: de qué avisos es, cada uno con su propiedad, por nombre. */
  resumen: { estadias: number; ultimaImportacion: string | null; hasta: string | null; avisos: { nombre: string; recursoId: string; estadias: number }[] };
}

const redondo = (n: number) => Math.round(n * 100) / 100;

/** Los movimientos guardados de una fila, tal como salen de la columna JSON (lo que no tenga la forma se ignora). */
function movimientosDe(guardado: unknown): Movimiento[] {
  if (!Array.isArray(guardado)) return [];
  return guardado.flatMap((m: unknown) => {
    const x = m as Partial<Movimiento> | null;
    return x && typeof x.clave === 'string' && [x.neto, x.comision, x.limpieza, x.bruto].every((n) => typeof n === 'number')
      ? [{ clave: x.clave, neto: x.neto as number, comision: x.comision as number, limpieza: x.limpieza as number, bruto: x.bruto as number }]
      : [];
  });
}

/** Los movimientos de antes más los nuevos, uno por clave: lo que se repite no se duplica. */
function juntar(antes: Movimiento[], nuevos: Movimiento[]): Movimiento[] {
  const porClave = new Map(antes.map((m) => [m.clave, m]));
  for (const m of nuevos) porClave.set(m.clave, m);
  return [...porClave.values()];
}

@Injectable()
export class AlquileresIngresosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: ReservasCatalogoService,
    // Opcional solo para los tests unitarios; Nest lo inyecta siempre.
    private readonly audit?: AuditService,
  ) {}

  private leer(texto: string): { estadias: EstadiaLeida[]; ajustes: AjusteSuelto[]; descartadas: FilaDescartada[]; otrasFilas: number } {
    const leido = leerCsvDeAirbnb(texto);
    if (!leido.ok) throw new BadRequestException(leido.motivo);
    return leido;
  }

  /** Si esa propiedad sigue siendo un alojamiento del negocio. */
  private async esAlojamiento(businessId: string, recursoId: string): Promise<boolean> {
    try {
      const r = await this.catalogo.recurso(businessId, recursoId);
      return r.modulo === 'ALQUILERES' && r.tipo === 'ALOJAMIENTO';
    } catch {
      return false;
    }
  }

  /** De los ajustes sueltos del archivo, los que tienen una estadía ya importada a la que sumarse (misma moneda). */
  private aplicables(ajustes: AjusteSuelto[], guardadas: { codigoExterno: string; moneda: string }[]): AjusteSuelto[] {
    const monedaDe = new Map(guardadas.map((g) => [g.codigoExterno, g.moneda]));
    return ajustes.filter((a) => monedaDe.has(a.codigo) && (a.moneda === null || a.moneda === monedaDe.get(a.codigo)));
  }

  async vistaPrevia(businessId: string, texto: string): Promise<VistaPreviaDto> {
    const { estadias, ajustes, descartadas, otrasFilas } = this.leer(texto);
    const guardadas = await this.prisma.alquilerAvisoExterno.findMany({ where: { businessId, canal: AIRBNB } });
    const union = new Map<string, string>();
    for (const g of guardadas) {
      if (await this.esAlojamiento(businessId, g.recursoId)) union.set(g.nombreExterno, g.recursoId);
    }
    const yaImportadas = ajustes.length
      ? await this.prisma.alquilerIngresoExterno.findMany({ where: { businessId, canal: AIRBNB, codigoExterno: { in: [...new Set(ajustes.map((a) => a.codigo))] } }, select: { codigoExterno: true, moneda: true } })
      : [];
    const seSuman = this.aplicables(ajustes, yaImportadas).length;

    const porMoneda = new Map<string, { neto: number; estadias: number }>();
    const porAviso = new Map<string, number>();
    for (const e of estadias) {
      const m = porMoneda.get(e.moneda) ?? { neto: 0, estadias: 0 };
      porMoneda.set(e.moneda, { neto: m.neto + e.montoNeto, estadias: m.estadias + 1 });
      porAviso.set(e.aviso, (porAviso.get(e.aviso) ?? 0) + 1);
    }
    const pesosPrimero = (a: string, b: string) => (a === 'ARS' ? -1 : b === 'ARS' ? 1 : a.localeCompare(b));
    return {
      estadias: estadias.length,
      desde: estadias.reduce<string | null>((m, e) => (m === null || e.entrada < m ? e.entrada : m), null),
      hasta: estadias.reduce<string | null>((m, e) => (m === null || e.salida > m ? e.salida : m), null),
      totales: [...porMoneda].sort(([a], [b]) => pesosPrimero(a, b)).map(([moneda, t]) => ({ moneda, neto: redondo(t.neto), estadias: t.estadias })),
      descartadas,
      otrasFilas: otrasFilas + (ajustes.length - seSuman),
      ajustes: seSuman,
      avisos: [...porAviso].sort(([a], [b]) => a.localeCompare(b)).map(([nombre, cuantas]) => ({ nombre, estadias: cuantas, recursoId: union.get(nombre) ?? null })),
    };
  }

  /**
   * Guarda las estadías del archivo. `avisos` dice, por cada aviso del
   * archivo, a qué propiedad corresponde, o `null` para no importarlo: tienen
   * que venir todos. Se valida todo antes de escribir, y se escribe en una
   * transacción. Los movimientos de una estadía que ya estaba se juntan con
   * los nuevos por su clave.
   */
  async importar(
    businessId: string,
    memberId: string,
    dto: { texto: string; avisos: { nombre: string; recursoId: string | null }[] },
    ahora = new Date(),
  ): Promise<ImportadoDto> {
    const { estadias, ajustes } = this.leer(dto.texto);
    const decidido = new Map(dto.avisos.map((a) => [a.nombre, a.recursoId]));
    const delArchivo = [...new Set(estadias.map((e) => e.aviso))];
    const sinDecidir = delArchivo.find((nombre) => !decidido.has(nombre));
    if (sinDecidir !== undefined) throw new BadRequestException(`Falta decir a qué propiedad corresponde "${sinDecidir}".`);

    // Cada propiedad elegida tiene que ser un alojamiento de este negocio (el catálogo tira 404 si no es suya).
    const elegidas = [...new Set(delArchivo.map((nombre) => decidido.get(nombre)).filter((id): id is string => !!id))];
    for (const id of elegidas) {
      const r = await this.catalogo.recurso(businessId, id);
      if (r.modulo !== 'ALQUILERES' || r.tipo !== 'ALOJAMIENTO') throw new BadRequestException('Las ganancias de Airbnb se unen a un alojamiento.');
    }

    const aGuardar = estadias.filter((e) => decidido.get(e.aviso));
    const deEstadias = new Set(aGuardar.map((e) => e.codigo));
    const codigos = [...new Set([...deEstadias, ...ajustes.map((a) => a.codigo)])];
    const resultado = await this.prisma.$transaction(async (tx) => {
      // Las uniones: se guarda (o se corrige) la de cada aviso que se importa. Si cambió, sus estadías de
      // archivos anteriores se mudan con ella.
      const uniones = await tx.alquilerAvisoExterno.findMany({ where: { businessId, canal: AIRBNB } });
      for (const nombre of delArchivo) {
        const recursoId = decidido.get(nombre);
        if (!recursoId) continue;
        const ya = uniones.find((g) => g.nombreExterno === nombre);
        if (!ya) await tx.alquilerAvisoExterno.create({ data: { businessId, canal: AIRBNB, nombreExterno: nombre, recursoId } });
        else if (ya.recursoId !== recursoId) await tx.alquilerAvisoExterno.updateMany({ where: { id: ya.id, businessId }, data: { recursoId } });
        await tx.alquilerIngresoExterno.updateMany({ where: { businessId, canal: AIRBNB, aviso: nombre }, data: { recursoId } });
      }

      // Lo que ya estaba de estos códigos: sus movimientos se juntan con los del archivo.
      const guardadas = await tx.alquilerIngresoExterno.findMany({ where: { businessId, canal: AIRBNB, codigoExterno: { in: codigos } } });
      const guardada = new Map(guardadas.map((g) => [g.codigoExterno, g]));
      const filas: Prisma.AlquilerIngresoExternoCreateManyInput[] = [];
      const fila = (d: Omit<Prisma.AlquilerIngresoExternoCreateManyInput, 'businessId' | 'canal' | 'importadoEn' | 'montoNeto' | 'comision' | 'limpieza' | 'montoBruto' | 'movimientos'>, movimientos: Movimiento[]) =>
        filas.push({ businessId, canal: AIRBNB, importadoEn: ahora, ...d, ...totalesDe(movimientos), movimientos: movimientos as unknown as Prisma.InputJsonValue });

      for (const e of aGuardar) {
        const antes = guardada.get(e.codigo);
        // Si lo guardado estaba en otra moneda, no se mezcla: vale lo del archivo.
        const movimientos = juntar(antes && antes.moneda === e.moneda ? movimientosDe(antes.movimientos) : [], e.movimientos);
        fila({ recursoId: decidido.get(e.aviso) as string, codigoExterno: e.codigo, aviso: e.aviso.slice(0, 200), entrada: e.entrada, salida: e.salida, noches: e.noches, huesped: e.huesped?.slice(0, 120) ?? null, moneda: e.moneda }, movimientos);
      }
      // Los ajustes sueltos: se suman a la estadía ya importada de su código, que conserva todo lo demás.
      const sueltos = this.aplicables(ajustes.filter((a) => !deEstadias.has(a.codigo)), guardadas);
      for (const codigo of new Set(sueltos.map((a) => a.codigo))) {
        const antes = guardada.get(codigo)!;
        const movimientos = juntar(movimientosDe(antes.movimientos), sueltos.filter((a) => a.codigo === codigo).map((a) => a.movimiento));
        fila({ recursoId: antes.recursoId, codigoExterno: codigo, aviso: antes.aviso, entrada: antes.entrada, salida: antes.salida, noches: antes.noches, huesped: antes.huesped, moneda: antes.moneda }, movimientos);
      }

      const tocados = filas.map((f) => f.codigoExterno);
      const actualizadas = tocados.filter((c) => guardada.has(c)).length;
      await tx.alquilerIngresoExterno.deleteMany({ where: { businessId, canal: AIRBNB, codigoExterno: { in: tocados } } });
      if (filas.length) await tx.alquilerIngresoExterno.createMany({ data: filas });
      return { creadas: filas.length - actualizadas, actualizadas, sinImportar: estadias.length - aGuardar.length };
    }, { timeout: 30_000 });

    await this.audit?.registrar({
      businessId, memberId, entityType: 'alquiler_ingresos', entityId: AIRBNB, action: 'CREATE',
      changes: [{ field: 'estadias', before: null, after: `${resultado.creadas} nuevas, ${resultado.actualizadas} actualizadas` }],
    });
    return resultado;
  }

  /** Las estadías que tocan el rango (entran hasta `hasta` y salen después de `desde`), y el resumen de todo lo importado. */
  async listar(businessId: string, desde: string, hasta: string): Promise<IngresosDto> {
    if (!esFecha(desde) || !esFecha(hasta) || hasta < desde) throw new BadRequestException('Revisá las fechas.');
    const [filas, total, porAviso] = await Promise.all([
      this.prisma.alquilerIngresoExterno.findMany({ where: { businessId, entrada: { lte: hasta }, salida: { gt: desde } }, orderBy: [{ entrada: 'asc' }, { codigoExterno: 'asc' }] }),
      this.prisma.alquilerIngresoExterno.aggregate({ where: { businessId }, _count: { _all: true }, _max: { importadoEn: true, salida: true } }),
      this.prisma.alquilerIngresoExterno.groupBy({ by: ['aviso', 'recursoId'], where: { businessId }, _count: { _all: true } }),
    ]);
    return {
      filas: filas.map((f) => ({
        id: f.id, recursoId: f.recursoId, canal: f.canal as CanalExterno, codigo: f.codigoExterno, entrada: f.entrada, salida: f.salida, noches: f.noches, huesped: f.huesped,
        montoBruto: Number(f.montoBruto), comision: Number(f.comision), limpieza: Number(f.limpieza), montoNeto: Number(f.montoNeto), moneda: f.moneda,
      })),
      resumen: {
        estadias: total._count._all, ultimaImportacion: total._max.importadoEn?.toISOString() ?? null, hasta: total._max.salida ?? null,
        avisos: porAviso.map((g) => ({ nombre: g.aviso, recursoId: g.recursoId, estadias: g._count._all })).sort((a, b) => a.nombre.localeCompare(b.nombre) || a.recursoId.localeCompare(b.recursoId)),
      },
    };
  }

  /** Borra todo lo importado de un canal (por si se subió un archivo equivocado). Las uniones de avisos se conservan. */
  async borrarTodo(businessId: string, memberId: string, canal: CanalExterno): Promise<{ ok: true; borradas: number }> {
    const { count } = await this.prisma.alquilerIngresoExterno.deleteMany({ where: { businessId, canal } });
    await this.audit?.registrar({ businessId, memberId, entityType: 'alquiler_ingresos', entityId: canal, action: 'DELETE', changes: [{ field: 'estadias', before: `${count}`, after: null }] });
    return { ok: true, borradas: count };
  }

  /**
   * Borra lo importado de UN aviso y olvida su unión con la propiedad: es la salida de haberlo unido a la
   * propiedad equivocada, o de haber importado un aviso que no era del negocio ("No importar" al importar de
   * nuevo no borra lo que ya estaba). La próxima vez que venga en un archivo, se vuelve a preguntar de qué
   * propiedad es. El nombre del aviso sale del archivo: no se escribe en el registro.
   */
  async borrarAviso(businessId: string, memberId: string, canal: CanalExterno, nombre: string): Promise<{ ok: true; borradas: number }> {
    const borradas = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.alquilerIngresoExterno.deleteMany({ where: { businessId, canal, aviso: nombre } });
      const union = await tx.alquilerAvisoExterno.deleteMany({ where: { businessId, canal, nombreExterno: nombre } });
      if (count === 0 && union.count === 0) throw new NotFoundException('De ese aviso ya no hay nada importado.');
      return count;
    });
    await this.audit?.registrar({ businessId, memberId, entityType: 'alquiler_ingresos', entityId: canal, action: 'DELETE', changes: [{ field: 'estadias_de_un_aviso', before: `${borradas}`, after: null }] });
    return { ok: true, borradas };
  }
}
