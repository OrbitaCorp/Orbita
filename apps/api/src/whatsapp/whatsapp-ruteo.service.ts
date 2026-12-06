import { Injectable, Logger } from '@nestjs/common';
import type { MensajeEntrante } from '../orbi/atencion/estado';
import { describeError } from '../common/utils/describe-error.util';

/**
 * Quien atiende un número de WhatsApp en lugar de Orbi de las tiendas. Hoy es Orbi en el WhatsApp de la EMPRESA
 * (marketing/whatsapp-ventas): a los clientes les vende Órbita y a los socios les contesta con datos internos. Vive en
 * MarketingModule, que importa este módulo, así que se registra acá en vez de inyectarse (sería una dependencia
 * circular). Es el mismo arreglo que InstagramRuteoService.
 */
export interface AtencionDeLaEmpresa {
  atiende(m: MensajeEntrante): Promise<boolean>;
  atender(mensajes: MensajeEntrante[]): Promise<void>;
  /** Escribió una persona del equipo (desde la app del celular, por coexistencia): el bot se calla en esa charla. */
  pausarPorPersona(businessId: string, conversationId: string): Promise<void>;
}

@Injectable()
export class WhatsappRuteoService {
  private readonly logger = new Logger(WhatsappRuteoService.name);
  private alternativa?: AtencionDeLaEmpresa;

  registrar(a: AtencionDeLaEmpresa) {
    this.alternativa = a;
  }

  /** Nunca tira: ante la duda atiende Orbi, como siempre. */
  async atiende(m: MensajeEntrante): Promise<boolean> {
    if (!this.alternativa) return false;
    try {
      return await this.alternativa.atiende(m);
    } catch (e) {
      this.logger.warn(`No se pudo saber quién atiende el negocio ${m.businessId}: ${describeError(e)}`);
      return false;
    }
  }

  async atender(mensajes: MensajeEntrante[]): Promise<void> {
    if (!this.alternativa || mensajes.length === 0) return;
    try {
      await this.alternativa.atender(mensajes);
    } catch (e) {
      this.logger.error(`Orbi de la empresa falló al atender: ${describeError(e)}`);
    }
  }

  async pausarPorPersona(businessId: string, conversationId: string): Promise<void> {
    if (!this.alternativa) return;
    try {
      await this.alternativa.pausarPorPersona(businessId, conversationId);
    } catch (e) {
      this.logger.warn(`No se pudo pausar a Orbi de la empresa en ${conversationId}: ${describeError(e)}`);
    }
  }
}
