// Las llamadas a Nave para cobrar con sus Nave Point: "intenciones de pago", por internet y sin cables.
// Documentación: navenegocios.ar/home/developers → Cobros presenciales → Nave Point. Contra Nave de verdad se probó
// solo hasta pedir el cobro (ver el README): lo que no está claro va marcado con OJO.
import { createHash } from 'crypto';
import type { Aviso } from './cobro';

const ESPERA_MS = 10_000;
const AMBIENTES = {
  sandbox: { permiso: 'https://homoservices.apinaranja.com', api: 'https://e3-api.ranty.io' },
  produccion: { permiso: 'https://services.apinaranja.com', api: 'https://api.ranty.io' },
};

interface ClavesNave { clientId: string; clientSecret: string; audiencia: string }
/**
 * Contra qué Nave se habla y con qué credencial. null: no está prendido en este servidor. La credencial es una sola, la de Órbita, para
 * todos los negocios: cada uno se distingue por el ID de su punto de venta. El simulador vale solo en esta máquina, y no la recibe.
 */
export function ambienteNave(e: Record<string, string | undefined> = process.env): { permiso: string; api: string; claves: ClavesNave } | null {
  if (e.NAVE_API_URL) {
    const base = e.NAVE_API_URL.replace(/\/$/, '');
    try { if (['localhost', '127.0.0.1'].includes(new URL(base).hostname)) return { permiso: base, api: base, claves: { clientId: 'simulado', clientSecret: 'simulado', audiencia: 'simulado' } }; } catch { /* no es una dirección: como si no estuviera */ }
  }
  const donde = AMBIENTES[e.NAVE_AMBIENTE as keyof typeof AMBIENTES];
  const claves = { clientId: e.NAVE_CLIENT_ID ?? '', clientSecret: e.NAVE_CLIENT_SECRET ?? '', audiencia: e.NAVE_AUDIENCE ?? '' };
  return donde && Object.values(claves).every(Boolean) ? { ...donde, claves } : null;
}

/** `status` 0: no contestó. `noLlego`: es seguro que no llegó a hacerse nada, así que se puede pedir de nuevo. `permiso`: falló al pedir el permiso, o sea que es de la credencial de Órbita. */
export class NaveError extends Error {
  constructor(readonly status: number, readonly codigo: string, mensaje: string, readonly noLlego = false, readonly permiso = false) { super(mensaje); }
}

export type EstadoIntencion = 'PENDING' | 'PROCESSED' | 'DISABLED' | 'SUCCESS_PROCESSED' | 'FAILURE_PROCESSED' | 'EXPIRED' | 'BLOCKED';
/** El pedido que se manda al aparato. Puede llevar varios intentos: la tarjeta rechazada y la que anduvo. */
export interface IntencionNave {
  id: string; external_payment_id?: string | null; status?: { name?: string } | null;
  payment_attempts?: { payments?: { payment_id: string; status: string }[] | null } | null;
}
export interface PagoNave {
  id: string; external_payment_id?: string | null; status?: { name?: string; reason_code?: string | null } | null;
  payment_method?: { type?: string | null; card_type?: string | null } | null;
}

const NO_CONECTO = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']);
async function pedir(url: string, o: RequestInit): Promise<{ status: number; json: unknown }> {
  try {
    const res = await fetch(url, { ...o, headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Orbita-POS/1.0', ...o.headers }, signal: AbortSignal.timeout(ESPERA_MS) });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch (e) { throw new NaveError(0, 'sin_respuesta', 'Nave no contestó', NO_CONECTO.has(String((e as { cause?: { code?: string } }).cause?.code))); }
}
/** OJO: los errores vienen como { message, detail } o { code, message }, según la llamada. */
function fallar(status: number, json: unknown): never {
  const e = ([json].flat()[0] ?? {}) as Record<string, unknown>;
  throw new NaveError(status, String(e.code ?? e.message ?? '').slice(0, 80), String(e.detail ?? e.message ?? '').slice(0, 200), status === 429);
}
function donde() {
  const a = ambienteNave();
  if (!a) throw new NaveError(503, 'apagado', 'Nave no está prendido en este servidor', true);
  return a;
}

const tokens = new Map<string, { token: string; hasta: number }>();
/** Dura un día: se guarda y se reusa. */
async function token(nuevo = false): Promise<string> {
  const { permiso, claves: c } = donde();
  const clave = createHash('sha256').update([permiso, c.clientId, c.clientSecret, c.audiencia].join('|')).digest('hex');
  const guardado = tokens.get(clave);
  if (!nuevo && guardado && guardado.hasta > Date.now()) return guardado.token;
  const { status, json } = await pedir(`${permiso}/security-ms/api/security/auth0/b2b/m2msPrivate`, { method: 'POST', body: JSON.stringify({ client_id: c.clientId, client_secret: c.clientSecret, audience: c.audiencia }) });
  if (status >= 300) fallar(status, json);
  const r = json as { access_token?: string; expires_in?: string | number } | null;
  if (!r?.access_token) throw new NaveError(502, 'incompleta', 'Nave no devolvió el permiso');
  // Un minuto antes de que venza, para no llegar justo.
  tokens.set(clave, { token: r.access_token, hasta: Date.now() + Math.max(0, (Number(r.expires_in) || 0) - 60) * 1000 });
  return r.access_token;
}

async function llamar(metodo: 'GET' | 'POST' | 'DELETE', ruta: string, cuerpo?: object): Promise<unknown> {
  const { api } = donde();
  for (let renovado = false; ; renovado = true) {
    const acceso = await token(renovado).catch((e: unknown) => { throw e instanceof NaveError ? new NaveError(e.status, e.codigo, e.message, true, true) : e; });
    const { status, json } = await pedir(`${api}/integrations/${ruta}`, { method: metodo, body: cuerpo && JSON.stringify(cuerpo), headers: { Authorization: `Bearer ${acceso}` } });
    if (status < 300) return json;
    // El permiso pudo vencer antes de lo que decía: con uno nuevo, una sola vez. No llegó a hacerse nada.
    if (status !== 401 || renovado) fallar(status, json);
  }
}
function conId<T extends { id: string }>(json: unknown): T {
  if (!(json as T | null)?.id) throw new NaveError(502, 'incompleta', 'Nave contestó sin el id');
  return json as T;
}

const INTENCION = (id: string) => `payment_requests/${encodeURIComponent(id)}`;
const PAGO = (id: string) => `payments/${encodeURIComponent(id)}`;
export const nave = {
  /** `monto` en pesos con dos decimales ("1500.50"). Vence solo a los `segundos`. OJO: no dice qué pasa si se repite el `external_payment_id`. */
  crear: async (d: { id: string; punto: string; monto: string; detalle: string; segundos: number }) => {
    const importe = { currency: 'ARS', value: d.monto };
    return conId<IntencionNave>(await llamar('POST', 'payment_requests/smart_pos', {
      external_payment_id: d.id, seller: { pos_id: d.punto }, duration_time: d.segundos,
      transactions: [{ amount: importe, products: [{ name: 'Compra', description: d.detalle, quantity: 1, unit_price: importe }] }],
    }));
  },
  ver: async (id: string) => conId<IntencionNave>(await llamar('GET', INTENCION(id))),
  /** Lo saca del aparato. No se puede mientras lo están pagando. */
  sacar: (id: string) => llamar('DELETE', INTENCION(id), { reason: { code: 'disabled_from_saas', description: 'Cancelado en la caja' } }),
  pago: async (id: string) => conId<PagoNave>(await llamar('GET', PAGO(id))),
  /** Siempre entero. Si anula o devuelve lo decide Nave, según si ya se liquidó. */
  devolver: async (id: string) => conId<PagoNave>(await llamar('POST', `${PAGO(id)}/refunds`)),
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Los ids de un aviso: de un pago, o de un pedido que se dio de baja. La dirección que trae para consultar no se usa: puede ser de cualquiera. */
export function leerAvisoNave(cuerpo: Record<string, unknown> | null | undefined): Aviso | null {
  const id = (k: string) => { const v = cuerpo?.[k]; return typeof v === 'string' && UUID.test(v) ? v : undefined; };
  const cobro = id('external_payment_id')?.toLowerCase();
  return cobro ? { cobro, pago: id('payment_id'), orden: id('payment_request_id') } : null;
}
