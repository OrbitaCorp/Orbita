import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ReservaModulo } from '@prisma/client';

// Cuántos lugares tiene guardados sin confirmar cada visitante del sitio, por
// negocio. Un lugar retenido no pide datos (se toma al tocar "Continuar") y
// tapa el cupo mientras dura: sin un tope, una sola persona podía tomar todos
// los lugares de las clases de un gimnasio y volver a tomarlos cuando se
// vencían (auditoría de seguridad de Gimnasio, 29/11/2026). Quien reserva de
// verdad tiene uno a la vez: al elegir otra clase, el sitio suelta el anterior
// (cancelar por token una retenida la libera en el momento).
//
// En memoria, como el throttler: cada instancia de Cloud Run lleva su cuenta.
// No reemplaza al throttler (20 pedidos por minuto por IP en retener): lo
// completa, porque el throttler cuenta pedidos y esto cuenta lugares tapados.
// La IP no se guarda en ningún lado ni se escribe en el log.
//
// Por ahora solo en Gimnasio (MODULOS_CON_TOPE): Turnos y Alquileres lo suman
// cuando su sitio suelte el lugar al cambiar de horario (si no, alguien que va
// y vuelve entre horarios se toparía con el tope). Lo decide Ale.
export const MODULOS_CON_TOPE: readonly ReservaModulo[] = ['GIMNASIO'];

@Injectable()
export class RetencionesPorIp {
  /** Lugares guardados sin confirmar a la vez, por visitante y por negocio. */
  static readonly MAXIMO = 3;

  /** negocio|ip → token de la retenida → hasta cuándo vale (ms). */
  private readonly abiertas = new Map<string, Map<string, number>>();
  /** token → negocio|ip, para olvidarla al confirmarla o soltarla. */
  private readonly deQuien = new Map<string, string>();

  private clave(businessId: string, ip: string | undefined): string {
    return `${businessId}|${ip ?? 'sin-ip'}`;
  }

  /** Las que siguen vigentes de esa clave (las vencidas se olvidan acá). */
  private vigentes(clave: string, ahora: number): Map<string, number> | undefined {
    const suyas = this.abiertas.get(clave);
    if (!suyas) return undefined;
    for (const [token, hasta] of suyas) {
      if (hasta <= ahora) {
        suyas.delete(token);
        this.deQuien.delete(token);
      }
    }
    if (suyas.size === 0) this.abiertas.delete(clave);
    return suyas.size ? suyas : undefined;
  }

  /**
   * Antes de retener: 429 si ese visitante ya tiene el máximo de lugares
   * guardados sin confirmar en ese negocio. Repetir un pedido con la misma
   * clave devuelve el mismo lugar y no suma: `anotar` lo guarda por su token.
   */
  verificar(modulo: ReservaModulo, businessId: string, ip: string | undefined, ahora = Date.now()): void {
    if (!MODULOS_CON_TOPE.includes(modulo)) return;
    const suyas = this.vigentes(this.clave(businessId, ip), ahora);
    if ((suyas?.size ?? 0) >= RetencionesPorIp.MAXIMO) {
      throw new HttpException(
        'Ya tenés varios lugares guardados sin confirmar. Confirmá tu reserva o esperá unos minutos para tomar otro.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Después de retener: el lugar cuenta hasta que se confirme, se suelte o se venza. */
  anotar(modulo: ReservaModulo, businessId: string, ip: string | undefined, token: string, hasta: Date | null): void {
    if (!MODULOS_CON_TOPE.includes(modulo) || !hasta) return;
    const clave = this.clave(businessId, ip);
    const suyas = this.abiertas.get(clave) ?? new Map<string, number>();
    suyas.set(token, hasta.getTime());
    this.abiertas.set(clave, suyas);
    this.deQuien.set(token, clave);
  }

  /** Se confirmó o se soltó: ya no tapa nada a nombre de ese visitante. */
  olvidar(token: string): void {
    const clave = this.deQuien.get(token);
    if (!clave) return;
    this.deQuien.delete(token);
    const suyas = this.abiertas.get(clave);
    suyas?.delete(token);
    if (suyas && suyas.size === 0) this.abiertas.delete(clave);
  }

  /** Solo para los tests y para mirar: cuántas tiene abiertas ese visitante. */
  abiertasDe(businessId: string, ip: string | undefined, ahora = Date.now()): number {
    return this.vigentes(this.clave(businessId, ip), ahora)?.size ?? 0;
  }
}
