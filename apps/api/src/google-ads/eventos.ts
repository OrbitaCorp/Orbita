import type { EventEmitter2 } from '@nestjs/event-emitter';

// Lo que deja a un anuncio de Google sin página a la que llegar. Va por eventos porque productos, negocios y suscripciones
// no pueden depender de Google Ads (sería un ciclo).
export const DESTINO_FUERA = 'traslados.destino_fuera';
export const PAGINA_CAIDA = 'negocio.pagina_caida';

export interface DestinoFuera { businessId: string; productId: string }
export interface PaginaCaida { businessId: string }

const TOPE_MS = 6_000;

/**
 * Espera a que se pausen los anuncios: al contestar el pedido, Cloud Run deja sin procesador a lo que quedó andando. Con
 * tope, y nunca falla: sacar un destino no puede depender de Google. Lo que no llegue, lo agarra el control de la noche.
 */
export async function avisarYEsperar(eventos: EventEmitter2 | undefined, evento: string, datos: DestinoFuera | PaginaCaida, topeMs = TOPE_MS): Promise<void> {
  if (!eventos) return;
  let reloj: NodeJS.Timeout | undefined;
  try {
    await Promise.race([eventos.emitAsync(evento, datos), new Promise((listo) => { reloj = setTimeout(listo, topeMs); })]);
  } catch { /* quien escucha ya lo registró */ } finally {
    clearTimeout(reloj);
  }
}
