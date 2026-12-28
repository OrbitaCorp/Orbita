// El QR del mostrador de Turnos (Avanzado → QR del mostrador): uno solo, fijo, que se imprime una vez. Quien lo escanea
// ve sus puntos y su membresía, avisa que llegó sin turno, deja una reseña en Google o reserva. Nada se suma solo por
// escanear: lo que pide le llega al panel y lo confirma el negocio. Fuente: apps/api/src/reservas/dominio/mostrador-turnos.ts.
export interface ConfigMostrador {
  activa: boolean
  /** Se puede avisar "vine sin turno". */
  llegada: boolean
  /** El enlace de Google para dejar una reseña. Vacío = no se ofrece. */
  resena: string
}

export const MOSTRADOR_DE_FABRICA: ConfigMostrador = { activa: false, llegada: true, resena: '' }

/** Los mismos que acepta la API: es a donde mandamos a los clientes del negocio, no puede ser cualquier página. */
const DE_GOOGLE = /^(g\.page|g\.co|goo\.gl|maps\.app\.goo\.gl|share\.google|([a-z0-9-]+\.)*google\.com(\.[a-z]{2})?)$/

/** El enlace tal como se guarda, o '' si no es de Google. */
export function enlaceDeResena(v: unknown): string {
  if (typeof v !== 'string' || !v.trim() || v.length > 500) return ''
  try {
    const u = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`)
    if (!DE_GOOGLE.test(u.hostname.toLowerCase()) || u.username || u.port) return ''
    u.protocol = 'https:'
    return u.toString()
  } catch { return '' }
}

export function leerMostrador(x: unknown): ConfigMostrador {
  const m = x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {}
  return { activa: m.activa === true, llegada: m.llegada !== false, resena: enlaceDeResena(m.resena) }
}
