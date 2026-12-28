import { Injectable, Logger, Optional } from '@nestjs/common';
import { ReservasRecordatoriosService } from '../reservas/reservas-recordatorios.service';
import { ReservasAvisosService } from '../reservas/reservas-avisos.service';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappService } from './whatsapp.service';
import { ReservasAvanzadoService } from '../reservas/reservas-avanzado.service';
import { tiempoDicho } from '../reservas/dominio/avanzado-turnos';
import {
  NOMBRE_VOLVER, NOMBRE_VOLVER_ANTERIOR, componentesRecordatorio, componentesRecordatorioConBotones, componentesVolver, nombreRecordatorio, nombreRecordatorioConBotones, numeroWhatsApp,
  plantillaRecordatorioConBotones, plantillaVolver, tieneRecordatorioConBotones,
} from './plantillas';
import type { EstadoPlantilla } from './whatsapp.service';
import { WhatsappTurnosAutoService } from './whatsapp-turnos-auto.service';
import { WhatsappFlowsService } from './flows/whatsapp-flows.service';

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
//
// En Turnos sale con botones (Confirmo / Cambiar horario / Cancelar turno) apenas Meta aprueba esa plantilla, que se
// pide sola acá para los negocios que ya tenían la de antes; mientras tanto sale la de antes, con el link.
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
    // El formulario para sacar turnos (Avanzado de Turnos): se crea en la cuenta de cada negocio colgado de este disparo.
    @Optional() private readonly flows?: WhatsappFlowsService,
  ) {}

  /** Los mensajes de después del turno ("Gracias por venir", "No vino", "Turno cancelado") de los turnos que cambiaron. */
  avisarCambiosDeTurno(ahora = new Date()) {
    return this.turnosAuto?.avisarCambios(ahora) ?? Promise.resolve({ enviados: 0, fallidos: 0 });
  }

  // ─── "Te toca volver" ─────────────────────────────────────────────────────

  /** Cómo va la plantilla de "te toca volver" en la cuenta conectada (null: no se creó o no hay WhatsApp). */
  async estadoPlantillaVolver(businessId: string): Promise<EstadoPlantilla | null> {
    const p = await this.plantillaVolverEnUso(businessId);
    return p && { estado: p.estado, motivo: p.motivo };
  }

  /** La nueva, salvo que todavía no esté aprobada y la anterior sí. */
  private async plantillaVolverEnUso(businessId: string): Promise<(EstadoPlantilla & { nombre: string; faltaPedir: boolean }) | null> {
    const nueva = await this.whatsapp.estadoPlantilla(businessId, NOMBRE_VOLVER);
    if (nueva?.estado === 'APPROVED') return { ...nueva, nombre: NOMBRE_VOLVER, faltaPedir: false };
    const anterior = await this.whatsapp.estadoPlantilla(businessId, NOMBRE_VOLVER_ANTERIOR);
    if (anterior && (!nueva || anterior.estado === 'APPROVED')) return { ...anterior, nombre: NOMBRE_VOLVER_ANTERIOR, faltaPedir: !nueva };
    return nueva && { ...nueva, nombre: NOMBRE_VOLVER, faltaPedir: false };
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
      // Sin WhatsApp conectado sale por correo. Con WhatsApp y el mensaje todavía en revisión se espera, para no gastar
      // el aviso de esa visita por el canal que menos se lee.
      const plantilla = await this.plantillaVolverEnUso(businessId);
      const conWhatsapp = plantilla?.estado === 'APPROVED';
      if (plantilla?.faltaPedir) {
        try {
          await this.asegurarPlantillaVolver(businessId);
        } catch (e) {
          this.logger.warn(`No se pudo pedir la plantilla nueva de "te toca volver" de ${businessId}: ${describeError(e)}`);
        }
      }
      if (!conWhatsapp && (await this.whatsapp.estado(businessId)).connected) continue;
      const datos = await this.avanzado.negocio(businessId);
      const negocio = datos?.nombre ?? 'el negocio';
      const lista = (await this.avanzado.paraVolver(businessId, ahora, false)).slice(0, MAX_VOLVER_POR_CORRIDA);
      for (const p of lista) {
        const numero = conWhatsapp ? numeroWhatsApp(p.clienteTelefono) : null;
        let ok = false;
        if (numero) {
          try {
            await this.whatsapp.enviarPlantilla(businessId, numero, plantilla!.nombre,
              componentesVolver({ nombre: p.clienteNombre.split(' ')[0] || p.clienteNombre, tiempo: tiempoDicho(p.dias), servicio: datos?.servicioReservado ? 'sesión' : p.servicioNombre.toLowerCase(), negocio }));
            ok = true;
          } catch (e) {
            this.logger.warn(`"Te toca volver" de la reserva ${p.reservaId}: no salió — ${describeError(e)}`);
          }
        }
        if (!ok && p.clienteEmail) {
          try {
            ok = await this.avisos.tocaVolver({ ...p, clienteEmail: p.clienteEmail }, tiempoDicho(p.dias));
          } catch (e) {
            this.logger.warn(`"Te toca volver" por correo de la reserva ${p.reservaId}: no salió — ${describeError(e)}`);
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
    // Primero, el formulario de turnos a los negocios que lo pueden usar y no lo tienen (de a pocos). Si falla, sigue.
    try {
      await this.flows?.asegurarFlows(ahora);
    } catch (e) {
      this.logger.error(`Formularios de turnos: no se pudo correr — ${describeError(e)}`);
    }
    for (const c of await this.recordatorios.configsCon('WHATSAPP')) {
      const cual = await this.plantillaParaEnviar(c.businessId, c.modulo);
      const aprobada = cual !== null;
      for (const r of await this.recordatorios.pendientesDe(c, 'WHATSAPP', ahora)) {
        if (!(await this.recordatorios.reclamar(r, ahora))) continue;
        if (ReservasRecordatoriosService.reservadaEnLaVentana(r, c.recordatorioHoras)) { cuenta.salteados++; continue; }
        const numero = numeroWhatsApp(r.clienteTelefono);
        if (aprobada && numero) {
          try {
            const datos = await this.avisos.datosDelRecordatorio(r, r.recurso.nombre);
            if (datos && cual) {
              const v = { nombre: r.clienteNombre, negocio: datos.negocio, queYCuando: datos.queYCuando };
              await this.whatsapp.enviarPlantilla(c.businessId, numero, cual.nombre,
                cual.conBotones ? componentesRecordatorioConBotones({ ...v, reservaId: r.id }) : componentesRecordatorio({ ...v, token: r.tokenAcceso }));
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

  /**
   * La plantilla de recordatorio aprobada que se usa (la de botones si el módulo la tiene y Meta ya la aprobó; si no, la
   * de antes), o null si ninguna está aprobada. Un negocio que ya tenía la de antes y todavía no pidió la de botones la
   * pide acá, una sola vez (queda anotada en revisión). Si pedirla falla, sigue con la de antes.
   */
  private async plantillaParaEnviar(businessId: string, modulo: Parameters<typeof nombreRecordatorio>[0]): Promise<{ nombre: string; conBotones: boolean } | null> {
    const comun = await this.whatsapp.estadoPlantilla(businessId, nombreRecordatorio(modulo));
    if (tieneRecordatorioConBotones(modulo)) {
      const conBotones = await this.whatsapp.estadoPlantilla(businessId, nombreRecordatorioConBotones(modulo));
      if (conBotones?.estado === 'APPROVED') return { nombre: nombreRecordatorioConBotones(modulo), conBotones: true };
      if (!conBotones && comun) {
        try {
          await this.whatsapp.asegurarPlantilla(businessId, plantillaRecordatorioConBotones(modulo));
        } catch (e) {
          this.logger.warn(`No se pudo pedir el recordatorio con botones de ${businessId}: ${describeError(e)}`);
        }
      }
    }
    return comun?.estado === 'APPROVED' ? { nombre: nombreRecordatorio(modulo), conBotones: false } : null;
  }
}
