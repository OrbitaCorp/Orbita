import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReservasAvisosService } from './reservas-avisos.service';

import type { ReservaModulo } from '@prisma/client';

/** Lo de la config que hace falta para el recordatorio. */
export interface ConfigDeRecordatorio { businessId: string; modulo: ReservaModulo; recordatorioHoras: number }

/** Cuántas reservas se miran por negocio en cada corrida: la próxima sigue con las que queden. */
const POR_CORRIDA = 200;

// El recordatorio automático de cada reserva confirmada, por email, las horas
// antes que eligió el negocio (ReservaConfig.recordatorioCanal y
// recordatorioHoras). Lo dispara Cloud Scheduler cada 5 minutos (colgado del
// disparo de Instagram, como el mantenimiento de reservas: ver
// InternalCronController) y cualquiera puede llamarlo a mano: es idempotente.
//
// - Sale una sola vez por reserva: se reclama con `recordatorioEnviadoEn` en
//   un updateMany que solo pasa si sigue vacío, así dos corridas a la vez no
//   mandan dos. Si el email falla queda reclamado igual (se registra): mejor
//   uno perdido que uno cada 5 minutos a una dirección que rebota.
// - Solo a quien dejó email, y solo de una reserva CONFIRMADA: una pendiente
//   todavía la tiene que aceptar el negocio.
// - Si se reservó dentro de la ventana (por ejemplo, hoy para dentro de dos
//   horas), no se manda: la confirmación acaba de llegar. Se marca igual para
//   no volver a mirarla.
// - Al reprogramar, `recordatorioEnviadoEn` vuelve a null (ReservasService):
//   el recordatorio sale de nuevo para el horario nuevo.
//
// Por WhatsApp lo manda WhatsappRecordatoriosService (whatsapp/), con estas
// mismas piezas: pendientesDe, reclamar y reservadaEnLaVentana. Recorre las configs de todos los negocios; las reservas
// se buscan y se reclaman siempre con el businessId de cada config.
@Injectable()
export class ReservasRecordatoriosService {
  private readonly logger = new Logger(ReservasRecordatoriosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly avisos: ReservasAvisosService,
  ) {}

  /** Las configs que mandan recordatorio por ese canal (de todos los negocios). */
  configsCon(canal: 'EMAIL' | 'WHATSAPP') {
    return this.prisma.reservaConfig.findMany({
      where: { activo: true, recordatorioCanal: canal },
      select: { businessId: true, modulo: true, recordatorioHoras: true },
    });
  }

  /**
   * Las reservas confirmadas de esa config que ya entraron en su ventana y no tienen recordatorio. Por email, solo las
   * que tienen email; por WhatsApp, las que tienen teléfono o email (el email es el respaldo).
   */
  pendientesDe(c: ConfigDeRecordatorio, canal: 'EMAIL' | 'WHATSAPP', ahora: Date) {
    return this.prisma.reserva.findMany({
      where: {
        businessId: c.businessId, modulo: c.modulo, estado: 'CONFIRMADA', recordatorioEnviadoEn: null,
        ...(canal === 'EMAIL' ? { clienteEmail: { not: null } } : { OR: [{ clienteTelefono: { not: null } }, { clienteEmail: { not: null } }] }),
        inicio: { gt: ahora, lte: new Date(ahora.getTime() + c.recordatorioHoras * 3_600_000) },
      },
      include: { recurso: { select: { nombre: true } } },
      orderBy: { inicio: 'asc' },
      take: POR_CORRIDA,
    });
  }

  /** La toma para mandarle el recordatorio: solo si nadie la tomó antes (dos corridas a la vez mandan uno). */
  async reclamar(r: { id: string; businessId: string }, ahora: Date): Promise<boolean> {
    const reclamada = await this.prisma.reserva.updateMany({
      where: { id: r.id, businessId: r.businessId, estado: 'CONFIRMADA', recordatorioEnviadoEn: null },
      data: { recordatorioEnviadoEn: ahora },
    });
    return reclamada.count === 1;
  }

  /** Reservada dentro de la ventana: la confirmación acaba de llegar, un recordatorio encima sobra. */
  static reservadaEnLaVentana(r: { createdAt: Date; inicio: Date }, horas: number): boolean {
    return r.createdAt.getTime() > r.inicio.getTime() - horas * 3_600_000;
  }

  async enviarPendientes(ahora = new Date()): Promise<{ enviados: number; salteados: number }> {
    const configs = await this.configsCon('EMAIL');
    let enviados = 0;
    let salteados = 0;
    for (const c of configs) {
      for (const r of await this.pendientesDe(c, 'EMAIL', ahora)) {
        if (!(await this.reclamar(r, ahora))) continue;
        if (ReservasRecordatoriosService.reservadaEnLaVentana(r, c.recordatorioHoras)) { salteados++; continue; }
        await this.avisos.recordatorio(r, r.recurso.nombre);
        enviados++;
      }
    }
    if (enviados) this.logger.log(`Recordatorios de reservas enviados: ${enviados}`);
    return { enviados, salteados };
  }
}
