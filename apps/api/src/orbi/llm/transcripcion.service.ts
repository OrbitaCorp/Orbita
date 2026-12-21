import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { toFile } from 'groq-sdk';
import { describeError } from '../../common/utils/describe-error.util';
import { createGroqClient } from './groq-client';

// Las notas de voz que mandan los clientes por WhatsApp, pasadas a texto para que Orbi las lea como un mensaje más.
//
// Primero Workers AI de Cloudflare (Whisper large v3 turbo, USD 0,0005 por minuto de audio a dic/2026), con la misma
// cuenta y el mismo token que ya usa el chat del bot (workers-ai.adapter.ts: R2_ACCOUNT_ID + CF_WORKERS_AI_API_TOKEN).
// Si no está configurado o falla, Groq (el mismo Whisper, con GROQ_API_KEY) si hay clave. Si los dos fallan, null:
// quien llama le pide a la persona que lo escriba. Nunca tira.
//
// Español fijo: el público son comercios de Argentina, y decirle el idioma a Whisper evita que "adivine" mal un audio
// corto (con un "hola" de dos segundos a veces transcribe en portugués o en inglés).

export const WHISPER_WORKERS_AI_POR_DEFECTO = '@cf/openai/whisper-large-v3-turbo';
export const WHISPER_GROQ = 'whisper-large-v3-turbo';
/** Lo más que se le deja tardar a cada proveedor: corre dentro del pedido del webhook, antes de que conteste el modelo. */
const TIEMPO_MAX_MS = 20_000;
/** Una transcripción más larga que esto no es una nota de voz de un cliente: se corta (el modelo lee 800 caracteres igual). */
export const MAX_CARACTERES_TRANSCRIPCION = 1500;

export interface Transcripcion {
  texto: string;
  proveedor: 'workers-ai' | 'groq';
}

/** La extensión que Groq necesita en el nombre del archivo para saber cómo leerlo (WhatsApp manda ogg/opus casi siempre). */
function extensionDe(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('ogg') || m.includes('opus')) return 'ogg';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  if (m.includes('wav')) return 'wav';
  if (m.includes('webm')) return 'webm';
  if (m.includes('amr')) return 'amr';
  return 'ogg';
}

/** Sin espacios de más y con tope; vacío si Whisper no oyó nada (un audio en silencio). */
export function limpiarTranscripcion(t: unknown): string {
  if (typeof t !== 'string') return '';
  return t.replace(/\s+/g, ' ').trim().slice(0, MAX_CARACTERES_TRANSCRIPCION);
}

@Injectable()
export class TranscripcionService {
  private readonly logger = new Logger(TranscripcionService.name);

  constructor(private readonly config: ConfigService) {}

  async transcribir(audio: Buffer, mime: string): Promise<Transcripcion | null> {
    const deWorkers = await this.conWorkersAi(audio).catch((e) => {
      this.logger.warn(`Workers AI no pudo transcribir un audio: ${describeError(e)}`);
      return null;
    });
    if (deWorkers) return { texto: deWorkers, proveedor: 'workers-ai' };
    const deGroq = await this.conGroq(audio, mime).catch((e) => {
      this.logger.warn(`Groq no pudo transcribir un audio: ${describeError(e)}`);
      return null;
    });
    return deGroq ? { texto: deGroq, proveedor: 'groq' } : null;
  }

  private async conWorkersAi(audio: Buffer): Promise<string | null> {
    const accountId = this.config.get<string>('R2_ACCOUNT_ID');
    const token = this.config.get<string>('CF_WORKERS_AI_API_TOKEN');
    if (!accountId || !token) return null;
    const modelo = this.config.get<string>('CF_WHISPER_MODEL') ?? WHISPER_WORKERS_AI_POR_DEFECTO;
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${modelo}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIEMPO_MAX_MS),
      // vad_filter: saca los silencios del principio y del final, que es donde Whisper "inventa" frases.
      body: JSON.stringify({ audio: audio.toString('base64'), task: 'transcribe', language: 'es', vad_filter: true }),
    });
    if (!res.ok) throw new Error(`Workers AI respondió ${res.status}`);
    const json = (await res.json()) as { result?: { text?: string }; text?: string };
    return limpiarTranscripcion(json.result?.text ?? json.text) || null;
  }

  private async conGroq(audio: Buffer, mime: string): Promise<string | null> {
    if (!this.config.get<string>('GROQ_API_KEY')) return null;
    const groq = createGroqClient(this.config);
    const archivo = await toFile(audio, `audio.${extensionDe(mime)}`, { type: mime || 'audio/ogg' });
    const r = await groq.audio.transcriptions.create(
      { file: archivo, model: WHISPER_GROQ, language: 'es', response_format: 'json', temperature: 0 },
      { timeout: TIEMPO_MAX_MS, maxRetries: 0 },
    );
    return limpiarTranscripcion((r as { text?: string }).text) || null;
  }
}
