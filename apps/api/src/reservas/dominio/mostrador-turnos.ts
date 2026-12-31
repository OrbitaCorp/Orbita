// El QR del mostrador de Turnos (Avanzado → QR del mostrador): uno solo, impreso, que no cambia nunca. Lleva a
// <sitio>/mostrador y ahí la persona elige: sus puntos, avisar que vino sin turno, su membresía, dejar una reseña o
// sacar otro turno.
//
// Escanearlo no hace nada por sí solo: un QR pegado en la pared se puede fotografiar y usar desde la casa. Todo lo que
// vale plata (un premio, un turno sin reservar) queda pedido y lo confirma el negocio, que tiene a la persona enfrente.
//
// La reseña de Google se le ofrece a todos por igual y nunca se premia: Google saca las reseñas incentivadas y las que
// se le piden solo a quien quedó contento.
//
// Lo de acá es puro. La base la toca turnos-mostrador.service.ts.
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface ConfigMostrador {
  activa: boolean;
  /** Puede avisar que vino sin turno. */
  llegada: boolean;
  /** El enlace de Google para escribir una reseña. '' = no se ofrece. */
  resena: string;
}

export const MOSTRADOR_DE_FABRICA: ConfigMostrador = { activa: false, llegada: true, resena: '' };

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

const DE_GOOGLE = /^(g\.page|g\.co|goo\.gl|maps\.app\.goo\.gl|share\.google|([a-z0-9-]+\.)*google\.com(\.[a-z]{2})?)$/;

/** El enlace de reseñas, si es de Google: es a donde mandamos a los clientes del negocio, no puede ser cualquier página. */
export function enlaceDeResena(v: unknown): string {
  if (typeof v !== 'string' || !v.trim() || v.length > 500) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`);
    if (!DE_GOOGLE.test(u.hostname.toLowerCase()) || u.username || u.port) return '';
    u.protocol = 'https:';
    return u.toString();
  } catch {
    return '';
  }
}

export function leerMostrador(guardado: unknown): ConfigMostrador {
  const m = obj(guardado) ?? {};
  return { activa: m.activa === true, llegada: m.llegada !== false, resena: enlaceDeResena(m.resena) };
}

export const mostradorDe = (datos: unknown): ConfigMostrador => leerMostrador(obj(obj(obj(datos)?.turnos)?.avanzado)?.mostrador);

// ─── De quién es ese teléfono ────────────────────────────────────────────────

export const soloNumeros = (t: string | null | undefined): string => (t ?? '').replace(/\D/g, '');
/** Con cuántos números del final alcanza para decir que puede ser el mismo: el resto cambia con el 0, el 15 o el +54 9. */
export const COLA = 7;

/** De varias fichas con el mismo final, la que más números tiene iguales de atrás para adelante. */
export function elMasParecido<T extends { phone: string | null }>(fichas: T[], telefono: string): T | null {
  const t = soloNumeros(telefono);
  const iguales = (x: string) => { let n = 0; while (n < x.length && n < t.length && x[x.length - 1 - n] === t[t.length - 1 - n]) n++; return n; };
  let mejor: { f: T; n: number } | null = null;
  for (const f of fichas) {
    const n = iguales(soloNumeros(f.phone));
    if (n >= COLA && (!mejor || n > mejor.n)) mejor = { f, n };
  }
  return mejor?.f ?? null;
}

// ─── La sesión de la persona ─────────────────────────────────────────────────

/** Cuánto se acuerda el teléfono de quién es. */
export const DIAS_DE_SESION = 180;
/** Todas las veces que se firma o se guarda algo de acá, con su propio contexto, para que no sirva en otro lado. */
const firma = (contexto: string, texto: string, secreto: string) => createHmac('sha256', secreto).update(`turnos-mostrador:${contexto}:${texto}`).digest('base64url');

function igual(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

export function firmarSesion(businessId: string, clienteId: string, secreto: string, ahora = new Date()): string {
  const cuerpo = `${clienteId}.${Math.floor(ahora.getTime() / 1000) + DIAS_DE_SESION * 86_400}`;
  return `${cuerpo}.${firma('sesion', `${businessId}:${cuerpo}`, secreto)}`;
}

/** De qué ficha es la sesión, o null si no es de este negocio, venció o la tocaron. */
export function leerSesion(businessId: string, sesion: string, secreto: string, ahora = new Date()): string | null {
  const [clienteId, vence, f, ...resto] = sesion.split('.');
  if (!clienteId || !vence || !f || resto.length || !/^\d+$/.test(vence)) return null;
  if (!igual(f, firma('sesion', `${businessId}:${clienteId}.${vence}`, secreto))) return null;
  return Number(vence) * 1000 > ahora.getTime() ? clienteId : null;
}

/** El código del correo no se guarda: se guarda esto. */
export const huellaDelCodigo = (pedidoId: string, codigo: string, secreto: string): string => firma('codigo', `${pedidoId}:${codigo}`, secreto);
export const mismaHuella = igual;

/** El número que se ve en las dos pantallas, para que el negocio sepa a cuál le está diciendo que sí. */
export function numeroDe(token: string): string {
  let n = 0;
  for (const c of token) n = (n * 31 + c.charCodeAt(0)) % 9000;
  return String(1000 + n);
}
