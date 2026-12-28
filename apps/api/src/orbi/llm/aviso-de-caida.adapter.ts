import type { LlmAdapter, LlmEvent, LlmMessage, LlmToolDefinition } from './llm-adapter.interface';

/** Cuántas respuestas seguidas tienen que fallar. Una suelta puede ser un hipo del proveedor. */
export const FALLAS_SEGUIDAS = 3;

/**
 * Se entera de que Orbi dejó de contestar los chats: varias llamadas seguidas sin una sola respuesta, con todos los
 * proveedores de la cadena caídos. En el panel ese control lo hace OrbiSaludService; los chats no pasan por ahí, y cuando
 * la IA falla la charla sigue con el menú, sin que nadie lo note.
 *
 * No cambia lo que pasa en la charla: el error sigue de largo. La cuenta es por instancia, y alcanza: si se cae el
 * proveedor, fallan todas.
 */
export class AvisoDeCaidaAdapter implements LlmAdapter {
  private seguidas = 0;

  constructor(
    private readonly interno: LlmAdapter,
    /** Nunca tira ni se demora (NotificacionesEquipoService.avisar). */
    private readonly alCaerse: (error: unknown) => Promise<void>,
  ) {}

  async *streamChat(params: { messages: LlmMessage[]; tools?: LlmToolDefinition[]; model?: string; signal?: AbortSignal }): AsyncGenerator<LlmEvent> {
    try {
      for await (const ev of this.interno.streamChat(params)) {
        this.seguidas = 0;
        yield ev;
      }
    } catch (err) {
      // Quien llama la cortó: no es una falla. Que se le haya acabado el tiempo de espera, sí.
      const cortada = !!params.signal?.aborted && (params.signal.reason as { name?: string } | undefined)?.name !== 'TimeoutError';
      if (!cortada && ++this.seguidas >= FALLAS_SEGUIDAS) {
        this.seguidas = 0;
        await this.alCaerse(err);
      }
      throw err;
    }
  }
}
