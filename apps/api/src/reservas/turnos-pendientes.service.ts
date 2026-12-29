import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { describeError } from '../common/utils/describe-error.util';
import { fechaYMinutos } from './dominio/tiempo';
import { ReservasAvisosService } from './reservas-avisos.service';
import { TurnosAvisosService, type TurnoConAgenda } from './turnos-avisos.service';

// Los turnos que quedaron a mitad de camino, para que nadie se quede esperando una respuesta que no llega (29/12):
//
//   al negocio   un turno del sitio que sigue sin confirmar: a las 3 horas, o antes si el turno está cerca. Un solo
//                correo con todos los que esperan, y una sola vez por cada uno.
//   al cliente   si faltan 2 horas y nadie se lo confirmó: que se comunique antes de ir. No se cancela: el negocio
//                todavía puede confirmarlo.
//   al cliente   la seña que no entró: una vez, al día siguiente de reservar (o a las 6 horas si el turno es pronto).
//
// Corre cada 5 minutos con los recordatorios. Cada uno se reclama antes de mandar, así dos corridas a la vez mandan uno;
// si el correo falla no se repite. Los turnos que cargó el negocio no entran: los arregló con la persona.

const HORA = 3_600_000;
const POR_CORRIDA = 200;
/** Cuánto se espera para recordárselo al negocio, y cuánto si el turno empieza en menos de ese tiempo. */
export const ESPERA_AL_NEGOCIO = 3 * HORA;
export const ESPERA_SI_ES_YA = HORA / 2;
/** Cuánto antes del turno se le avisa a quien reservó que nadie lo confirmó. */
export const ANTES_DE_IR = 2 * HORA;
/** Las horas en las que se escribe por algo que puede esperar a la mañana. */
const DESDE = 8 * 60;
const HASTA = 21 * 60;

@Injectable()
export class TurnosPendientesService {
  private readonly logger = new Logger(TurnosPendientesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cliente: ReservasAvisosService,
    private readonly negocio: TurnosAvisosService,
  ) {}

  async revisar(ahora = new Date()): Promise<{ alNegocio: number; sinConfirmar: number; senas: number }> {
    const { minutos } = fechaYMinutos(ahora);
    const deDia = minutos >= DESDE && minutos < HASTA;
    // Cada uno por su cuenta: si uno falla, los otros salen.
    const correr = async (que: string, hacer: () => Promise<number>): Promise<number> => {
      try { return await hacer(); } catch (e) { this.logger.error(`${que}: no se pudo correr — ${describeError(e)}`); return 0; }
    };
    return {
      alNegocio: deDia ? await correr('Turnos sin confirmar, al negocio', () => this.recordarAlNegocio(ahora)) : 0,
      sinConfirmar: await correr('Turnos sin confirmar, a quien reservó', () => this.avisarQueNadieConfirmo(ahora)),
      senas: deDia ? await correr('Señas de Turnos', () => this.recordarSenas(ahora)) : 0,
    };
  }

  private deEstosNegocios = { modulo: 'TURNOS', origen: 'TIENDA', business: { isActive: true, deletedAt: null, isDemo: false } } satisfies Prisma.ReservaWhereInput;

  private async reclamar(r: { id: string; businessId: string }, donde: Prisma.ReservaWhereInput, data: Prisma.ReservaUpdateManyMutationInput): Promise<boolean> {
    return (await this.prisma.reserva.updateMany({ where: { id: r.id, businessId: r.businessId, ...donde }, data })).count === 1;
  }

  private async recordarAlNegocio(ahora: Date): Promise<number> {
    const hace = (ms: number) => new Date(ahora.getTime() - ms);
    const esperan = { ...this.deEstosNegocios, estado: 'PENDIENTE', avisoSinConfirmarEn: null, inicio: { gt: ahora } } satisfies Prisma.ReservaWhereInput;
    const negocios = await this.prisma.reserva.findMany({
      where: {
        ...esperan,
        OR: [
          { createdAt: { lte: hace(ESPERA_AL_NEGOCIO) } },
          { createdAt: { lte: hace(ESPERA_SI_ES_YA) }, inicio: { gt: ahora, lte: new Date(ahora.getTime() + ESPERA_AL_NEGOCIO) } },
        ],
      },
      select: { businessId: true }, distinct: ['businessId'], take: POR_CORRIDA,
    });
    let avisados = 0;
    for (const { businessId } of negocios) {
      // Van todos los que esperan, también los recién llegados: un correo solo en lugar de uno por turno.
      const turnos = await this.prisma.reserva.findMany({ where: { ...esperan, businessId }, include: { recurso: { select: { nombre: true } } }, orderBy: { inicio: 'asc' }, take: POR_CORRIDA });
      const mios: TurnoConAgenda[] = [];
      for (const t of turnos) if (await this.reclamar(t, { estado: 'PENDIENTE', avisoSinConfirmarEn: null }, { avisoSinConfirmarEn: ahora })) mios.push(t);
      if (!mios.length) continue;
      await this.negocio.sinConfirmar(businessId, mios);
      avisados += mios.length;
    }
    return avisados;
  }

  /** Como en Alquileres, la marca es `recordatorioEnviadoEn`: al confirmarse vuelve a null y el recordatorio sale igual. */
  private async avisarQueNadieConfirmo(ahora: Date): Promise<number> {
    const turnos = await this.prisma.reserva.findMany({
      where: {
        ...this.deEstosNegocios, estado: 'PENDIENTE', recordatorioEnviadoEn: null, clienteEmail: { not: null },
        inicio: { gt: ahora, lte: new Date(ahora.getTime() + ANTES_DE_IR) }, createdAt: { lte: new Date(ahora.getTime() - ESPERA_SI_ES_YA) },
      },
      include: { recurso: { select: { nombre: true } } }, orderBy: { inicio: 'asc' }, take: POR_CORRIDA,
    });
    let avisados = 0;
    for (const t of turnos) {
      if (!(await this.reclamar(t, { estado: 'PENDIENTE', recordatorioEnviadoEn: null }, { recordatorioEnviadoEn: ahora }))) continue;
      await this.cliente.nadieConfirmo(t, t.recurso.nombre);
      avisados++;
    }
    return avisados;
  }

  private async recordarSenas(ahora: Date): Promise<number> {
    const en = (h: number) => new Date(ahora.getTime() + h * HORA);
    const debe = { estado: { in: ['PENDIENTE', 'CONFIRMADA'] }, sena: { gt: 0 }, pagado: { lt: this.prisma.reserva.fields.sena }, avisoSenaEn: null } satisfies Prisma.ReservaWhereInput;
    const turnos = await this.prisma.reserva.findMany({
      where: {
        ...this.deEstosNegocios, ...debe, clienteEmail: { not: null },
        // Si ya salió el recordatorio del turno, ese correo ya decía que falta la seña.
        recordatorioEnviadoEn: null,
        inicio: { gt: en(ANTES_DE_IR / HORA) },
        // De la última semana: una más vieja, o la pagaron y no se anotó, o ya lo hablaron.
        createdAt: { gte: en(-7 * 24) },
        OR: [{ createdAt: { lte: en(-24) } }, { createdAt: { lte: en(-6) }, inicio: { gt: en(ANTES_DE_IR / HORA), lte: en(48) } }],
      },
      include: { recurso: { select: { nombre: true } } }, orderBy: { inicio: 'asc' }, take: POR_CORRIDA,
    });
    let avisados = 0;
    for (const t of turnos) {
      if (!(await this.reclamar(t, debe, { avisoSenaEn: ahora }))) continue;
      await this.cliente.faltaLaSenaDelTurno(t, t.recurso.nombre);
      avisados++;
    }
    return avisados;
  }
}
