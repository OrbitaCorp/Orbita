import { constants, createCipheriv, createDecipheriv, createHmac, createPrivateKey, createPublicKey, privateDecrypt, timingSafeEqual, type KeyObject } from 'node:crypto';

// El cifrado del endpoint de los formularios de WhatsApp (WhatsApp Flows), como lo pide Meta:
// - Cada pedido trae una clave AES de 128 bits cifrada con NUESTRA clave pública (RSA-OAEP con SHA-256), los datos
//   cifrados con esa clave (AES-GCM; los últimos 16 bytes son la etiqueta) y el vector inicial.
// - La respuesta va cifrada con la misma clave AES y el vector invertido (cada byte XOR 0xFF), con la etiqueta al final,
//   todo en base64 y como texto plano.
// La clave privada vive en Secret Manager (WHATSAPP_FLOWS_CLAVE_PRIVADA); la pública se le registra a cada número de
// WhatsApp conectado (WhatsappFlowsService). Sin la privada no hay formularios: Orbi usa las listas.

export interface PedidoCifrado {
  encrypted_flow_data: string;
  encrypted_aes_key: string;
  initial_vector: string;
}

export const esPedidoCifrado = (b: unknown): b is PedidoCifrado =>
  !!b && typeof b === 'object' && ['encrypted_flow_data', 'encrypted_aes_key', 'initial_vector'].every((k) => typeof (b as Record<string, unknown>)[k] === 'string');

/** La clave privada desde el valor del secret (PEM; si vino con "\n" escritos, se arreglan). null si no hay o no se lee. */
export function leerClavePrivada(pem: string | undefined): KeyObject | null {
  if (!pem?.trim()) return null;
  try {
    return createPrivateKey(pem.replace(/\\n/g, '\n'));
  } catch {
    return null;
  }
}

/** La clave pública que se le registra a cada número (PEM). */
export const clavePublicaPem = (privada: KeyObject): string => createPublicKey(privada).export({ type: 'spki', format: 'pem' }).toString();

/** Descifra un pedido. Tira si no se puede (el controlador contesta 421 y WhatsApp vuelve a pedir la clave). */
export function descifrar(p: PedidoCifrado, privada: KeyObject): { pedido: unknown; aes: Buffer; iv: Buffer } {
  const aes = privateDecrypt({ key: privada, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(p.encrypted_aes_key, 'base64'));
  const iv = Buffer.from(p.initial_vector, 'base64');
  const datos = Buffer.from(p.encrypted_flow_data, 'base64');
  const d = createDecipheriv('aes-128-gcm', aes, iv);
  d.setAuthTag(datos.subarray(-16));
  const plano = Buffer.concat([d.update(datos.subarray(0, -16)), d.final()]).toString('utf8');
  return { pedido: JSON.parse(plano), aes, iv };
}

export function cifrarRespuesta(respuesta: unknown, aes: Buffer, iv: Buffer): string {
  const invertido = Buffer.from(iv.map((b) => b ^ 0xff));
  const c = createCipheriv('aes-128-gcm', aes, invertido);
  return Buffer.concat([c.update(JSON.stringify(respuesta), 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}

// ── El flow_token ────────────────────────────────────────────────────────────
// Va en el mensaje que abre el formulario y WhatsApp lo devuelve en cada pedido: dice de qué negocio, qué chat y qué
// número es. Firmado (HMAC): nadie puede abrir el formulario de otro negocio ni reservar a nombre de otro número.

/** Lo que lleva el token: negocio, chat, ficha del cliente, número y hasta cuándo vale (segundos). */
export interface DatosDelToken {
  b: string;
  cv: string;
  c: string;
  w: string;
  e: number;
}

/** El formulario se puede usar durante el plazo de 24 h de WhatsApp. */
const VIGENCIA_TOKEN_S = 24 * 3600;

export function firmarToken(secreto: string, d: Omit<DatosDelToken, 'e'>, ahora = new Date()): string {
  const cuerpo = Buffer.from(JSON.stringify({ ...d, e: Math.floor(ahora.getTime() / 1000) + VIGENCIA_TOKEN_S })).toString('base64url');
  return `${cuerpo}.${createHmac('sha256', secreto).update(cuerpo).digest('base64url')}`;
}

/** Los datos del token si la firma es nuestra y no venció; si no, null. */
export function leerToken(secreto: string, token: unknown, ahora = new Date()): DatosDelToken | null {
  if (typeof token !== 'string') return null;
  const [cuerpo, firma] = token.split('.');
  if (!cuerpo || !firma) return null;
  const esperada = Buffer.from(createHmac('sha256', secreto).update(cuerpo).digest('base64url'));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  try {
    const d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as DatosDelToken;
    if (![d.b, d.cv, d.c, d.w].every((x) => typeof x === 'string' && x) || typeof d.e !== 'number') return null;
    return d.e * 1000 > ahora.getTime() ? d : null;
  } catch {
    return null;
  }
}
