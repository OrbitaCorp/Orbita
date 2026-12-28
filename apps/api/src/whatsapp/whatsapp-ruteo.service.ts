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
  /** ¿Una persona del equipo está atendiendo este número (o pausó a Orbi)? También frena al asistente del dueño. */
  estaEnManosDelEquipo?(businessId: string, waId: string): Promise<boolean>;
  /** Un dueño que escribe al WhatsApp de Órbita pidió consulta humana: pausa a Orbi en esa charla y avisa por mail. */
  derivarDuenoAHumano?(
    empresaId: string,
    tiendaId: string,
    waId: string,
    nombreDueno: string | null,
    texto: string,
  ): Promise<boolean>;
  /** ¿Este número (el de la empresa) atiende también a los dueños que manejan su tienda por WhatsApp? */
  duenosPorEsteNumero?(businessId: string): Promise<boolean>;
  /**
   * Lo que un dueño le pide al número de la empresa y resuelve la empresa, no su tienda: el link para pagar el plan, el
   * acceso al panel o el botón "Cómo cargo productos" del cierre del alta. Los textos a mandar, o null si no es eso.
   */
  atajoDelDueno?(tiendaId: string, waId: string, e: { texto?: string; opcionId?: string }): Promise<string[] | null>;
  /** El número (para mostrar y armar el link de wa.me) al que los dueños le escriben, o null si está apagado. */
  numeroParaDuenos?(): Promise<string | null>;
  /** ¿Es un socio de Órbita? A ellos no se los vincula solos a una tienda por su celular: siguen con el Orbi de socios. */
  esSocioDeLaEmpresa?(waId: string): Promise<boolean>;
  /** Avisarle al teléfono del equipo que alguien escribió al WhatsApp de Órbita. Los de una tienda los deja pasar. */
  avisarQueEscribieron?(mensajes: MensajeEntrante[]): Promise<void>;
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

  async avisarQueEscribieron(mensajes: MensajeEntrante[]): Promise<void> {
    if (!this.alternativa?.avisarQueEscribieron || mensajes.length === 0) return;
    try {
      await this.alternativa.avisarQueEscribieron(mensajes);
    } catch (e) {
      this.logger.warn(`No se pudo avisar al equipo que escribieron por WhatsApp: ${describeError(e)}`);
    }
  }

  /** Nunca tira: ante la duda, el número de la empresa atiende como siempre (los dueños escriben a su tienda). */
  async duenosPorEsteNumero(businessId: string): Promise<boolean> {
    if (!this.alternativa?.duenosPorEsteNumero) return false;
    try {
      return await this.alternativa.duenosPorEsteNumero(businessId);
    } catch (e) {
      this.logger.warn(`No se pudo saber si ${businessId} atiende dueños: ${describeError(e)}`);
      return false;
    }
  }

  async atajoDelDueno(tiendaId: string, waId: string, e: { texto?: string; opcionId?: string }): Promise<string[] | null> {
    if (!this.alternativa?.atajoDelDueno) return null;
    try {
      return await this.alternativa.atajoDelDueno(tiendaId, waId, e);
    } catch (err) {
      this.logger.warn(`No se pudo resolver el atajo del dueño (${tiendaId}): ${describeError(err)}`);
      return null;
    }
  }

  /** Ante la duda dice que sí: lo peor es que un socio tenga que vincularse con el código, no que pierda su Orbi. */
  async esSocioDeLaEmpresa(waId: string): Promise<boolean> {
    if (!this.alternativa?.esSocioDeLaEmpresa) return false;
    try {
      return await this.alternativa.esSocioDeLaEmpresa(waId);
    } catch (e) {
      this.logger.warn(`No se pudo saber si ${waId.slice(-4)} es socio: ${describeError(e)}`);
      return true;
    }
  }

  async numeroParaDuenos(): Promise<string | null> {
    if (!this.alternativa?.numeroParaDuenos) return null;
    try {
      return await this.alternativa.numeroParaDuenos();
    } catch (e) {
      this.logger.warn(`No se pudo leer el número para dueños: ${describeError(e)}`);
      return null;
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

  async estaEnManosDelEquipo(businessId: string, waId: string): Promise<boolean> {
    if (!this.alternativa?.estaEnManosDelEquipo) return false;
    try {
      return await this.alternativa.estaEnManosDelEquipo(businessId, waId);
    } catch (e) {
      this.logger.warn(`No se pudo saber si el equipo atiende a ${waId.slice(-4)} (${businessId}): ${describeError(e)}`);
      return false;
    }
  }

  async derivarDuenoAHumano(
    empresaId: string,
    tiendaId: string,
    waId: string,
    nombreDueno: string | null,
    texto: string,
  ): Promise<boolean> {
    if (!this.alternativa?.derivarDuenoAHumano) return false;
    try {
      return await this.alternativa.derivarDuenoAHumano(empresaId, tiendaId, waId, nombreDueno, texto);
    } catch (e) {
      this.logger.warn(`No se pudo derivar a humano al dueño (${tiendaId}): ${describeError(e)}`);
      return false;
    }
  }
}
