import { Injectable, Logger } from '@nestjs/common';
import { ReservasRecordatoriosService } from '../reservas/reservas-recordatorios.service';
import { ReservasAvisosService } from '../reservas/reservas-avisos.service';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappService } from './whatsapp.service';
import { componentesRecordatorio, nombreRecordatorio, numeroWhatsApp } from './plantillas';

// El recordatorio de una reserva por WhatsApp, para los negocios que lo
// eligieron (ReservaConfig.recordatorioCanal = WHATSAPP). Lo dispara el job de
// cada 5 minutos, igual que el de email, y usa sus mismas piezas
// (ReservasRecordatoriosService): las mismas reservas, el mismo reclamo para
// no mandar dos y el mismo criterio para la que se reservó sobre la hora.
//
// Sale por WhatsApp si la plantilla del negocio ya está aprobada por Meta y el
// teléfono del cliente se puede leer (numeroWhatsApp). Si no (la plantilla en
// revisión o rechazada, un teléfono que no se entiende, Meta que rechaza el
// envío), sale por email cuando el cliente dejó uno: el recordatorio no se
// pierde por WhatsApp. Cada mensaje de WhatsApp lo cobra Meta a la cuenta del
// negocio.
@Injectable()
export class WhatsappRecordatoriosService {
  private readonly logger = new Logger(WhatsappRecordatoriosService.name);

  constructor(
    private readonly recordatorios: ReservasRecordatoriosService,
    private readonly avisos: ReservasAvisosService,
    private readonly whatsapp: WhatsappService,
  ) {}

  async enviarPendientes(ahora = new Date()): Promise<{ porWhatsapp: number; porEmail: number; sinCanal: number; salteados: number }> {
    const cuenta = { porWhatsapp: 0, porEmail: 0, sinCanal: 0, salteados: 0 };
    for (const c of await this.recordatorios.configsCon('WHATSAPP')) {
      const plantilla = await this.whatsapp.estadoPlantillaRecordatorio(c.businessId, c.modulo);
      const aprobada = plantilla?.estado === 'APPROVED';
      for (const r of await this.recordatorios.pendientesDe(c, 'WHATSAPP', ahora)) {
        if (!(await this.recordatorios.reclamar(r, ahora))) continue;
        if (ReservasRecordatoriosService.reservadaEnLaVentana(r, c.recordatorioHoras)) { cuenta.salteados++; continue; }
        const numero = numeroWhatsApp(r.clienteTelefono);
        if (aprobada && numero) {
          try {
            const datos = await this.avisos.datosDelRecordatorio(r, r.recurso.nombre);
            if (datos) {
              await this.whatsapp.enviarPlantilla(c.businessId, numero, nombreRecordatorio(c.modulo),
                componentesRecordatorio({ nombre: r.clienteNombre, negocio: datos.negocio, queYCuando: datos.queYCuando, token: r.tokenAcceso }));
              cuenta.porWhatsapp++;
              continue;
            }
          } catch (e) {
            this.logger.warn(`Recordatorio por WhatsApp de la reserva ${r.id}: no salió, va por email si hay — ${describeError(e)}`);
          }
        }
        if (r.clienteEmail) { await this.avisos.recordatorio(r, r.recurso.nombre); cuenta.porEmail++; } else cuenta.sinCanal++;
      }
    }
    if (cuenta.porWhatsapp || cuenta.porEmail) this.logger.log(`Recordatorios por WhatsApp: ${JSON.stringify(cuenta)}`);
    return cuenta;
  }
}
