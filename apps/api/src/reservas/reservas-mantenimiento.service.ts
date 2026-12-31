import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { describeError } from '../common/utils/describe-error.util';
import { ReservasAvisosService } from './reservas-avisos.service';
import { ReservasService } from './reservas.service';
import { HORAS_DE_AVISO, SIN_LA_SENA } from './dominio/plazo-sena';

/** Cuántas se avisan o se liberan por corrida: la próxima sigue con las que queden. */
const POR_CORRIDA = 100;
/** Cuánto se guarda un pedido del mostrador de Turnos después de vencido. */
const DIAS_DE_UN_PEDIDO = 60;

// Lo que pasa solo con el tiempo. Lo dispara Cloud Scheduler (cada 5 minutos,
// colgado del disparo de Instagram: ver InternalCronController) y cualquiera
// puede llamarlo a mano. Es idempotente y recorre todos los negocios: por eso
// está en EXCEPCIONES de aislamiento-consultas.unit-spec.ts.
//
// Salvo liberarSinSena, nada depende de que esto corra: una retenida vencida deja
// de ocupar lugar en el momento en que vence (DisponibilidadService la filtra
// y ReservasService la vence antes de contar). Acá solo se deja prolijo el
// estado y el historial.
@Injectable()
export class ReservasMantenimientoService {
  private readonly logger = new Logger(ReservasMantenimientoService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Opcionales para los tests que arman el service a mano.
    @Optional() private readonly reservas?: ReservasService,
    @Optional() private readonly avisos?: ReservasAvisosService,
  ) {}

  /** Borra los pedidos viejos del mostrador de Turnos: tienen teléfonos y ya no sirven. Una vez por día. */
  async borrarPedidosViejos(ahora = new Date()): Promise<{ borrados: number }> {
    const { count } = await this.prisma.turnosPedido.deleteMany({ where: { vence: { lt: new Date(ahora.getTime() - DIAS_DE_UN_PEDIDO * 86_400_000) } } });
    return { borrados: count };
  }

  /**
   * Alquileres: las reservas del sitio sin la seña (dominio/plazo-sena.ts).
   * Primero avisa por email a las que les queda menos de un día; después
   * cancela las que ya vencieron. A diferencia de una retenida, estas SÍ
   * siguen ocupando el lugar hasta que esto corre.
   */
  async liberarSinSena(ahora = new Date()): Promise<{ avisadas: number; liberadas: number }> {
    let avisadas = 0;
    let liberadas = 0;
    if (!this.reservas || !this.avisos) return { avisadas, liberadas };

    const porVencer = await this.prisma.reserva.findMany({
      where: {
        ...SIN_LA_SENA, recordatorioEnviadoEn: null, clienteEmail: { not: null }, inicio: { gt: ahora },
        retenidaHasta: { gt: ahora, lte: new Date(ahora.getTime() + HORAS_DE_AVISO * 3_600_000) },
      },
      include: { recurso: { select: { nombre: true } } },
      orderBy: { retenidaHasta: 'asc' },
      take: POR_CORRIDA,
    });
    for (const r of porVencer) {
      // Se reclama antes de mandar, como los recordatorios: dos corridas a la vez mandan uno. Al confirmarse vuelve a
      // null (ReservasService.transicionPanel), así el recordatorio de antes de la entrada sale igual.
      const reclamada = await this.prisma.reserva.updateMany({
        where: { id: r.id, businessId: r.businessId, ...SIN_LA_SENA, recordatorioEnviadoEn: null },
        data: { recordatorioEnviadoEn: ahora },
      });
      if (reclamada.count !== 1) continue;
      await this.avisos.faltaLaSena(r, r.recurso.nombre);
      avisadas++;
    }

    // Una que ya empezó no se cancela: el negocio sabe si la persona vino.
    const vencidas = await this.prisma.reserva.findMany({
      where: { ...SIN_LA_SENA, retenidaHasta: { lt: ahora }, inicio: { gt: ahora } },
      select: { id: true, businessId: true, recurso: { select: { nombre: true } } },
      orderBy: { retenidaHasta: 'asc' },
      take: POR_CORRIDA,
    });
    for (const v of vencidas) {
      // De a una: si a una justo le entró el pago (409) o falla, las demás siguen.
      try {
        const { reserva } = await this.reservas.cancelar(v.businessId, { id: v.id }, { actor: 'SISTEMA', motivo: 'No llegó la seña a tiempo.', siVencioLaSena: true }, ahora);
        if (reserva.canceladaPor !== 'SISTEMA') continue;
        liberadas++;
        await this.avisos.alNegocio('reserva_cancelada', reserva, v.recurso.nombre);
      } catch (e) {
        this.logger.warn(`Reserva ${v.id} sin seña: no se liberó — ${describeError(e)}`);
      }
    }
    if (avisadas || liberadas) this.logger.log(`Reservas sin seña: ${avisadas} avisadas, ${liberadas} liberadas`);
    return { avisadas, liberadas };
  }

  /** Marca VENCIDA toda retenida cuyo tiempo pasó. Devuelve cuántas. */
  async vencerRetenidas(ahora = new Date()): Promise<{ vencidas: number }> {
    const vencidas = await this.prisma.reserva.findMany({
      where: { estado: 'RETENIDA', retenidaHasta: { lt: ahora } },
      select: { id: true, businessId: true },
      take: 500,
    });
    if (vencidas.length === 0) return { vencidas: 0 };
    const ids = vencidas.map((v) => v.id);
    // El where repite el estado y la fecha: si una se confirmó entre la lectura y acá, no se toca.
    const r = await this.prisma.reserva.updateMany({
      where: { id: { in: ids }, estado: 'RETENIDA', retenidaHasta: { lt: ahora } },
      data: { estado: 'VENCIDA', version: { increment: 1 } },
    });
    await this.prisma.reservaHistorial.createMany({
      data: vencidas.map((v) => ({ businessId: v.businessId, reservaId: v.id, de: 'RETENIDA' as const, a: 'VENCIDA' as const, quien: 'SISTEMA' as const, motivo: 'Se venció el tiempo para confirmar.' })),
    });
    if (r.count > 0) this.logger.log(`Reservas retenidas vencidas: ${r.count}`);
    return { vencidas: r.count };
  }

  /**
   * Saca de la lista de espera a quien esperaba un horario que ya empezó:
   * nadie le va a dar ese lugar (el motor no promueve en un horario que ya
   * empezó) y, sin esto, la fila queda "esperando" para siempre. Devuelve
   * cuántas cerró.
   */
  async cerrarEsperasPasadas(ahora = new Date()): Promise<{ cerradas: number }> {
    const pasadas = await this.prisma.reservaEspera.findMany({
      where: { estado: 'ESPERANDO', inicio: { lte: ahora } },
      select: { id: true, businessId: true },
      take: 500,
    });
    if (pasadas.length === 0) return { cerradas: 0 };
    // El where repite el estado: si justo tomó el lugar entre la lectura y acá, no se toca.
    const r = await this.prisma.reservaEspera.updateMany({
      where: { id: { in: pasadas.map((p) => p.id) }, estado: 'ESPERANDO', inicio: { lte: ahora } },
      data: { estado: 'CANCELADA' },
    });
    if (r.count > 0) this.logger.log(`Esperas de horarios que ya empezaron, cerradas: ${r.count}`);
    return { cerradas: r.count };
  }
}
