import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MensajeExpo } from './avisos';
import type { MensajeAlEquipo } from './avisos-del-equipo';

// El servicio de notificaciones de Expo: entrega a Apple (APNs) y a Google (FCM)
// con un solo pedido HTTP. Referencia: https://docs.expo.dev/push-notifications/sending-notifications/
//
//   - Hasta 100 mensajes por pedido; devuelve un "ticket" por mensaje, en el mismo orden.
//   - Un ticket "ok" quiere decir que Expo lo recibió, no que llegó: el resultado
//     real es el "recibo", que conviene mirar 15 minutos después (dura 24 horas).
//   - DeviceNotRegistered (en el ticket o en el recibo): la app ya no está en
//     ese teléfono, o se le venció el token. No se le manda más.
//   - 429 o 5xx se reintentan; un 400 no se arregla reintentando.
//
// EXPO_PUSH_API cambia la dirección (para probar contra un servidor de mentira
// en local). EXPO_ACCESS_TOKEN es opcional: hace falta solo si se prende la
// "seguridad reforzada" en expo.dev (Access tokens); ahí cada pedido sin él falla.

export type TicketExpo =
  | { status: 'ok'; id: string }
  | { status: 'error'; message?: string; details?: { error?: string } };

export type ReciboExpo = { status: 'ok' } | { status: 'error'; message?: string; details?: { error?: string } };

const POR_PEDIDO = 100;
const RECIBOS_POR_PEDIDO = 1000;
const ESPERAS_DE_REINTENTO_MS = [600, 2000];
const TOPE_DEL_PEDIDO_MS = 10_000;

@Injectable()
export class ExpoPush {
  private readonly logger = new Logger(ExpoPush.name);
  private readonly base: string;
  private readonly accessToken?: string;

  constructor(config: ConfigService) {
    this.base = (config.get<string>('EXPO_PUSH_API') || 'https://exp.host/--/api/v2/push').replace(/\/+$/, '');
    this.accessToken = config.get<string>('EXPO_ACCESS_TOKEN') || undefined;
  }

  /** Un ticket por mensaje, en el mismo orden; null donde el pedido entero falló. */
  async enviar(mensajes: readonly (MensajeExpo | MensajeAlEquipo)[]): Promise<(TicketExpo | null)[]> {
    const tickets: (TicketExpo | null)[] = [];
    for (let i = 0; i < mensajes.length; i += POR_PEDIDO) {
      const tanda = mensajes.slice(i, i + POR_PEDIDO);
      const respuesta = await this.pedir('/send', tanda);
      // Con un solo mensaje Expo puede devolver el ticket suelto en vez de una lista.
      const data = respuesta?.data;
      const lista: unknown[] = Array.isArray(data) ? data : data ? [data] : [];
      for (let j = 0; j < tanda.length; j++) tickets.push(esTicket(lista[j]) ? (lista[j] as TicketExpo) : null);
    }
    return tickets;
  }

  /** Los recibos que ya están, por id de ticket. Los que todavía no están no aparecen. */
  async recibos(ids: string[]): Promise<Record<string, ReciboExpo>> {
    const todos: Record<string, ReciboExpo> = {};
    for (let i = 0; i < ids.length; i += RECIBOS_POR_PEDIDO) {
      const respuesta = await this.pedir('/getReceipts', { ids: ids.slice(i, i + RECIBOS_POR_PEDIDO) });
      const data = respuesta?.data;
      if (data && typeof data === 'object' && !Array.isArray(data)) Object.assign(todos, data);
    }
    return todos;
  }

  private async pedir(ruta: string, cuerpo: unknown): Promise<{ data?: unknown } | null> {
    for (let intento = 0; ; intento++) {
      try {
        const res = await fetch(`${this.base}${ruta}`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-Encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
            ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
          },
          body: JSON.stringify(cuerpo),
          signal: AbortSignal.timeout(TOPE_DEL_PEDIDO_MS),
        });
        const json = (await res.json().catch(() => null)) as { data?: unknown; errors?: { code?: string; message?: string }[] } | null;
        if (res.ok) return json ?? {};
        const reintentable = res.status === 429 || res.status >= 500;
        if (!reintentable || intento >= ESPERAS_DE_REINTENTO_MS.length) {
          const error = json?.errors?.[0];
          this.logger.warn(`Expo respondió ${res.status} en ${ruta}: ${error?.code ?? ''} ${error?.message ?? ''}`.trim());
          return null;
        }
      } catch (e) {
        if (intento >= ESPERAS_DE_REINTENTO_MS.length) {
          this.logger.warn(`No se pudo hablar con Expo (${ruta}): ${e instanceof Error ? e.message : String(e)}`);
          return null;
        }
      }
      await new Promise((r) => setTimeout(r, ESPERAS_DE_REINTENTO_MS[intento]));
    }
  }
}

function esTicket(x: unknown): boolean {
  return !!x && typeof x === 'object' && ((x as { status?: unknown }).status === 'ok' || (x as { status?: unknown }).status === 'error');
}
