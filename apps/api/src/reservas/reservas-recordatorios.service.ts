import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReservasAvisosService } from './reservas-avisos.service';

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
// WhatsApp todavía no: necesita la cuenta del negocio conectada y plantillas
// aprobadas por Meta. Recorre las configs de todos los negocios; las reservas
// se buscan y se reclaman siempre con el businessId de cada config.
@Injectable()
export class ReservasRecordatoriosService {
  private readonly logger = new Logger(ReservasRecordatoriosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly avisos: ReservasAvisosService,
  ) {}

  async enviarPendientes(ahora = new Date()): Promise<{ enviados: number; salteados: number }> {
    const configs = await this.prisma.reservaConfig.findMany({
      where: { activo: true, recordatorioCanal: 'EMAIL' },
      select: { businessId: true, modulo: true, recordatorioHoras: true },
    });
    let enviados = 0;
    let salteados = 0;
    for (const c of configs) {
      const desde = new Date(ahora.getTime() + c.recordatorioHoras * 3_600_000);
      const reservas = await this.prisma.reserva.findMany({
        where: {
          businessId: c.businessId, modulo: c.modulo, estado: 'CONFIRMADA', recordatorioEnviadoEn: null,
          clienteEmail: { not: null }, inicio: { gt: ahora, lte: desde },
        },
        include: { recurso: { select: { nombre: true } } },
        orderBy: { inicio: 'asc' },
        take: POR_CORRIDA,
      });
      for (const r of reservas) {
        const reclamada = await this.prisma.reserva.updateMany({
          where: { id: r.id, businessId: c.businessId, estado: 'CONFIRMADA', recordatorioEnviadoEn: null },
          data: { recordatorioEnviadoEn: ahora },
        });
        if (reclamada.count === 0) continue;
        // Reservada dentro de la ventana: la confirmación acaba de llegar, un recordatorio encima sobra.
        if (r.createdAt.getTime() > r.inicio.getTime() - c.recordatorioHoras * 3_600_000) { salteados++; continue; }
        await this.avisos.recordatorio(r, r.recurso.nombre);
        enviados++;
      }
    }
    if (enviados) this.logger.log(`Recordatorios de reservas enviados: ${enviados}`);
    return { enviados, salteados };
  }
}
