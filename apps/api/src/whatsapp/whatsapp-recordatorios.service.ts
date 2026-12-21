import { Injectable, Logger, Optional } from '@nestjs/common';
import { ReservasRecordatoriosService } from '../reservas/reservas-recordatorios.service';
import { ReservasAvisosService } from '../reservas/reservas-avisos.service';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappService } from './whatsapp.service';
import { ReservasAvanzadoService } from '../reservas/reservas-avanzado.service';
import { tiempoDicho } from '../reservas/dominio/avanzado-turnos';
import { NOMBRE_VOLVER, componentesRecordatorio, componentesVolver, nombreRecordatorio, numeroWhatsApp, plantillaVolver } from './plantillas';
import type { EstadoPlantilla } from './whatsapp.service';
import { WhatsappTurnosAutoService } from './whatsapp-turnos-auto.service';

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
/** Cuántos "te toca volver" salen como mucho por negocio en cada disparo (cada 5 minutos). */
const MAX_VOLVER_POR_CORRIDA = 20;

@Injectable()
export class WhatsappRecordatoriosService {
  private readonly logger = new Logger(WhatsappRecordatoriosService.name);

  constructor(
    private readonly recordatorios: ReservasRecordatoriosService,
    private readonly avisos: ReservasAvisosService,
    private readonly whatsapp: WhatsappService,
    // "Te toca volver" (Avanzado de Turnos). Opcional para los tests que arman el servicio a mano.
    @Optional() private readonly avanzado?: ReservasAvanzadoService,
    // Los mensajes de después del turno que salen solos. Opcional por lo mismo.
    @Optional() private readonly turnosAuto?: WhatsappTurnosAutoService,
  ) {}

  /** Los mensajes de después del turno ("Gracias por venir", "No vino", "Turno cancelado") de los turnos que cambiaron. */
  avisarCambiosDeTurno(ahora = new Date()) {
    return this.turnosAuto?.avisarCambios(ahora) ?? Promise.resolve({ enviados: 0, fallidos: 0 });
  }

  // ─── "Te toca volver" ─────────────────────────────────────────────────────

  /** Cómo va la plantilla de "te toca volver" en la cuenta conectada (null: no se creó o no hay WhatsApp). */
  estadoPlantillaVolver(businessId: string): Promise<EstadoPlantilla | null> {
    return this.whatsapp.estadoPlantilla(businessId, NOMBRE_VOLVER);
  }

  /** La crea en la cuenta de WhatsApp del negocio si todavía no está (la pide el panel al prender la función). */
  async asegurarPlantillaVolver(businessId: string): Promise<EstadoPlantilla> {
    const n = await this.avanzado?.negocio(businessId);
    if (!n) throw new Error('Negocio no encontrado');
    return this.whatsapp.asegurarPlantilla(businessId, plantillaVolver(n.subdominio));
  }

  /**
   * Avisa por WhatsApp a quienes les toca volver (ReservasAvanzadoService.paraVolver), una vez por visita. Solo de
   * 10 a 20 de Argentina, para no escribirle a nadie de noche, y de a pocos por corrida: el disparo es cada 5 minutos.
   * Sin plantilla aprobada o sin un teléfono que se entienda no sale nada: el negocio los ve igual en el panel.
   */
  async avisarParaVolver(ahora = new Date()): Promise<{ enviados: number; fallidos: number }> {
    const cuenta = { enviados: 0, fallidos: 0 };
    if (!this.avanzado) return cuenta;
    const hora = (ahora.getUTCHours() + 21) % 24;
    if (hora < 10 || hora >= 20) return cuenta;
    for (const businessId of await this.avanzado.negociosConVolver()) {
      if ((await this.estadoPlantillaVolver(businessId))?.estado !== 'APPROVED') continue;
      const negocio = (await this.avanzado.negocio(businessId))?.nombre ?? 'el negocio';
      const lista = (await this.avanzado.paraVolver(businessId, ahora, false)).slice(0, MAX_VOLVER_POR_CORRIDA);
      for (const p of lista) {
        const numero = numeroWhatsApp(p.clienteTelefono);
        let ok = false;
        if (numero) {
          try {
            await this.whatsapp.enviarPlantilla(businessId, numero, NOMBRE_VOLVER,
              componentesVolver({ nombre: p.clienteNombre.split(' ')[0] || p.clienteNombre, tiempo: tiempoDicho(p.dias), servicio: p.servicioNombre.toLowerCase(), negocio }));
            ok = true;
          } catch (e) {
            this.logger.warn(`"Te toca volver" de la reserva ${p.reservaId}: no salió — ${describeError(e)}`);
          }
        }
        // Se anota aunque no salga: un teléfono que no sirve no tiene que reintentarse cada 5 minutos.
        await this.avanzado.marcarAvisado(businessId, p.reservaId, ok, ahora);
        if (ok) cuenta.enviados++; else cuenta.fallidos++;
      }
    }
    if (cuenta.enviados || cuenta.fallidos) this.logger.log(`Te toca volver: ${JSON.stringify(cuenta)}`);
    return cuenta;
  }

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
